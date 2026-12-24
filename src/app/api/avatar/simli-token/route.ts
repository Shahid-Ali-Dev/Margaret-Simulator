// src/app/api/avatar/simli-token/route.ts
import { NextResponse } from "next/server";
import { generateSimliSessionToken } from "simli-client";

export async function POST() {
  const apiKey = process.env.SIMLI_API_KEY;
  const faceId = process.env.SIMLI_FACE_ID;

  if (!apiKey || !faceId) {
    return NextResponse.json(
      { error: "SIMLI_API_KEY or SIMLI_FACE_ID is not configured." },
      { status: 503 }
    );
  }

  try {
    const tokenRes = await generateSimliSessionToken({
      apiKey,
      config: {
        faceId,
        handleSilence: true,
        maxSessionLength: 600,
        maxIdleTime: 180,
      },
    });

    return NextResponse.json({
      sessionToken: tokenRes.session_token,
    });
  } catch (error) {
    console.error("[/api/avatar/simli-token] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to create Simli session token.",
      },
      { status: 500 }
    );
  }
}