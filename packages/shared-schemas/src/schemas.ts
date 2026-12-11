import { z } from "zod";
import { getMisionById, type AreaCurricularId, type NivelEducativo, type SceneType } from "./curriculum.js";

/**
 * Privacidad por Diseño (Ética Escolar y Doctoral):
 * - Cero nombres de estudiantes, cero RUT, cero datos biométricos.
 * - Solo mesas anónimas (`mesa_1`..`mesa_6`), rol de dispositivo y códigos curriculares.
 * - Todos los esquemas usan `.strict()` para rechazar cualquier campo PII inesperado.
 */

export const NivelEducativoSchema = z.enum(["NT1", "NT2", "1B", "2B", "3B", "4B"]);

export const MesaIdSchema = z.enum([
  "mesa_1",
  "mesa_2",
  "mesa_3",
  "mesa_4",
  "mesa_5",
  "mesa_6",
]);
export type MesaId = z.infer<typeof MesaIdSchema>;

export const MESAS_AULA: readonly MesaId[] = [
  "mesa_1",
  "mesa_2",
  "mesa_3",
  "mesa_4",
  "mesa_5",
  "mesa_6",
];

export const UdlModeSchema = z.enum([
  "estandar",
  "pictogramas",
  "alto_contraste",
  "lectura_facil",
]);
export type UdlMode = z.infer<typeof UdlModeSchema>;

export const UDL_MODES_META: Record<
  UdlMode,
  { nombre: string; icono: string; descripcion: string }
> = {
  estandar: {
    nombre: "Estándar",
    icono: "✨",
    descripcion: "Presentación espacial balanceada para aula general",
  },
  pictogramas: {
    nombre: "Pictogramas",
    icono: "🖼️",
    descripcion: "Apoyo visual de alta legibilidad para NT1–1.°B y neurodiversidad",
  },
  alto_contraste: {
    nombre: "Alto Contraste",
    icono: "◐",
    descripcion: "Contraste máximo WCAG AAA (negro/amarillo/blanco)",
  },
  lectura_facil: {
    nombre: "Lectura Fácil",
    icono: "📖",
    descripcion: "Pasos numerados cortos, tipografía amplia y calma visual",
  },
};

export const AreaCurricularIdSchema = z.enum([
  "identidad_autonomia",
  "convivencia_ciudadania",
  "corporalidad_movimiento",
  "lenguaje_verbal",
  "lenguajes_artisticos",
  "exploracion_entorno_natural",
  "comprension_entorno_sociocultural",
  "pensamiento_matematico",
  "lenguaje_comunicacion",
  "matematica",
  "ciencias_naturales",
  "historia_geografia",
  "artes_visuales",
  "musica",
  "tecnologia",
  "orientacion",
  "educacion_fisica",
  "ingles",
]);

export const SceneTypeSchema = z.enum([
  "bioma_ecosistema",
  "laboratorio_numerico",
  "teatro_cuentos",
  "mapa_chile_pueblos",
  "taller_arte_musica",
  "cuerpo_movimiento",
]);

export const ClientRoleSchema = z.enum(["proyector", "tinkutab", "observatorio"]);
export type ClientRole = z.infer<typeof ClientRoleSchema>;

export const ClassPhaseSchema = z.enum(["inicio", "exploracion", "cierre"]);

export const SceneActionKindSchema = z.enum([
  "toggle_pause",
  "trigger_hint",
  "read_prompt",
  "reset_scene",
  "celebrate",
  "set_phase_inicio",
  "set_phase_exploracion",
  "set_phase_cierre",
  "attention_bell",
  "turn_change",
]);
export type SceneActionKind = z.infer<typeof SceneActionKindSchema>;

