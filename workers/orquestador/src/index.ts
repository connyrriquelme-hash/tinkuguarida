import {
  getMisionById,
  MESAS_AULA,
  parseVoiceCommandLocally,
  RealtimeMessageSchema,
  VoiceCommandIntentSchema,
  VoiceCommandRequestSchema,
  type EnactmentEvent,
  type VoiceCommandIntent,
} from "@tinkuaula/shared-schemas";
import type { Env } from "./env.js";

export { AulaRoom } from "./aula-room.js";

const PRODUCTION_ALLOWED_ORIGINS = new Set<string>([
  "https://tinkuguarida.app",
  "https://www.tinkuguarida.app",
  "https://tinkuguarida-portal.pages.dev",
  "https://proyector.tinkuguarida.app",
  "https://tab.tinkuguarida.app",
  "https://utp.tinkuguarida.app",
  "https://bitacora.tinkuguarida.app",
  "https://tinkuguarida-proyector.pages.dev",
  "https://tinkuguarida-tab.pages.dev",
  "https://tinkuguarida-utp.pages.dev",
  "https://tinkuguarida-bitacora.pages.dev",
]);

const ALLOWED_SUBDOMAIN_PATTERNS: readonly RegExp[] = [
  /^https:\/\/([a-z0-9-]+\.)*tinkuguarida\.app$/,
  /^https:\/\/([a-z0-9-]+\.)*pages\.dev$/,
];

const LOCAL_DEV_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1):(5173|5174|5175|5176|5177)$/;

function resolveAllowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  if (
    PRODUCTION_ALLOWED_ORIGINS.has(origin) ||
    ALLOWED_SUBDOMAIN_PATTERNS.some((pattern) => pattern.test(origin))
  ) {
    return origin;
  }
  const reqHost = new URL(request.url).hostname;
  const isLocalRuntime =
    env.ENVIRONMENT === "development" || reqHost === "localhost" || reqHost === "127.0.0.1";
  if (isLocalRuntime && LOCAL_DEV_ORIGIN_RE.test(origin)) {
    return origin;
  }
  return null;
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const allowedOrigin = resolveAllowedOrigin(request, env);
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }
  return headers;
}

function jsonWithCors(request: Request, env: Env, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(request, env),
    },
  });
}

function sanitizeRoomId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  return cleaned.length >= 2 ? cleaned : "sala-tinku-1";
}

function csvEscape(val: unknown): string {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function handleAiVoiceCommand(request: Request, env: Env): Promise<Response> {
  const body: unknown = await request.json();
  const parsed = VoiceCommandRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithCors(
      request,
      env,
      { error: "Solicitud de voz inválida", details: parsed.error.issues },
      400
    );
  }

  const { transcript, currentMissionId, currentUdlMode } = parsed.data;
  const localFallback = parseVoiceCommandLocally(transcript, currentMissionId);

  // Si Workers AI está disponible y el comando es complejo/ambiguo, intentar inferencia estructurada
  if (env.AI && localFallback.intent === "unknown") {
    const mission = getMisionById(currentMissionId);
    const tokensList = mission.fichas
      .map((f) => `markerId=${f.markerId}: ${f.etiqueta}`)
      .join("; ");

    try {
      const aiResponse = (await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [
          {
            role: "system",
            content:
              `Eres el asistente de aula TinkuAula (Chile). Responde SOLO JSON estricto con campos: ` +
              `intent ("switch_udl"|"scene_action"|"marker_trigger"|"toggle_tts"|"unknown"), ` +
              `udlMode opcional ("estandar"|"pictogramas"|"alto_contraste"|"lectura_facil"), ` +
              `sceneAction opcional ("toggle_pause"|"trigger_hint"|"read_prompt"|"reset_scene"|"celebrate"), ` +
              `mesaId opcional ("mesa_1".."mesa_6"), markerId opcional (entero), ` +
              `ttsEnabled opcional (boolean), spokenConfirmation (string breve en español chileno), engine ("workers-ai"). ` +
              `Modo actual: ${currentUdlMode}. Fichas disponibles: ${tokensList}.`,
          },
          {
            role: "user",
            content: transcript,
          },
        ],
        max_tokens: 180,
      })) as { response?: string };

      if (aiResponse?.response) {
        const jsonMatch = aiResponse.response.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const candidate: unknown = JSON.parse(jsonMatch[0]);
          const validated = VoiceCommandIntentSchema.safeParse({
            ...(typeof candidate === "object" && candidate !== null ? candidate : {}),
            engine: "workers-ai",
          });
          if (validated.success) {
            return jsonWithCors(request, env, validated.data);
          }
        }
      }
    } catch (error) {
      console.log(
        JSON.stringify({
          level: "warn",
          message: "Workers AI fallback a parser determinístico local",
          error: String(error),
        })
      );
    }
  }

  const intent: VoiceCommandIntent = localFallback;
  return jsonWithCors(request, env, intent);
}

