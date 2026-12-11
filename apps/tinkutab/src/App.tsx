import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CLASS_PHASES_META,
  CLASS_PHASES_ORDER,
  createInitialSessionState,
  getAreasForNivel,
  getMisionById,
  getMisionesFor,
  makeEventId,
  MESAS_AULA,
  MESA_DESIGN,
  NIVELES_EDUCATIVOS,
  parseVoiceCommandLocally,
  playTinkuSound,
  renderArucoSvg,
  renderMesaShapeSvg,
  TinkuSyncClient,
  UDL_MODES_META,
  VoiceCommandIntentSchema,
  type AreaCurricularId,
  type ClassPhase,
  type MesaId,
  type NivelEducativo,
  type SceneActionKind,
  type SessionState,
  type TransportStatus,
  type UdlMode,
  type VoiceCommandIntent,
} from "@tinkuaula/shared-schemas";
import { scanArucoInRoi } from "./vision/arucoScanner";

const WORKER_URL =
  (import.meta.env.VITE_WORKER_URL as string | undefined) ??
  (import.meta.env.VITE_API_URL as string | undefined) ??
  "http://localhost:8787";
const WORKER_WS_URL = import.meta.env.VITE_WS_URL as string | undefined;

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((event: { results: ArrayLike<{ isFinal?: boolean; 0?: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: new () => BrowserSpeechRecognition;
  webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
}

interface PendingCapture {
  markerId: number;
  rotationDeg: 0 | 90 | 180 | 270;
  confidence: number;
  source: "camera" | "simulator";
  mesaId: MesaId;
}

function hapticPulse(pattern: number | number[] = 18): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore unsupported platforms
    }
  }
}

