import { useEffect, useMemo, useRef, useState } from "react";
import {
  CLASS_PHASES_META,
  CLASS_PHASES_ORDER,
  createInitialSessionState,
  getAreaById,
  getInstruccionFase,
  getMisionById,
  getMisionesFor,
  makeEventId,
  MESAS_AULA,
  MESA_DESIGN,
  NIVELES_EDUCATIVOS,
  playTinkuSound,
  renderMesaShapeSvg,
  TinkuSyncClient,
  UDL_MODES_META,
  type AreaCurricularId,
  type ClassPhase,
  type MesaId,
  type NivelEducativo,
  type SessionState,
  type TableContribution,
  type TransportStatus,
  type UdlMode,
} from "@tinkuaula/shared-schemas";
import { TinkuStage3D, type CameraPreset } from "./components/TinkuStage3D";

const WORKER_URL =
  (import.meta.env.VITE_WORKER_URL as string | undefined) ??
  (import.meta.env.VITE_API_URL as string | undefined) ??
  "http://localhost:8787";
const WORKER_WS_URL = import.meta.env.VITE_WS_URL as string | undefined;

const KEYWORD_HIGHLIGHT_RE =
  /\b(bosque|agua|sol|araucaria|balanza|bloques|números|decenas|unidades|centenas|cuento|personaje|emociones|respirar|acuerdo|puente|colores|sonidos|ritmo|ecosistema|mapa|Chile|ficha|mesa|Bitácora)\b/gi;

const POLAROID_TILTS = [-2.2, 1.6, -1.3, 2.0, -1.7, 1.4] as const;

function getInitialParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    sala: params.get("sala") ?? "AULA-2B",
    preview: params.get("preview") === "1",
    nivelParam: params.get("nivel") as NivelEducativo | null,
    asignaturaParam: params.get("asignatura") as AreaCurricularId | null,
  };
}

function speakEsCl(text: string, enabled: boolean, onSpeaking: (speaking: boolean) => void): void {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "es-CL";
    utter.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const chilean =
      voices.find((v) => v.lang.toLowerCase() === "es-cl") ??
      voices.find((v) => v.lang.toLowerCase().startsWith("es"));
    if (chilean) utter.voice = chilean;
    utter.onstart = () => onSpeaking(true);
    utter.onend = () => onSpeaking(false);
    utter.onerror = () => onSpeaking(false);
    window.speechSynthesis.speak(utter);
  } catch {
    onSpeaking(false);
  }
}

function SubjectIconSvg({ sceneType, color }: { sceneType: string; color: string }) {
  return (
    <svg viewBox="0 0 44 44" width="44" height="44" className="subject-svg-icon" aria-hidden="true">
      <rect x="2" y="2" width="40" height="40" rx="12" fill={`${color}20`} stroke={color} strokeWidth="2.6" />
      {sceneType === "bioma_ecosistema" ? (
        <path d="M22 9L32 24H25L30 33H14L19 24H12L22 9Z" fill={color} />
      ) : sceneType === "laboratorio_numerico" ? (
        <g fill={color}>
          <rect x="10" y="24" width="10" height="10" rx="2" />
          <rect x="24" y="11" width="10" height="23" rx="2" />
        </g>
      ) : sceneType === "teatro_cuentos" ? (
        <path d="M10 13C15 11 20 13 22 15C24 13 29 11 34 13V31C29 29 24 31 22 33C20 31 15 29 10 31V13Z" fill={color} />
      ) : sceneType === "mapa_chile_pueblos" ? (
        <path d="M10 32L18 14L24 23L29 16L34 32H10Z" fill={color} />
      ) : sceneType === "taller_arte_musica" ? (
        <circle cx="22" cy="22" r="10" fill="none" stroke={color} strokeWidth="4.2" />
      ) : (
        <path d="M22 10L25.5 18L34 19L27.5 25L29 33L22 28.5L15 33L16.5 25L10 19L18.5 18L22 10Z" fill={color} />
      )}
    </svg>
  );
}

function renderHighlightedStep(text: string) {
  return text.split(KEYWORD_HIGHLIGHT_RE).map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={`${part}-${idx}`} className="easy-keyword-pill">
        {part}
      </mark>
    ) : (
      <span key={`${part}-${idx}`}>{part}</span>
    )
  );
}