async function handleAnalyticsSummary(request: Request, url: URL, env: Env): Promise<Response> {
  const salaId = url.searchParams.get("salaId");
  const nivel = url.searchParams.get("nivel");

  try {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (salaId) {
      clauses.push("sala_id = ?");
      params.push(sanitizeRoomId(salaId));
    }
    if (nivel) {
      clauses.push("nivel = ?");
      params.push(nivel);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const eventsResult = await env.DB.prepare(
      `SELECT event_id, sala_id, nivel, area_id, mission_id, mesa_id, actor, event_type,
              udl_mode, marker_id, label, duration_ms, latency_ms, offline_queued, timestamp
       FROM enactment_events
       ${whereSql}
       ORDER BY timestamp DESC
       LIMIT 300`
    )
      .bind(...params)
      .all<{
        event_id: string;
        sala_id: string;
        nivel: string;
        area_id: string;
        mission_id: string;
        mesa_id: string | null;
        actor: "docente" | "mesa" | "sistema";
        event_type: EnactmentEvent["eventType"];
        udl_mode: EnactmentEvent["udlMode"];
        marker_id: number | null;
        label: string;
        duration_ms: number;
        latency_ms: number;
        offline_queued: number;
        timestamp: number;
      }>();

    const events: EnactmentEvent[] = (eventsResult.results ?? []).map((r) => ({
      eventId: r.event_id,
      salaId: r.sala_id,
      nivel: r.nivel as EnactmentEvent["nivel"],
      areaId: r.area_id as EnactmentEvent["areaId"],
      missionId: r.mission_id,
      mesaId: r.mesa_id as EnactmentEvent["mesaId"],
      actor: r.actor,
      eventType: r.event_type,
      udlMode: r.udl_mode,
      markerId: r.marker_id,
      label: r.label,
      durationMs: r.duration_ms,
      latencyMs: r.latency_ms,
      offlineQueued: Boolean(r.offline_queued),
      timestamp: r.timestamp,
    }));

    const udlTotals = {
      estandar: 0,
      pictogramas: 0,
      alto_contraste: 0,
      lectura_facil: 0,
    };

    const byTable: Record<string, number> = Object.fromEntries(MESAS_AULA.map((m) => [m, 0]));

    for (const evt of events) {
      if (evt.durationMs > 0) {
        udlTotals[evt.udlMode] += evt.durationMs;
      }
      if (evt.mesaId && evt.mesaId in byTable) {
        byTable[evt.mesaId] = (byTable[evt.mesaId] ?? 0) + 1;
      }
    }

    return jsonWithCors(request, env, {
      privacyGuarantee: "CERO_PII_SOLO_MESAS_ANONIMAS",
      totalEvents: events.length,
      udlTotalsMs: udlTotals,
      byTable,
      events,
    });
  } catch (error) {
    return jsonWithCors(
      request,
      env,
      {
        privacyGuarantee: "CERO_PII_SOLO_MESAS_ANONIMAS",
        totalEvents: 0,
        udlTotalsMs: { estandar: 0, pictogramas: 0, alto_contraste: 0, lectura_facil: 0 },
        byTable: Object.fromEntries(MESAS_AULA.map((m) => [m, 0])),
        events: [],
        notice: `D1 local aún sin inicializar: ${String(error)}`,
      },
      200
    );
  }
}

async function handleAnalyticsCsv(request: Request, url: URL, env: Env): Promise<Response> {
  const summaryRes = await handleAnalyticsSummary(request, url, env);
  const summary = (await summaryRes.json()) as { events: EnactmentEvent[] };

  const headers = [
    "event_id",
    "sala_id",
    "nivel",
    "area_id",
    "mission_id",
    "mesa_id",
    "actor",
    "event_type",
    "udl_mode",
    "marker_id",
    "label",
    "duration_ms",
    "latency_ms",
    "offline_queued",
    "timestamp_iso",
  ];

  const rows = summary.events.map((e) =>
    [
      e.eventId,
      e.salaId,
      e.nivel,
      e.areaId,
      e.missionId,
      e.mesaId ?? "",
      e.actor,
      e.eventType,
      e.udlMode,
      e.markerId ?? "",
      e.label,
      e.durationMs,
      e.latencyMs,
      e.offlineQueued ? 1 : 0,
      new Date(e.timestamp).toISOString(),
    ]
      .map(csvEscape)
      .join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tinkuaula-enactment-${Date.now()}.csv"`,
      ...corsHeaders(request, env),
    },
  });
}

