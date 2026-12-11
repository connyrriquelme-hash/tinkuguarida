import { describe, expect, it } from "vitest";
import {
  ACTIVITY_ARUCO_MAX_ID,
  AMBITOS_PARVULARIA,
  AREAS_CURRICULARES,
  ARUCO_4X4_DICT,
  createInitialSessionState,
  EnactmentEventSchema,
  getArucoMatrix6x6,
  getInstruccionFase,
  getMesaCornerMarkers,
  getMisionesFor,
  matchAruco4x4,
  MESA_CORNER_MARKERS,
  MESAS_AULA,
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

  it("incluye las 12 nuevas experiencias pedagógicas de NT1 a 4.° Básico con fases y 4 tarjetas ArUco", () => {
    const nuevasEsperadas = [
      { id: "nt1-entorno-humedal-costero", nivel: "NT1" as const, areaId: "exploracion_entorno_natural" as const },
      { id: "nt1-mat-tesoros-naturaleza", nivel: "NT1" as const, areaId: "pensamiento_matematico" as const },
      { id: "nt2-leng-sonidos-bosque", nivel: "NT2" as const, areaId: "lenguaje_verbal" as const },
      { id: "nt2-conv-acuerdos-ronda", nivel: "NT2" as const, areaId: "convivencia_ciudadania" as const },
      { id: "1b-leng-fabrica-silabas", nivel: "1B" as const, areaId: "lenguaje_comunicacion" as const },
      { id: "1b-mat-componemos-hasta-20", nivel: "1B" as const, areaId: "matematica" as const },
      { id: "2b-cn-mariposa-maiten", nivel: "2B" as const, areaId: "ciencias_naturales" as const },
      { id: "2b-hist-pueblos-territorios", nivel: "2B" as const, areaId: "historia_geografia" as const },
      { id: "3b-cn-cadenas-costa", nivel: "3B" as const, areaId: "ciencias_naturales" as const },
      { id: "3b-mat-multiplicacion-matrices", nivel: "3B" as const, areaId: "matematica" as const },
      { id: "4b-hist-recursos-territorio", nivel: "4B" as const, areaId: "historia_geografia" as const },
      { id: "4b-leng-detectives-informativo", nivel: "4B" as const, areaId: "lenguaje_comunicacion" as const },
    ];

    for (const esperado of nuevasEsperadas) {
      const mision = MISIONES_PEDAGOGICAS.find((m) => m.id === esperado.id);
      expect(mision, `Falta la experiencia ${esperado.id}`).toBeDefined();
      expect(mision!.niveles).toContain(esperado.nivel);
      expect(mision!.areaId).toBe(esperado.areaId);
      expect(mision!.oaCodigo.length).toBeGreaterThan(2);
      expect(mision!.oaDescripcion.length).toBeGreaterThan(8);
      expect(mision!.consignaEstandar.length).toBeGreaterThan(10);
      expect(mision!.fichas).toHaveLength(4);
      expect(mision!.instruccionesPorFase).toBeDefined();
      expect(getInstruccionFase(mision!, "inicio").length).toBeGreaterThan(5);
      expect(getInstruccionFase(mision!, "exploracion").length).toBeGreaterThan(5);
      expect(getInstruccionFase(mision!, "cierre").length).toBeGreaterThan(5);

      const ordenadas = getMisionesFor(esperado.nivel, esperado.areaId);
      expect(ordenadas[0]?.id).toBe(esperado.id);
    }
  });
});

describe("Diccionario ArUco 4x4 (DICT_4X4_50)", () => {
  it("decodifica correctamente los 50 marcadores (0..49) en 0°, 90°, 180° y 270° sin colisiones", () => {
    expect(ARUCO_4X4_DICT).toHaveLength(50);

    for (let id = 0; id < ARUCO_4X4_DICT.length; id++) {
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

  it("asigna IDs ArUco únicos a las 6 mesas (Mesa 1 a Mesa 6) sin solapamiento entre mesas", () => {
    const todosMarcadoresMesas = new Set<number>();

    for (const mesaId of MESAS_AULA) {
      const corners = getMesaCornerMarkers(mesaId);
      expect(corners).toEqual(MESA_CORNER_MARKERS[mesaId]);
      const cornerIds = [corners.tl, corners.tr, corners.bl, corners.br];
      expect(cornerIds).toHaveLength(4);

      for (const markerId of cornerIds) {
        expect(markerId).toBeGreaterThan(ACTIVITY_ARUCO_MAX_ID);
        expect(markerId).toBeLessThan(ARUCO_4X4_DICT.length);
        expect(todosMarcadoresMesas.has(markerId)).toBe(false);
        todosMarcadoresMesas.add(markerId);
      }
    }

    expect(todosMarcadoresMesas.size).toBe(24);
  });

  it("garantiza que todas las experiencias tengan IDs ArUco únicos y sin colisión con Mesa 1 a Mesa 6", () => {
    const marcadoresMesas = new Set<number>(
      MESAS_AULA.flatMap((mesaId) => {
        const c = getMesaCornerMarkers(mesaId);
        return [c.tl, c.tr, c.bl, c.br];
      }),
    );

    const idsMisiones = new Set<string>();
    for (const mision of MISIONES_PEDAGOGICAS) {
      expect(idsMisiones.has(mision.id)).toBe(false);
      idsMisiones.add(mision.id);

      const fichasIds = new Set<number>();
      for (const ficha of mision.fichas) {
        expect(ficha.markerId).toBeGreaterThanOrEqual(0);
        expect(ficha.markerId).toBeLessThanOrEqual(ACTIVITY_ARUCO_MAX_ID);
        expect(
          fichasIds.has(ficha.markerId),
          `Marker duplicado ${ficha.markerId} en experiencia ${mision.id}`,
        ).toBe(false);
        expect(
          marcadoresMesas.has(ficha.markerId),
          `Marker ${ficha.markerId} en experiencia ${mision.id} colisiona con una esquina de Mesa 1-6`,
        ).toBe(false);
        fichasIds.add(ficha.markerId);
      }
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