export function App() {
  const initial = useMemo(getInitialParams, []);
  const [salaId] = useState<string>(initial.sala);
  const [preview] = useState<boolean>(initial.preview);
  const [state, setState] = useState<SessionState>(() => {
    if (initial.nivelParam && NIVELES_EDUCATIVOS.some((n) => n.id === initial.nivelParam)) {
      const misiones = getMisionesFor(initial.nivelParam, initial.asignaturaParam ?? undefined);
      const chosen = misiones[0] ?? getMisionesFor(initial.nivelParam)[0];
      if (chosen) return createInitialSessionState(salaId, chosen.id, initial.nivelParam);
    }
    return createInitialSessionState(salaId);
  });

  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [soundMuted, setSoundMuted] = useState<boolean>(() => initial.preview);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => !initial.preview);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("panoramica");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [spotlight, setSpotlight] = useState<TableContribution | null>(null);
  const [selectedMesaModal, setSelectedMesaModal] = useState<MesaId | null>(null);
  const [roomBanner, setRoomBanner] = useState<string | null>(null);

  const clientRef = useRef<TinkuSyncClient | null>(null);
  const lastReadTickRef = useRef<number>(0);
  const lastMissionRef = useRef<string>(state.missionId);
  const lastContribTsRef = useRef<number>(0);
  const lastAttentionTickRef = useRef<number>(0);
  const lastTurnTickRef = useRef<number>(0);
  const lastPhaseRef = useRef<ClassPhase>(state.classPhase);

  const mission = useMemo(() => getMisionById(state.missionId), [state.missionId]);
  const availableMissions = useMemo(
    () => getMisionesFor(state.nivel, state.areaId),
    [state.nivel, state.areaId]
  );
  const phaseInstruction = useMemo(
    () => getInstruccionFase(mission, state.classPhase),
    [mission, state.classPhase]
  );
  const area = useMemo(() => getAreaById(state.areaId), [state.areaId]);
  const nivelMeta = useMemo(
    () => NIVELES_EDUCATIVOS.find((n) => n.id === state.nivel) ?? NIVELES_EDUCATIVOS[1]!,
    [state.nivel]
  );

  // Mesa en turno derivada de turnTick
  const activeTurnMesa: MesaId | null =
    state.turnTick > 0 ? MESAS_AULA[(state.turnTick - 1) % MESAS_AULA.length]! : null;

  useEffect(() => {
    const client = new TinkuSyncClient({
      salaId,
      role: "proyector",
      workerBaseUrl: WORKER_URL,
      workerWsUrl: WORKER_WS_URL,
      onState: (next) => setState(next),
      onStatus: (nextStatus) => setStatus(nextStatus),
    });
    clientRef.current = client;
    return () => client.close();
  }, [salaId]);

  useEffect(() => {
    const newest = state.recentContributions[0];
    if (!newest || newest.timestamp <= lastContribTsRef.current) return;
    lastContribTsRef.current = newest.timestamp;
    setSpotlight(newest);
    playTinkuSound("aruco_scan", soundMuted || preview);
    const timer = window.setTimeout(() => {
      setSpotlight((curr) => (curr?.timestamp === newest.timestamp ? null : curr));
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [state.recentContributions, soundMuted, preview]);

  useEffect(() => {
    if (state.attentionTick > lastAttentionTickRef.current) {
      lastAttentionTickRef.current = state.attentionTick;
      playTinkuSound("attention_bell", soundMuted || preview);
      setRoomBanner("🔔 Atención amable · Miramos un momento la pizarra");
      const t = window.setTimeout(() => setRoomBanner(null), 5000);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [state.attentionTick, soundMuted, preview]);

  useEffect(() => {
    if (state.turnTick > lastTurnTickRef.current) {
      lastTurnTickRef.current = state.turnTick;
      playTinkuSound("turn_change", soundMuted || preview);
      const nextMesa = MESAS_AULA[(state.turnTick - 1) % MESAS_AULA.length]!;
      setRoomBanner(`🔄 Turno de ${MESA_DESIGN[nextMesa].nombre} (${MESA_DESIGN[nextMesa].shapeLabel})`);
      const t = window.setTimeout(() => setRoomBanner(null), 4800);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [state.turnTick, soundMuted, preview]);

  useEffect(() => {
    if (state.classPhase !== lastPhaseRef.current) {
      lastPhaseRef.current = state.classPhase;
      playTinkuSound("phase_change", soundMuted || preview);
    }
  }, [state.classPhase, soundMuted, preview]);

  useEffect(() => {
    if (preview) return;
    const readText =
      state.udlMode === "lectura_facil"
        ? mission.consignaLecturaFacil.join(" ")
        : mission.consignaEstandar;

    if (state.readPromptTick > lastReadTickRef.current) {
      lastReadTickRef.current = state.readPromptTick;
      speakEsCl(readText, audioUnlocked && state.ttsEnabled && !soundMuted, setIsSpeaking);
    } else if (state.missionId !== lastMissionRef.current) {
      lastMissionRef.current = state.missionId;
      speakEsCl(
        `Nueva misión: ${mission.titulo}. ${readText}`,
        audioUnlocked && state.ttsEnabled && !soundMuted,
        setIsSpeaking
      );
    }
  }, [preview, state.readPromptTick, state.missionId, state.udlMode, state.ttsEnabled, audioUnlocked, soundMuted, mission]);

  const switchUdlDirect = (mode: UdlMode) => {
    clientRef.current?.send({
      type: "UDL_MODE_CHANGED",
      eventId: makeEventId(),
      salaId,
      udlMode: mode,
      timestamp: Date.now(),
    });
  };

  const switchMissionDirect = (nextMissionId: string) => {
    clientRef.current?.send({
      type: "MISSION_SELECTED",
      eventId: makeEventId(),
      salaId,
      nivel: state.nivel,
      areaId: state.areaId,
      missionId: nextMissionId,
      timestamp: Date.now(),
    });
  };

  const setPhaseDirect = (phase: ClassPhase) => {
    const action =
      phase === "inicio"
        ? "set_phase_inicio"
        : phase === "exploracion"
          ? "set_phase_exploracion"
          : "set_phase_cierre";
    clientRef.current?.send({
      type: "SCENE_ACTION",
      eventId: makeEventId(),
      salaId,
      action,
      timestamp: Date.now(),
    });
  };

  const triggerReadAloud = () => {
    setAudioUnlocked(true);
    setSoundMuted(false);
    const readText =
      state.udlMode === "lectura_facil"
        ? mission.consignaLecturaFacil.join(" ")
        : mission.consignaEstandar;
    speakEsCl(readText, true, setIsSpeaking);
  };

  const modalTable = selectedMesaModal ? state.tables[selectedMesaModal] : null;
  const modalContribs = selectedMesaModal
    ? state.recentContributions.filter((c) => c.mesaId === selectedMesaModal)
    : [];

  return (
    <div className={`proyector-root udl-${state.udlMode}`} data-udl={state.udlMode}>
      <TinkuStage3D state={state} cameraPreset={cameraPreset} activeTurnMesa={activeTurnMesa} />

      {/* Cajón Discreto Colapsable en Esquina Superior Derecha (Sala, Red, DUA y Cámara) */}
      <aside className="corner-drawer-wrap" aria-label="Controles discretos de sala y cámara">
        <button
          type="button"
          className="drawer-trigger"
          onClick={() => setDrawerOpen((o) => !o)}
          aria-expanded={drawerOpen}
        >
          <span className={`status-dot status-${status}`} />
          <code className="drawer-sala">{salaId}</code>
          <span>{drawerOpen ? "✕" : "⚙️"}</span>
        </button>

        {drawerOpen && (
          <div className="drawer-panel">
            <div className="drawer-section">
              <span className="drawer-lbl">
                Experiencia / Actividad ({availableMissions.length})
              </span>
              <select
                className="drawer-select"
                aria-label="Cambiar experiencia o actividad"
                value={state.missionId}
                onChange={(e) => switchMissionDirect(e.target.value)}
              >
                {availableMissions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.titulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="drawer-section">
              <span className="drawer-lbl">Cámara del Escenario 3D</span>
              <div className="drawer-btn-grid">
                <button
                  type="button"
                  className={cameraPreset === "panoramica" ? "d-btn active" : "d-btn"}
                  onClick={() => setCameraPreset("panoramica")}
                >
                  🔭 Panorámica
                </button>
                <button
                  type="button"
                  className={cameraPreset === "pedestales" ? "d-btn active" : "d-btn"}
                  onClick={() => setCameraPreset("pedestales")}
                >
                  🔍 Pedestales
                </button>
                <button
                  type="button"
                  className={cameraPreset === "calma" ? "d-btn active" : "d-btn"}
                  onClick={() => setCameraPreset("calma")}
                >
                  🌿 Calma
                </button>
              </div>
            </div>

            <div className="drawer-section">
              <span className="drawer-lbl">Accesibilidad DUA</span>
              <div className="drawer-btn-grid two">
                {(Object.keys(UDL_MODES_META) as UdlMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={state.udlMode === mode ? "d-btn active" : "d-btn"}
                    onClick={() => switchUdlDirect(mode)}
                  >
                    {UDL_MODES_META[mode].icono} {UDL_MODES_META[mode].nombre}
                  </button>
                ))}
              </div>
            </div>

            <div className="drawer-section">
              <span className="drawer-lbl">Audio de Aula</span>
              <div className="drawer-btn-grid two">
                <button
                  type="button"
                  className={isSpeaking ? "d-btn active" : "d-btn"}
                  onClick={triggerReadAloud}
                >
                  🗣️ Leer Consigna
                </button>
                <button
                  type="button"
                  className="d-btn"
                  onClick={() => setSoundMuted((m) => !m)}
                >
                  {soundMuted ? "🔇 Silenciado" : "🔔 Sonido Activo"}
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Cartelera Infantil Flotante (Estética Madera / Cartulina + Ruta de 3 Estaciones) */}
      <header className="poster-hud" aria-live="polite">
        <div className="poster-top">
          <div className="poster-subject">
            <SubjectIconSvg sceneType={state.sceneType} color={area.colorHex} />
            <div>
              <div className="poster-badges">
                <span className="level-pill">{nivelMeta.nombre}</span>
                <span className="area-pill">{area.nombre}</span>
                {activeTurnMesa && (
                  <span
                    className="turn-pill"
                    style={{ backgroundColor: MESA_DESIGN[activeTurnMesa].colorHex }}
                  >
                    Turno: {MESA_DESIGN[activeTurnMesa].nombre}
                  </span>
                )}
              </div>
              <h1 className="poster-title">{mission.titulo}</h1>
            </div>
          </div>

          {/* Ruta Visual de 3 Estaciones */}
          <nav className="station-route" aria-label="Ruta de momentos de la clase">
            {CLASS_PHASES_ORDER.map((phase, idx) => {
              const meta = CLASS_PHASES_META[phase];
              const active = state.classPhase === phase;
              const passed = CLASS_PHASES_ORDER.indexOf(state.classPhase) > idx;
              return (
                <div key={phase} className="station-node-wrap">
                  <button
                    type="button"
                    className={`station-node ${active ? "active" : passed ? "passed" : ""}`}
                    onClick={() => setPhaseDirect(phase)}
                  >
                    <span className="station-dot">{meta.paso}</span>
                    <span>{meta.corta}</span>
                  </button>
                  {idx < CLASS_PHASES_ORDER.length - 1 && <span className="station-line" aria-hidden="true" />}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Consigna en Andika grande (28px–42px) + Fase + Opciones ArUco esperadas */}
        <div className="poster-prompt">
          {state.udlMode === "lectura_facil" ? (
            <ol className="easy-read-steps">
              {mission.consignaLecturaFacil.map((step) => (
                <li key={step}>{renderHighlightedStep(step)}</li>
              ))}
            </ol>
          ) : (
            <p className="andika-hero">{mission.consignaEstandar}</p>
          )}

          <p className="phase-guidance-line">
            <strong>{CLASS_PHASES_META[state.classPhase].label}:</strong> {phaseInstruction}
          </p>

          <div className="expected-tokens-bar" aria-label="Opciones ArUco esperadas para esta experiencia">
            {mission.fichas.slice(0, 4).map((ficha) => (
              <div
                key={ficha.markerId}
                className="expected-token-pill"
                style={{ borderColor: ficha.colorHex }}
              >
                <span className="exp-ico">{ficha.icono}</span>
                <span className="exp-lbl">{ficha.etiqueta}</span>
                <code className="exp-id">#{ficha.markerId}</code>
              </div>
            ))}
          </div>

          {state.udlMode === "pictogramas" && (
            <div className="pictogram-strip">
              {mission.pictogramas.map((pic) => (
                <div key={pic.etiqueta} className="pic-card">
                  <span className="pic-ico">{pic.icono}</span>
                  <span className="pic-txt">{pic.etiqueta}</span>
                </div>
              ))}
            </div>
          )}

          {state.showHint && <div className="hint-strip">💡 {mission.pistaUdl}</div>}
          {state.paused && <div className="pause-strip">⏸️ PAUSA REFLEXIVA · Conversen en su mesa</div>}
          {roomBanner && <div className="signal-strip">{roomBanner}</div>}
        </div>
      </header>

      {/* Spotlight Animado 6 segundos al recibir captura ArUco */}
      {spotlight && (
        <aside
          className="spotlight-card"
          style={{ borderColor: MESA_DESIGN[spotlight.mesaId].colorHex }}
          role="status"
          aria-live="assertive"
        >
          <div
            className="spotlight-top"
            style={{ backgroundColor: MESA_DESIGN[spotlight.mesaId].colorHex }}
          >
            <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(spotlight.mesaId, 28, "#FFFFFF") }} />
            <strong>{MESA_DESIGN[spotlight.mesaId].nombre}</strong>
          </div>
          <div className="spotlight-inner">
            <span className="spotlight-ico">{spotlight.icono}</span>
            <div>
              <strong>{spotlight.etiqueta}</strong>
              <small>¡Nuevo aporte físico en la pizarra 3D! (ArUco #{spotlight.markerId})</small>
            </div>
          </div>
          <div className="spotlight-drain" />
        </aside>
      )}

      {/* Borde Inferior: Tarjetas Polaroid Inclinadas de Mesa 1 a Mesa 6 */}
      <footer className="polaroid-strip" aria-label="Galería Polaroid de Mesa 1 a Mesa 6">
        {MESAS_AULA.map((mesaId, idx) => {
          const table = state.tables[mesaId];
          const design = MESA_DESIGN[mesaId];
          const hasActivity = table.contributionsCount > 0;
          const isTurn = activeTurnMesa === mesaId;
          const tilt = POLAROID_TILTS[idx] ?? 0;

          return (
            <button
              key={mesaId}
              type="button"
              onClick={() => setSelectedMesaModal(mesaId)}
              className={`polaroid-card ${hasActivity ? "has-photo" : ""} ${isTurn ? "is-turn" : ""}`}
              style={{
                transform: `rotate(${tilt}deg)`,
                borderColor: isTurn ? design.colorHex : undefined,
              }}
            >
              <div
                className="polaroid-photo"
                style={{ backgroundColor: hasActivity ? design.softBgHex : "#F6F1E7" }}
              >
                <span className="polaroid-emblem" dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 24) }} />
                {table.lastIcon ? (
                  <span className="polaroid-big-ico">{table.lastIcon}</span>
                ) : (
                  <span className="polaroid-wait">📷</span>
                )}
                <span className="polaroid-count">{table.contributionsCount}</span>
              </div>
              <div className="polaroid-caption">
                <strong>{design.nombre}</strong>
                <span>{table.lastLabel ?? "Esperando ficha..."}</span>
              </div>
            </button>
          );
        })}
      </footer>

      {/* Modal Grande de Reconocimiento Colectivo */}
      {selectedMesaModal && modalTable && (
        <div
          className="recognition-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Reconocimiento colectivo para ${MESA_DESIGN[selectedMesaModal].nombre}`}
          onClick={() => setSelectedMesaModal(null)}
        >
          <div
            className="recognition-modal"
            style={{ borderTopColor: MESA_DESIGN[selectedMesaModal].colorHex }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rec-head">
              <div className="rec-title-wrap">
                <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(selectedMesaModal, 44) }} />
                <div>
                  <span className="rec-kicker">RECONOCIMIENTO COLECTIVO DE AULA</span>
                  <h2>
                    {MESA_DESIGN[selectedMesaModal].nombre} · {MESA_DESIGN[selectedMesaModal].shapeLabel}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="rec-close-btn"
                onClick={() => setSelectedMesaModal(null)}
              >
                ✕ Cerrar
              </button>
            </div>

            {modalContribs.length === 0 ? (
              <div className="rec-empty">
                ¡Invitemos a {MESA_DESIGN[selectedMesaModal].nombre} a escanear su primera ficha física!
              </div>
            ) : (
              <div className="rec-grid">
                {modalContribs.slice(0, 6).map((c) => (
                  <div key={`${c.timestamp}-${c.markerId}`} className="rec-polaroid">
                    <span className="rec-ico">{c.icono}</span>
                    <div>
                      <strong>{c.etiqueta}</strong>
                      <small>
                        ArUco #{c.markerId} · {new Date(c.timestamp).toLocaleTimeString("es-CL")}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
