import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createInitialSessionState,
  getAreasForNivel,
  getMisionById,
  getMisionesFor,
  makeEventId,
  MESAS_AULA,
  NIVELES_EDUCATIVOS,
  parseVoiceCommandLocally,
  renderArucoSvg,
  TinkuSyncClient,
  UDL_MODES_META,
  VoiceCommandIntentSchema,
  type AreaCurricularId,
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
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: new () => BrowserSpeechRecognition;
  webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  cv?: unknown;
}

export function App() {
  const [isPreview] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("preview") === "1";
  });
  const [salaId, setSalaId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("sala") ?? "sala-tinku-1";
  });
  const [state, setState] = useState<SessionState>(() => createInitialSessionState(salaId));
  const [status, setStatus] = useState<TransportStatus>("connecting");
  const [pendingQueue, setPendingQueue] = useState(0);

  const [selectedMesa, setSelectedMesa] = useState<MesaId>("mesa_1");
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastDetection, setLastDetection] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [manualVoiceText, setManualVoiceText] = useState("");
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  const clientRef = useRef<TinkuSyncClient | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ markerId: number; at: number }>({ markerId: -1, at: 0 });
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const areasForNivel = useMemo(() => getAreasForNivel(state.nivel), [state.nivel]);
  const misionesForArea = useMemo(
    () => getMisionesFor(state.nivel, state.areaId),
    [state.nivel, state.areaId]
  );
  const currentMission = useMemo(() => getMisionById(state.missionId), [state.missionId]);
  const hasOpenCv = typeof window !== "undefined" && Boolean((window as SpeechWindow).cv);

  // Conexión Local-First + Cloudflare Durable Object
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

  // Screen Wake Lock API (evita que el celular o M5Stack TAB5 suspenda la pantalla en clase; desactivado en ?preview=1)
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

  const toggleWakeLock = async () => {
    if (wakeLockActive && wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLockActive(false);
    } else {
      await acquireWakeLock();
    }
  };

  useEffect(() => {
    void acquireWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void acquireWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void wakeLockRef.current?.release().catch(() => {});
    };
  }, [acquireWakeLock]);

  // Acciones de orquestación en vivo
  const emitUdlMode = useCallback(
    (udlMode: UdlMode, ttsEnabled?: boolean) => {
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
    [salaId]
  );

  const emitMarker = useCallback(
    (
      markerId: number,
      source: "camera" | "simulator" | "voice",
      mesaOverride?: MesaId,
      rotationDeg: 0 | 90 | 180 | 270 = 0,
      confidence = 1
    ) => {
      const targetMesa = mesaOverride ?? selectedMesa;
      clientRef.current?.send({
        type: "MARKER_DETECTED",
        eventId: makeEventId(),
        salaId,
        mesaId: targetMesa,
        markerId,
        rotationDeg,
        confidence,
        source,
        timestamp: Date.now(),
      });
      const ficha =
        currentMission.fichas.find((f) => f.markerId === markerId) ??
        currentMission.fichas[markerId % currentMission.fichas.length]!;
      setLastDetection(
        `${targetMesa.replace("_", " ").toUpperCase()} · ArUco #${markerId} (${ficha.icono} ${ficha.etiqueta})`
      );
    },
    [salaId, selectedMesa, currentMission]
  );

  const emitSceneAction = useCallback(
    (action: SceneActionKind, note?: string) => {
      clientRef.current?.send({
        type: "SCENE_ACTION",
        eventId: makeEventId(),
        salaId,
        action,
        ...(note ? { note } : {}),
        timestamp: Date.now(),
      });
    },
    [salaId]
  );

  // Selector de Nivel -> actualiza área y misión automáticamente
  const handleSelectNivel = (nivel: NivelEducativo) => {
    const areas = getAreasForNivel(nivel);
    const firstArea = areas[0]!;
    const missions = getMisionesFor(nivel, firstArea.id);
    const firstMission = missions[0] ?? getMisionesFor(nivel)[0]!;
    emitMissionChange(nivel, firstArea.id, firstMission.id);
  };

  const handleSelectArea = (areaId: AreaCurricularId) => {
    const missions = getMisionesFor(state.nivel, areaId);
    const chosen = missions[0];
    if (chosen) {
      emitMissionChange(state.nivel, areaId, chosen.id);
    }
  };

  // Cámara Trasera + Escáner ArUco 4x4 en bucle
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
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (isPreview) {
      setCameraError("Vista previa (?preview=1): abre TinkuTab en pantalla completa para usar la cámara.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Este navegador no expone cámara. Usa el simulador táctil de fichas.");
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
        const sx = (vw - roiSize) / 2;
        const sy = (vh - roiSize) / 2;

        canvas.width = 180;
        canvas.height = 180;
        ctx.drawImage(video, sx, sy, roiSize, roiSize, 0, 0, 180, 180);
        const imageData = ctx.getImageData(0, 0, 180, 180);
        const detected = scanArucoInRoi(imageData);

        if (detected) {
          const now = Date.now();
          const sameRecent =
            lastScanRef.current.markerId === detected.id && now - lastScanRef.current.at < 2600;
          if (!sameRecent) {
            lastScanRef.current = { markerId: detected.id, at: now };
            emitMarker(detected.id, "camera", undefined, detected.rotationDeg, detected.confidence);
          }
        }
      }, 280);
    } catch (error) {
      setCameraError(`No se pudo abrir la cámara trasera: ${String(error)}`);
      stopCamera();
    }
  };

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Procesamiento de comando de voz docente (Workers AI + fallback determinístico offline)
  const executeVoiceTranscript = useCallback(
    async (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      setVoiceFeedback(`Procesando: "${clean}"...`);

      let intent: VoiceCommandIntent = parseVoiceCommandLocally(clean, state.missionId);

      // Si hay conexión Edge y el parser local no reconoció un comando directo, consultar Workers AI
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
            const json: unknown = await res.json();
            const parsed = VoiceCommandIntentSchema.safeParse(json);
            if (parsed.success) intent = parsed.data;
          }
        } catch {
          // mantener fallback local
        }
      }

      if (intent.intent === "switch_udl" && intent.udlMode) {
        emitUdlMode(intent.udlMode);
      } else if (intent.intent === "scene_action" && intent.sceneAction) {
        emitSceneAction(intent.sceneAction);
      } else if (intent.intent === "marker_trigger" && intent.markerId !== undefined) {
        emitMarker(intent.markerId, "voice", intent.mesaId);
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
      setVoiceFeedback(`${intent.spokenConfirmation} (${intent.engine})`);
    },
    [salaId, state.missionId, state.udlMode, status, emitUdlMode, emitSceneAction, emitMarker]
  );

  const togglePushToTalk = () => {
    if (isPreview) {
      setVoiceFeedback("Vista previa (?preview=1): abre TinkuTab en pantalla completa para usar el micrófono.");
      return;
    }
    const win = window as SpeechWindow;
    const SpeechCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    if (!SpeechCtor) {
      setVoiceFeedback("Web Speech no disponible en este navegador. Usa el cuadro de comando rápido.");
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = "es-CL";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (evt) => {
      const text = evt.results[0]?.[0]?.transcript ?? "";
      if (text) {
        void executeVoiceTranscript(text);
      }
    };
    rec.onerror = (evt) => {
      setVoiceFeedback(`Micrófono: ${evt.error}`);
      setIsListening(false);
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleManualSync = async () => {
    const flushed = await clientRef.current?.flushOfflineQueue();
    setVoiceFeedback(
      flushed && flushed > 0
        ? `Se sincronizaron ${flushed} eventos offline hacia Cloudflare D1.`
        : "No hay eventos pendientes o el Worker aún no responde."
    );
  };

  return (
    <div className="tab-shell">
      {/* Cabecera Táctica 1280x720 (M5Stack TAB5 / Móvil) */}
      <header className="tab-topbar">
        <div className="tab-brand">
          <strong>TinkuTab</strong>
          <span className="tab-badge">1280×720 TAB5 / Móvil</span>
          <label className="sala-input-wrap">
            <span>Sala:</span>
            <input
              value={salaId}
              onChange={(e) => setSalaId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") || "sala-tinku-1")}
              aria-label="Código de sala"
            />
          </label>
        </div>

        <div className="tab-udl-strip" role="group" aria-label="Cambio rápido UDL menor a 1 segundo">
          {(Object.keys(UDL_MODES_META) as UdlMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => emitUdlMode(mode)}
              className={`udl-pill-btn ${state.udlMode === mode ? "active" : ""}`}
            >
              <span>{UDL_MODES_META[mode].icono}</span>
              <span>{UDL_MODES_META[mode].nombre}</span>
            </button>
          ))}
          <button
            type="button"
            className="udl-pill-btn tts-action"
            onClick={() => emitSceneAction("read_prompt")}
            title="Leer consigna en voz alta en el proyector (es-CL)"
          >
            🔊 Leer es-CL
          </button>
        </div>

        <div className="tab-system-status">
          <button
            type="button"
            className={`sys-btn ${wakeLockActive ? "on" : ""}`}
            onClick={() => void toggleWakeLock()}
            title="Screen Wake Lock API"
          >
            {wakeLockActive ? "☀️ Pantalla Activa" : "🌙 WakeLock Off"}
          </button>
          <button
            type="button"
            className={`sys-btn net-${status}`}
            onClick={() => void handleManualSync()}
            title="Estado de red y sincronización D1"
          >
            {status === "online-ws" ? "🟢 Edge WS" : "🟡 Local-First"}
            {pendingQueue > 0 ? ` (${pendingQueue})` : ""}
          </button>
        </div>
      </header>

      {/* Cuerpo 3 Columnas optimizado para pantalla táctil horizontal */}
      <main className="tab-grid">
        {/* COLUMNA 1: Currículum MINEDUC NT1–4°B + Acciones de Escena */}
        <section className="panel panel-curriculum">
          <h2>1. Currículum MINEDUC (NT1–4.°B)</h2>

          <div className="nivel-pills">
            {NIVELES_EDUCATIVOS.map((n) => (
              <button
                key={n.id}
                type="button"
                className={state.nivel === n.id ? "chip active" : "chip"}
                onClick={() => handleSelectNivel(n.id)}
              >
                {n.etiquetaCorta}
              </button>
            ))}
          </div>

          <label className="field-label">
            <span>{state.nivel === "NT1" || state.nivel === "NT2" ? "Núcleo BCEP (8 núcleos)" : "Asignatura (10 asignaturas)"}</span>
            <select
              value={state.areaId}
              onChange={(e) => handleSelectArea(e.target.value as AreaCurricularId)}
            >
              {areasForNivel.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icono} {a.nombre} {a.ambitoNombre ? `— ${a.ambitoNombre}` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="field-label">
            <span>Misión Activa ({currentMission.oaCodigo})</span>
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

          <p className="oa-note">{currentMission.oaDescripcion}</p>

          <div className="scene-actions-grid">
            <button type="button" className="act-btn" onClick={() => emitSceneAction("toggle_pause")}>
              {state.paused ? "▶️ Reanudar" : "⏸️ Pausa Reflexiva"}
            </button>
            <button type="button" className="act-btn" onClick={() => emitSceneAction("trigger_hint")}>
              {state.showHint ? "💡 Ocultar Pista" : "💡 Pista UDL"}
            </button>
            <button type="button" className="act-btn" onClick={() => emitSceneAction("celebrate")}>
              🎉 Celebrar Curso
            </button>
            <button type="button" className="act-btn danger" onClick={() => emitSceneAction("reset_scene")}>
              🔄 Reiniciar Escena
            </button>
          </div>
        </section>

        {/* COLUMNA 2: Escáner ArUco 4x4 (Cámara Trasera) + Selector de Mesa Anónima */}
        <section className="panel panel-vision">
          <div className="panel-head-row">
            <h2>2. Escáner ArUco 4×4</h2>
            <span className="engine-tag">
              {hasOpenCv ? "OpenCV.js + Nativo" : "Motor Nativo Offline"}
            </span>
          </div>

          <div className="mesa-selector" role="group" aria-label="Seleccionar mesa anónima">
            {MESAS_AULA.map((mesaId, idx) => (
              <button
                key={mesaId}
                type="button"
                className={selectedMesa === mesaId ? "mesa-btn active" : "mesa-btn"}
                onClick={() => setSelectedMesa(mesaId)}
              >
                <span>Mesa {idx + 1}</span>
                <small>{state.tables[mesaId].contributionsCount}</small>
              </button>
            ))}
          </div>

          <div className="camera-viewport">
            <video ref={videoRef} playsInline muted className={cameraActive ? "cam-video live" : "cam-video"} />
            <canvas ref={canvasRef} className="hidden-canvas" />
            <div className="reticle" aria-hidden="true">
              <span>Alinea marcador 4×4 aquí</span>
            </div>
            {!cameraActive && (
              <div className="camera-overlay-idle">
                <button type="button" className="primary-big-btn" onClick={() => void startCamera()}>
                  📷 Activar Cámara Trasera
                </button>
                <p>Sin biometría ni rostros · Solo fichas ArUco 4×4</p>
              </div>
            )}
          </div>

          <div className="camera-footer">
            {cameraActive && (
              <button type="button" className="act-btn danger" onClick={stopCamera}>
                ⏹️ Detener Cámara
              </button>
            )}
            {cameraError && <p className="error-note">{cameraError}</p>}
            {lastDetection && <div className="detection-pill">✅ {lastDetection}</div>}
          </div>
        </section>

        {/* COLUMNA 3: Fichas Manipulativas (Disparo Táctil / Demo) + Voz Push-to-Talk */}
        <section className="panel panel-controls">
          <h2>3. Fichas de {selectedMesa.replace("_", " ").toUpperCase()} y Voz PTT</h2>

          <div className="tokens-grid">
            {currentMission.fichas.map((ficha) => (
              <button
                key={ficha.markerId}
                type="button"
                className="token-card"
                style={{ borderColor: ficha.colorHex }}
                onClick={() => emitMarker(ficha.markerId, "simulator")}
              >
                <div
                  className="mini-aruco"
                  dangerouslySetInnerHTML={{ __html: renderArucoSvg(ficha.markerId, 42) }}
                />
                <div className="token-info">
                  <span className="token-title">
                    {ficha.icono} {ficha.etiqueta}
                  </span>
                  <span className="token-meta">ArUco ID #{ficha.markerId}</span>
                </div>
              </button>
            ))}
          </div>

          <div className="ptt-box">
            <button
              type="button"
              className={`ptt-btn ${isListening ? "listening" : ""}`}
              onClick={togglePushToTalk}
            >
              {isListening ? "🔴 Escuchando comando docente (es-CL)..." : "🎙️ Push-to-Talk Docente (es-CL)"}
            </button>

            <form
              className="manual-voice-form"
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
                placeholder='Ej: "alto contraste", "pista", "mesa 2 agua"'
                aria-label="Comando rápido de voz o texto"
              />
              <button type="submit">Enviar</button>
            </form>

            {voiceFeedback && <p className="voice-feedback">{voiceFeedback}</p>}
          </div>
        </section>
      </main>
    </div>
  );
}