export const TableContributionSchema = z
  .object({
    mesaId: MesaIdSchema,
    markerId: z.number().int().min(0).max(49),
    etiqueta: z.string().min(1).max(80),
    icono: z.string().min(1).max(12),
    efecto3D: z.string().min(1).max(60),
    valorNumerico: z.number().min(0).max(1000),
    rotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    timestamp: z.number().int().nonnegative(),
  })
  .strict();
export type TableContribution = z.infer<typeof TableContributionSchema>;

export const TableStateSchema = z
  .object({
    mesaId: MesaIdSchema,
    contributionsCount: z.number().int().nonnegative(),
    totalValue: z.number().nonnegative(),
    lastMarkerId: z.number().int().min(0).max(49).nullable(),
    lastLabel: z.string().max(80).nullable(),
    lastIcon: z.string().max(12).nullable(),
    lastUpdatedAt: z.number().int().nonnegative().nullable(),
  })
  .strict();
export type TableState = z.infer<typeof TableStateSchema>;

export const UdlDurationsSchema = z
  .object({
    estandar: z.number().nonnegative(),
    pictogramas: z.number().nonnegative(),
    alto_contraste: z.number().nonnegative(),
    lectura_facil: z.number().nonnegative(),
  })
  .strict();
export type UdlDurations = z.infer<typeof UdlDurationsSchema>;

export const TablesMapSchema = z
  .object({
    mesa_1: TableStateSchema,
    mesa_2: TableStateSchema,
    mesa_3: TableStateSchema,
    mesa_4: TableStateSchema,
    mesa_5: TableStateSchema,
    mesa_6: TableStateSchema,
  })
  .strict();

export const SessionStateSchema = z
  .object({
    salaId: z.string().min(2).max(48).regex(/^[a-zA-Z0-9_-]+$/),
    nivel: NivelEducativoSchema,
    areaId: AreaCurricularIdSchema,
    missionId: z.string().min(2).max(64),
    sceneType: SceneTypeSchema,
    udlMode: UdlModeSchema,
    udlModeStartedAt: z.number().int().nonnegative(),
    udlDurationsMs: UdlDurationsSchema,
    ttsEnabled: z.boolean(),
    ttsLang: z.literal("es-CL"),
    paused: z.boolean(),
    showHint: z.boolean(),
    sceneProgress: z.number().min(0).max(100),
    collectiveScore: z.number().nonnegative(),
    celebrationTick: z.number().int().nonnegative(),
    readPromptTick: z.number().int().nonnegative(),
    classPhase: ClassPhaseSchema.default("exploracion"),
    attentionTick: z.number().int().nonnegative().default(0),
    turnTick: z.number().int().nonnegative().default(0),
    lastVoiceFeedback: z.string().max(240).nullable(),
    tables: TablesMapSchema,
    recentContributions: z.array(TableContributionSchema).max(30),
    connectedClients: z.number().int().nonnegative(),
    updatedAt: z.number().int().nonnegative(),
  })
  .strict();
export type SessionState = z.infer<typeof SessionStateSchema>;

export const EnactmentEventSchema = z
  .object({
    eventId: z.string().min(6).max(64),
    salaId: z.string().min(2).max(48).regex(/^[a-zA-Z0-9_-]+$/),
    nivel: NivelEducativoSchema,
    areaId: AreaCurricularIdSchema,
    missionId: z.string().min(2).max(64),
    mesaId: MesaIdSchema.nullable(),
    actor: z.enum(["docente", "mesa", "sistema"]),
    eventType: z.enum([
      "MARKER_DETECTED",
      "UDL_MODE_CHANGED",
      "MISSION_SELECTED",
      "VOICE_COMMAND",
      "SCENE_ACTION",
    ]),
    udlMode: UdlModeSchema,
    markerId: z.number().int().min(0).max(49).nullable(),
    label: z.string().max(120),
    durationMs: z.number().int().nonnegative().default(0),
    latencyMs: z.number().int().nonnegative().default(0),
    offlineQueued: z.boolean().default(false),
    timestamp: z.number().int().nonnegative(),
  })
  .strict();
