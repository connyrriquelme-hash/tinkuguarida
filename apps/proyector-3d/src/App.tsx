import { useEffect, useMemo, useRef, useState } from "react";
import {
  createInitialSessionState,
  getAreaById,
  getMisionById,
  makeEventId,
  MESAS_AULA,
  NIVELES_EDUCATIVOS,
  TinkuSyncClient,
  UDL_MODES_META,
  type SessionState,
  type TransportStatus,
  type UdlMode,
} from "@tinkuaula/shared-schemas";
import { TinkuStage3D } from "./components/TinkuStage3D";

const WORKER_URL =
  (import.meta.env.VITE_WORKER_URL as string | undefined) ??
  (import.meta.env.VITE_API_URL as string | undefined) ??
  "http://localhost:8787";
const WORKER_WS_URL = import.meta.env.VITE_WS_URL as string | undefined;

function getSalaFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get("sala") ?? "sala-tinku-1";
}

function isPreviewMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get("preview") === "1";
}

function speakEsCl(text: string, enabled: boolean, onSpeaking: (speaking: boolean) => void): void {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "es-CL";
    utter.rate = 0.94;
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

export function App() {
  const [salaId] = useState<string>(getSalaFromUrl);
  const [preview] = useState<boolean>(isPreviewMode);
  const [state, setState] = useState<SessionState>(() => createInitialSessionState(salaId));
  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [pendingQueue, setPendingQueue] = useState(0);
  const [audioUnlocked, setAudioUnlocked] = useState(() => !isPreviewMode());
  const [isSpeaking, setIsSpeaking] = useState(false);

  const clientRef = useRef<TinkuSyncClient | null>(null);
  const lastReadTickRef = useRef<number>(0);
  const lastMissionRef = useRef<string>(state.missionId);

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
      onStatus: (nextStatus, queueCount) => {
        setStatus(nextStatus);
        setPendingQueue(queueCount);
      },
    });
    clientRef.current = client;
    return () => client.close();
  }, [salaId]);

  // Síntesis de voz automática (es-CL) al solicitar lectura o cambiar misión (silenciada en ?preview=1)
  useEffect(() => {
    if (preview) return;
    const readText =
      state.udlMode === "lectura_facil"
        ? mission.consignaLecturaFacil.join(" ")
        : mission.consignaEstandar;

    if (state.readPromptTick > lastReadTickRef.current) {
      lastReadTickRef.current = state.readPromptTick;
      speakEsCl(readText, audioUnlocked && state.ttsEnabled, setIsSpeaking);
    } else if (state.missionId !== lastMissionRef.current) {
      lastMissionRef.current = state.missionId;
      speakEsCl(
        `Nueva misión: ${mission.titulo}. ${readText}`,
        audioUnlocked && state.ttsEnabled,
        setIsSpeaking
      );
    }
  }, [preview, state.readPromptTick, state.missionId, state.udlMode, state.ttsEnabled, audioUnlocked, mission]);

  const switchUdlDirect = (mode: UdlMode) => {
    clientRef.current?.send({
      type: "UDL_MODE_CHANGED",
      eventId: makeEventId(),
      salaId,
      udlMode: mode,
      timestamp: Date.now(),
    });
  };

  const triggerReadAloud = () => {
    setAudioUnlocked(true);
    const readText =
      state.udlMode === "lectura_facil"
        ? mission.consignaLecturaFacil.join(" ")
        : mission.consignaEstandar;
    speakEsCl(readText, true, setIsSpeaking);
  };

  return (
    <div className={`proyector-root udl-${state.udlMode}`}>
      <TinkuStage3D state={state} />

      {/* Cabecera flotante curricular y estado de red */}
      <header className="proyector-header">
        <div className="brand-cluster">
          <span className="brand-pill">TinkuAula · Proyector 3D</span>
          <span className="level-pill">{nivelMeta.nombre}</span>
          <span className="area-pill" style={{ borderColor: area.colorHex }}>
            {area.icono} {area.nombre}
          </span>
          <span className="oa-pill">{mission.oaCodigo}</span>
        </div>

        <div className="status-cluster">
          <div className="udl-quick-bar" role="group" aria-label="Modos de accesibilidad UDL">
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
            {isSpeaking ? "🔊 Leyendo..." : "🗣️ Escuchar (es-CL)"}
          </button>

          <span className={`net-pill net-${status}`}>
            {status === "online-ws"
              ? `🟢 Edge Online (${state.connectedClients})`
              : `🟡 Local-First${pendingQueue > 0 ? ` · ${pendingQueue} en cola` : ""}`}
          </span>
        </div>
      </header>

      {/* Consigna Pedagógica adaptada al modo UDL activo */}
      <section className="prompt-card" aria-live="polite">
        <div className="prompt-top">
          <h1>{mission.titulo}</h1>
          <div className="progress-box">
            <span>Progreso Colectivo: {state.sceneProgress}%</span>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${state.sceneProgress}%` }} />
            </div>
          </div>
        </div>

        {state.udlMode === "lectura_facil" ? (
          <ol className="easy-read-list">
            {mission.consignaLecturaFacil.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : (
          <p className="prompt-text">{mission.consignaEstandar}</p>
        )}

        {state.udlMode === "pictogramas" && (
          <div className="pictogram-strip" aria-label="Secuencia de pictogramas de apoyo">
            {mission.pictogramas.map((pic) => (
              <div key={pic.etiqueta} className="pictogram-tile">
                <span className="pic-icon" aria-hidden="true">
                  {pic.icono}
                </span>
                <span className="pic-label">{pic.etiqueta}</span>
              </div>
            ))}
          </div>
        )}

        {state.showHint && (
          <div className="hint-banner">
            <strong>💡 Apoyo UDL:</strong> {mission.pistaUdl}
          </div>
        )}

        {state.paused && (
          <div className="pause-banner">
            ⏸️ PAUSA REFLEXIVA · Conversen en su mesa sin mirar pantallas
          </div>
        )}

        {state.lastVoiceFeedback && (
          <div className="voice-toast">{state.lastVoiceFeedback}</div>
        )}
      </section>

      {/* Panel inferior de las 6 mesas anónimas (Cero PII) */}
      <footer className="tables-dock" aria-label="Participación colectiva por mesas anónimas">
        {MESAS_AULA.map((mesaId, idx) => {
          const table = state.tables[mesaId];
          const hasActivity = table.contributionsCount > 0;
          return (
            <div key={mesaId} className={`table-card ${hasActivity ? "has-activity" : ""}`}>
              <div className="table-card-head">
                <span className="table-name">Mesa {idx + 1}</span>
                <span className="table-count">{table.contributionsCount} aportes</span>
              </div>
              <div className="table-last">
                {table.lastLabel ? (
                  <>
                    <span className="table-icon">{table.lastIcon}</span>
                    <span className="table-label">{table.lastLabel}</span>
                  </>
                ) : (
                  <span className="table-waiting">Esperando ficha física...</span>
                )}
              </div>
            </div>
          );
        })}
      </footer>
    </div>
  );
}
