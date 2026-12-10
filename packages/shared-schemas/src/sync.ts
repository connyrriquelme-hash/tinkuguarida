import {
  createInitialSessionState,
  EnactmentEventSchema,
  RealtimeMessageSchema,
  reduceSessionState,
  SessionStateSchema,
  type ClientRole,
  type EnactmentEvent,
  type RealtimeMessage,
  type SessionState,
} from "./schemas.js";

export type TransportStatus = "online-ws" | "local-first" | "connecting";

export interface TinkuSyncOptions {
  salaId: string;
  role: ClientRole;
  workerBaseUrl?: string;
  workerWsUrl?: string;
  onState: (state: SessionState) => void;
  onEvent?: (event: EnactmentEvent) => void;
  onStatus?: (status: TransportStatus, pendingQueueCount: number) => void;
}

const STATE_KEY_PREFIX = "tinkuaula:state:";
const EVENTS_KEY_PREFIX = "tinkuaula:events:";
const QUEUE_KEY_PREFIX = "tinkuaula:queue:";

export function makeEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `evt-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

export function loadLocalSessionState(salaId: string): SessionState {
  if (typeof localStorage === "undefined") {
    return createInitialSessionState(salaId);
  }
  try {
    const raw = localStorage.getItem(`${STATE_KEY_PREFIX}${salaId}`);
    if (!raw) return createInitialSessionState(salaId);
    const parsed = SessionStateSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // fallback to clean initial state
  }
  return createInitialSessionState(salaId);
}

export function saveLocalSessionState(state: SessionState): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(`${STATE_KEY_PREFIX}${state.salaId}`, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalEvents(salaId: string): EnactmentEvent[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${EVENTS_KEY_PREFIX}${salaId}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item) => EnactmentEventSchema.safeParse(item))
      .filter((r): r is { success: true; data: EnactmentEvent } => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

function appendLocalEvent(salaId: string, event: EnactmentEvent): void {
  if (typeof localStorage === "undefined") return;
  const existing = loadLocalEvents(salaId);
  if (existing.some((e) => e.eventId === event.eventId)) return;
  const updated = [event, ...existing].slice(0, 400);
  try {
    localStorage.setItem(`${EVENTS_KEY_PREFIX}${salaId}`, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
}

export function loadOfflineQueue(salaId: string): EnactmentEvent[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${QUEUE_KEY_PREFIX}${salaId}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item) => EnactmentEventSchema.safeParse(item))
      .filter((r): r is { success: true; data: EnactmentEvent } => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

function saveOfflineQueue(salaId: string, queue: EnactmentEvent[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(`${QUEUE_KEY_PREFIX}${salaId}`, JSON.stringify(queue.slice(0, 200)));
  } catch {
    // ignore quota errors
  }
}

/**
 * Cliente de orquestación híbrido Local-First + Cloudflare Durable Objects WebSocket.
 * - Mantiene sincronización instantánea entre Proyector 3D, TinkuTab y Observatorio
 *   mediante WebSocket cuando hay conectividad y BroadcastChannel + localStorage cuando cae el Wi-Fi.
 * - Encola eventos de Enactment offline y los sube en lote a Cloudflare D1 al reconectar.
 */
export class TinkuSyncClient {
  private readonly salaId: string;
  private readonly role: ClientRole;
  private readonly workerBaseUrl: string;
  private readonly workerWsUrl: string;
  private readonly onState: (state: SessionState) => void;
  private readonly onEvent?: (event: EnactmentEvent) => void;
  private readonly onStatus?: (status: TransportStatus, pendingQueueCount: number) => void;

  private state: SessionState;
  private status: TransportStatus = "local-first";
  private ws: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelayMs = 1500;
  private closed = false;

  constructor(options: TinkuSyncOptions) {
    this.salaId = options.salaId;
    this.role = options.role;
    this.workerBaseUrl = (options.workerBaseUrl ?? "http://localhost:8787").replace(/\/+$/, "");
    this.workerWsUrl = (
      options.workerWsUrl ??
      this.workerBaseUrl.replace(/^http:\/\//i, "ws://").replace(/^https:\/\//i, "wss://")
    ).replace(/\/+$/, "");
    this.onState = options.onState;
    this.onEvent = options.onEvent;
    this.onStatus = options.onStatus;

    this.state = loadLocalSessionState(this.salaId);
    this.onState(this.state);

    this.setupBroadcastChannel();
    this.setupStorageListener();
    this.emitStatus("connecting");
    this.connectWebSocket();
  }

  public getState(): SessionState {
    return this.state;
  }

  public getPendingQueueCount(): number {
    return loadOfflineQueue(this.salaId).length;
  }

  public send(message: RealtimeMessage): void {
    const validated = RealtimeMessageSchema.safeParse(message);
    if (!validated.success) {
      console.warn("[TinkuSync] Mensaje rechazado por contrato Zod:", validated.error.issues);
      return;
    }
    const msg = validated.data;

    // 1. Aplicación optimista local-first (< 5 ms)
    const { next, enactmentEvent } = reduceSessionState(this.state, msg);
    this.state = next;
    saveLocalSessionState(next);
    this.onState(next);

    if (enactmentEvent) {
      const eventWithFlag: EnactmentEvent = {
        ...enactmentEvent,
        offlineQueued: this.status !== "online-ws",
      };
      appendLocalEvent(this.salaId, eventWithFlag);
      this.onEvent?.(eventWithFlag);

      if (this.status !== "online-ws") {
        const queue = loadOfflineQueue(this.salaId);
        queue.push(eventWithFlag);
        saveOfflineQueue(this.salaId, queue);
      }
    }

    // 2. Difusión instantánea local entre pestañas/apps del mismo navegador
    try {
      this.channel?.postMessage({ kind: "tinku_msg", msg, state: this.state });
    } catch {
      // BroadcastChannel closed
    }

    // 3. Envío por WebSocket al Cloudflare Durable Object si hay conexión
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        this.emitStatus("local-first");
      }
    } else {
      this.emitStatus("local-first");
    }
  }

  public async flushOfflineQueue(): Promise<number> {
    const queue = loadOfflineQueue(this.salaId);
    if (queue.length === 0) return 0;

    try {
      const res = await fetch(`${this.workerBaseUrl}/api/rooms/${encodeURIComponent(this.salaId)}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "ENACTMENT_BATCH_SYNC",
          salaId: this.salaId,
          events: queue,
        }),
      });
      if (res.ok) {
        saveOfflineQueue(this.salaId, []);
        this.emitStatus(this.status);
        return queue.length;
      }
    } catch {
      // still offline; keep queue persisted
    }
    return 0;
  }

  public close(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    try {
      this.channel?.close();
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", this.handleStorageEvent);
      window.removeEventListener("online", this.handleBrowserOnline);
    }
  }

  private emitStatus(status: TransportStatus): void {
    this.status = status;
    this.onStatus?.(status, this.getPendingQueueCount());
  }

  private setupBroadcastChannel(): void {
    if (typeof BroadcastChannel === "undefined") return;
    this.channel = new BroadcastChannel(`tinkuaula:${this.salaId}`);
    this.channel.onmessage = (evt: MessageEvent) => {
      const data = evt.data as { kind?: string; msg?: unknown; state?: unknown } | null;
      if (!data || data.kind !== "tinku_msg") return;

      const parsedState = SessionStateSchema.safeParse(data.state);
      if (parsedState.success && parsedState.data.updatedAt >= this.state.updatedAt) {
        this.state = parsedState.data;
        saveLocalSessionState(this.state);
        this.onState(this.state);
      }

      const parsedMsg = RealtimeMessageSchema.safeParse(data.msg);
      if (parsedMsg.success) {
        const { enactmentEvent } = reduceSessionState(this.state, parsedMsg.data);
        if (enactmentEvent) {
          appendLocalEvent(this.salaId, enactmentEvent);
          this.onEvent?.(enactmentEvent);
        }
      }
    };
  }

  private handleStorageEvent = (evt: StorageEvent): void => {
    if (evt.key !== `${STATE_KEY_PREFIX}${this.salaId}` || !evt.newValue) return;
    try {
      const parsed = SessionStateSchema.safeParse(JSON.parse(evt.newValue));
      if (parsed.success && parsed.data.updatedAt >= this.state.updatedAt) {
        this.state = parsed.data;
        this.onState(this.state);
      }
    } catch {
      // ignore malformed storage
    }
  };

  private handleBrowserOnline = (): void => {
    void this.flushOfflineQueue();
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.connectWebSocket();
    }
  };

  private setupStorageListener(): void {
    if (typeof window === "undefined") return;
    window.addEventListener("storage", this.handleStorageEvent);
    window.addEventListener("online", this.handleBrowserOnline);
  }

  private connectWebSocket(): void {
    if (this.closed || typeof WebSocket === "undefined") {
      this.emitStatus("local-first");
      return;
    }

    try {
      const socket = new WebSocket(
        `${this.workerWsUrl}/api/rooms/${encodeURIComponent(this.salaId)}/ws?role=${encodeURIComponent(this.role)}`
      );
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectDelayMs = 1500;
        this.emitStatus("online-ws");
        const hello: RealtimeMessage = {
          type: "HELLO",
          salaId: this.salaId,
          role: this.role,
          timestamp: Date.now(),
        };
        socket.send(JSON.stringify(hello));
        void this.flushOfflineQueue();
      };

      socket.onmessage = (evt: MessageEvent) => {
        try {
          const raw = typeof evt.data === "string" ? JSON.parse(evt.data) : null;
          const parsed = RealtimeMessageSchema.safeParse(raw);
          if (!parsed.success) return;

          if (parsed.data.type === "SESSION_STATE") {
            this.state = parsed.data.state;
            saveLocalSessionState(this.state);
            this.onState(this.state);
          } else {
            const { next, enactmentEvent } = reduceSessionState(this.state, parsed.data);
            this.state = next;
            saveLocalSessionState(next);
            this.onState(next);
            if (enactmentEvent) {
              appendLocalEvent(this.salaId, enactmentEvent);
              this.onEvent?.(enactmentEvent);
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      socket.onerror = () => {
        this.emitStatus("local-first");
      };

      socket.onclose = () => {
        this.ws = null;
        this.emitStatus("local-first");
        if (!this.closed) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectDelayMs = Math.min(12_000, Math.round(this.reconnectDelayMs * 1.5));
            this.connectWebSocket();
          }, this.reconnectDelayMs);
        }
      };
    } catch {
      this.emitStatus("local-first");
    }
  }
}
