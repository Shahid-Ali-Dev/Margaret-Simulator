// src/lib/pricing.ts
// Reference production API rates (USD) for transparent cost-per-session tracking
export const REFERENCE_RATES = {
  llm: {
    "gemini-3.8-flash": { inputPer1M: 0.75, outputPer1M: 3.75 },
    "gemini-3.5-flash-lite": { inputPer1M: 0.30, outputPer1M: 2.50 },
    "openai/gpt-oss-120b": { inputPer1M: 0.15, outputPer1M: 0.60 },
    "openai/gpt-oss-20b": { inputPer1M: 0.075, outputPer1M: 0.30 },
    "qwen/qwen3.8-27b": { inputPer1M: 0.29, outputPer1M: 0.59 },
  },
  stt: {
    "groq/whisper-large-v3-turbo": { perMinute: 0.00067 }, // $0.04/hr
    "deepgram/nova-3": { perMinute: 0.0077 },
  },
  tts: {
    "cartesia/sonic-3.6": { per1KChars: 0.03 },
    "elevenlabs/eleven_flash_v2_5": { per1KChars: 0.04 },
    "deepgram/aura-2": { per1KChars: 0.03 },
    "browser/speech-synthesis": { per1KChars: 0 },
  },
} as const;

export function estimateLlmCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const rate =
    REFERENCE_RATES.llm[model as keyof typeof REFERENCE_RATES.llm] ?? {
      inputPer1M: 0.75,
      outputPer1M: 3.75,
    };

  const inputCost = (inputTokens / 1_000_000) * rate.inputPer1M;
  const outputCost = (outputTokens / 1_000_000) * rate.outputPer1M;
  return Number((inputCost + outputCost).toFixed(6));
}

export function estimateSttCostUsd(
  provider: string,
  durationSeconds: number
): number {
  const rate =
    REFERENCE_RATES.stt[provider as keyof typeof REFERENCE_RATES.stt] ?? {
      perMinute: 0.0077,
    };
  const minutes = Math.max(durationSeconds, 1) / 60;
  return Number((minutes * rate.perMinute).toFixed(6));
}

export function estimateTtsCostUsd(
  provider: string,
  characterCount: number
): number {
  const rate =
    REFERENCE_RATES.tts[provider as keyof typeof REFERENCE_RATES.tts] ?? {
      per1KChars: 0.03,
    };
  return Number(((characterCount / 1000) * rate.per1KChars).toFixed(6));
}