import { useEffect, useMemo, useRef, useState } from "react";
import {
  CLASS_PHASES_META,
  CLASS_PHASES_ORDER,
  createInitialSessionState,
  getAreaById,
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

function getInitialParams() {
  const params = new URLSearchParams(window.location.search);
  const sala = params.get("sala") ?? "AULA-2B";
  const preview = params.get("preview") === "1";
  const nivelParam = params.get("nivel") as NivelEducativo | null;
  const asignaturaParam = params.get("asignatura") as AreaCurricularId | null;
  return { sala, preview, nivelParam, asignaturaParam };
}

function speakEsCl(text: string, enabled: boolean, onSpeaking: (speaking: boolean) => void): void {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "es-CL";
    utter.rate = 0.92;
    utter.pitch = 1.02;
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
    <svg
      className="subject-svg-icon"
      viewBox="0 0 40 40"
      width="38"
      height="38"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="36" height="36" rx="11" fill={`${color}22`} stroke={color} strokeWidth="2.4" />
      {sceneType === "bioma_ecosistema" ? (
        <path d="M20 8L29 22H23L28 30H12L17 22H11L20 8Z" fill={color} />
      ) : sceneType === "laboratorio_numerico" ? (
        <g fill={color}>
          <rect x="9" y="22" width="9" height="9" rx="2" />
          <rect x="22" y="10" width="9" height="21" rx="2" />
        </g>
      ) : sceneType === "teatro_cuentos" ? (
        <path d="M9 12C14 10 18 12 20 14C22 12 26 10 31 12V28C26 26 22 28 20 30C18 28 14 26 9 28V12Z" fill={color} />
      ) : sceneType === "mapa_chile_pueblos" ? (
        <path d="M10 29L17 13L22 21L26 15L31 29H10Z" fill={color} />
      ) : sceneType === "taller_arte_musica" ? (
        <circle cx="20" cy="20" r="9" fill="none" stroke={color} strokeWidth="4" />
      ) : (
        <path d="M20 10L23 17L30 18L25 23L26 30L20 26L14 30L15 23L10 18L17 17L20 10Z" fill={color} />
      )}
    </svg>
  );
}

function PictogramIllustratedCard({ icono, etiqueta }: { icono: string; etiqueta: string }) {
  return (
    <div className="pictogram-card">
      <svg className="pic-svg-frame" viewBox="0 0 88 88" width="76" height="76" aria-hidden="true">
        <rect x="4" y="4" width="80" height="80" rx="20" fill="#FFFDF8" stroke="#D95D39" strokeWidth="3.5" />
        <circle cx="44" cy="44" r="30" fill="#F6F1E7" />
        <text x="44" y="55" textAnchor="middle" fontSize="36">
          {icono}
        </text>
      </svg>
      <span className="pic-label">{etiqueta}</span>
    </div>
  );
}

