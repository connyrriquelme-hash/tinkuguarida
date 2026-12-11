import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CLASS_PHASES_META,
  createInitialSessionState,
  getAreaById,
  loadLocalEvents,
  MESAS_AULA,
  MESA_DESIGN,
  NIVELES_EDUCATIVOS,
  playTinkuSound,
  renderMesaShapeSvg,
  TinkuSyncClient,
  UDL_MODES_META,
  type EnactmentEvent,
  type MesaId,
  type NivelEducativo,
  type SessionState,
  type TransportStatus,
  type UdlMode,
} from "@tinkuaula/shared-schemas";

const WORKER_URL =
  (import.meta.env.VITE_WORKER_URL as string | undefined) ??
  (import.meta.env.VITE_API_URL as string | undefined) ??
  "http://localhost:8787";
const WORKER_WS_URL = import.meta.env.VITE_WS_URL as string | undefined;

type EventTypeFilter = "ALL" | EnactmentEvent["eventType"];

const EVENT_TYPE_LABELS: Record<EnactmentEvent["eventType"], string> = {
  MARKER_DETECTED: "Captura ArUco",
  UDL_MODE_CHANGED: "Cambio DUA",
  MISSION_SELECTED: "Cambio Misión",
  VOICE_COMMAND: "Voz Docente",
  SCENE_ACTION: "Momento / Señal",
};

function formatDuration(ms: number): string {
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec} s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

