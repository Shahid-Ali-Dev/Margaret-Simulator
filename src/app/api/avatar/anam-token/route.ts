// src/app/api/avatar/anam-token/route.ts
import { NextResponse } from "next/server";

export async function POST() {
  const apiKey = process.env.ANAM_API_KEY;
  const avatarId = process.env.ANAM_AVATAR_ID;
  const avatarModel = process.env.ANAM_AVATAR_MODEL || "cara-4.1-express";

  if (!apiKey || !avatarId) {
    return NextResponse.json(
      { error: "ANAM_API_KEY or ANAM_AVATAR_ID is not configured." },
      { status: 503 }
    );
  }

  try {
    const res = await fetch("https://api.anam.ai/v1/auth/session-token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        personaConfig: {
          avatarId,
          avatarModel,
          enableAudioPassthrough: true,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Anam session token failed (${res.status}): ${errText}` },
        { status: res.status }
      );
    }

    const data = (await res.json()) as { sessionToken?: string };
    if (!data.sessionToken) {
      return NextResponse.json(
        { error: "Anam did not return a sessionToken." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      sessionToken: data.sessionToken,
      avatarModel,
    });
  } catch (error) {
    console.error("[/api/avatar/anam-token] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to connect to Anam.",
      },
      { status: 500 }
    );
  }
}