export type EnactmentEvent = z.infer<typeof EnactmentEventSchema>;

export const RealtimeMessageSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("HELLO"),
      salaId: z.string().min(2).max(48),
      role: ClientRoleSchema,
      timestamp: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      type: z.literal("SESSION_STATE"),
      state: SessionStateSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("MISSION_SELECTED"),
      eventId: z.string().min(6).max(64),
      salaId: z.string().min(2).max(48),
      nivel: NivelEducativoSchema,
      areaId: AreaCurricularIdSchema,
      missionId: z.string().min(2).max(64),
      timestamp: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      type: z.literal("UDL_MODE_CHANGED"),
      eventId: z.string().min(6).max(64),
      salaId: z.string().min(2).max(48),
      udlMode: UdlModeSchema,
      ttsEnabled: z.boolean().optional(),
      timestamp: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      type: z.literal("MARKER_DETECTED"),
      eventId: z.string().min(6).max(64),
      salaId: z.string().min(2).max(48),
      mesaId: MesaIdSchema,
      markerId: z.number().int().min(0).max(49),
      rotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
      confidence: z.number().min(0).max(1),
      source: z.enum(["camera", "simulator", "voice"]),
      timestamp: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      type: z.literal("SCENE_ACTION"),
      eventId: z.string().min(6).max(64),
      salaId: z.string().min(2).max(48),
      action: SceneActionKindSchema,
      note: z.string().max(180).optional(),
      timestamp: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      type: z.literal("VOICE_COMMAND"),
      eventId: z.string().min(6).max(64),
      salaId: z.string().min(2).max(48),
      transcript: z.string().min(1).max(240),
      resolvedAction: z.string().max(120),
      timestamp: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      type: z.literal("ENACTMENT_BATCH_SYNC"),
      salaId: z.string().min(2).max(48),
      events: z.array(EnactmentEventSchema).max(100),
    })
    .strict(),
]);
export type RealtimeMessage = z.infer<typeof RealtimeMessageSchema>;

export const VoiceCommandRequestSchema = z
  .object({
    salaId: z.string().min(2).max(48),
    transcript: z.string().min(1).max(240),
    currentMissionId: z.string().min(2).max(64),
    currentUdlMode: UdlModeSchema,
  })
  .strict();
export type VoiceCommandRequest = z.infer<typeof VoiceCommandRequestSchema>;

export const VoiceCommandIntentSchema = z
  .object({
    intent: z.enum([
      "switch_udl",
      "scene_action",
      "marker_trigger",
      "toggle_tts",
      "unknown",
    ]),
    udlMode: UdlModeSchema.optional(),
    sceneAction: SceneActionKindSchema.optional(),
    mesaId: MesaIdSchema.optional(),
    markerId: z.number().int().min(0).max(49).optional(),
    ttsEnabled: z.boolean().optional(),
    spokenConfirmation: z.string().max(200),
    engine: z.enum(["workers-ai", "local-deterministic"]),
  })
  .strict();
export type VoiceCommandIntent = z.infer<typeof VoiceCommandIntentSchema>;

export function createEmptyTables(): Record<MesaId, TableState> {
  return {
    mesa_1: { mesaId: "mesa_1", contributionsCount: 0, totalValue: 0, lastMarkerId: null, lastLabel: null, lastIcon: null, lastUpdatedAt: null },
    mesa_2: { mesaId: "mesa_2", contributionsCount: 0, totalValue: 0, lastMarkerId: null, lastLabel: null, lastIcon: null, lastUpdatedAt: null },
    mesa_3: { mesaId: "mesa_3", contributionsCount: 0, totalValue: 0, lastMarkerId: null, lastLabel: null, lastIcon: null, lastUpdatedAt: null },
    mesa_4: { mesaId: "mesa_4", contributionsCount: 0, totalValue: 0, lastMarkerId: null, lastLabel: null, lastIcon: null, lastUpdatedAt: null },
    mesa_5: { mesaId: "mesa_5", contributionsCount: 0, totalValue: 0, lastMarkerId: null, lastLabel: null, lastIcon: null, lastUpdatedAt: null },
    mesa_6: { mesaId: "mesa_6", contributionsCount: 0, totalValue: 0, lastMarkerId: null, lastLabel: null, lastIcon: null, lastUpdatedAt: null },
  };
}