export function App() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const [isPreview] = useState<boolean>(() => initialParams.get("preview") === "1");
  const [salaId, setSalaId] = useState<string>(() => initialParams.get("sala") ?? "AULA-2B");

  const [state, setState] = useState<SessionState>(() => {
    const nivelParam = initialParams.get("nivel") as NivelEducativo | null;
    const asigParam = initialParams.get("asignatura") as AreaCurricularId | null;
    if (nivelParam && NIVELES_EDUCATIVOS.some((n) => n.id === nivelParam)) {
      const misiones = getMisionesFor(nivelParam, asigParam ?? undefined);
      const chosen = misiones[0] ?? getMisionesFor(nivelParam)[0];
      if (chosen) return createInitialSessionState(salaId, chosen.id, nivelParam);
    }
    return createInitialSessionState(salaId);
  });

  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [pendingQueue, setPendingQueue] = useState(0);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => initialParams.get("preview") === "1");
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [activeTab, setActiveTab] = useState<"batuta" | "escaner" | "clase">("batuta");
  const [selectedMesa, setSelectedMesa] = useState<MesaId>("mesa_1");
  const [cameraActive, setCameraActive] = useState(false);
  const [markerLocked, setMarkerLocked] = useState(false);
  const [pendingCapture, setPendingCapture] = useState<PendingCapture | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [micVolume, setMicVolume] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState<string | null>(null);
  const [manualVoiceText, setManualVoiceText] = useState("");
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  const clientRef = useRef<TinkuSyncClient | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);

  const areasForNivel = useMemo(() => getAreasForNivel(state.nivel), [state.nivel]);
  const misionesForArea = useMemo(
    () => getMisionesFor(state.nivel, state.areaId),
    [state.nivel, state.areaId]
  );
  const currentMission = useMemo(() => getMisionById(state.missionId), [state.missionId]);

  const totalCaptures = useMemo(
    () => MESAS_AULA.reduce((sum, m) => sum + state.tables[m].contributionsCount, 0),
    [state.tables]
  );

  useEffect(() => {
    const client = new TinkuSyncClient({
      salaId,
      role: "tinkutab",
      workerBaseUrl: WORKER_URL,
      workerWsUrl: WORKER_WS_URL,
      onState: (next) => setState(next),
      onStatus: (nextStatus, queueLen) => {
        setStatus(nextStatus);
        setPendingQueue(queueLen);
      },
    });
    clientRef.current = client;
    return () => client.close();
  }, [salaId]);

  const acquireWakeLock = useCallback(async () => {
    if (isPreview) return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
      };
      if (!nav.wakeLock) return;
      wakeLockRef.current = await nav.wakeLock.request("screen");
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }, [isPreview]);

  useEffect(() => {
    void acquireWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquireWakeLock();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void wakeLockRef.current?.release().catch(() => {});
    };
  }, [acquireWakeLock]);

  const emitUdlMode = useCallback(
    (udlMode: UdlMode, ttsEnabled?: boolean) => {
      hapticPulse(18);
      clientRef.current?.send({
        type: "UDL_MODE_CHANGED",
        eventId: makeEventId(),
        salaId,
        udlMode,
        ...(ttsEnabled !== undefined ? { ttsEnabled } : {}),
        timestamp: Date.now(),
      });
    },
    [salaId]
  );

  const emitMissionChange = useCallback(
    (nivel: NivelEducativo, areaId: AreaCurricularId, missionId: string) => {
      hapticPulse(20);
      playTinkuSound("phase_change", soundMuted || isPreview);
      clientRef.current?.send({
        type: "MISSION_SELECTED",
        eventId: makeEventId(),
        salaId,
        nivel,
        areaId,
        missionId,
        timestamp: Date.now(),
      });
    },
    [salaId, soundMuted, isPreview]
  );

  const emitSceneAction = useCallback(
    (action: SceneActionKind, note?: string) => {
      hapticPulse(22);
      if (action === "attention_bell") {
        playTinkuSound("attention_bell", soundMuted || isPreview);
      } else if (action === "turn_change") {
        playTinkuSound("turn_change", soundMuted || isPreview);
      } else if (action.startsWith("set_phase_")) {
        playTinkuSound("phase_change", soundMuted || isPreview);
      }
      clientRef.current?.send({
        type: "SCENE_ACTION",
        eventId: makeEventId(),
        salaId,
        action,
        ...(note ? { note } : {}),
        timestamp: Date.now(),
      });
    },
    [salaId, soundMuted, isPreview]
  );

  const emitMarkerConfirmed = useCallback(
    (
      markerId: number,
      source: "camera" | "simulator" | "voice",
      mesaId: MesaId,
      rotationDeg: 0 | 90 | 180 | 270 = 0,
      confidence = 1
    ) => {
      hapticPulse([20, 40, 25]);
      playTinkuSound("aruco_scan", soundMuted || isPreview);
      clientRef.current?.send({
        type: "MARKER_DETECTED",
        eventId: makeEventId(),
        salaId,
        mesaId,
        markerId,
        rotationDeg,
        confidence,
        source,
        timestamp: Date.now(),
      });
      const ficha =
        currentMission.fichas.find((f) => f.markerId === markerId) ??
        currentMission.fichas[markerId % currentMission.fichas.length]!;
      setVoiceFeedback(`Enviado: ${MESA_DESIGN[mesaId].nombre} → ${ficha.icono} ${ficha.etiqueta}`);
      setPendingCapture(null);
      setMarkerLocked(false);
    },
    [salaId, currentMission, soundMuted, isPreview]
  );

  const handleSelectNivel = (nivel: NivelEducativo) => {
    const areas = getAreasForNivel(nivel);
    const firstArea = areas[0]!;
    const missions = getMisionesFor(nivel, firstArea.id);
    const firstMission = missions[0] ?? getMisionesFor(nivel)[0]!;
    emitMissionChange(nivel, firstArea.id, firstMission.id);
  };

  const handleSelectArea = (areaId: AreaCurricularId) => {
    const missions = getMisionesFor(state.nivel, areaId);
    if (missions[0]) emitMissionChange(state.nivel, areaId, missions[0].id);
  };

  const handleSelectPhase = (phase: ClassPhase) => {
    const action: SceneActionKind =
      phase === "inicio"
        ? "set_phase_inicio"
        : phase === "exploracion"
          ? "set_phase_exploracion"
          : "set_phase_cierre";
    emitSceneAction(action);
  };

  // Cámara ArUco con esquinas dinámicas (Ámbar -> Verde Bosque al bloquear) + confirmación rápida de Mesa
  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setMarkerLocked(false);
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (isPreview) {
      setCameraError("Vista previa (?preview=1): abre TinkuTab en pantalla completa para escanear.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Sin cámara disponible. Toca una ficha física abajo para enviarla.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      scanTimerRef.current = window.setInterval(() => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || video.readyState < 2) return;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 240;
        const roiSize = Math.min(vw, vh) * 0.72;
        canvas.width = 180;
        canvas.height = 180;
        ctx.drawImage(video, (vw - roiSize) / 2, (vh - roiSize) / 2, roiSize, roiSize, 0, 0, 180, 180);
        const detected = scanArucoInRoi(ctx.getImageData(0, 0, 180, 180));

        if (detected) {
          setMarkerLocked(true);
          hapticPulse(30);
          setPendingCapture((curr) =>
            curr && curr.markerId === detected.id
              ? curr
              : {
                  markerId: detected.id,
                  rotationDeg: detected.rotationDeg,
                  confidence: detected.confidence,
                  source: "camera",
                  mesaId: selectedMesa,
                }
          );
        } else {
          setMarkerLocked(false);
        }
      }, 260);
    } catch (error) {
      setCameraError(`No se pudo abrir la cámara trasera: ${String(error)}`);
      stopCamera();
    }
  };

  useEffect(() => () => stopCamera(), [stopCamera]);

  // Monitor de volumen de micrófono con Web Audio AnalyserNode para el anillo reactivo
  const stopMicMeter = useCallback(() => {
    if (micRafRef.current !== null) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      void micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setMicVolume(0);
  }, []);

  const startMicMeter = useCallback(async () => {
    if (isPreview || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      micStreamRef.current = stream;
      const Ctor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      micCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
          const v = ((buffer[i] ?? 128) - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buffer.length);
        setMicVolume(Math.min(1, rms * 4.5));
        micRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Fallback visual suave si el navegador bloquea el stream dual
      setMicVolume(0.35);
    }
  }, [isPreview]);

  useEffect(() => () => stopMicMeter(), [stopMicMeter]);

  const executeVoiceTranscript = useCallback(
    async (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      setVoiceFeedback(`Interpretando: "${clean}"...`);

      let intent: VoiceCommandIntent = parseVoiceCommandLocally(clean, state.missionId);
      if (status === "online-ws" && intent.intent === "unknown") {
        try {
          const res = await fetch(`${WORKER_URL}/api/ai/command`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              salaId,
              transcript: clean,
              currentMissionId: state.missionId,
              currentUdlMode: state.udlMode,
            }),
          });
          if (res.ok) {
            const parsed = VoiceCommandIntentSchema.safeParse(await res.json());
            if (parsed.success) intent = parsed.data;
          }
        } catch {
          // keep local deterministic fallback
        }
      }

      if (intent.intent === "switch_udl" && intent.udlMode) {
        emitUdlMode(intent.udlMode);
      } else if (intent.intent === "scene_action" && intent.sceneAction) {
        emitSceneAction(intent.sceneAction);
      } else if (intent.intent === "marker_trigger" && intent.markerId !== undefined) {
        emitMarkerConfirmed(intent.markerId, "voice", intent.mesaId ?? selectedMesa);
      } else if (intent.intent === "toggle_tts" && intent.ttsEnabled !== undefined) {
        emitUdlMode(state.udlMode, intent.ttsEnabled);
      }

      clientRef.current?.send({
        type: "VOICE_COMMAND",
        eventId: makeEventId(),
        salaId,
        transcript: clean,
        resolvedAction: intent.spokenConfirmation,
        timestamp: Date.now(),
      });
      setVoiceFeedback(intent.spokenConfirmation);
    },
    [salaId, state.missionId, state.udlMode, status, selectedMesa, emitUdlMode, emitSceneAction, emitMarkerConfirmed]
  );

  const stopPushToTalk = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // already stopped
      }
    }
    stopMicMeter();
    setIsListening(false);
  }, [stopMicMeter]);

  const startPushToTalk = useCallback(() => {
    if (isPreview) {
      setVoiceFeedback("Vista previa (?preview=1): abre TinkuTab para usar la voz docente.");
      return;
    }
    if (isListening) {
      stopPushToTalk();
      return;
    }

    hapticPulse(25);
    const win = window as SpeechWindow;
    const SpeechCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setVoiceFeedback("Dictado de voz no disponible aquí. Usa el campo de comando rápido.");
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = "es-CL";
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (evt) => {
      const latest = evt.results[evt.results.length - 1];
      const text = latest?.[0]?.transcript ?? "";
      if (text) setLiveTranscript(text);
      if (latest?.isFinal && text) {
        void executeVoiceTranscript(text);
      }
    };
    rec.onerror = (evt) => {
      setVoiceFeedback(`Micrófono: ${evt.error}`);
      stopPushToTalk();
    };
    rec.onend = () => {
      stopMicMeter();
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setIsListening(true);
    setLiveTranscript("Escuchando en español de Chile...");
    void startMicMeter();
    rec.start();
  }, [isPreview, isListening, stopPushToTalk, executeVoiceTranscript, startMicMeter, stopMicMeter]);

  const pendingFicha = pendingCapture
    ? currentMission.fichas.find((f) => f.markerId === pendingCapture.markerId) ??
      currentMission.fichas[pendingCapture.markerId % currentMission.fichas.length]!
    : null;

  return (
    <div className="tab-shell" data-udl={state.udlMode}>
      {/* Cabecera limpia y ergonómica */}
      <header className="tab-topbar">
        <div className="tab-brand">
          <strong>TinkuTab</strong>
          <input
            className="sala-badge-input"
            value={salaId}
            onChange={(e) => setSalaId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") || "AULA-2B")}
            aria-label="Código de sala"
          />
        </div>

        <div className="tab-status-pills">
          <button
            type="button"
            className="icon-pill"
            onClick={() => setSoundMuted((m) => !m)}
            title="Silenciar sonidos"
          >
            {soundMuted ? "🔇" : "🔔"}
          </button>
          <span className={`net-pill net-${status}`}>
            {status === "online-ws" ? "🟢 Edge" : `🟡 Local${pendingQueue > 0 ? ` (${pendingQueue})` : ""}`}
          </span>
          {wakeLockActive && <span className="wake-pill">☀️</span>}
        </div>
      </header>

      {/* Navegación móvil de pestañas grandes para vista en teléfono */}
      <nav className="mobile-section-tabs" aria-label="Secciones de batuta docente">
        <button
          type="button"
          className={activeTab === "batuta" ? "sec-tab active" : "sec-tab"}
          onClick={() => {
            hapticPulse(12);
            setActiveTab("batuta");
          }}
        >
          🎛️ Batuta y DUA
        </button>
        <button
          type="button"
          className={activeTab === "escaner" ? "sec-tab active" : "sec-tab"}
          onClick={() => {
            hapticPulse(12);
            setActiveTab("escaner");
          }}
        >
          📷 Escáner ({totalCaptures})
        </button>
        <button
          type="button"
          className={activeTab === "clase" ? "sec-tab active" : "sec-tab"}
          onClick={() => {
            hapticPulse(12);
            setActiveTab("clase");
          }}
        >
          📚 Clase MINEDUC
        </button>
      </nav>

      {/* Cuerpo principal (3 columnas en TAB5 1280x720 / pestañas en móvil con 1 mano) */}
      <main className="tab-workspace">
        {/* PANEL 1: Batuta de Aula + DUA + Momentos */}
        <section className={`tab-panel ${activeTab === "batuta" ? "mobile-show" : ""}`}>
          <h2>Señales Amables de Aula</h2>
          <div className="classroom-signals-grid">
            <button
              type="button"
              className="signal-big-btn bell"
              onClick={() => emitSceneAction("attention_bell")}
            >
              <span className="sig-ico">🔔</span>
              <span>
                <strong>Campana de Atención</strong>
                <small>Señal amable en pizarra</small>
              </span>
            </button>
            <button
              type="button"
              className="signal-big-btn turn"
              onClick={() => emitSceneAction("turn_change")}
            >
              <span className="sig-ico">🔄</span>
              <span>
                <strong>Cambio de Turno</strong>
                <small>Rota protagonismo en mesa</small>
              </span>
            </button>
          </div>

          <h3>Momento de la Clase</h3>
          <div className="phase-cards-grid">
            {CLASS_PHASES_ORDER.map((phase) => (
              <button
                key={phase}
                type="button"
                className={state.classPhase === phase ? "touch-card active" : "touch-card"}
                onClick={() => handleSelectPhase(phase)}
              >
                <strong>{CLASS_PHASES_META[phase].label}</strong>
              </button>
            ))}
          </div>

          <h3>Accesibilidad DUA en Vivo</h3>
          <div className="udl-cards-grid">
            {(Object.keys(UDL_MODES_META) as UdlMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={state.udlMode === mode ? "touch-card udl-active" : "touch-card"}
                onClick={() => emitUdlMode(mode)}
              >
                <span className="touch-ico">{UDL_MODES_META[mode].icono}</span>
                <strong>{UDL_MODES_META[mode].nombre}</strong>
              </button>
            ))}
          </div>

          <div className="quick-scene-row">
            <button type="button" className="mini-act-btn" onClick={() => emitSceneAction("toggle_pause")}>
              {state.paused ? "▶️ Reanudar" : "⏸️ Pausa"}
            </button>
            <button type="button" className="mini-act-btn" onClick={() => emitSceneAction("trigger_hint")}>
              💡 Pista DUA
            </button>
            <button type="button" className="mini-act-btn" onClick={() => emitSceneAction("celebrate")}>
              🎉 Celebrar
            </button>
            <button type="button" className="mini-act-btn danger" onClick={() => emitSceneAction("reset_scene")}>
              🔄 Reiniciar
            </button>
          </div>
        </section>

        {/* PANEL 2: Visor ArUco 4x4 con esquinas dinámicas Ámbar -> Verde Bosque + Confirmación de Mesa */}
        <section className={`tab-panel ${activeTab === "escaner" ? "mobile-show" : ""}`}>
          <div className="panel-title-row">
            <h2>Escáner ArUco 4×4</h2>
            <span className={markerLocked ? "lock-pill locked" : "lock-pill"}>
              {markerLocked ? "✅ Marcador bloqueado" : "🟡 Buscando 4 esquinas..."}
            </span>
          </div>

          {/* Selector de Mesa 1 a 6 con Okabe-Ito + Forma Geométrica SVG */}
          <div className="mesa-grid-6" role="group" aria-label="Elegir mesa anónima">
            {MESAS_AULA.map((mesaId) => {
              const design = MESA_DESIGN[mesaId];
              const active = selectedMesa === mesaId;
              return (
                <button
                  key={mesaId}
                  type="button"
                  className={active ? "mesa-chip active" : "mesa-chip"}
                  style={{
                    borderColor: active ? design.colorHex : undefined,
                    backgroundColor: active ? design.softBgHex : undefined,
                  }}
                  onClick={() => {
                    hapticPulse(14);
                    setSelectedMesa(mesaId);
                  }}
                >
                  <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 20) }} />
                  <span>{design.nombre}</span>
                  <small>{state.tables[mesaId].contributionsCount}</small>
                </button>
              );
            })}
          </div>

          <div className={`camera-box ${markerLocked ? "is-locked" : ""}`}>
            <video ref={videoRef} playsInline muted className="cam-video" />
            <canvas ref={canvasRef} className="hidden-canvas" />
            {/* 4 esquinas dinámicas Ámbar -> Verde Bosque */}
            <div className="corner tl" />
            <div className="corner tr" />
            <div className="corner bl" />
            <div className="corner br" />

            {!cameraActive && (
              <div className="camera-idle">
                <button type="button" className="cam-start-btn" onClick={() => void startCamera()}>
                  📷 Activar Escáner de Bitácora
                </button>
                <p>Sin biometría ni rostros · Solo marcadores ArUco 4×4</p>
              </div>
            )}
          </div>

          {cameraActive && (
            <button type="button" className="mini-act-btn danger" onClick={stopCamera}>
              ⏹️ Detener Cámara
            </button>
          )}
          {cameraError && <p className="err-msg">{cameraError}</p>}

          {/* Vista previa rápida para confirmar Mesa 1–6 antes de enviar */}
          {pendingCapture && pendingFicha && (
            <div className="confirm-capture-card">
              <div className="confirm-head">
                <span className="confirm-ico">{pendingFicha.icono}</span>
                <div>
                  <strong>{pendingFicha.etiqueta}</strong>
                  <small>ArUco #{pendingCapture.markerId} · Elige o confirma la mesa</small>
                </div>
              </div>
              <div className="confirm-mesas">
                {MESAS_AULA.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={pendingCapture.mesaId === m ? "c-mesa active" : "c-mesa"}
                    style={{ borderColor: MESA_DESIGN[m].colorHex }}
                    onClick={() => setPendingCapture({ ...pendingCapture, mesaId: m })}
                  >
                    <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(m, 16) }} />M{MESA_DESIGN[m].numero}
                  </button>
                ))}
              </div>
              <div className="confirm-btns">
                <button
                  type="button"
                  className="confirm-send-btn"
                  onClick={() =>
                    emitMarkerConfirmed(
                      pendingCapture.markerId,
                      pendingCapture.source,
                      pendingCapture.mesaId,
                      pendingCapture.rotationDeg,
                      pendingCapture.confidence
                    )
                  }
                >
                  ✅ Enviar a {MESA_DESIGN[pendingCapture.mesaId].nombre}
                </button>
                <button
                  type="button"
                  className="confirm-cancel-btn"
                  onClick={() => setPendingCapture(null)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Simulador táctil rápido de fichas manipulativas */}
          <div className="tokens-quick-grid">
            {currentMission.fichas.map((ficha) => (
              <button
                key={ficha.markerId}
                type="button"
                className="token-touch-btn"
                onClick={() => {
                  hapticPulse(15);
                  setPendingCapture({
                    markerId: ficha.markerId,
                    rotationDeg: 0,
                    confidence: 1,
                    source: "simulator",
                    mesaId: selectedMesa,
                  });
                }}
              >
                <span
                  className="token-aruco-mini"
                  dangerouslySetInnerHTML={{ __html: renderArucoSvg(ficha.markerId, 34) }}
                />
                <span className="token-lbl">
                  {ficha.icono} {ficha.etiqueta}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* PANEL 3: Currículum MINEDUC NT1–4°B + Comando Rápido de Texto */}
        <section className={`tab-panel ${activeTab === "clase" ? "mobile-show" : ""}`}>
          <h2>Currículum MINEDUC (NT1–4.°B)</h2>

          <div className="nivel-touch-grid">
            {NIVELES_EDUCATIVOS.map((n) => (
              <button
                key={n.id}
                type="button"
                className={state.nivel === n.id ? "touch-card active" : "touch-card"}
                onClick={() => handleSelectNivel(n.id)}
              >
                <strong>{n.etiquetaCorta}</strong>
                <small>{n.edadAproximada}</small>
              </button>
            ))}
          </div>

          <label className="select-block">
            <span>{state.nivel === "NT1" || state.nivel === "NT2" ? "Núcleo BCEP" : "Asignatura"}</span>
            <select
              value={state.areaId}
              onChange={(e) => handleSelectArea(e.target.value as AreaCurricularId)}
            >
              {areasForNivel.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icono} {a.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="select-block">
            <span>Misión ({currentMission.oaCodigo})</span>
            <select
              value={state.missionId}
              onChange={(e) => emitMissionChange(state.nivel, state.areaId, e.target.value)}
            >
              {misionesForArea.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.titulo}
                </option>
              ))}
            </select>
          </label>

          <p className="oa-box">{currentMission.oaDescripcion}</p>

          <form
            className="text-cmd-form"
            onSubmit={(e) => {
              e.preventDefault();
              void executeVoiceTranscript(manualVoiceText);
              setManualVoiceText("");
            }}
          >
            <input
              type="text"
              value={manualVoiceText}
              onChange={(e) => setManualVoiceText(e.target.value)}
              placeholder='Comando escrito: "pictogramas", "pista"...'
            />
            <button type="submit">Enviar</button>
          </form>
        </section>
      </main>

      {/* Burbuja de transcripción / retroalimentación en vivo */}
      {(liveTranscript || voiceFeedback) && (
        <div className="transcript-bubble" role="status" aria-live="polite">
          {isListening ? `🎙️ ${liveTranscript}` : `✨ ${voiceFeedback}`}
        </div>
      )}

      {/* DOCK INFERIOR FIJO THUMB-ZONE: Escanear (58px) | Voz Gigante (76px + anillo volumen) | TTS (58px) */}
      <footer className="thumb-dock" aria-label="Controles principales para una mano">
        <button
          type="button"
          className="dock-side-btn"
          onClick={() => {
            hapticPulse(16);
            setActiveTab("escaner");
            if (!cameraActive && !isPreview) void startCamera();
          }}
          aria-label="Escanear Bitácora"
        >
          <span className="dock-side-ico">📷</span>
          <span className="dock-side-lbl">Escanear</span>
          <span className="dock-count-badge">{totalCaptures}</span>
        </button>

        <div className="ptt-ring-wrapper">
          <div
            className={`ptt-volume-ring ${isListening ? "active" : ""}`}
            style={{
              transform: `scale(${1 + micVolume * 0.55})`,
              opacity: isListening ? 0.35 + micVolume * 0.65 : 0,
            }}
            aria-hidden="true"
          />
          <button
            type="button"
            className={`dock-ptt-giant ${isListening ? "listening" : ""}`}
            onPointerDown={startPushToTalk}
            onPointerUp={() => {
              if (isListening) stopPushToTalk();
            }}
            aria-label="Mantén para hablar (Voz)"
          >
            <span className="ptt-mic-ico">{isListening ? "🔴" : "🎙️"}</span>
            <span className="ptt-mic-lbl">{isListening ? "Habla..." : "Voz"}</span>
          </button>
        </div>

        <button
          type="button"
          className="dock-side-btn tts"
          onClick={() => emitSceneAction("read_prompt")}
          aria-label="Leer en Voz Alta (TTS)"
        >
          <span className="dock-side-ico">🔊</span>
          <span className="dock-side-lbl">Leer TTS</span>
        </button>
      </footer>
    </div>
  );
}
