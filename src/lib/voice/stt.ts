// src/lib/voice/stt.ts
import { estimateSttCostUsd } from "@/lib/pricing";

export interface SttResult {
  transcript: string;
  provider: string;
  durationSeconds: number;
  estimatedCostUsd: number;
}

const STT_TIMEOUT_MS = 8000;

function extensionFromMime(mimeType: string): string {
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) return "mp4";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("wav")) return "wav";
  return "webm";
}

async function transcribeWithGroq(
  audioBytes: ArrayBuffer,
  mimeType: string,
  fallbackDurationSec: number
): Promise<SttResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const ext = extensionFromMime(mimeType);
  const blob = new Blob([audioBytes], { type: mimeType || "audio/webm" });
  const formData = new FormData();
  formData.append("file", blob, `speech.${ext}`);
  formData.append("model", "whisper-large-v3-turbo");
  formData.append("language", "en");
  formData.append(
    "prompt",
    "Margaret, Willowbrook Care Home, shower, chilly, warm towel, washcloth, slipping on wet tiles, privacy, dignity, consent."
  );
  formData.append("response_format", "verbose_json");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STT_TIMEOUT_MS);

  try {
    const res = await fetch(
      "https://api.groq.com/openai/v1/audio/transcriptions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: formData,
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq STT failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const transcript = typeof data?.text === "string" ? data.text.trim() : "";
    const durationSeconds =
      typeof data?.duration === "number" && data.duration > 0
        ? data.duration
        : fallbackDurationSec;

    const provider = "groq/whisper-large-v3-turbo";
    return {
      transcript,
      provider,
      durationSeconds,
      estimatedCostUsd: estimateSttCostUsd(provider, durationSeconds),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function transcribeWithDeepgram(
  audioBytes: ArrayBuffer,
  mimeType: string,
  fallbackDurationSec: number
): Promise<SttResult> {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) throw new Error("DEEPGRAM_API_KEY is not configured");

  const url =
    "https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&language=en";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STT_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": mimeType || "audio/webm",
      },
      body: audioBytes,
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Deepgram STT failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const transcript =
      data?.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? "";
    const durationSeconds =
      typeof data?.metadata?.duration === "number" && data.metadata.duration > 0
        ? data.metadata.duration
        : fallbackDurationSec;

    const provider = "deepgram/nova-3";
    return {
      transcript,
      provider,
      durationSeconds,
      estimatedCostUsd: estimateSttCostUsd(provider, durationSeconds),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function transcribeAudio(
  audioBytes: ArrayBuffer,
  mimeType: string,
  fallbackDurationSec: number
): Promise<SttResult> {
  const attempts: Array<{ name: string; fn: () => Promise<SttResult> }> = [
    {
      name: "groq/whisper-large-v3-turbo",
      fn: () => transcribeWithGroq(audioBytes, mimeType, fallbackDurationSec),
    },
    {
      name: "deepgram/nova-3",
      fn: () =>
        transcribeWithDeepgram(audioBytes, mimeType, fallbackDurationSec),
    },
  ];

  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      return await attempt.fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${attempt.name}: ${msg}`);
      console.warn(`[STT Fallback] ${attempt.name} failed -> trying next:`, msg);
    }
  }

  throw new Error(`All STT providers failed:\n${errors.join("\n")}`);
}