export function createInitialSessionState(
  salaId = "sala-tinku-1",
  missionId = "parv-entorno-bosque",
  nivel: NivelEducativo = "NT2"
): SessionState {
  const mission = getMisionById(missionId);
  const now = Date.now();
  return {
    salaId,
    nivel,
    areaId: mission.areaId as AreaCurricularId,
    missionId: mission.id,
    sceneType: mission.sceneType as SceneType,
    udlMode: nivel === "NT1" || nivel === "NT2" ? "pictogramas" : "estandar",
    udlModeStartedAt: now,
    udlDurationsMs: {
      estandar: 0,
      pictogramas: 0,
      alto_contraste: 0,
      lectura_facil: 0,
    },
    ttsEnabled: true,
    ttsLang: "es-CL",
    paused: false,
    showHint: false,
    sceneProgress: 12,
    collectiveScore: 0,
    celebrationTick: 0,
    readPromptTick: 0,
    classPhase: "inicio",
    attentionTick: 0,
    turnTick: 0,
    lastVoiceFeedback: null,
    tables: createEmptyTables(),
    recentContributions: [],
    connectedClients: 1,
    updatedAt: now,
  };
}

/**
 * Aplica un mensaje de orquestación de forma pura e idempotente sobre un SessionState.
 * Se comparte entre el Durable Object en Cloudflare y el modo Local-First del navegador.
 */
