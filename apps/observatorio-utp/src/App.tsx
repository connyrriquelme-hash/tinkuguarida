import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AREAS_CURRICULARES,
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

function formatDuration(ms: number): string {
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec} s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m ${rem}s`;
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
  const maxEntropy = Math.log2(counts.length);
  return Math.round((entropy / maxEntropy) * 100);
}

function getEquityPedagogicalReading(index: number, totalTableEvents: number): {
  tone: "idle" | "high" | "medium" | "low";
  headline: string;
  advice: string;
} {
  if (totalTableEvents === 0) {
    return {
      tone: "idle",
      headline: "Esperando capturas físicas",
      advice: "Cuando las mesas escaneen fichas ArUco 4×4 en TinkuTab, el índice calculará el equilibrio grupal en vivo.",
    };
  }
  if (index >= 80) {
    return {
      tone: "high",
      headline: "Participación equilibrada en el aula",
      advice: "Las 6 mesas están aportando de manera balanceada. Buen momento para pasar a 3. Cierre y síntesis colectiva.",
    };
  }
  if (index >= 50) {
    return {
      tone: "medium",
      headline: "Equilibrio moderado entre mesas",
      advice: "Algunas mesas lideran los aportes. Sugerencia: activar 'Cambio de Turno' e invitar a las mesas con menor actividad.",
    };
  }
  return {
    tone: "low",
    headline: "Participación concentrada en pocas mesas",
    advice: "Se sugiere acompañamiento docente focalizado en las mesas sin aportes y activar apoyo DUA (Pictogramas o Pista).",
  };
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
  a.download = `observatorio-tinku-${salaId}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function EquitySemiGauge({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = 84;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const strokeColor =
    clamped >= 80 ? "#2A7B5C" : clamped >= 50 ? "#C97A16" : clamped > 0 ? "#D95D39" : "#94A3B8";

  return (
    <svg
      className="equity-gauge-svg"
      viewBox="0 0 220 132"
      width="240"
      height="144"
      role="img"
      aria-label={`Índice de equidad entre mesas: ${clamped}%`}
    >
      <path
        d="M 26 112 A 84 84 0 0 1 194 112"
        fill="none"
        stroke="#E5DEC9"
        strokeWidth="18"
        strokeLinecap="round"
      />
      <path
        d="M 26 112 A 84 84 0 0 1 194 112"
        fill="none"
        stroke={strokeColor}
        strokeWidth="18"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        className="gauge-arc-animated"
      />
      <text x="110" y="96" textAnchor="middle" className="gauge-value-text">
        {clamped}%
      </text>
      <text x="110" y="118" textAnchor="middle" className="gauge-sub-text">
        EQUIDAD (0–100%)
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
  const [inspectedMesa, setInspectedMesa] = useState<MesaId>("mesa_1");
  const [udlView, setUdlView] = useState<UdlMode>("estandar");
  const [soundMuted, setSoundMuted] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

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
        setSyncNotice(`Sincronizado con Cloudflare D1 (${data.events.length} eventos anónimos).`);
      }
    } catch {
      setSyncNotice("Operando con datos Local-First de esta sesión.");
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
        return true;
      }),
    [events, filterNivel, filterMesa]
  );

  // Desglose detallado por Mesa 1 a Mesa 6 (aportes + apoyos DUA utilizados)
  const tableBreakdown = useMemo(() => {
    const base = Object.fromEntries(
      MESAS_AULA.map((m) => [
        m,
        {
          count: 0,
          udlCounts: { estandar: 0, pictogramas: 0, alto_contraste: 0, lectura_facil: 0 } as Record<
            UdlMode,
            number
          >,
          recentLabels: [] as string[],
        },
      ])
    ) as Record<
      MesaId,
      { count: number; udlCounts: Record<UdlMode, number>; recentLabels: string[] }
    >;

    for (const e of filteredEvents) {
      if (e.mesaId) {
        const entry = base[e.mesaId];
        entry.count += 1;
        entry.udlCounts[e.udlMode] += 1;
        if (entry.recentLabels.length < 4) entry.recentLabels.push(e.label);
      }
    }
    return base;
  }, [filteredEvents]);

  const tableCountsArray = MESAS_AULA.map((m) => tableBreakdown[m].count);
  const totalTableEvents = tableCountsArray.reduce((a, b) => a + b, 0);
  const maxTableCount = Math.max(1, ...tableCountsArray);
  const equityIndex = computeEquityIndex(tableCountsArray);
  const equityReading = getEquityPedagogicalReading(equityIndex, totalTableEvents);

  const udlTotalsMs = useMemo(() => {
    const totals: Record<UdlMode, number> = {
      estandar: sessionState.udlDurationsMs.estandar,
      pictogramas: sessionState.udlDurationsMs.pictogramas,
      alto_contraste: sessionState.udlDurationsMs.alto_contraste,
      lectura_facil: sessionState.udlDurationsMs.lectura_facil,
    };
    totals[sessionState.udlMode] += Math.max(0, Date.now() - sessionState.udlModeStartedAt);
    for (const e of filteredEvents) {
      if (e.eventType === "UDL_MODE_CHANGED" && e.durationMs > 0) {
        totals[e.udlMode] = Math.max(totals[e.udlMode], e.durationMs);
      }
    }
    return totals;
  }, [sessionState, filteredEvents]);

  const totalUdlMs = Math.max(
    1,
    udlTotalsMs.estandar +
      udlTotalsMs.pictogramas +
      udlTotalsMs.alto_contraste +
      udlTotalsMs.lectura_facil
  );

  const avgLatencyMs = useMemo(() => {
    if (filteredEvents.length === 0) return 0;
    return Math.round(
      filteredEvents.reduce((acc, e) => acc + e.latencyMs, 0) / filteredEvents.length
    );
  }, [filteredEvents]);

  const uniqueAreasCount = useMemo(
    () => new Set(filteredEvents.map((e) => e.areaId)).size,
    [filteredEvents]
  );

  const inspectedDetail = tableBreakdown[inspectedMesa];
  const inspectedMeta = MESA_DESIGN[inspectedMesa];

  const handleExportCsv = () => {
    playTinkuSound("aruco_scan", soundMuted);
    if (status === "online-ws" && filteredEvents.length === 0) {
      window.open(
        `${WORKER_URL}/api/analytics/export.csv?salaId=${encodeURIComponent(salaId)}`,
        "_blank"
      );
      return;
    }
    downloadClientCsv(filteredEvents, salaId);
  };

  return (
    <div className="obs-root" data-udl={udlView}>
      <header className="obs-header">
        <div>
          <div className="obs-eyebrow">TINKUAULA · ANALÍTICA PEDAGÓGICA UTP (CERO PII)</div>
          <h1>Observatorio Tinku</h1>
          <p className="obs-subtitle">
            Equidad de participación entre mesas, apoyos DUA utilizados y momentos de clase sin datos
            personales ni biometría.
          </p>
        </div>

        <div className="obs-actions">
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
            <button
              type="button"
              className="mini-btn"
              onClick={() => setSoundMuted((m) => !m)}
              title="Silenciar sonido"
            >
              {soundMuted ? "🔇" : "🔔"}
            </button>
          </div>
          <span className={`net-badge net-${status}`}>
            {status === "online-ws" ? "🟢 Edge D1" : "🟡 Local-First"}
          </span>
          <button type="button" className="btn-outline" onClick={() => void fetchD1Summary()}>
            🔄 Refrescar
          </button>
          <button type="button" className="btn-primary" onClick={handleExportCsv}>
            📥 Descargar CSV Anonimizado
          </button>
        </div>
      </header>

      {/* Filtros */}
      <section className="filters-bar">
        <label>
          <span>Código de Sala</span>
          <input
            className="metric-font"
            value={salaId}
            onChange={(e) => setSalaId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") || "AULA-2B")}
          />
        </label>

        <label>
          <span>Nivel MINEDUC</span>
          <select
            value={filterNivel}
            onChange={(e) => setFilterNivel(e.target.value as NivelEducativo | "ALL")}
          >
            <option value="ALL">Todos (NT1 – 4.° Básico)</option>
            {NIVELES_EDUCATIVOS.map((n) => (
              <option key={n.id} value={n.id}>
                {n.nombre}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Mesa Anónima</span>
          <select value={filterMesa} onChange={(e) => setFilterMesa(e.target.value as MesaId | "ALL")}>
            <option value="ALL">Todas las mesas (1 a 6)</option>
            {MESAS_AULA.map((m) => (
              <option key={m} value={m}>
                {MESA_DESIGN[m].nombre} · {MESA_DESIGN[m].shapeLabel}
              </option>
            ))}
          </select>
        </label>

        <div className="kpi-inline-strip">
          <div className="kpi-chip">
            <strong className="metric-font">{filteredEvents.length}</strong>
            <span>Eventos</span>
          </div>
          <div className="kpi-chip">
            <strong className="metric-font">{avgLatencyMs} ms</strong>
            <span>Latencia</span>
          </div>
          <div className="kpi-chip">
            <strong className="metric-font">
              {uniqueAreasCount}/{AREAS_CURRICULARES.length}
            </strong>
            <span>Áreas</span>
          </div>
        </div>

        {syncNotice && <span className="sync-note">{syncNotice}</span>}
      </section>

      {/* Bloque Principal: Medidor Semicircular de Equidad + Barras Interactivas Mesa 1–6 */}
      <section className="analytics-main-grid">
        <article className="panel-card equity-card">
          <h2>Índice de Equidad de Participación entre Mesas</h2>
          <div className="gauge-wrap">
            <EquitySemiGauge value={equityIndex} />
            <div className={`equity-reading tone-${equityReading.tone}`}>
              <strong>{equityReading.headline}</strong>
              <p>{equityReading.advice}</p>
            </div>
          </div>

          <div className="udl-summary-box">
            <h3>Distribución de Apoyos DUA en Proyector</h3>
            <div className="udl-mini-bars">
              {(Object.keys(UDL_MODES_META) as UdlMode[]).map((mode) => {
                const ms = udlTotalsMs[mode];
                const pct = Math.round((ms / totalUdlMs) * 100);
                return (
                  <div key={mode} className="udl-row">
                    <span>
                      {UDL_MODES_META[mode].icono} {UDL_MODES_META[mode].nombre}
                    </span>
                    <div className="udl-track">
                      <div className={`udl-fill udl-${mode}`} style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                    <strong className="metric-font">
                      {formatDuration(ms)} ({pct}%)
                    </strong>
                  </div>
                );
              })}
            </div>
          </div>
        </article>

        <article className="panel-card mesas-card">
          <h2>Participación Interactiva por Mesa (Toca o pasa el cursor)</h2>
          <p className="card-hint">
            Codificación dual Okabe-Ito + forma geométrica. Selecciona una mesa para inspeccionar su
            desglose de aportes y apoyos DUA.
          </p>

          <div className="mesa-bars-list">
            {MESAS_AULA.map((mesaId) => {
              const design = MESA_DESIGN[mesaId];
              const count = tableBreakdown[mesaId].count;
              const pct = Math.round((count / maxTableCount) * 100);
              const selected = inspectedMesa === mesaId;
              return (
                <button
                  key={mesaId}
                  type="button"
                  className={`mesa-bar-btn ${selected ? "selected" : ""}`}
                  onMouseEnter={() => setInspectedMesa(mesaId)}
                  onFocus={() => setInspectedMesa(mesaId)}
                  onClick={() => setInspectedMesa(mesaId)}
                >
                  <div className="mesa-bar-label">
                    <span className="mesa-id-wrap">
                      <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 20) }} />
                      <strong>{design.nombre}</strong>
                      <small>{design.shapeLabel}</small>
                    </span>
                    <strong className="metric-font">{count} aportes</strong>
                  </div>
                  <div className="mesa-bar-track">
                    <div
                      className="mesa-bar-fill"
                      style={{
                        width: `${count > 0 ? Math.max(8, pct) : 0}%`,
                        backgroundColor: design.colorHex,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Tarjeta de desglose dinámico de la mesa enfocada */}
          <div
            className="mesa-inspector-box"
            style={{
              borderColor: inspectedMeta.colorHex,
              backgroundColor: inspectedMeta.softBgHex,
            }}
          >
            <div className="inspector-head">
              <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(inspectedMesa, 26) }} />
              <div>
                <strong>
                  Desglose de {inspectedMeta.nombre} ({inspectedMeta.shapeLabel})
                </strong>
                <small>
                  {inspectedDetail.count} interacciones registradas · 100% anónimo ({inspectedMesa})
                </small>
              </div>
            </div>

            <div className="inspector-udl-pills">
              {(Object.keys(UDL_MODES_META) as UdlMode[]).map((mode) => (
                <span key={mode} className="insp-pill">
                  {UDL_MODES_META[mode].icono} {UDL_MODES_META[mode].nombre}:{" "}
                  <strong className="metric-font">{inspectedDetail.udlCounts[mode]}</strong>
                </span>
              ))}
            </div>

            {inspectedDetail.recentLabels.length > 0 && (
              <div className="inspector-recent">
                <span>Últimos aportes:</span> {inspectedDetail.recentLabels.join(" · ")}
              </div>
            )}
          </div>
        </article>
      </section>

      {/* Línea de Tiempo de Momentos de Clase */}
      <section className="panel-card timeline-section">
        <div className="timeline-head">
          <h2>Línea de Tiempo de Momentos de Clase y Enactment</h2>
          <span className="metric-font">
            Mostrando {Math.min(50, filteredEvents.length)} de {filteredEvents.length} registros
          </span>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="empty-box">
            Aún no hay eventos registrados en <strong>{salaId}</strong>. Usa <strong>TinkuTab</strong>{" "}
            para escanear fichas, cambiar fases de clase o activar apoyos DUA.
          </div>
        ) : (
          <div className="timeline-list">
            {filteredEvents.slice(0, 50).map((evt) => {
              const area = getAreaById(evt.areaId);
              const mesaMeta = evt.mesaId ? MESA_DESIGN[evt.mesaId] : null;
              return (
                <div key={evt.eventId} className="timeline-item">
                  <span className="tl-time metric-font">
                    {new Date(evt.timestamp).toLocaleTimeString("es-CL")}
                  </span>
                  <span className="tl-actor">
                    {mesaMeta ? (
                      <>
                        <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(evt.mesaId!, 18) }} />
                        <strong>{mesaMeta.nombre}</strong>
                      </>
                    ) : (
                      <strong>👩‍🏫 Docente</strong>
                    )}
                  </span>
                  <span className="tl-label">{evt.label}</span>
                  <span className="tl-meta">
                    <span className="tl-badge">{evt.nivel}</span>
                    <span>
                      {area.icono} {area.nombre}
                    </span>
                    <span className="tl-udl">{UDL_MODES_META[evt.udlMode].nombre}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
