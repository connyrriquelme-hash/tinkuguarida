import { DurableObject } from "cloudflare:workers";
import {
  createInitialSessionState,
  RealtimeMessageSchema,
  reduceSessionState,
  SessionStateSchema,
  type ClientRole,
  type EnactmentEvent,
  type RealtimeMessage,
  type SessionState,
} from "@tinkuaula/shared-schemas";
import type { Env } from "./env.js";

interface WsAttachment {
  role: ClientRole;
  salaId: string;
  connectedAt: number;
}

export class AulaRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.migrate();
    });
  }

  private migrate(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS _sql_schema_migrations (
        id INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);

    const row = this.ctx.storage.sql
      .exec<{ version: number }>(
        "SELECT COALESCE(MAX(id), 0) as version FROM _sql_schema_migrations"
      )
      .one();

    if (row.version < 1) {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          sala_id TEXT NOT NULL,
          state_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS room_events (
          event_id TEXT PRIMARY KEY,
          event_json TEXT NOT NULL,
          timestamp INTEGER NOT NULL
        );
        INSERT INTO _sql_schema_migrations (id) VALUES (1);
      `);
    }
  }

  private readState(salaId: string): SessionState {
    const rows = this.ctx.storage.sql
      .exec<{ state_json: string }>("SELECT state_json FROM room_state WHERE id = 1")
      .toArray();
    const first = rows[0];
    if (first) {
      const parsed = SessionStateSchema.safeParse(JSON.parse(first.state_json));
      if (parsed.success) {
        return {
          ...parsed.data,
          connectedClients: this.ctx.getWebSockets().length,
        };
      }
    }
    const initial = createInitialSessionState(salaId);
    this.persistState(initial);
    return initial;
  }

  private persistState(state: SessionState): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO room_state (id, sala_id, state_json, updated_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         sala_id = excluded.sala_id,
         state_json = excluded.state_json,
         updated_at = excluded.updated_at`,
      state.salaId,
      JSON.stringify(state),
      state.updatedAt
    );
  }

  private persistLocalEvent(event: EnactmentEvent): void {
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO room_events (event_id, event_json, timestamp) VALUES (?, ?, ?)`,
      event.eventId,
      JSON.stringify(event),
      event.timestamp
    );
  }

  private broadcast(payload: RealtimeMessage): void {
    const encoded = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(encoded);
      } catch {
        // Closed socket will be cleaned up by runtime
      }
    }
  }

  private async persistToD1(state: SessionState, event?: EnactmentEvent, prevUdl?: string): Promise<void> {
    try {
      const stmts: D1PreparedStatement[] = [
        this.env.DB.prepare(
          `INSERT INTO sessions (sala_id, nivel, area_id, mission_id, udl_mode, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(sala_id) DO UPDATE SET
             nivel = excluded.nivel,
             area_id = excluded.area_id,
             mission_id = excluded.mission_id,
             udl_mode = excluded.udl_mode,
             updated_at = excluded.updated_at`
        ).bind(state.salaId, state.nivel, state.areaId, state.missionId, state.udlMode, state.updatedAt),
      ];

      if (event) {
        stmts.push(
          this.env.DB.prepare(
            `INSERT OR IGNORE INTO enactment_events
             (event_id, sala_id, nivel, area_id, mission_id, mesa_id, actor, event_type, udl_mode, marker_id, label, duration_ms, latency_ms, offline_queued, timestamp)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            event.eventId,
            event.salaId,
            event.nivel,
            event.areaId,
            event.missionId,
            event.mesaId,
            event.actor,
            event.eventType,
            event.udlMode,
            event.markerId,
            event.label,
            event.durationMs,
            event.latencyMs,
            event.offlineQueued ? 1 : 0,
            event.timestamp
          )
        );

        if (event.eventType === "UDL_MODE_CHANGED" && prevUdl) {
          stmts.push(
            this.env.DB.prepare(
              `INSERT INTO udl_transitions (sala_id, from_mode, to_mode, duration_ms, timestamp)
               VALUES (?, ?, ?, ?, ?)`
            ).bind(state.salaId, prevUdl, state.udlMode, event.durationMs, event.timestamp)
          );
        }
      }

      await this.env.DB.batch(stmts);
    } catch (error) {
      console.error(
        JSON.stringify({
          level: "warn",
          message: "D1 write skipped or pending migration",
          salaId: state.salaId,
          error: String(error),
        })
      );
    }
  }

  /**
   * RPC: obtiene snapshot actual de la sala.
   */
  async getStateSnapshot(salaId: string): Promise<SessionState> {
    return this.readState(salaId);
  }

  /**
   * RPC: aplica un mensaje validado por REST o Worker.
   */
  async applyMessage(salaId: string, rawMsg: unknown): Promise<SessionState> {
    const parsed = RealtimeMessageSchema.safeParse(rawMsg);
    if (!parsed.success) {
      throw new Error("Mensaje inválido según contrato Zod de TinkuAula");
    }
    return this.processValidatedMessage(salaId, parsed.data);
  }

  private async processValidatedMessage(
    salaId: string,
    msg: RealtimeMessage
  ): Promise<SessionState> {
    const current = this.readState(salaId);
    const prevUdl = current.udlMode;

    if (msg.type === "ENACTMENT_BATCH_SYNC") {
      for (const evt of msg.events) {
        this.persistLocalEvent(evt);
        await this.persistToD1(current, { ...evt, offlineQueued: true });
      }
      return current;
    }

    const { next, enactmentEvent } = reduceSessionState(current, msg);
    const nextWithClients: SessionState = {
      ...next,
      connectedClients: this.ctx.getWebSockets().length,
    };

    // Persistir en SQLite primero, luego difundir y persistir en D1
    this.persistState(nextWithClients);
    if (enactmentEvent) {
      this.persistLocalEvent(enactmentEvent);
    }

    this.broadcast({ type: "SESSION_STATE", state: nextWithClients });
    if (enactmentEvent) {
      this.ctx.waitUntil(this.persistToD1(nextWithClients, enactmentEvent, prevUdl));
    }

    return nextWithClients;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const salaId = url.searchParams.get("salaId") ?? "sala-tinku-1";
    const roleParam = url.searchParams.get("role");
    const role: ClientRole =
      roleParam === "proyector" || roleParam === "tinkutab" || roleParam === "observatorio"
        ? roleParam
        : "proyector";

    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json(this.readState(salaId));
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server);
    const attachment: WsAttachment = {
      role,
      salaId,
      connectedAt: Date.now(),
    };
    server.serializeAttachment(attachment);

    const state = this.readState(salaId);
    const stateWithCount: SessionState = {
      ...state,
      connectedClients: this.ctx.getWebSockets().length,
    };
    this.persistState(stateWithCount);

    server.send(JSON.stringify({ type: "SESSION_STATE", state: stateWithCount }));
    this.broadcast({ type: "SESSION_STATE", state: stateWithCount });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const attachment = ws.deserializeAttachment() as WsAttachment | null;
    const salaId = attachment?.salaId ?? "sala-tinku-1";

    if (typeof message !== "string") return;

    try {
      const raw: unknown = JSON.parse(message);
      const parsed = RealtimeMessageSchema.safeParse(raw);
      if (!parsed.success) {
        ws.send(JSON.stringify({ error: "Contrato Zod inválido" }));
        return;
      }

      if (parsed.data.type === "HELLO") {
        const current = this.readState(salaId);
        ws.send(JSON.stringify({ type: "SESSION_STATE", state: current }));
        return;
      }

      await this.processValidatedMessage(salaId, parsed.data);
    } catch (error) {
      console.error(
        JSON.stringify({
          level: "error",
          message: "Error procesando mensaje WebSocket",
          salaId,
          error: String(error),
        })
      );
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const attachment = ws.deserializeAttachment() as WsAttachment | null;
    const salaId = attachment?.salaId ?? "sala-tinku-1";
    try {
      ws.close();
    } catch {
      // already closed
    }
    const state = this.readState(salaId);
    const updated: SessionState = {
      ...state,
      connectedClients: Math.max(0, this.ctx.getWebSockets().length - 1),
    };
    this.persistState(updated);
    this.broadcast({ type: "SESSION_STATE", state: updated });
  }
}
