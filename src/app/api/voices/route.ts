// src/app/api/voices/route.ts
import { NextResponse } from "next/server";
import type { VoiceOption } from "@/types/simulation";

const CARTESIA_GRANDMA_TARGETS = [
  {
    query: "Edna",
    fallbackDesc: "Graceful mature voice with gentle wisdom and poise",
  },
  {
    query: "Marjorie",
    fallbackDesc: "Warm, reassuring mature grandmother voice",
  },
  {
    query: "Marge",
    fallbackDesc: "Wise older female voice with expressive warmth",
  },
  {
    query: "Suzanne",
    fallbackDesc: "Relaxed, conversational mature aunt voice",
  },
  {
    query: "Marian",
    fallbackDesc: "Poised mature narrator with strong emotional range",
  },
];

// Verified static Cartesia fallbacks in case search returns empty
const FALLBACK_CARTESIA_VOICES: VoiceOption[] = [
  {
    id: "26403c37-80c1-4a1a-8692-540551ca2ae5",
    name: "Marian — Poised Mature Narrator",
    description: "Measured, emotive mature female voice",
    provider: "cartesia",
  },
  {
    id: "79a125e8-cd45-4c13-8a67-188112f4dd22",
    name: "British Lady — Classic Gentle",
    description: "Warm British older-leaning conversational voice",
    provider: "cartesia",
  },
];

let cachedCartesiaVoices: VoiceOption[] | null = null;
let cachedAt = 0;

interface CartesiaVoiceRaw {
  id?: string;
  name?: string;
  description?: string;
}

export async function resolveCartesiaGrandmaVoices(): Promise<VoiceOption[]> {
  // Reuse cache for 30 minutes
  if (cachedCartesiaVoices && Date.now() - cachedAt < 30 * 60 * 1000) {
    return cachedCartesiaVoices;
  }

  const apiKey = process.env.CARTESIA_API_KEY;
  if (!apiKey) return FALLBACK_CARTESIA_VOICES;

  const found: VoiceOption[] = [];
  const seenIds = new Set<string>();

  await Promise.all(
    CARTESIA_GRANDMA_TARGETS.map(async ({ query, fallbackDesc }) => {
      try {
        const res = await fetch(
          `https://api.cartesia.ai/voices?q=${encodeURIComponent(query)}&limit=5`,
          {
            headers: {
              "X-API-Key": apiKey,
              "Cartesia-Version": "2026-08-14",
            },
          }
        );
        if (!res.ok) return;

        const json = await res.json();
        const list: CartesiaVoiceRaw[] = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : [];

        const match =
          list.find((v) =>
            v.name?.toLowerCase().startsWith(query.toLowerCase())
          ) || list[0];

        if (match?.id && !seenIds.has(match.id)) {
          seenIds.add(match.id);
          found.push({
            id: match.id,
            name: match.name || query,
            description: match.description || fallbackDesc,
            provider: "cartesia",
          });
        }
      } catch {
        // Ignore single voice lookup error
      }
    })
  );

  // Append verified fallbacks if not already present
  for (const fb of FALLBACK_CARTESIA_VOICES) {
    if (!seenIds.has(fb.id)) {
      seenIds.add(fb.id);
      found.push(fb);
    }
  }

  // Keep Edna / Marjorie first for the best default grandma tone
  const priorityOrder = ["edna", "marjorie", "marge", "suzanne", "marian"];
  found.sort((a, b) => {
    const idxA = priorityOrder.findIndex((p) =>
      a.name.toLowerCase().includes(p)
    );
    const idxB = priorityOrder.findIndex((p) =>
      b.name.toLowerCase().includes(p)
    );
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });

  cachedCartesiaVoices = found;
  cachedAt = Date.now();
  return found;
}

export async function GET() {
  const cartesiaVoices = await resolveCartesiaGrandmaVoices();

  const elevenLabsVoices: VoiceOption[] = [
    {
      id: "pFZP5JQG7iQjIQuC4Bku",
      name: "Lily — Warm British",
      description: "Soft, gentle British female delivery (best at 0.78x speed)",
      provider: "elevenlabs",
    },
    {
      id: "Xb7hH8MSUJpSbSDYk0k2",
      name: "Alice — Clear British",
      description: "Articulate, poised British female voice (best at 0.76x speed)",
      provider: "elevenlabs",
    },
  ];

  return NextResponse.json({
    cartesia: cartesiaVoices,
    elevenlabs: elevenLabsVoices,
  });
}