// src/app/api/stt/route.ts
import { NextRequest, NextResponse } from "next/server";
import { transcribeAudio } from "@/lib/voice/stt";

export async function POST(request: NextRequest) {
  const start = performance.now();

  try {
    const formData = await request.formData();
    const audioFile = formData.get("audio");
    const durationMsRaw = formData.get("durationMs");

    if (!(audioFile instanceof Blob)) {
      return NextResponse.json(
        { error: "Missing audio file in form data." },
        { status: 400 }
      );
    }

    const fallbackDurationSec =
      typeof durationMsRaw === "string" && Number(durationMsRaw) > 0
        ? Number(durationMsRaw) / 1000
        : 3;

    const audioBytes = await audioFile.arrayBuffer();
    if (audioBytes.byteLength < 200) {
      return NextResponse.json(
        { error: "Audio clip is too short. Hold and speak a bit longer." },
        { status: 400 }
      );
    }

    const mimeType = audioFile.type || "audio/webm";
    const result = await transcribeAudio(
      audioBytes,
      mimeType,
      fallbackDurationSec
    );
    const sttMs = Math.round(performance.now() - start);

    return NextResponse.json({
      transcript: result.transcript,
      sttMs,
      provider: result.provider,
      durationSeconds: result.durationSeconds,
      estimatedCostUsd: result.estimatedCostUsd,
    });
  } catch (error) {
    console.error("[/api/stt] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to transcribe audio.",
      },
      { status: 500 }
    );
  }
}