export function reduceSessionState(
  prev: SessionState,
  msg: RealtimeMessage
): { next: SessionState; enactmentEvent?: EnactmentEvent } {
  const now = Date.now();

  switch (msg.type) {
    case "SESSION_STATE":
      return { next: msg.state };

    case "MISSION_SELECTED": {
      const mission = getMisionById(msg.missionId);
      const elapsed = Math.max(0, now - prev.udlModeStartedAt);
      const nextUdl: UdlMode =
        msg.nivel === "NT1" || msg.nivel === "NT2" ? "pictogramas" : prev.udlMode;
      const nextDurations: UdlDurations = {
        ...prev.udlDurationsMs,
        [prev.udlMode]: prev.udlDurationsMs[prev.udlMode] + elapsed,
      };
      const next: SessionState = {
        ...prev,
        nivel: msg.nivel,
        areaId: msg.areaId,
        missionId: mission.id,
        sceneType: mission.sceneType,
        udlMode: nextUdl,
        udlModeStartedAt: now,
        udlDurationsMs: nextDurations,
        paused: false,
        showHint: false,
        sceneProgress: 12,
        collectiveScore: 0,
        tables: createEmptyTables(),
        recentContributions: [],
        lastVoiceFeedback: `Misión cargada: ${mission.titulo}`,
        updatedAt: now,
      };
      return {
        next,
        enactmentEvent: {
          eventId: msg.eventId,
          salaId: prev.salaId,
          nivel: next.nivel,
          areaId: next.areaId,
          missionId: next.missionId,
          mesaId: null,
          actor: "docente",
          eventType: "MISSION_SELECTED",
          udlMode: next.udlMode,
          markerId: null,
          label: mission.titulo,
          durationMs: elapsed,
          latencyMs: Math.max(0, now - msg.timestamp),
          offlineQueued: false,
          timestamp: msg.timestamp,
        },
      };
    }

    case "UDL_MODE_CHANGED": {
      const elapsed = Math.max(0, now - prev.udlModeStartedAt);
      const nextDurations: UdlDurations = {
        ...prev.udlDurationsMs,
        [prev.udlMode]: prev.udlDurationsMs[prev.udlMode] + elapsed,
      };
      const next: SessionState = {
        ...prev,
        udlMode: msg.udlMode,
        udlModeStartedAt: now,
        udlDurationsMs: nextDurations,
        ttsEnabled: msg.ttsEnabled ?? prev.ttsEnabled,
        lastVoiceFeedback: `Modo accesibilidad: ${UDL_MODES_META[msg.udlMode].nombre}`,
        updatedAt: now,
      };
      return {
        next,
        enactmentEvent: {
          eventId: msg.eventId,
          salaId: prev.salaId,
          nivel: next.nivel,
          areaId: next.areaId,
          missionId: next.missionId,
          mesaId: null,
          actor: "docente",
          eventType: "UDL_MODE_CHANGED",
          udlMode: msg.udlMode,
          markerId: null,
          label: `UDL → ${UDL_MODES_META[msg.udlMode].nombre}`,
          durationMs: elapsed,
          latencyMs: Math.max(0, now - msg.timestamp),
          offlineQueued: false,
          timestamp: msg.timestamp,
        },
      };
    }

    case "MARKER_DETECTED": {
      const mission = getMisionById(prev.missionId);
      const token =
        mission.fichas.find((f) => f.markerId === msg.markerId) ??
        mission.fichas[msg.markerId % mission.fichas.length]!;
      const prevTable = prev.tables[msg.mesaId];
      const contribution: TableContribution = {
        mesaId: msg.mesaId,
        markerId: msg.markerId,
        etiqueta: token.etiqueta,
        icono: token.icono,
        efecto3D: token.efecto3D,
        valorNumerico: token.valorNumerico,
        rotationDeg: msg.rotationDeg,
        timestamp: msg.timestamp,
      };
      const nextTable: TableState = {
        mesaId: msg.mesaId,
        contributionsCount: prevTable.contributionsCount + 1,
        totalValue: prevTable.totalValue + token.valorNumerico,
        lastMarkerId: msg.markerId,
        lastLabel: token.etiqueta,
        lastIcon: token.icono,
        lastUpdatedAt: msg.timestamp,
      };
      const nextProgress = Math.min(100, prev.sceneProgress + 12);
      const next: SessionState = {
        ...prev,
        paused: false,
        sceneProgress: nextProgress,
        collectiveScore: prev.collectiveScore + token.valorNumerico,
        celebrationTick: nextProgress >= 100 ? prev.celebrationTick + 1 : prev.celebrationTick,
        tables: {
          ...prev.tables,
          [msg.mesaId]: nextTable,
        },
        recentContributions: [contribution, ...prev.recentContributions].slice(0, 30),
        lastVoiceFeedback: `${msg.mesaId.replace("_", " ").toUpperCase()}: ${token.etiqueta}`,
        updatedAt: now,
      };
      return {
        next,
        enactmentEvent: {
          eventId: msg.eventId,
          salaId: prev.salaId,
          nivel: next.nivel,
          areaId: next.areaId,
          missionId: next.missionId,
          mesaId: msg.mesaId,
          actor: "mesa",
          eventType: "MARKER_DETECTED",
          udlMode: next.udlMode,
          markerId: msg.markerId,
          label: `${token.icono} ${token.etiqueta}`,
          durationMs: 0,
          latencyMs: Math.max(0, now - msg.timestamp),
          offlineQueued: false,
          timestamp: msg.timestamp,
        },
      };
    }

    case "SCENE_ACTION": {
      let next: SessionState = { ...prev, updatedAt: now };
      let label = "Acción de escena";
      if (msg.action === "toggle_pause") {
        next = { ...next, paused: !prev.paused, lastVoiceFeedback: !prev.paused ? "Pausa reflexiva activada" : "Actividad reanudada" };
        label = next.paused ? "Pausa reflexiva" : "Reanudar clase";
      } else if (msg.action === "trigger_hint") {
        next = { ...next, showHint: !prev.showHint, lastVoiceFeedback: !prev.showHint ? "Pista UDL visible en pizarra" : "Pista UDL oculta" };
        label = next.showHint ? "Mostrar pista UDL" : "Ocultar pista UDL";
      } else if (msg.action === "read_prompt") {
        next = { ...next, readPromptTick: prev.readPromptTick + 1, lastVoiceFeedback: "Leyendo consigna en voz alta (es-CL)" };
        label = "Lectura TTS es-CL";
      } else if (msg.action === "celebrate") {
        next = { ...next, celebrationTick: prev.celebrationTick + 1, lastVoiceFeedback: "¡Celebración colectiva del curso!" };
        label = "Celebración colectiva";
      } else if (msg.action === "set_phase_inicio") {
        next = { ...next, classPhase: "inicio", lastVoiceFeedback: "Momento de clase: 1. Inicio" };
        label = "Fase: 1. Inicio";
      } else if (msg.action === "set_phase_exploracion") {
        next = { ...next, classPhase: "exploracion", lastVoiceFeedback: "Momento de clase: 2. Exploración" };
        label = "Fase: 2. Exploración";
      } else if (msg.action === "set_phase_cierre") {
        next = { ...next, classPhase: "cierre", lastVoiceFeedback: "Momento de clase: 3. Cierre" };
        label = "Fase: 3. Cierre";
      } else if (msg.action === "attention_bell") {
        next = {
          ...next,
          attentionTick: prev.attentionTick + 1,
          lastVoiceFeedback: "🔔 Campana amable: atención al frente, por favor",
        };
        label = "Campana de Atención Amable";
      } else if (msg.action === "turn_change") {
        next = {
          ...next,
          turnTick: prev.turnTick + 1,
          lastVoiceFeedback: "🔄 Cambio de turno: pasamos el turno en cada mesa",
        };
        label = "Cambio de Turno";
      } else if (msg.action === "reset_scene") {
        next = {
          ...next,
          paused: false,
          showHint: false,
          sceneProgress: 12,
          collectiveScore: 0,
          tables: createEmptyTables(),
          recentContributions: [],
          lastVoiceFeedback: "Escena reiniciada para nuevo desafío",
        };
        label = "Reiniciar escena";
      }
      return {
        next,
        enactmentEvent: {
          eventId: msg.eventId,
          salaId: prev.salaId,
          nivel: next.nivel,
          areaId: next.areaId,
          missionId: next.missionId,
          mesaId: null,
          actor: "docente",
          eventType: "SCENE_ACTION",
          udlMode: next.udlMode,
          markerId: null,
          label: msg.note ? `${label}: ${msg.note}` : label,
          durationMs: 0,
          latencyMs: Math.max(0, now - msg.timestamp),
          offlineQueued: false,
          timestamp: msg.timestamp,
        },
      };
    }

    case "VOICE_COMMAND": {
      const next: SessionState = {
        ...prev,
        lastVoiceFeedback: `🎙️ "${msg.transcript}" → ${msg.resolvedAction}`,
        updatedAt: now,
      };
      return {
        next,
        enactmentEvent: {
          eventId: msg.eventId,
          salaId: prev.salaId,
          nivel: next.nivel,
          areaId: next.areaId,
          missionId: next.missionId,
          mesaId: null,
          actor: "docente",
          eventType: "VOICE_COMMAND",
          udlMode: next.udlMode,
          markerId: null,
          label: msg.resolvedAction,
          durationMs: 0,
          latencyMs: Math.max(0, now - msg.timestamp),
          offlineQueued: false,
          timestamp: msg.timestamp,
        },
      };
    }

    default:
      return { next: prev };
  }
}

