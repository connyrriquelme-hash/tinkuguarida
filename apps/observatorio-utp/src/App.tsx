import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AREAS_CURRICULARES,
  createInitialSessionState,
  getAreaById,
  loadLocalEvents,
  MESAS_AULA,
  NIVELES_EDUCATIVOS,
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

/**
 * Índice de equidad de participación entre mesas (entropía de Shannon normalizada 0–100%).
 */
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

export function App() {
  const [salaId, setSalaId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("sala") ?? "sala-tinku-1";
  });
  const [sessionState, setSessionState] = useState<SessionState>(() =>
    createInitialSessionState(salaId)
  );
  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [events, setEvents] = useState<EnactmentEvent[]>(() => loadLocalEvents(salaId));
  const [filterNivel, setFilterNivel] = useState<NivelEducativo | "ALL">("ALL");
  const [filterMesa, setFilterMesa] = useState<MesaId | "ALL">("ALL");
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
        setSyncNotice(`Datos sincronizados desde Cloudflare D1 (${data.events.length} registros).`);
      }
    } catch {
      setSyncNotice("Operando en modo Local-First (sin conexión al Worker D1).");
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

  // Participación por mesa anónima
  const tableCounts = useMemo(() => {
    const counts: Record<MesaId, number> = {
      mesa_1: 0,
      mesa_2: 0,
      mesa_3: 0,
      mesa_4: 0,
      mesa_5: 0,
      mesa_6: 0,
    };
    for (const e of filteredEvents) {
      if (e.mesaId) counts[e.mesaId] += 1;
    }
    return counts;
  }, [filteredEvents]);

  const maxTableCount = Math.max(1, ...Object.values(tableCounts));
  const equityIndex = computeEquityIndex(MESAS_AULA.map((m) => tableCounts[m]));

  // Distribución de tiempos UDL (combinando acumulado vivo de sesión + eventos registrados)
  const udlTotalsMs = useMemo(() => {
    const totals: Record<UdlMode, number> = {
      estandar: sessionState.udlDurationsMs.estandar,
      pictogramas: sessionState.udlDurationsMs.pictogramas,
      alto_contraste: sessionState.udlDurationsMs.alto_contraste,
      lectura_facil: sessionState.udlDurationsMs.lectura_facil,
    };
    // Sumar tramo actual en curso
    const liveElapsed = Math.max(0, Date.now() - sessionState.udlModeStartedAt);
    totals[sessionState.udlMode] += liveElapsed;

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
    const sum = filteredEvents.reduce((acc, e) => acc + e.latencyMs, 0);
    return Math.round(sum / filteredEvents.length);
  }, [filteredEvents]);

  const offlineCount = useMemo(
    () => filteredEvents.filter((e) => e.offlineQueued).length,
    [filteredEvents]
  );

  const uniqueAreasCount = useMemo(
    () => new Set(filteredEvents.map((e) => e.areaId)).size,
    [filteredEvents]
  );

  const exportCsv = () => {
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
    <div className="obs-root">
      <header className="obs-header">
        <div>
          <div className="obs-eyebrow">TINKUAULA · INVESTIGACIÓN Y GESTIÓN UTP</div>
          <h1>Observatorio Tinku</h1>
          <p className="obs-subtitle">
            Analítica multimodal de <em>Enactment</em>, tiempos de accesibilidad UDL/DUA y participación
            equilibrada por mesa (NT1 a 4.° Básico).
          </p>
        </div>

        <div className="obs-actions">
          <span className="privacy-pill">🛡️ Cero PII · Solo Mesas Anónimas</span>
          <span className={`status-pill status-${status}`}>
            {status === "online-ws" ? "🟢 Edge D1 Conectado" : "🟡 Modo Local-First"}
          </span>
          <button type="button" className="btn-secondary" onClick={() => void fetchD1Summary()}>
            🔄 Refrescar D1
          </button>
          <button type="button" className="btn-primary" onClick={exportCsv}>
            📥 Exportar CSV
          </button>
        </div>
      </header>

      {/* Filtros de Investigación */}
      <section className="filters-bar">
        <label>
          <span>Sala</span>
          <input
            value={salaId}
            onChange={(e) => setSalaId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") || "sala-tinku-1")}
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
            {MESAS_AULA.map((m, i) => (
              <option key={m} value={m}>
                Mesa {i + 1} ({m})
              </option>
            ))}
          </select>
        </label>

        {syncNotice && <span className="sync-notice">{syncNotice}</span>}
      </section>

      {/* KPIs principales */}
      <section className="kpi-grid">
        <article className="kpi-card">
          <span className="kpi-label">Eventos de Enactment</span>
          <strong className="kpi-value">{filteredEvents.length}</strong>
          <small>Acciones físico-digitales registradas</small>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Índice de Equidad entre Mesas</span>
          <strong className="kpi-value">{equityIndex}%</strong>
          <small>Entropía normalizada (mesa_1..mesa_6)</small>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Latencia Media de Orquestación</span>
          <strong className="kpi-value">{avgLatencyMs} ms</strong>
          <small>Meta pedagógica &lt; 1000 ms</small>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Cobertura Curricular Activa</span>
          <strong className="kpi-value">
            {uniqueAreasCount} / {AREAS_CURRICULARES.length}
          </strong>
          <small>{offlineCount} eventos sincronizados offline</small>
        </article>
      </section>

      {/* Gráficos Analíticos */}
      <section className="charts-grid">
        <article className="chart-card">
          <h2>Distribución de Tiempos por Modo UDL / DUA</h2>
          <p className="chart-desc">
            Tiempo de exposición activa en el Proyector 3D Tinku por modo de accesibilidad universal.
          </p>
          <div className="bars-list">
            {(Object.keys(UDL_MODES_META) as UdlMode[]).map((mode) => {
              const ms = udlTotalsMs[mode];
              const pct = Math.round((ms / totalUdlMs) * 100);
              return (
                <div key={mode} className="bar-row">
                  <div className="bar-meta">
                    <span>
                      {UDL_MODES_META[mode].icono} {UDL_MODES_META[mode].nombre}
                    </span>
                    <strong>
                      {formatDuration(ms)} ({pct}%)
                    </strong>
                  </div>
                  <div className="bar-track">
                    <div className={`bar-fill udl-fill-${mode}`} style={{ width: `${Math.max(3, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="chart-card">
          <h2>Participación Física por Mesa (Anónima)</h2>
          <p className="chart-desc">
            Conteo de lecturas ArUco 4×4 y aportes colectivos por grupo de trabajo en el aula.
          </p>
          <div className="bars-list">
            {MESAS_AULA.map((mesaId, idx) => {
              const count = tableCounts[mesaId];
              const pct = Math.round((count / maxTableCount) * 100);
              return (
                <div key={mesaId} className="bar-row">
                  <div className="bar-meta">
                    <span>
                      Mesa {idx + 1} <code>({mesaId})</code>
                    </span>
                    <strong>{count} interacciones</strong>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill mesa-fill" style={{ width: `${count > 0 ? Math.max(6, pct) : 0}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      {/* Línea de Tiempo Multimodal */}
      <section className="timeline-card">
        <div className="timeline-head">
          <h2>Línea de Tiempo Multimodal de Enactment</h2>
          <span>Mostrando {Math.min(60, filteredEvents.length)} de {filteredEvents.length} eventos</span>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="empty-state">
            Aún no hay eventos registrados para esta sala. Abre <strong>TinkuTab</strong> y escanea o toca
            fichas manipulativas para observar la analítica en vivo.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Nivel</th>
                  <th>Núcleo / Asignatura</th>
                  <th>Mesa</th>
                  <th>Tipo</th>
                  <th>Modo UDL</th>
                  <th>Detalle</th>
                  <th>Red</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.slice(0, 60).map((evt) => {
                  const area = getAreaById(evt.areaId);
                  return (
                    <tr key={evt.eventId}>
                      <td>{new Date(evt.timestamp).toLocaleTimeString("es-CL")}</td>
                      <td>
                        <span className="tag-nivel">{evt.nivel}</span>
                      </td>
                      <td>
                        {area.icono} {area.nombre}
                      </td>
                      <td>{evt.mesaId ?? "docente"}</td>
                      <td>
                        <code>{evt.eventType}</code>
                      </td>
                      <td>{UDL_MODES_META[evt.udlMode].nombre}</td>
                      <td>{evt.label}</td>
                      <td>{evt.offlineQueued ? "Offline → Sync" : "Tiempo real"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