function renderHighlightedStep(text: string) {
  const parts = text.split(KEYWORD_HIGHLIGHT_RE);
  return parts.map((part, idx) =>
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
    const base = createInitialSessionState(salaId);
    if (initial.nivelParam && NIVELES_EDUCATIVOS.some((n) => n.id === initial.nivelParam)) {
      const misiones = getMisionesFor(initial.nivelParam, initial.asignaturaParam ?? undefined);
      const chosen = misiones[0] ?? getMisionesFor(initial.nivelParam)[0];
      if (chosen) {
        return createInitialSessionState(salaId, chosen.id, initial.nivelParam);
      }
    }
    return base;
  });

  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [soundMuted, setSoundMuted] = useState<boolean>(() => initial.preview);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => !initial.preview);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("panoramica");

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
  const area = useMemo(() => getAreaById(state.areaId), [state.areaId]);
  const nivelMeta = useMemo(
    () => NIVELES_EDUCATIVOS.find((n) => n.id === state.nivel) ?? NIVELES_EDUCATIVOS[1]!,
    [state.nivel]
  );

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

  // Spotlight animado durante 6 segundos al llegar una nueva captura ArUco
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

  // Campana de Atención Amable & Cambio de Turno & Cambio de Fase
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
      setRoomBanner("🔄 ¡Cambio de turno! Comparte la Bitácora con tu mesa");
      const t = window.setTimeout(() => setRoomBanner(null), 4500);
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

  // Síntesis de voz automática es-CL (silenciada en ?preview=1)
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
      <TinkuStage3D state={state} cameraPreset={cameraPreset} />

      {/* Cabecera Superior Infantil: Asignatura SVG + 3 Momentos de Clase + DUA */}
      <header className="proyector-header">
        <div className="subject-cluster">
          <SubjectIconSvg sceneType={state.sceneType} color={area.colorHex} />
          <div>
            <div className="subject-meta">
              <span className="level-badge">{nivelMeta.nombre}</span>
              <span className="area-label">{area.nombre}</span>
              <code className="sala-chip">{salaId}</code>
            </div>
            <h1 className="mission-title">{mission.titulo}</h1>
          </div>
        </div>

        {/* Barra Interactiva de 3 Momentos de la Clase */}
        <nav className="phases-stepper" aria-label="Momentos de la clase">
          {CLASS_PHASES_ORDER.map((phase) => {
            const meta = CLASS_PHASES_META[phase];
            const active = state.classPhase === phase;
            return (
              <button
                key={phase}
                type="button"
                className={active ? "phase-pill active" : "phase-pill"}
                onClick={() => setPhaseDirect(phase)}
              >
                {meta.label}
              </button>
            );
          })}
        </nav>

        <div className="hud-tools">
          <div className="udl-bar" role="group" aria-label="Modos DUA en vivo">
            {(Object.keys(UDL_MODES_META) as UdlMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchUdlDirect(mode)}
                className={state.udlMode === mode ? "udl-btn active" : "udl-btn"}
                title={UDL_MODES_META[mode].descripcion}
              >
                {UDL_MODES_META[mode].icono} {UDL_MODES_META[mode].nombre}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`tts-btn ${isSpeaking ? "speaking" : ""}`}
            onClick={triggerReadAloud}
            title="Leer consigna en voz alta (es-CL)"
          >
            {isSpeaking ? "🔊 Leyendo..." : "🗣️ Escuchar"}
          </button>

          <button
            type="button"
            className="mute-btn"
            onClick={() => setSoundMuted((m) => !m)}
            title={soundMuted ? "Activar sonidos pedagógicos" : "Silenciar sonidos"}
            aria-label="Silenciar sonidos de aula"
          >
            {soundMuted ? "🔇" : "🔔"}
          </button>

          <span className={`net-dot net-${status}`} title={status === "online-ws" ? "Edge Online" : "Modo Local-First"} />
        </div>
      </header>

      {/* Consigna Principal Legible a 5 Metros (24px–42px en Andika/Nunito) */}
      <section className="prompt-board" aria-live="polite">
        <div className="prompt-content">
          {state.udlMode === "lectura_facil" ? (
            <ol className="easy-read-steps">
              {mission.consignaLecturaFacil.map((step) => (
                <li key={step}>{renderHighlightedStep(step)}</li>
              ))}
            </ol>
          ) : (
            <p className="prompt-reading">{mission.consignaEstandar}</p>
          )}

          {state.udlMode === "pictogramas" && (
            <div className="pictogram-grid" aria-label="Tarjetas de pictogramas ilustrados">
              {mission.pictogramas.map((pic) => (
                <PictogramIllustratedCard key={pic.etiqueta} icono={pic.icono} etiqueta={pic.etiqueta} />
              ))}
            </div>
          )}

          {state.showHint && (
            <div className="hint-strip">
              <strong>💡 Apoyo DUA:</strong> {mission.pistaUdl}
            </div>
          )}

          {state.paused && (
            <div className="pause-strip">⏸️ PAUSA REFLEXIVA · Conversen un momento en su mesa</div>
          )}

          {roomBanner && <div className="room-signal-banner">{roomBanner}</div>}
        </div>
      </section>

      {/* Controles Discretos de Cámara 3D */}
      <aside className="camera-dock" aria-label="Controles de cámara 3D">
        <button
          type="button"
          className={cameraPreset === "panoramica" ? "cam-btn active" : "cam-btn"}
          onClick={() => setCameraPreset("panoramica")}
        >
          🔭 Vista Panorámica
        </button>
        <button
          type="button"
          className={cameraPreset === "pedestales" ? "cam-btn active" : "cam-btn"}
          onClick={() => setCameraPreset("pedestales")}
        >
          🔍 Acercar Pedestales
        </button>
        <button
          type="button"
          className={cameraPreset === "calma" ? "cam-btn active" : "cam-btn"}
          onClick={() => setCameraPreset("calma")}
        >
          🌿 Modo Calma
        </button>
      </aside>

      {/* Tarjeta Spotlight Animada (6 segundos) al recibir una captura ArUco */}
      {spotlight && (
        <aside
          className="spotlight-toast"
          style={{ borderColor: MESA_DESIGN[spotlight.mesaId].colorHex }}
          role="status"
          aria-live="assertive"
        >
          <div
            className="spotlight-badge"
            style={{ backgroundColor: MESA_DESIGN[spotlight.mesaId].colorHex }}
          >
            <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(spotlight.mesaId, 28, "#FFFFFF") }} />
            <span>{MESA_DESIGN[spotlight.mesaId].nombre}</span>
          </div>
          <div className="spotlight-body">
            <span className="spotlight-icon">{spotlight.icono}</span>
            <div>
              <strong>{spotlight.etiqueta}</strong>
              <small>¡Nuevo aporte físico sumado al escenario 3D! (ArUco #{spotlight.markerId})</small>
            </div>
          </div>
          <div className="spotlight-timer-bar" />
        </aside>
      )}

      {/* Galería Viva Inferior: Mesa 1 a Mesa 6 (Okabe-Ito + Forma Geométrica SVG, clicables) */}
      <footer className="gallery-dock" aria-label="Galería Viva de Mesa 1 a Mesa 6">
        {MESAS_AULA.map((mesaId) => {
          const table = state.tables[mesaId];
          const design = MESA_DESIGN[mesaId];
          const hasActivity = table.contributionsCount > 0;
          return (
            <button
              key={mesaId}
              type="button"
              onClick={() => setSelectedMesaModal(mesaId)}
              className={`mesa-gallery-card ${hasActivity ? "active" : ""}`}
              style={{
                borderColor: hasActivity ? design.colorHex : undefined,
                backgroundColor: hasActivity ? design.softBgHex : undefined,
              }}
            >
              <div className="mesa-card-top">
                <span className="mesa-identity">
                  <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 22) }} />
                  <strong>{design.nombre}</strong>
                </span>
                <span className="mesa-badge-count">{table.contributionsCount}</span>
              </div>
              <div className="mesa-card-body">
                {table.lastLabel ? (
                  <>
                    <span className="mesa-last-ico">{table.lastIcon}</span>
                    <span className="mesa-last-lbl">{table.lastLabel}</span>
                  </>
                ) : (
                  <span className="mesa-empty">Esperando ficha...</span>
                )}
              </div>
            </button>
          );
        })}
      </footer>

      {/* Modal Grande para Comentar el Trabajo de una Mesa con Todo el Curso */}
      {selectedMesaModal && modalTable && (
        <div
          className="mesa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Aportes de ${MESA_DESIGN[selectedMesaModal].nombre}`}
          onClick={() => setSelectedMesaModal(null)}
        >
          <div
            className="mesa-modal-card"
            style={{ borderTopColor: MESA_DESIGN[selectedMesaModal].colorHex }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div className="modal-title-group">
                <span
                  dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(selectedMesaModal, 36) }}
                />
                <div>
                  <h2>
                    {MESA_DESIGN[selectedMesaModal].nombre} ·{" "}
                    {MESA_DESIGN[selectedMesaModal].shapeLabel}
                  </h2>
                  <p>
                    {modalTable.contributionsCount} capturas físicas registradas en esta clase
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedMesaModal(null)}
              >
                ✕ Cerrar
              </button>
            </div>

            {modalContribs.length === 0 ? (
              <div className="modal-empty">
                Esta mesa todavía no envía fichas físicas en la misión actual.
              </div>
            ) : (
              <div className="modal-contribs-grid">
                {modalContribs.slice(0, 6).map((c) => (
                  <div key={`${c.timestamp}-${c.markerId}`} className="modal-contrib-item">
                    <span className="modal-contrib-ico">{c.icono}</span>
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
