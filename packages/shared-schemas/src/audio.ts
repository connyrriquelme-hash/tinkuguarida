/**
 * Utilidad ligera de retroalimentación sonora pedagógica con Web Audio API.
 * Cero dependencias ni archivos MP3 externos: sintetiza marimba de madera y
 * campanillas cálidas para aula infantil, respetando el botón de silenciar.
 */

export type TinkuSoundKind = "aruco_scan" | "phase_change" | "attention_bell" | "turn_change";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleWoodTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  wave: OscillatorType = "sine"
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overGain = ctx.createGain();

  osc.type = wave;
  osc.frequency.setValueAtTime(freq, now);

  overtone.type = "triangle";
  overtone.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  overGain.gain.setValueAtTime(0.0001, now);
  overGain.gain.exponentialRampToValueAtTime(peakGain * 0.22, now + 0.01);
  overGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.45);

  osc.connect(gain);
  overtone.connect(overGain);
  overGain.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + durationSec + 0.05);
  overtone.stop(now + durationSec + 0.05);
}

export function playTinkuSound(kind: TinkuSoundKind, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (kind) {
      case "aruco_scan":
        // Marimba de madera ascendente cálida (Do5 - Mi5 - Sol5)
        scheduleWoodTone(ctx, 523.25, 0.0, 0.28, 0.16, "sine");
        scheduleWoodTone(ctx, 659.25, 0.09, 0.3, 0.16, "sine");
        scheduleWoodTone(ctx, 783.99, 0.18, 0.42, 0.18, "sine");
        break;
      case "phase_change":
        // Acorde suave de transición de momento de clase (Re5 - La5)
        scheduleWoodTone(ctx, 587.33, 0.0, 0.35, 0.14, "triangle");
        scheduleWoodTone(ctx, 880.0, 0.14, 0.55, 0.16, "sine");
        break;
      case "attention_bell":
        // Campanilla amable de atención en sala (cuenco tibetano / campana escolar cálida)
        scheduleWoodTone(ctx, 440.0, 0.0, 1.35, 0.15, "sine");
        scheduleWoodTone(ctx, 659.25, 0.02, 1.1, 0.09, "sine");
        scheduleWoodTone(ctx, 880.0, 0.04, 0.9, 0.07, "sine");
        break;
      case "turn_change":
        // Doble toque de madera + nota brillante de cambio de turno
        scheduleWoodTone(ctx, 392.0, 0.0, 0.18, 0.14, "triangle");
        scheduleWoodTone(ctx, 493.88, 0.11, 0.22, 0.15, "triangle");
        scheduleWoodTone(ctx, 587.33, 0.22, 0.4, 0.16, "sine");
        break;
    }
  } catch {
    // Ignore autoplay blocks gracefully
  }
}
