// src/lib/voice/tts.ts
import { estimateTtsCostUsd } from "@/lib/pricing";
import { resolveCartesiaGrandmaVoices } from "@/app/api/voices/route";
import type {
  MargaretMood,
  TtsProviderPreference,
  VoiceTonePreset,
} from "@/types/simulation";

export type VoiceRole = "margaret" | "facilitator";

export interface TtsSynthesisOptions {
  text: string;
  role: VoiceRole;
  mood?: MargaretMood;
  speed?: number;
  tonePreset?: VoiceTonePreset;
  providerPreference?: TtsProviderPreference;
  cartesiaVoiceId?: string;
  elevenLabsVoiceId?: string;
}

export interface TtsResult {
  audioBuffer: ArrayBuffer;
  contentType: string;
  provider: string;
  estimatedCostUsd: number;
  nativeSpeedApplied: boolean;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function mapMoodToCartesiaEmotion(
  role: VoiceRole,
  mood?: MargaretMood,
  tonePreset?: VoiceTonePreset
): string {
  if (role === "facilitator") return "calm";
  switch (mood) {
    case "defensive":
      return "angry";
    case "guarded":
      return tonePreset === "frail_cautious" ? "scared" : "sad";
    case "warming":
      return "calm";
    case "agreed":
      return "content";
    case "listening":
    default:
      return tonePreset === "proud_independent" ? "neutral" : "calm";
  }
}

async function resolveDefaultCartesiaMargaretVoice(): Promise<string> {
  if (process.env.CARTESIA_MARGARET_VOICE_ID) {
    return process.env.CARTESIA_MARGARET_VOICE_ID;
  }
  const discovered = await resolveCartesiaGrandmaVoices();
  return discovered[0]?.id || "26403c37-80c1-4a1a-8692-540551ca2ae5";
}

async function callCartesiaApi(
  apiKey: string,
  modelId: string,
  voiceId: string,
  text: string,
  speed: number,
  emotion?: string
): Promise<ArrayBuffer> {
  const payload: Record<string, unknown> = {
    model_id: modelId,
    transcript: text,
    voice: {
      mode: "id",
      id: voiceId,
    },
    language: "en",
    output_format: {
      container: "mp3",
      sample_rate: 44100,
      bit_rate: 128000,
    },
  };

  // generation_config is supported on sonic-3 / sonic-3.6+
  if (modelId.startsWith("sonic-3")) {
    payload.generation_config = {
      speed: clamp(speed, 0.6, 1.5),
      ...(emotion ? { emotion } : {}),
    };
  }

  const res = await fetch("https://api.cartesia.ai/tts/bytes", {
    method: "POST",
    headers: {
      "X-API-Key": apiKey,
      "Cartesia-Version": "2026-08-14",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Cartesia ${modelId} failed (${res.status}): ${errText}`);
  }

  return res.arrayBuffer();
}

async function synthesizeWithCartesia(
  opts: TtsSynthesisOptions
): Promise<TtsResult> {
  const apiKey = process.env.CARTESIA_API_KEY;
  if (!apiKey) throw new Error("CARTESIA_API_KEY is not configured");

  const voiceId =
    opts.role === "margaret"
      ? opts.cartesiaVoiceId || (await resolveDefaultCartesiaMargaretVoice())
      : process.env.CARTESIA_FACILITATOR_VOICE_ID ||
        "6ccbfb76-1fc6-48f7-b71d-91ac6298247b";

  const speed =
    opts.role === "facilitator" ? 0.96 : clamp(opts.speed ?? 0.74, 0.6, 1.2);
  const emotion = mapMoodToCartesiaEmotion(
    opts.role,
    opts.mood,
    opts.tonePreset
  );

  // Try sonic-3.6 with emotion + speed first; retry without emotion if voice/account rejects it
  try {
    const audioBuffer = await callCartesiaApi(
      apiKey,
      "sonic-3.6",
      voiceId,
      opts.text,
      speed,
      emotion
    );
    return {
      audioBuffer,
      contentType: "audio/mpeg",
      provider: "cartesia/sonic-3.6",
      estimatedCostUsd: estimateTtsCostUsd(
        "cartesia/sonic-3.6",
        opts.text.length
      ),
      nativeSpeedApplied: true,
    };
  } catch (firstErr) {
    console.warn(
      "[Cartesia] Retrying sonic-3.6 without emotion tag:",
      firstErr instanceof Error ? firstErr.message : firstErr
    );
    const audioBuffer = await callCartesiaApi(
      apiKey,
      "sonic-3.6",
      voiceId,
      opts.text,
      speed
    );
    return {
      audioBuffer,
      contentType: "audio/mpeg",
      provider: "cartesia/sonic-3.6",
      estimatedCostUsd: estimateTtsCostUsd(
        "cartesia/sonic-3.6",
        opts.text.length
      ),
      nativeSpeedApplied: true,
    };
  }
}

async function synthesizeWithElevenLabs(
  opts: TtsSynthesisOptions
): Promise<TtsResult> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not configured");

  const voiceId =
    opts.role === "margaret"
      ? opts.elevenLabsVoiceId ||
        process.env.ELEVENLABS_MARGARET_VOICE_ID ||
        "pFZP5JQG7iQjIQuC4Bku"
      : process.env.ELEVENLABS_FACILITATOR_VOICE_ID || "EXAVITQu4vr4xnSDxMaL";

  const speed =
    opts.role === "facilitator" ? 0.98 : clamp(opts.speed ?? 0.78, 0.7, 1.2);

  // Lower stability gives warmer, more natural elderly inflection
  const stability =
    opts.role === "facilitator"
      ? 0.65
      : opts.tonePreset === "frail_cautious"
        ? 0.35
        : opts.tonePreset === "proud_independent"
          ? 0.55
          : 0.42;

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: opts.text,
      model_id: "eleven_flash_v2_5",
      voice_settings: {
        stability,
        similarity_boost: 0.78,
        speed,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs TTS failed (${res.status}): ${errText}`);
  }

  const audioBuffer = await res.arrayBuffer();
  const provider = "elevenlabs/eleven_flash_v2_5";
  return {
    audioBuffer,
    contentType: "audio/mpeg",
    provider,
    estimatedCostUsd: estimateTtsCostUsd(provider, opts.text.length),
    nativeSpeedApplied: true,
  };
}

async function synthesizeWithDeepgram(
  opts: TtsSynthesisOptions
): Promise<TtsResult> {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) throw new Error("DEEPGRAM_API_KEY is not configured");

  const model =
    opts.role === "margaret"
      ? process.env.DEEPGRAM_MARGARET_VOICE || "aura-2-athena-en"
      : process.env.DEEPGRAM_FACILITATOR_VOICE || "aura-2-harmonia-en";

  const url = `https://api.deepgram.com/v1/speak?model=${encodeURIComponent(
    model
  )}&encoding=mp3`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: opts.text }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Deepgram TTS failed (${res.status}): ${errText}`);
  }

  const audioBuffer = await res.arrayBuffer();
  const provider = "deepgram/aura-2";
  return {
    audioBuffer,
    contentType: "audio/mpeg",
    provider,
    estimatedCostUsd: estimateTtsCostUsd(provider, opts.text.length),
    // Deepgram Aura-2 has no speed query param; player applies gentle playbackRate
    nativeSpeedApplied: false,
  };
}

export async function synthesizeSpeech(
  opts: TtsSynthesisOptions
): Promise<TtsResult> {
  const pref = opts.providerPreference || "auto";

  const allProviders: Record<
    "cartesia" | "elevenlabs" | "deepgram",
    { name: string; fn: () => Promise<TtsResult> }
  > = {
    cartesia: { name: "cartesia", fn: () => synthesizeWithCartesia(opts) },
    elevenlabs: {
      name: "elevenlabs",
      fn: () => synthesizeWithElevenLabs(opts),
    },
    deepgram: { name: "deepgram", fn: () => synthesizeWithDeepgram(opts) },
  };

  const order: Array<"cartesia" | "elevenlabs" | "deepgram"> =
    pref === "elevenlabs"
      ? ["elevenlabs", "cartesia", "deepgram"]
      : pref === "deepgram"
        ? ["deepgram", "cartesia", "elevenlabs"]
        : ["cartesia", "elevenlabs", "deepgram"];

  const errors: string[] = [];
  for (const key of order) {
    const attempt = allProviders[key];
    try {
      return await attempt.fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${attempt.name}: ${msg}`);
      console.warn(`[TTS Fallback] ${attempt.name} failed -> trying next:`, msg);
    }
  }

  throw new Error(`All server TTS providers failed:\n${errors.join("\n")}`);
}