async function handleArtifactUpload(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const salaId = sanitizeRoomId(url.searchParams.get("salaId") ?? "sala-tinku-1");
  const nivel = url.searchParams.get("nivel") ?? "NT2";
  const areaId = url.searchParams.get("areaId") ?? "exploracion_entorno_natural";
  const contentType = request.headers.get("Content-Type") ?? "application/octet-stream";

  const key = `${salaId}/${Date.now()}-${crypto.randomUUID()}.bin`;
  const data = await request.arrayBuffer();

  if (data.byteLength > 5 * 1024 * 1024) {
    return jsonWithCors(request, env, { error: "Archivo supera el límite de 5 MB" }, 413);
  }

  await env.ARTIFACTS.put(key, data, {
    httpMetadata: { contentType },
    customMetadata: {
      salaId,
      nivel,
      areaId,
      privacy: "zero-pii",
    },
  });

  try {
    await env.DB.prepare(
      `INSERT INTO artifacts_meta (artifact_key, sala_id, nivel, area_id, content_type, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(key, salaId, nivel, areaId, contentType, data.byteLength, Date.now())
      .run();
  } catch {
    // D1 optional during local smoke tests
  }

  return jsonWithCors(request, env, { ok: true, key, sizeBytes: data.byteLength }, 201);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const requestId = crypto.randomUUID();

    try {
      if (url.pathname === "/api/health") {
        return jsonWithCors(request, env, {
          status: "ok",
          platform: "TinkuAula Orquestador",
          environment: env.ENVIRONMENT,
          privacyMode: env.PRIVACY_MODE,
          requestId,
        });
      }

      // WebSocket & Room State: /api/rooms/:salaId/(ws|state|events)
      const roomMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)\/(ws|state|events)$/);
      if (roomMatch) {
        const salaId = sanitizeRoomId(decodeURIComponent(roomMatch[1]!));
        const subroute = roomMatch[2]!;
        const stub = env.AULA_ROOM.getByName(salaId);

        if (subroute === "ws") {
          const originHeader = request.headers.get("Origin");
          if (originHeader && !resolveAllowedOrigin(request, env)) {
            return jsonWithCors(request, env, { error: "Origen WebSocket no autorizado" }, 403);
          }
          const forwardUrl = new URL(request.url);
          forwardUrl.searchParams.set("salaId", salaId);
          return stub.fetch(new Request(forwardUrl.toString(), request));
        }

        if (subroute === "state" && request.method === "GET") {
          const snapshot = await stub.getStateSnapshot(salaId);
          return jsonWithCors(request, env, snapshot);
        }

        if (subroute === "events" && request.method === "POST") {
          const body: unknown = await request.json();
          const parsed = RealtimeMessageSchema.safeParse(body);
          if (!parsed.success) {
            return jsonWithCors(
              request,
              env,
              { error: "Evento rechazado por validación Zod", details: parsed.error.issues },
              400
            );
          }
          const updated = await stub.applyMessage(salaId, parsed.data);
          return jsonWithCors(request, env, { ok: true, state: updated });
        }
      }

      if (url.pathname === "/api/ai/command" && request.method === "POST") {
        return handleAiVoiceCommand(request, env);
      }

      if (url.pathname === "/api/analytics/summary" && request.method === "GET") {
        return handleAnalyticsSummary(request, url, env);
      }

      if (url.pathname === "/api/analytics/export.csv" && request.method === "GET") {
        return handleAnalyticsCsv(request, url, env);
      }

      if (url.pathname === "/api/artifacts/upload" && request.method === "POST") {
        return handleArtifactUpload(request, env);
      }

      if (url.pathname.startsWith("/api/artifacts/") && request.method === "GET") {
        const key = decodeURIComponent(url.pathname.slice("/api/artifacts/".length));
        const obj = await env.ARTIFACTS.get(key);
        if (!obj) {
          return jsonWithCors(request, env, { error: "Artefacto no encontrado" }, 404);
        }
        const headers = new Headers(corsHeaders(request, env));
        obj.writeHttpMetadata(headers);
        return new Response(obj.body, { status: 200, headers });
      }

      return jsonWithCors(request, env, { error: "Ruta no encontrada", path: url.pathname }, 404);
    } catch (error) {
      console.error(
        JSON.stringify({
          level: "error",
          requestId,
          path: url.pathname,
          error: String(error),
        })
      );
      return jsonWithCors(request, env, { error: "Error interno del orquestador", requestId }, 500);
    }
  },
};
