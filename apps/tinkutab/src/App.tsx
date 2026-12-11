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
  renderMesaShapeSvg,
  TinkuSyncClient,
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

type PocketTab = "mando" | "escaner" | "clase";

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

function hapticPulse(pattern: number | number[] = 20): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore unsupported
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

  const [activeTab, setActiveTab] = useState<PocketTab>("mando");
  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [soundMuted, setSoundMuted] = useState<boolean>(() => initialParams.get("preview") === "1");
  const [selectedMesa, setSelectedMesa] = useState<MesaId>("mesa_1");

  const [cameraActive, setCameraActive] = useState(false);
  const [lockedMarker, setLockedMarker] = useState<{
    id: number;
    rotationDeg: 0 | 90 | 180 | 270;
    confidence: number;
  } | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [micVolume, setMicVolume] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string>("Listo para orquestar tu clase");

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

  // Mesa actual en turno derivada de state.turnTick
  const currentTurnMesa: MesaId = MESAS_AULA[state.turnTick % MESAS_AULA.length]!;
  const currentTurnDesign = MESA_DESIGN[currentTurnMesa];

  useEffect(() => {
    const client = new TinkuSyncClient({
      salaId,
      role: "tinkutab",
      workerBaseUrl: WORKER_URL,
      workerWsUrl: WORKER_WS_URL,
      onState: (next) => setState(next),
      onStatus: (nextStatus) => setStatus(nextStatus),
    });
    clientRef.current = client;
    return () => client.close();
  }, [salaId]);

  // Screen Wake Lock
  useEffect(() => {
    if (isPreview) return;
    const acquire = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) wakeLockRef.current = await nav.wakeLock.request("screen");
      } catch {
        // ignore
      }
    };
    void acquire();
    const onVis = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      void wakeLockRef.current?.release().catch(() => {});
    };
  }, [isPreview]);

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
      setFeedbackToast(`DUA activo: ${udlMode.replace("_", " ")}`);
    },
    [salaId]
  );

  const toggleUdlSwitch = (target: Exclude<UdlMode, "estandar">) => {
    emitUdlMode(state.udlMode === target ? "estandar" : target);
  };

  const emitSceneAction = useCallback(
    (action: SceneActionKind, feedbackMsg?: string) => {
      hapticPulse(22);
      if (action === "attention_bell") playTinkuSound("attention_bell", soundMuted || isPreview);
      else if (action === "turn_change") playTinkuSound("turn_change", soundMuted || isPreview);
      else if (action.startsWith("set_phase_")) playTinkuSound("phase_change", soundMuted || isPreview);

      clientRef.current?.send({
        type: "SCENE_ACTION",
        eventId: makeEventId(),
        salaId,
        action,
        timestamp: Date.now(),
      });
      if (feedbackMsg) setFeedbackToast(feedbackMsg);
    },
    [salaId, soundMuted, isPreview]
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
      setFeedbackToast(`Clase: ${nivel} · ${getMisionById(missionId).titulo}`);
    },
    [salaId, soundMuted, isPreview]
  );

  const emitMarkerCapture = useCallback(
    (
      markerId: number,
      source: "camera" | "simulator" | "voice",
      mesaId: MesaId,
      rotationDeg: 0 | 90 | 180 | 270 = 0,
      confidence = 1
    ) => {
      hapticPulse([25, 35, 30]);
      playTinkuSound("aruco_scan", soundMuted || isPreview);
      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 320);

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
      setFeedbackToast(`${MESA_DESIGN[mesaId].nombre} envió ${ficha.icono} ${ficha.etiqueta}`);
    },
    [salaId, currentMission, soundMuted, isPreview]
  );

  // Cámara ArUco con esquinas dinámicas (ámbar -> verde bosque)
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
    setLockedMarker(null);
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (isPreview) {
      setCameraError("Vista previa (?preview=1): abre TinkuTab para activar la cámara.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Sin cámara trasera disponible. Usa el obturador para enviar la ficha activa.");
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
          setLockedMarker({
            id: detected.id,
            rotationDeg: detected.rotationDeg,
            confidence: detected.confidence,
          });
        } else {
          setLockedMarker(null);
        }
      }, 240);
    } catch (error) {
      setCameraError(`Cámara no disponible: ${String(error)}`);
      stopCamera();
    }
  };

  useEffect(() => () => stopCamera(), [stopCamera]);

  // Obturador grande con destello y vibración háptica
  const handleShutterCapture = () => {
    if (lockedMarker) {
      emitMarkerCapture(
        lockedMarker.id,
        "camera",
        selectedMesa,
        lockedMarker.rotationDeg,
        lockedMarker.confidence
      );
      return;
    }
    // Si no hay marcador bloqueado aún, envía una ficha rotativa de la misión actual para respaldo fluido en sala
    const fallbackIdx = state.tables[selectedMesa].contributionsCount % currentMission.fichas.length;
    const token = currentMission.fichas[fallbackIdx]!;
    emitMarkerCapture(token.markerId, "simulator", selectedMesa, 0, 1);
  };

  // Web Audio AnalyserNode para anillo SVG reactivo al volumen del micrófono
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
        setMicVolume(Math.min(1, Math.sqrt(sum / buffer.length) * 4.8));
        micRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMicVolume(0.35);
    }
  }, [isPreview]);

  useEffect(() => () => stopMicMeter(), [stopMicMeter]);

  const executeVoiceTranscript = useCallback(
    async (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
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
          // keep local fallback
        }
      }

      if (intent.intent === "switch_udl" && intent.udlMode) emitUdlMode(intent.udlMode);
      else if (intent.intent === "scene_action" && intent.sceneAction) emitSceneAction(intent.sceneAction);
      else if (intent.intent === "marker_trigger" && intent.markerId !== undefined) {
        emitMarkerCapture(intent.markerId, "voice", intent.mesaId ?? selectedMesa);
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
      setFeedbackToast(intent.spokenConfirmation);
    },
    [salaId, state.missionId, state.udlMode, status, selectedMesa, emitUdlMode, emitSceneAction, emitMarkerCapture]
  );

  const stopPushToTalk = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    stopMicMeter();
    setIsListening(false);
  }, [stopMicMeter]);

  const startPushToTalk = useCallback(() => {
    if (isPreview) {
      setFeedbackToast("Vista previa (?preview=1): abre TinkuTab para usar la voz docente.");
      return;
    }
    if (isListening) {
      stopPushToTalk();
      return;
    }
    hapticPulse(28);
    const win = window as SpeechWindow;
    const SpeechCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setFeedbackToast("Usa los chips rápidos o abre en Chrome/Edge para dictado es-CL.");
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
      if (latest?.isFinal && text) void executeVoiceTranscript(text);
    };
    rec.onerror = () => stopPushToTalk();
    rec.onend = () => {
      stopMicMeter();
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setIsListening(true);
    setLiveTranscript("Escuchando comando docente (es-CL)...");
    void startMicMeter();
    rec.start();
  }, [isPreview, isListening, stopPushToTalk, executeVoiceTranscript, startMicMeter, stopMicMeter]);

  const ringCircumference = 2 * Math.PI * 52;
  const ringDashOffset = ringCircumference * (1 - (isListening ? Math.max(0.18, micVolume) : 0));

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
    emitSceneAction(action, `Momento: ${CLASS_PHASES_META[phase].label}`);
  };

  return (
    <div className="pocket-shell" data-udl={state.udlMode}>
      {/* Cabecera compacta de bolsillo */}
      <header className="pocket-header">
        <div className="pocket-brand">
          <strong>TinkuTab</strong>
          <input
            className="pocket-sala-input"
            value={salaId}
            onChange={(e) => setSalaId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") || "AULA-2B")}
            aria-label="Código de sala"
          />
        </div>

        <div className="pocket-status">
          <span className="mission-pill-mini">{state.nivel}</span>
          <button
            type="button"
            className="mute-chip"
            onClick={() => setSoundMuted((m) => !m)}
            aria-label="Alternar sonido"
          >
            {soundMuted ? "🔇" : "🔔"}
          </button>
          <span className={`edge-dot edge-${status}`} title={status === "online-ws" ? "Online Edge" : "Local-First"} />
        </div>
      </header>

      {/* Área de trabajo sin scroll (100dvh) según pestaña activa */}
      <main className="pocket-stage">
        {/* PESTAÑA 1: MANDO EN VIVO */}
        {activeTab === "mando" && (
          <section className="tab-view view-mando" aria-label="Mando en Vivo">
            {/* Burbuja de transcripción / feedback en vivo */}
            <div className={`live-bubble ${isListening ? "listening" : ""}`} role="status" aria-live="polite">
              {isListening ? `🎙️ ${liveTranscript}` : `✨ ${feedbackToast}`}
            </div>

            {/* Botón Circular Gigante 84px con Anillo SVG Reactivo al Volumen */}
            <div className="ptt-hero-zone">
              <div className="ptt-svg-stage">
                <svg className="ptt-ring-svg" viewBox="0 0 120 120" width="124" height="124" aria-hidden="true">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#E5DEC9" strokeWidth="7" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#D95D39"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                    transform="rotate(-90 60 60)"
                    className="ptt-svg-progress"
                  />
                </svg>

                <button
                  type="button"
                  className={`ptt-giant-84 ${isListening ? "listening" : ""}`}
                  onPointerDown={startPushToTalk}
                  onPointerUp={() => {
                    if (isListening) stopPushToTalk();
                  }}
                  aria-label="Mantén para hablar"
                >
                  <span className="ptt-ico">{isListening ? "🔴" : "🎙️"}</span>
                  <span className="ptt-txt">{isListening ? "Habla" : "Hablar"}</span>
                </button>
              </div>
              <span className="ptt-hint">Mantén para hablar · Comando docente es-CL</span>
            </div>

            {/* Chips de órdenes rápidas */}
            <div className="quick-chips-row">
              <button
                type="button"
                className="order-chip"
                onClick={() => emitUdlMode("pictogramas")}
              >
                🖼️ Mostrar pictogramas
              </button>
              <button
                type="button"
                className="order-chip"
                onClick={() => handleSelectPhase("exploracion")}
              >
                🧭 Pasar a exploración
              </button>
              <button
                type="button"
                className="order-chip"
                onClick={() => emitSceneAction("read_prompt", "Leyendo consigna en pizarra (es-CL)")}
              >
                🗣️ Leer consigna
              </button>
            </div>

            {/* Dos pulsadores físicos amplios: Campana Amable y Siguiente Turno (mostrando mesa en turno) */}
            <div className="physical-pushers">
              <button
                type="button"
                className="pusher-btn bell"
                onClick={() => emitSceneAction("attention_bell", "🔔 Campana amable enviada al Proyector 3D")}
              >
                <span className="pusher-ico">🔔</span>
                <div>
                  <strong>Campana Amable</strong>
                  <small>Atención al frente</small>
                </div>
              </button>

              <button
                type="button"
                className="pusher-btn turn"
                style={{ borderColor: currentTurnDesign.colorHex }}
                onClick={() => emitSceneAction("turn_change", `🔄 Turno siguiente en curso`)}
              >
                <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(currentTurnMesa, 30) }} />
                <div>
                  <strong>Siguiente Turno</strong>
                  <small>En turno: {currentTurnDesign.nombre}</small>
                </div>
              </button>
            </div>
          </section>
        )}

        {/* PESTAÑA 2: ESCÁNER ARUCO */}
        {activeTab === "escaner" && (
          <section className="tab-view view-escaner" aria-label="Escáner ArUco">
            {/* Selector rápido de mesa M1–M6 con figura geométrica */}
            <div className="fast-mesa-bar" role="group" aria-label="Mesa destino">
              {MESAS_AULA.map((mesaId) => {
                const design = MESA_DESIGN[mesaId];
                const active = selectedMesa === mesaId;
                return (
                  <button
                    key={mesaId}
                    type="button"
                    className={active ? "m-pill active" : "m-pill"}
                    style={{
                      borderColor: active ? design.colorHex : undefined,
                      backgroundColor: active ? design.softBgHex : undefined,
                    }}
                    onClick={() => {
                      hapticPulse(14);
                      setSelectedMesa(mesaId);
                    }}
                  >
                    <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 18) }} />
                    <strong>M{design.numero}</strong>
                  </button>
                );
              })}
            </div>

            {/* Visor de cámara amplio con esquinas dinámicas Ámbar -> Verde Bosque + Destello */}
            <div className={`scanner-stage ${lockedMarker ? "locked" : ""}`}>
              <video ref={videoRef} playsInline muted className="scanner-video" />
              <canvas ref={canvasRef} className="hidden-canvas" />
              {shutterFlash && <div className="shutter-flash-veil" aria-hidden="true" />}

              <div className="sc-corner tl" />
              <div className="sc-corner tr" />
              <div className="sc-corner bl" />
              <div className="sc-corner br" />

              <div className={`sc-status-pill ${lockedMarker ? "ok" : ""}`}>
                {lockedMarker
                  ? `✅ Bloqueado ArUco #${lockedMarker.id} · Listo para capturar`
                  : cameraActive
                    ? "🟡 Buscando marcadores ArUco 4×4..."
                    : `Mesa lista: ${MESA_DESIGN[selectedMesa].nombre}`}
              </div>

              {!cameraActive && (
                <div className="scanner-idle">
                  <button type="button" className="activate-cam-btn" onClick={() => void startCamera()}>
                    📷 Activar Cámara Trasera
                  </button>
                  {cameraError && <small className="cam-err">{cameraError}</small>}
                </div>
              )}
            </div>

            {/* Opciones ArUco esperadas de la experiencia activa */}
            <div className="expected-aruco-row" aria-label="Tarjetas ArUco esperadas">
              {currentMission.fichas.slice(0, 4).map((ficha) => (
                <button
                  key={ficha.markerId}
                  type="button"
                  className="expected-chip"
                  onClick={() => emitMarkerCapture(ficha.markerId, "simulator", selectedMesa, 0, 1)}
                  title={`Enviar ArUco #${ficha.markerId} desde ${MESA_DESIGN[selectedMesa].nombre}`}
                >
                  <span>{ficha.icono}</span>
                  <strong>{ficha.etiqueta}</strong>
                  <small>#{ficha.markerId}</small>
                </button>
              ))}
            </div>

            {/* Obturador Grande con destello y vibración háptica */}
            <div className="shutter-bar">
              <div className="shutter-meta">
                <strong>{MESA_DESIGN[selectedMesa].nombre}</strong>
                <small>{totalCaptures} capturas en sala</small>
              </div>
              <button
                type="button"
                className={`shutter-btn ${lockedMarker ? "ready" : ""}`}
                onClick={handleShutterCapture}
                aria-label="Capturar y enviar ficha ArUco"
              >
                <span className="shutter-inner" />
              </button>
              <button
                type="button"
                className="cam-toggle-mini"
                onClick={cameraActive ? stopCamera : () => void startCamera()}
              >
                {cameraActive ? "⏹️ Parar" : "📷 Cam"}
              </button>
            </div>
          </section>
        )}

        {/* PESTAÑA 3: CLASE Y DUA */}
        {activeTab === "clase" && (
          <section className="tab-view view-clase" aria-label="Clase y DUA">
            {/* Interruptores táctiles grandes (64px) para DUA */}
            <div className="dua-switches-stack">
              {(
                [
                  { id: "pictogramas", icon: "🖼️", label: "Pictogramas", sub: "Tarjetas ilustradas NT1–1.°B" },
                  { id: "alto_contraste", icon: "◐", label: "Alto Contraste", sub: "Fondo crema y tinta negra 3px" },
                  { id: "lectura_facil", icon: "📖", label: "Lectura Fácil", sub: "Pasos cortos y palabras clave" },
                ] as const
              ).map((sw) => {
                const on = state.udlMode === sw.id;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    className={`dua-switch-64 ${on ? "on" : ""}`}
                    onClick={() => toggleUdlSwitch(sw.id)}
                    aria-pressed={on}
                  >
                    <span className="sw-left">
                      <span className="sw-ico">{sw.icon}</span>
                      <span>
                        <strong>{sw.label}</strong>
                        <small>{sw.sub}</small>
                      </span>
                    </span>
                    <span className={`sw-track ${on ? "on" : ""}`}>
                      <span className="sw-knob" />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Grilla táctil de Nivel MINEDUC */}
            <div className="clase-group">
              <span className="clase-lbl">Nivel Escolar (MINEDUC)</span>
              <div className="nivel-compact-grid">
                {NIVELES_EDUCATIVOS.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className={state.nivel === n.id ? "lvl-pill active" : "lvl-pill"}
                    onClick={() => handleSelectNivel(n.id)}
                  >
                    {n.etiquetaCorta}
                  </button>
                ))}
              </div>
            </div>

            {/* Asignatura y Selector de Experiencia / Actividad */}
            <div className="clase-group">
              <span className="clase-lbl">
                {state.nivel === "NT1" || state.nivel === "NT2" ? "Núcleo BCEP" : "Asignatura"}
              </span>
              <select
                className="clase-select"
                value={state.areaId}
                onChange={(e) => handleSelectArea(e.target.value as AreaCurricularId)}
              >
                {areasForNivel.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icono} {a.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="clase-group">
              <span className="clase-lbl">
                Experiencia / Actividad ({misionesForArea.length} disponibles)
              </span>
              <select
                className="clase-select"
                value={state.missionId}
                onChange={(e) => emitMissionChange(state.nivel, state.areaId, e.target.value)}
              >
                {misionesForArea.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.titulo} · {m.oaCodigo}
                  </option>
                ))}
              </select>
            </div>

            {/* Momento de Clase */}
            <div className="clase-group">
              <span className="clase-lbl">Momento de la Clase</span>
              <div className="moment-grid">
                {CLASS_PHASES_ORDER.map((phase) => (
                  <button
                    key={phase}
                    type="button"
                    className={state.classPhase === phase ? "moment-pill active" : "moment-pill"}
                    onClick={() => handleSelectPhase(phase)}
                  >
                    {CLASS_PHASES_META[phase].label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Barra Inferior Fija de 3 Pestañas Táctiles Grandes */}
      <nav className="pocket-tabs-nav" aria-label="Navegación principal TinkuTab">
        <button
          type="button"
          className={activeTab === "mando" ? "ptab active" : "ptab"}
          onClick={() => {
            hapticPulse(12);
            setActiveTab("mando");
          }}
        >
          <span className="ptab-ico">🎙️</span>
          <span>Mando en Vivo</span>
        </button>

        <button
          type="button"
          className={activeTab === "escaner" ? "ptab active" : "ptab"}
          onClick={() => {
            hapticPulse(12);
            setActiveTab("escaner");
          }}
        >
          <span className="ptab-ico">📷</span>
          <span>Escáner ArUco</span>
          {totalCaptures > 0 && <em className="ptab-count">{totalCaptures}</em>}
        </button>

        <button
          type="button"
          className={activeTab === "clase" ? "ptab active" : "ptab"}
          onClick={() => {
            hapticPulse(12);
            setActiveTab("clase");
          }}
        >
          <span className="ptab-ico">🧩</span>
          <span>Clase y DUA</span>
        </button>
      </nav>
    </div>
  );
}