function computeEquityIndex(counts: number[]): number {
  const total = counts.reduce((acc, c) => acc + c, 0);
  if (total === 0) return 0;
  let entropy = 0;
  for (const c of counts) {
    if (c > 0) {
      const p = c / total;
      entropy -= p * Math.log2(p);
    }
  }
  return Math.round((entropy / Math.log2(counts.length)) * 100);
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadClientCsv(events: EnactmentEvent[], salaId: string): void {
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
  const lines = events.map((e) =>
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
      .map(escapeCsv)
      .join(",")
  );
  const csv = [headers.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `acta-observatorio-tinku-${salaId}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Medidor semicircular SVG de Equidad (0–100%) con 3 zonas coloreadas de interpretación + aguja animada.
 */
function ZonedEquityGauge({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  // Ángulo de la aguja: -90° (0%) a +90° (100%)
  const needleDeg = -90 + (clamped / 100) * 180;

  return (
    <svg
      className="zoned-gauge-svg"
      viewBox="0 0 260 156"
      width="260"
      height="156"
      role="img"
      aria-label={`Índice de equidad entre mesas: ${clamped}%`}
    >
      {/* Zona 0–49% (Concentrada - Terracota) */}
      <path d="M 30 124 A 100 100 0 0 1 130 24" fill="none" stroke="#F5C4B6" strokeWidth="18" strokeLinecap="round" />
      {/* Zona 50–79% (Moderada - Sol) */}
      <path d="M 130 24 A 100 100 0 0 1 211 65" fill="none" stroke="#F6DBA7" strokeWidth="18" />
      {/* Zona 80–100% (Equilibrada - Bosque) */}
      <path d="M 211 65 A 100 100 0 0 1 230 124" fill="none" stroke="#B7E1CE" strokeWidth="18" strokeLinecap="round" />

      {/* Etiquetas de zona */}
      <text x="32" y="144" fontSize="10" fontFamily="Nunito, sans-serif" fontWeight="800" fill="#D95D39">
        0% Concentrada
      </text>
      <text x="130" y="14" textAnchor="middle" fontSize="10" fontFamily="Nunito, sans-serif" fontWeight="800" fill="#C97A16">
        50% Moderada
      </text>
      <text x="228" y="144" textAnchor="end" fontSize="10" fontFamily="Nunito, sans-serif" fontWeight="800" fill="#2A7B5C">
        100% Equilibrada
      </text>

      {/* Aguja animada */}
      <g transform={`translate(130 124) rotate(${needleDeg})`} className="gauge-needle-group">
        <line x1="0" y1="0" x2="0" y2="-82" stroke="#1E293B" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="0" cy="0" r="8" fill="#1E293B" />
        <circle cx="0" cy="0" r="3.5" fill="#FFFDF8" />
      </g>

      <text x="130" y="102" textAnchor="middle" className="gauge-big-num">
        {clamped}%
      </text>
    </svg>
  );
}

export function App() {
  const [salaId, setSalaId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("sala") ?? "AULA-2B";
  });
  const [sessionState, setSessionState] = useState<SessionState>(() =>
    createInitialSessionState(salaId)
  );
  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [events, setEvents] = useState<EnactmentEvent[]>(() => loadLocalEvents(salaId));
  const [filterNivel, setFilterNivel] = useState<NivelEducativo | "ALL">("ALL");
  const [filterMesa, setFilterMesa] = useState<MesaId | "ALL">("ALL");
  const [filterEventType, setFilterEventType] = useState<EventTypeFilter>("ALL");
  const [inspectedMesa, setInspectedMesa] = useState<MesaId>("mesa_1");
  const [udlView, setUdlView] = useState<UdlMode>("estandar");
  const [soundMuted, setSoundMuted] = useState(false);

  const mergeEvents = useCallback((incoming: EnactmentEvent[]) => {
    setEvents((prev) => {
      const map = new Map<string, EnactmentEvent>();
      for (const e of [...incoming, ...prev]) {
        map.set(e.eventId, e);
      }
      return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
    });
  }, []);

  const fetchD1Summary = useCallback(async () => {
    try {
      const res = await fetch(
        `${WORKER_URL}/api/analytics/summary?salaId=${encodeURIComponent(salaId)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as { events?: EnactmentEvent[] };
      if (Array.isArray(data.events) && data.events.length > 0) {
        mergeEvents(data.events);
      }
    } catch {
      // fallback local-first
    }
  }, [salaId, mergeEvents]);

  useEffect(() => {
    setEvents(loadLocalEvents(salaId));
    const client = new TinkuSyncClient({
      salaId,
      role: "observatorio",
      workerBaseUrl: WORKER_URL,
      workerWsUrl: WORKER_WS_URL,
      onState: (next) => setSessionState(next),
      onEvent: (evt) => mergeEvents([evt]),
      onStatus: (nextStatus) => setStatus(nextStatus),
    });
    void fetchD1Summary();
    return () => client.close();
  }, [salaId, mergeEvents, fetchD1Summary]);

  const filteredEvents = useMemo(
    () =>
      events.filter((e) => {
        if (filterNivel !== "ALL" && e.nivel !== filterNivel) return false;
        if (filterMesa !== "ALL" && e.mesaId !== filterMesa) return false;
        if (filterEventType !== "ALL" && e.eventType !== filterEventType) return false;
        return true;
      }),
    [events, filterNivel, filterMesa, filterEventType]
  );

  // Estadísticas por Mesa 1–6: aportes físicos + turnos asignados + apoyos DUA
  const tableStats = useMemo(() => {
    const map = Object.fromEntries(
      MESAS_AULA.map((m, idx) => [
        m,
        {
          captures: 0,
          turns: Math.floor((sessionState.turnTick + (5 - idx)) / 6),
          udlCounts: { estandar: 0, pictogramas: 0, alto_contraste: 0, lectura_facil: 0 } as Record<
            UdlMode,
            number
          >,
          recentLabels: [] as string[],
        },
      ])
    ) as Record<
      MesaId,
      {
        captures: number;
        turns: number;
        udlCounts: Record<UdlMode, number>;
        recentLabels: string[];
      }
    >;

    for (const e of events) {
      if (e.mesaId) {
        map[e.mesaId].captures += 1;
        map[e.mesaId].udlCounts[e.udlMode] += 1;
        if (map[e.mesaId].recentLabels.length < 3) map[e.mesaId].recentLabels.push(e.label);
      }
    }
    return map;
  }, [events, sessionState.turnTick]);

  const captureCounts = MESAS_AULA.map((m) => tableStats[m].captures);
  const activeMesasCount = captureCounts.filter((c) => c > 0).length;
  const totalCaptures = captureCounts.reduce((a, b) => a + b, 0);
  const maxCaptures = Math.max(1, ...captureCounts);
  const equityIndex = computeEquityIndex(captureCounts);

  // Distribución de modos DUA (para barra apilada)
  const udlDistribution = useMemo(() => {
    const totals: Record<UdlMode, number> = {
      estandar: sessionState.udlDurationsMs.estandar,
      pictogramas: sessionState.udlDurationsMs.pictogramas,
      alto_contraste: sessionState.udlDurationsMs.alto_contraste,
      lectura_facil: sessionState.udlDurationsMs.lectura_facil,
    };
    totals[sessionState.udlMode] += Math.max(1000, Date.now() - sessionState.udlModeStartedAt);
    const totalMs = Math.max(
      1,
      totals.estandar + totals.pictogramas + totals.alto_contraste + totals.lectura_facil
    );
    const modes: UdlMode[] = ["estandar", "pictogramas", "alto_contraste", "lectura_facil"];
    const entries = modes.map((mode) => ({
      mode,
      ms: totals[mode],
      pct: Math.round((totals[mode] / totalMs) * 100),
    }));
    const topMode = [...entries].sort((a, b) => b.ms - a.ms)[0]!;
    return { entries, totalMs, topMode };
  }, [sessionState]);

  // Flujo de momentos de clase registrados
  const phaseEventsCount = useMemo(
    () => events.filter((e) => e.eventType === "SCENE_ACTION" && e.label.startsWith("Fase:")).length,
    [events]
  );

  // Síntesis Pedagógica Automática en español claro
  const automaticSynthesis = useMemo(() => {
    const areaName = getAreaById(sessionState.areaId).nombre;
    const phaseName = CLASS_PHASES_META[sessionState.classPhase].label;
    const topUdlName = UDL_MODES_META[udlDistribution.topMode.mode].nombre;

    if (totalCaptures === 0) {
      return `La sesión de la sala ${salaId} (${sessionState.nivel} · ${areaName}) se encuentra en la etapa "${phaseName}" con predominio del modo DUA ${topUdlName}. Aún no se registran capturas físicas ArUco 4×4; en cuanto las mesas escaneen sus bitácoras, este cuaderno redactará automáticamente el análisis de equidad y participación.`;
    }

    const balancePhrase =
      equityIndex >= 80
        ? `una participación altamente equilibrada (${equityIndex}%) con ${activeMesasCount} de 6 mesas activas`
        : equityIndex >= 50
          ? `un equilibrio moderado (${equityIndex}%) con ${activeMesasCount} de 6 mesas activas, sugiriendo rotar protagonismo hacia las mesas con menos aportes`
          : `una participación concentrada (${equityIndex}%) en ${activeMesasCount} de 6 mesas, recomendándose activar "Cambio de Turno" y acompañamiento focalizado`;

    return `En la sala ${salaId} (${sessionState.nivel} · ${areaName}), se registraron ${totalCaptures} aportes físicos ArUco y ${sessionState.turnTick} cambios de turno, logrando ${balancePhrase}. El apoyo de accesibilidad DUA predominante fue "${topUdlName}" (${udlDistribution.topMode.pct}% del tiempo), avanzando actualmente en el momento "${phaseName}" (${phaseEventsCount} transiciones de fase registradas).`;
  }, [
    salaId,
    sessionState.nivel,
    sessionState.areaId,
    sessionState.classPhase,
    sessionState.turnTick,
    totalCaptures,
    activeMesasCount,
    equityIndex,
    udlDistribution.topMode,
    phaseEventsCount,
  ]);

  const inspectedStat = tableStats[inspectedMesa];
  const inspectedDesign = MESA_DESIGN[inspectedMesa];

  const handlePrintActa = () => {
    playTinkuSound("phase_change", soundMuted);
    window.print();
  };

  return (
    <div className="obs-notebook" data-udl={udlView}>
      {/* Cabecera del Cuaderno de Evidencia Pedagógica */}
      <header className="obs-header">
        <div>
          <div className="obs-eyebrow">CUADERNO DE EVIDENCIA PEDAGÓGICA UTP · CERO PII</div>
          <h1>Observatorio Tinku</h1>
          <p className="obs-meta-line">
            Sala <code className="metric-font">{salaId}</code> · Nivel{" "}
            <strong>{sessionState.nivel}</strong> · Fecha{" "}
            <span className="metric-font">{new Date().toLocaleDateString("es-CL")}</span>
          </p>
        </div>

        <div className="obs-actions no-print">
          <div className="udl-mini-bar">
            <button
              type="button"
              className={udlView === "estandar" ? "mini-btn active" : "mini-btn"}
              onClick={() => setUdlView("estandar")}
            >
              Estándar
            </button>
            <button
              type="button"
              className={udlView === "lectura_facil" ? "mini-btn active" : "mini-btn"}
              onClick={() => setUdlView("lectura_facil")}
            >
              Lectura Fácil
            </button>
            <button
              type="button"
              className={udlView === "alto_contraste" ? "mini-btn active" : "mini-btn"}
              onClick={() => setUdlView("alto_contraste")}
            >
              Alto Contraste
            </button>
            <button type="button" className="mini-btn" onClick={() => setSoundMuted((m) => !m)}>
              {soundMuted ? "🔇" : "🔔"}
            </button>
          </div>
          <span className={`net-pill net-${status}`}>
            {status === "online-ws" ? "🟢 Edge D1" : "🟡 Local-First"}
          </span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              playTinkuSound("aruco_scan", soundMuted);
              downloadClientCsv(filteredEvents, salaId);
            }}
          >
            📥 Descargar CSV Anonimizado
          </button>
          <button type="button" className="btn-primary" onClick={handlePrintActa}>
            🖨️ Imprimir Acta UTP
          </button>
        </div>
      </header>

      {/* Tarjeta Superior: Síntesis Pedagógica Automática */}
      <section className="synthesis-card" aria-label="Síntesis Pedagógica Automática">
        <div className="synthesis-badge">📝 Síntesis Pedagógica Automática</div>
        <p className="synthesis-text">{automaticSynthesis}</p>
        <div className="synthesis-pills">
          <span>
            Fase actual: <strong>{CLASS_PHASES_META[sessionState.classPhase].label}</strong>
          </span>
          <span>
            Mesas activas: <strong className="metric-font">{activeMesasCount} / 6</strong>
          </span>
          <span>
            Apoyo DUA líder:{" "}
            <strong>
              {UDL_MODES_META[udlDistribution.topMode.mode].icono}{" "}
              {UDL_MODES_META[udlDistribution.topMode.mode].nombre}
            </strong>
          </span>
          <span>
            Privacidad: <strong>100% Anónimo (mesa_1–mesa_6)</strong>
          </span>
        </div>
      </section>

      {/* Tablero Principal: Medidor de Equidad con Zonas + Gráfico Comparativo Mesa 1–6 */}
      <section className="evidence-grid">
        <article className="notebook-card">
          <h2>Índice de Equidad de Participación</h2>
          <div className="gauge-center">
            <ZonedEquityGauge value={equityIndex} />
          </div>

          {/* Barra Apilada de Distribución de Modos DUA */}
          <div className="stacked-dua-section">
            <div className="stacked-head">
              <h3>Distribución de Modos DUA en Aula</h3>
              <small className="metric-font">Total: {formatDuration(udlDistribution.totalMs)}</small>
            </div>
            <div className="stacked-bar" role="img" aria-label="Barra apilada de modos DUA">
              {udlDistribution.entries.map((item) => (
                <div
                  key={item.mode}
                  className={`stacked-seg seg-${item.mode}`}
                  style={{ width: `${Math.max(item.ms > 0 ? 6 : 0, item.pct)}%` }}
                  title={`${UDL_MODES_META[item.mode].nombre}: ${item.pct}% (${formatDuration(item.ms)})`}
                />
              ))}
            </div>
            <div className="stacked-legend">
              {udlDistribution.entries.map((item) => (
                <div key={item.mode} className="legend-item">
                  <i className={`legend-dot seg-${item.mode}`} />
                  <span>{UDL_MODES_META[item.mode].nombre}</span>
                  <strong className="metric-font">{item.pct}%</strong>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="notebook-card">
          <h2>Comparativo por Mesa (Aportes Físicos y Turnos)</h2>
          <p className="card-sub">
            Toca o pasa el cursor sobre cada mesa para ver el desglose de apoyos DUA utilizados.
          </p>

          <div className="mesa-compare-list">
            {MESAS_AULA.map((mesaId) => {
              const design = MESA_DESIGN[mesaId];
              const stat = tableStats[mesaId];
              const pct = Math.round((stat.captures / maxCaptures) * 100);
              const selected = inspectedMesa === mesaId;

              return (
                <button
                  key={mesaId}
                  type="button"
                  className={`mesa-comp-row ${selected ? "selected" : ""}`}
                  onMouseEnter={() => setInspectedMesa(mesaId)}
                  onFocus={() => setInspectedMesa(mesaId)}
                  onClick={() => setInspectedMesa(mesaId)}
                >
                  <div className="mesa-comp-top">
                    <span className="mesa-comp-id">
                      <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 20) }} />
                      <strong>{design.nombre}</strong>
                      <small>{design.shapeLabel}</small>
                    </span>
                    <span className="mesa-comp-nums metric-font">
                      {stat.captures} aportes · {stat.turns} turnos
                    </span>
                  </div>
                  <div className="mesa-comp-track">
                    <div
                      className="mesa-comp-fill"
                      style={{
                        width: `${stat.captures > 0 ? Math.max(8, pct) : 0}%`,
                        backgroundColor: design.colorHex,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div
            className="mesa-detail-strip"
            style={{
              borderColor: inspectedDesign.colorHex,
              backgroundColor: inspectedDesign.softBgHex,
            }}
          >
            <div className="detail-top">
              <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(inspectedMesa, 24) }} />
              <strong>
                {inspectedDesign.nombre}: {inspectedStat.captures} capturas físicas ·{" "}
                {inspectedStat.turns} turnos
              </strong>
            </div>
            <div className="detail-dua-row">
              {(Object.keys(UDL_MODES_META) as UdlMode[]).map((m) => (
                <span key={m} className="detail-pill">
                  {UDL_MODES_META[m].icono} {UDL_MODES_META[m].nombre}:{" "}
                  <strong className="metric-font">{inspectedStat.udlCounts[m]}</strong>
                </span>
              ))}
            </div>
          </div>
        </article>
      </section>

      {/* Tabla de Bitácora Filtrable */}
      <section className="notebook-card log-card">
        <div className="log-head">
          <h2>Bitácora de Eventos Anónimos</h2>
          <div className="log-filters no-print">
            <input
              aria-label="Código de sala"
              className="metric-font"
              value={salaId}
              onChange={(e) => setSalaId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") || "AULA-2B")}
            />
            <select
              aria-label="Filtrar por nivel"
              value={filterNivel}
              onChange={(e) => setFilterNivel(e.target.value as NivelEducativo | "ALL")}
            >
              <option value="ALL">Todos los niveles</option>
              {NIVELES_EDUCATIVOS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nombre}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por mesa"
              value={filterMesa}
              onChange={(e) => setFilterMesa(e.target.value as MesaId | "ALL")}
            >
              <option value="ALL">Todas las mesas</option>
              {MESAS_AULA.map((m) => (
                <option key={m} value={m}>
                  {MESA_DESIGN[m].nombre}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por tipo de evento"
              value={filterEventType}
              onChange={(e) => setFilterEventType(e.target.value as EventTypeFilter)}
            >
              <option value="ALL">Todos los eventos</option>
              {(Object.keys(EVENT_TYPE_LABELS) as EnactmentEvent["eventType"][]).map((et) => (
                <option key={et} value={et}>
                  {EVENT_TYPE_LABELS[et]}
                </option>
              ))}
            </select>
            <button type="button" className="btn-refresh" onClick={() => void fetchD1Summary()}>
              🔄
            </button>
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="empty-table">
            Sin registros que coincidan con el filtro actual en <strong>{salaId}</strong>.
          </div>
        ) : (
          <div className="table-scroll">
            <table className="evidence-table">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Actor / Mesa</th>
                  <th>Tipo</th>
                  <th>Nivel y Área</th>
                  <th>Modo DUA</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.slice(0, 60).map((evt) => {
                  const area = getAreaById(evt.areaId);
                  const mesaDesign = evt.mesaId ? MESA_DESIGN[evt.mesaId] : null;
                  return (
                    <tr key={evt.eventId}>
                      <td className="metric-font">
                        {new Date(evt.timestamp).toLocaleTimeString("es-CL")}
                      </td>
                      <td>
                        {mesaDesign ? (
                          <span className="tbl-mesa">
                            <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(evt.mesaId!, 16) }} />
                            <strong>{mesaDesign.nombre}</strong>
                          </span>
                        ) : (
                          <span>👩‍🏫 Docente</span>
                        )}
                      </td>
                      <td>
                        <span className="tbl-type">{EVENT_TYPE_LABELS[evt.eventType]}</span>
                      </td>
                      <td>
                        <strong>{evt.nivel}</strong> · {area.nombre}
                      </td>
                      <td>{UDL_MODES_META[evt.udlMode].nombre}</td>
                      <td>{evt.label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pie exclusivo de Acta UTP impresa */}
      <footer className="print-acta-footer">
        <div>
          <strong>Acta Pedagógica Anonimizada — TinkuAula (Cero PII)</strong>
          <span>Emitida desde Observatorio UTP · tinkuguarida.app</span>
        </div>
        <div className="signature-line">Timbre / Firma Coordinación UTP: _________________________</div>
      </footer>
    </div>
  );
}
