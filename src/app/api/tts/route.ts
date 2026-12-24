// src/app/api/tts/route.ts
import { NextRequest, NextResponse } from "next/server";
import { synthesizeSpeech, type VoiceRole } from "@/lib/voice/tts";
import type {
  MargaretMood,
  TtsProviderPreference,
  VoiceTonePreset,
} from "@/types/simulation";

export async function POST(request: NextRequest) {
  const start = performance.now();

  try {
    const body = (await request.json()) as {
      text?: string;
      role?: VoiceRole;
      mood?: MargaretMood;
      speed?: number;
      tonePreset?: VoiceTonePreset;
      providerPreference?: TtsProviderPreference;
      cartesiaVoiceId?: string;
      elevenLabsVoiceId?: string;
    };

    const text = body?.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "Text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const role: VoiceRole =
      body.role === "facilitator" ? "facilitator" : "margaret";

    const result = await synthesizeSpeech({
      text,
      role,
      mood: body.mood,
      speed: body.speed,
      tonePreset: body.tonePreset,
      providerPreference: body.providerPreference,
      cartesiaVoiceId: body.cartesiaVoiceId,
      elevenLabsVoiceId: body.elevenLabsVoiceId,
    });
    const ttsMs = Math.round(performance.now() - start);

    return new NextResponse(new Uint8Array(result.audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Cache-Control": "no-store",
        "X-TTS-Provider": result.provider,
        "X-TTS-Latency-Ms": String(ttsMs),
        "X-TTS-Cost-Usd": String(result.estimatedCostUsd),
        "X-TTS-Native-Speed": result.nativeSpeedApplied ? "true" : "false",
      },
    });
  } catch (error) {
    console.error("[/api/tts] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to synthesize speech.",
      },
      { status: 500 }
    );
  }
}