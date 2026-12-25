// src/lib/feedback/sensory.ts
"use client";

export type SensoryCue =
  | "tap"
  | "mic_start"
  | "mic_stop"
  | "message_sent"
  | "call_open"
  | "call_end"
  | "positive_shift"
  | "safety_pause";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain = 0.045,
  type: OscillatorType = "sine"
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

const HAPTIC_PATTERNS: Record<SensoryCue, number | number[]> = {
  tap: 8,
  mic_start: 16,
  mic_stop: 12,
  message_sent: 10,
  call_open: [14, 30, 18],
  call_end: 22,
  positive_shift: [12, 35, 16],
  safety_pause: [24, 45, 24],
};

export function triggerSensoryCue(
  cue: SensoryCue,
  options?: { sound?: boolean; haptics?: boolean }
) {
  const soundEnabled = options?.sound ?? true;
  const hapticsEnabled = options?.haptics ?? true;

  if (
    hapticsEnabled &&
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function"
  ) {
    try {
      navigator.vibrate(HAPTIC_PATTERNS[cue]);
    } catch {
      // Ignore if vibration blocked
    }
  }

  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (cue) {
      case "tap":
        playTone(ctx, 520, 0, 0.06, 0.018);
        break;
      case "mic_start":
        playTone(ctx, 440, 0, 0.11, 0.04);
        playTone(ctx, 587.33, 0.06, 0.14, 0.036);
        break;
      case "mic_stop":
        playTone(ctx, 523.25, 0, 0.09, 0.035);
        playTone(ctx, 392, 0.05, 0.12, 0.028);
        break;
      case "message_sent":
        playTone(ctx, 554.37, 0, 0.08, 0.025);
        break;
      case "call_open":
        playTone(ctx, 392, 0, 0.18, 0.038);
        playTone(ctx, 523.25, 0.11, 0.24, 0.042);
        break;
      case "call_end":
        playTone(ctx, 440, 0, 0.14, 0.035);
        playTone(ctx, 329.63, 0.1, 0.22, 0.032);
        break;
      case "positive_shift":
        playTone(ctx, 523.25, 0, 0.18, 0.032);
        playTone(ctx, 659.25, 0.1, 0.26, 0.035);
        break;
      case "safety_pause":
        playTone(ctx, 349.23, 0, 0.3, 0.042);
        playTone(ctx, 293.66, 0.18, 0.38, 0.038);
        break;
    }
  } catch {
    // Never interrupt app interactions for Web Audio errors
  }
}
