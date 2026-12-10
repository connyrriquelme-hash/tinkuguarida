import { describe, expect, it } from "vitest";
import {
  AMBITOS_PARVULARIA,
  AREAS_CURRICULARES,
  ARUCO_4X4_DICT,
  createInitialSessionState,
  EnactmentEventSchema,
  getArucoMatrix6x6,
  matchAruco4x4,
  MISIONES_PEDAGOGICAS,
  NIVELES_EDUCATIVOS,
  parseVoiceCommandLocally,
  RealtimeMessageSchema,
  reduceSessionState,
  rotateBits4x4,
} from "../index.js";

describe("Catálogo Curricular MINEDUC Chile (NT1 a 4.° Básico)", () => {
  it("cubre los 6 niveles educativos de NT1 a 4.° Básico", () => {
    expect(NIVELES_EDUCATIVOS.map((n) => n.id)).toEqual([
      "NT1",
      "NT2",
      "1B",
      "2B",
      "3B",
      "4B",
    ]);
  });

  it("cubre los 3 ámbitos y 8 núcleos BCEP de Educación Parvularia", () => {
    expect(AMBITOS_PARVULARIA).toHaveLength(3);
    const parvAreas = AREAS_CURRICULARES.filter((a) => a.etapa === "parvularia");
    expect(parvAreas).toHaveLength(8);
  });

  it("cubre las 10 asignaturas de Educación Básica (1.° a 4.° Básico)", () => {
    const basicaAreas = AREAS_CURRICULARES.filter((a) => a.etapa === "basica");
    expect(basicaAreas).toHaveLength(10);
  });

  it("dispone de al menos una misión pedagógica por cada núcleo/asignatura", () => {
    for (const area of AREAS_CURRICULARES) {
      const misiones = MISIONES_PEDAGOGICAS.filter((m) => m.areaId === area.id);
      expect(misiones.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("Diccionario ArUco 4x4 (DICT_4X4_50)", () => {
  it("decodifica correctamente marcadores en 0°, 90°, 180° y 270°", () => {
    for (let id = 0; id < 12; id++) {
      const base = ARUCO_4X4_DICT[id]!;
      expect(matchAruco4x4(base)?.id).toBe(id);

      const rot90 = rotateBits4x4(base);
      expect(matchAruco4x4(rot90)?.id).toBe(id);

      const rot180 = rotateBits4x4(rot90);
      expect(matchAruco4x4(rot180)?.id).toBe(id);

      const rot270 = rotateBits4x4(rot180);
      expect(matchAruco4x4(rot270)?.id).toBe(id);
    }
  });

  it("rodea la matriz 6x6 con borde negro ArUco", () => {
    const mat = getArucoMatrix6x6(3);
    expect(mat).toHaveLength(6);
    for (let i = 0; i < 6; i++) {
      expect(mat[0]?.[i]).toBe(0);
      expect(mat[5]?.[i]).toBe(0);
      expect(mat[i]?.[0]).toBe(0);
      expect(mat[i]?.[5]).toBe(0);
    }
  });
});

describe("Privacidad por Diseño y Reductor de Estado", () => {
  it("rechaza campos PII (nombreEstudiante, rut) mediante esquemas estrictos", () => {
    const payloadConPii = {
      eventId: "evt-123456",
      salaId: "sala-1",
      nivel: "NT2",
      areaId: "exploracion_entorno_natural",
      missionId: "parv-entorno-bosque",
      mesaId: "mesa_2",
      actor: "mesa",
      eventType: "MARKER_DETECTED",
      udlMode: "pictogramas",
      markerId: 2,
      label: "Semilla",
      timestamp: Date.now(),
      nombreEstudiante: "Juanito",
      rut: "25.123.456-7",
    };

    const result = EnactmentEventSchema.safeParse(payloadConPii);
    expect(result.success).toBe(false);
  });

  it("actualiza el estado de la mesa y acumula duración UDL al cambiar modo", () => {
    const initial = createInitialSessionState("sala-test", "parv-entorno-bosque", "NT2");
    const markerMsg = RealtimeMessageSchema.parse({
      type: "MARKER_DETECTED",
      eventId: "evt-marker-01",
      salaId: "sala-test",
      mesaId: "mesa_3",
      markerId: 2,
      rotationDeg: 0,
      confidence: 0.96,
      source: "camera",
      timestamp: Date.now(),
    });

    const afterMarker = reduceSessionState(initial, markerMsg);
    expect(afterMarker.next.tables.mesa_3.contributionsCount).toBe(1);
    expect(afterMarker.next.sceneProgress).toBeGreaterThan(initial.sceneProgress);

    const udlMsg = RealtimeMessageSchema.parse({
      type: "UDL_MODE_CHANGED",
      eventId: "evt-udl-01",
      salaId: "sala-test",
      udlMode: "alto_contraste",
      timestamp: Date.now(),
    });
    const afterUdl = reduceSessionState(afterMarker.next, udlMsg);
    expect(afterUdl.next.udlMode).toBe("alto_contraste");
  });

  it("interpreta comandos de voz en español chileno de forma determinística", () => {
    const cmd1 = parseVoiceCommandLocally("cambiar a alto contraste por favor", "parv-entorno-bosque");
    expect(cmd1.intent).toBe("switch_udl");
    expect(cmd1.udlMode).toBe("alto_contraste");

    const cmd2 = parseVoiceCommandLocally("mesa 4 agregó agua de cordillera", "parv-entorno-bosque");
    expect(cmd2.intent).toBe("marker_trigger");
    expect(cmd2.mesaId).toBe("mesa_4");
    expect(cmd2.markerId).toBe(0);
  });
});