/**
 * Parser determinístico local en español chileno para comandos de voz Push-to-Talk.
 * Garantiza operación instantánea offline y respaldo cuando Workers AI no está disponible.
 */
export function parseVoiceCommandLocally(
  transcript: string,
  currentMissionId: string
): VoiceCommandIntent {
  const norm = transcript
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (norm.includes("pictograma") || norm.includes("dibujo") || norm.includes("prelector")) {
    return {
      intent: "switch_udl",
      udlMode: "pictogramas",
      spokenConfirmation: "Cambiando pizarra a modo pictogramas.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("alto contraste") || norm.includes("contraste")) {
    return {
      intent: "switch_udl",
      udlMode: "alto_contraste",
      spokenConfirmation: "Activando modo alto contraste en la pizarra.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("lectura facil") || norm.includes("pasos") || norm.includes("simple")) {
    return {
      intent: "switch_udl",
      udlMode: "lectura_facil",
      spokenConfirmation: "Activando modo lectura fácil.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("estandar") || norm.includes("normal")) {
    return {
      intent: "switch_udl",
      udlMode: "estandar",
      spokenConfirmation: "Volviendo a modo estándar.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("pausa") || norm.includes("detener") || norm.includes("espera")) {
    return {
      intent: "scene_action",
      sceneAction: "toggle_pause",
      spokenConfirmation: "Alternando pausa reflexiva en el proyector.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("pista") || norm.includes("ayuda")) {
    return {
      intent: "scene_action",
      sceneAction: "trigger_hint",
      spokenConfirmation: "Mostrando pista de accesibilidad UDL.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("leer") || norm.includes("lee") || norm.includes("consigna") || norm.includes("voz alta")) {
    return {
      intent: "scene_action",
      sceneAction: "read_prompt",
      spokenConfirmation: "Leyendo la consigna en voz alta para el curso.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("celebrar") || norm.includes("aplauso") || norm.includes("logro") || norm.includes("felicitar")) {
    return {
      intent: "scene_action",
      sceneAction: "celebrate",
      spokenConfirmation: "¡Celebrando el trabajo colectivo de las mesas!",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("reiniciar") || norm.includes("empezar de nuevo") || norm.includes("limpiar")) {
    return {
      intent: "scene_action",
      sceneAction: "reset_scene",
      spokenConfirmation: "Reiniciando la escena colectiva.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("silenciar voz") || norm.includes("apagar voz")) {
    return {
      intent: "toggle_tts",
      ttsEnabled: false,
      spokenConfirmation: "Síntesis de voz silenciada.",
      engine: "local-deterministic",
    };
  }
  if (norm.includes("activar voz") || norm.includes("prender voz")) {
    return {
      intent: "toggle_tts",
      ttsEnabled: true,
      spokenConfirmation: "Síntesis de voz activada en español de Chile.",
      engine: "local-deterministic",
    };
  }

  // Detección de mesa + ficha por voz ("mesa 2 agregó agua", "mesa 3 semilla")
  const mesaMatch = norm.match(/mesa\s*([1-6])/);
  if (mesaMatch) {
    const mesaId = `mesa_${mesaMatch[1]}` as MesaId;
    const mission = getMisionById(currentMissionId);
    const matchedToken =
      mission.fichas.find((f) => {
        const cleanLabel = f.etiqueta
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        return cleanLabel.split(/\s+/).some((w) => w.length >= 3 && norm.includes(w));
      }) ?? mission.fichas[0]!;
    return {
      intent: "marker_trigger",
      mesaId,
      markerId: matchedToken.markerId,
      spokenConfirmation: `Registrando ${matchedToken.etiqueta} desde Mesa ${mesaMatch[1]}.`,
      engine: "local-deterministic",
    };
  }

  return {
    intent: "unknown",
    spokenConfirmation: "Comando registrado. Prueba decir: pictogramas, alto contraste, pista, pausa o mesa 1 agua.",
    engine: "local-deterministic",
  };
}
