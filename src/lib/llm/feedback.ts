// src/lib/llm/feedback.ts
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type {
  FeedbackApiRequest,
  FeedbackRating,
  FeedbackReportData,
  PillarFeedback,
  SessionOutcome,
} from "@/types/simulation";
import {
  buildFeedbackSystemPrompt,
  buildFeedbackUserPrompt,
} from "@/lib/prompts/feedback";
import { estimateLlmCostUsd } from "@/lib/pricing";

const GROQ_PILLAR_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    rating: {
      type: "string",
      enum: ["Strong", "Developing", "Needs Attention"],
    },
    summary: { type: "string" },
    evidenceQuotes: { type: "array", items: { type: "string" } },
    strengths: { type: "array", items: { type: "string" } },
    trySayingNextTime: { type: "string" },
  },
  required: [
    "rating",
    "summary",
    "evidenceQuotes",
    "strengths",
    "trySayingNextTime",
  ],
};

const GROQ_FEEDBACK_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    overallSummary: { type: "string" },
    sessionOutcome: {
      type: "string",
      enum: [
        "consent_gained",
        "progress_made",
        "remained_reluctant",
        "paused_for_safety",
      ],
    },
    communication: GROQ_PILLAR_SCHEMA,
    consent: GROQ_PILLAR_SCHEMA,
    dignity: GROQ_PILLAR_SCHEMA,
    keyTakeaway: { type: "string" },
  },
  required: [
    "overallSummary",
    "sessionOutcome",
    "communication",
    "consent",
    "dignity",
    "keyTakeaway",
  ],
};

const GEMINI_PILLAR_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    rating: {
      type: Type.STRING,
      enum: ["Strong", "Developing", "Needs Attention"],
    },
    summary: { type: Type.STRING },
    evidenceQuotes: { type: Type.ARRAY, items: { type: Type.STRING } },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    trySayingNextTime: { type: Type.STRING },
  },
  required: [
    "rating",
    "summary",
    "evidenceQuotes",
    "strengths",
    "trySayingNextTime",
  ],
};

const GEMINI_FEEDBACK_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    overallSummary: { type: Type.STRING },
    sessionOutcome: {
      type: Type.STRING,
      enum: [
        "consent_gained",
        "progress_made",
        "remained_reluctant",
        "paused_for_safety",
      ],
    },
    communication: GEMINI_PILLAR_SCHEMA,
    consent: GEMINI_PILLAR_SCHEMA,
    dignity: GEMINI_PILLAR_SCHEMA,
    keyTakeaway: { type: Type.STRING },
  },
  required: [
    "overallSummary",
    "sessionOutcome",
    "communication",
    "consent",
    "dignity",
    "keyTakeaway",
  ],
};

function normalizeForQuoteMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "'")
    .replace(/[\u201c\u201d"]/g, "")
    .replace(/[^a-z0-9'\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isQuoteGroundedInStudentSpeech(
  quote: string,
  normalizedStudentLines: string[]
): boolean {
  const normQuote = normalizeForQuoteMatch(quote);
  if (normQuote.length < 4) return false;
  return normalizedStudentLines.some((line) => line.includes(normQuote));
}

function sanitizePillar(
  raw: Partial<PillarFeedback> | undefined,
  normalizedStudentLines: string[]
): PillarFeedback {
  const validRatings: FeedbackRating[] = [
    "Strong",
    "Developing",
    "Needs Attention",
  ];
  return {
    rating: validRatings.includes(raw?.rating as FeedbackRating)
      ? (raw?.rating as FeedbackRating)
      : "Developing",
    summary:
      typeof raw?.summary === "string" && raw.summary.trim()
        ? raw.summary.trim()
        : "Limited transcript data was available to fully evaluate this area.",
    evidenceQuotes: Array.isArray(raw?.evidenceQuotes)
      ? raw.evidenceQuotes
          .filter(
            (q): q is string =>
              typeof q === "string" &&
              q.trim().length > 0 &&
              isQuoteGroundedInStudentSpeech(q, normalizedStudentLines)
          )
          .slice(0, 2)
      : [],
    strengths: Array.isArray(raw?.strengths)
      ? raw.strengths
          .filter(
            (s): s is string => typeof s === "string" && s.trim().length > 0
          )
          .slice(0, 2)
      : [],
    trySayingNextTime:
      typeof raw?.trySayingNextTime === "string" &&
      raw.trySayingNextTime.trim()
        ? raw.trySayingNextTime.trim()
        : "Margaret, there is no rush at all—would you like me to warm the bathroom up first and check how you feel in ten minutes?",
  };
}

function sanitizeReport(
  raw: Partial<FeedbackReportData>,
  req: FeedbackApiRequest
): FeedbackReportData {
  const validOutcomes: SessionOutcome[] = [
    "consent_gained",
    "progress_made",
    "remained_reluctant",
    "paused_for_safety",
  ];

  const normalizedStudentLines = req.transcript
    .filter((m) => m.role === "student")
    .map((m) => normalizeForQuoteMatch(m.text));

  let sessionOutcome: SessionOutcome = req.safetyTriggered
    ? "paused_for_safety"
    : validOutcomes.includes(raw.sessionOutcome as SessionOutcome)
      ? (raw.sessionOutcome as SessionOutcome)
      : "progress_made";

  // Align outcome deterministically with final willingness
  if (!req.safetyTriggered && req.finalState.willingness === "agreed") {
    sessionOutcome = "consent_gained";
  } else if (
    !req.safetyTriggered &&
    req.finalState.willingness === "reluctant" &&
    sessionOutcome === "consent_gained"
  ) {
    sessionOutcome = "remained_reluctant";
  }

  return {
    overallSummary:
      typeof raw.overallSummary === "string" && raw.overallSummary.trim()
        ? raw.overallSummary.trim()
        : "You completed a practice conversation with Margaret. Review the three care pillars below for concrete next steps.",
    sessionOutcome,
    communication: sanitizePillar(raw.communication, normalizedStudentLines),
    consent: sanitizePillar(raw.consent, normalizedStudentLines),
    dignity: sanitizePillar(raw.dignity, normalizedStudentLines),
    keyTakeaway:
      typeof raw.keyTakeaway === "string" && raw.keyTakeaway.trim()
        ? raw.keyTakeaway.trim()
        : "Lead with warmth, validate Margaret's comfort concerns, and offer small choices before suggesting the shower.",
  };
}

interface FeedbackLlmResult {
  report: FeedbackReportData;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

async function runGroqFeedback(
  model: string,
  req: FeedbackApiRequest,
  supportsStrictSchema: boolean
): Promise<FeedbackLlmResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const schemaHint = supportsStrictSchema
    ? ""
    : `\n\nReturn JSON with exact keys: overallSummary, sessionOutcome, communication, consent, dignity (each with rating, summary, evidenceQuotes, strengths, trySayingNextTime), keyTakeaway.`;

  const isGptOss = model.startsWith("openai/gpt-oss");

  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: buildFeedbackSystemPrompt() + schemaHint },
      { role: "user", content: buildFeedbackUserPrompt(req) },
    ],
    temperature: 0.3,
    max_completion_tokens: 1200,
    response_format: supportsStrictSchema
      ? {
          type: "json_schema",
          json_schema: {
            name: "session_feedback_report",
            strict: true,
            schema: GROQ_FEEDBACK_JSON_SCHEMA,
          },
        }
      : { type: "json_object" },
  };

  if (isGptOss) {
    body.reasoning_effort = "low";
    body.include_reasoning = false;
  } else if (model.startsWith("qwen/")) {
    body.reasoning_format = "hidden";
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq feedback ${model} failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error(`Empty Groq feedback from ${model}`);

    const parsed = JSON.parse(content) as Partial<FeedbackReportData>;
    const inputTokens = data?.usage?.prompt_tokens ?? 0;
    const outputTokens = data?.usage?.completion_tokens ?? 0;

    return {
      report: sanitizeReport(parsed, req),
      provider: `groq/${model}`,
      inputTokens,
      outputTokens,
      estimatedCostUsd: estimateLlmCostUsd(model, inputTokens, outputTokens),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function runGeminiBackupFeedback(
  model: string,
  req: FeedbackApiRequest
): Promise<FeedbackLlmResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  const ai = new GoogleGenAI({ apiKey });
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error(`Gemini feedback ${model} timed out after 12000ms`)),
      12000
    )
  );

  const response = await Promise.race([
    ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: buildFeedbackUserPrompt(req) }] }],
      config: {
        systemInstruction: buildFeedbackSystemPrompt(),
        responseMimeType: "application/json",
        responseSchema: GEMINI_FEEDBACK_SCHEMA,
        temperature: 0.3,
      },
    }),
    timeoutPromise,
  ]);

  const rawText = response.text;
  if (!rawText) throw new Error(`Empty feedback response from ${model}`);

  const parsed = JSON.parse(rawText) as Partial<FeedbackReportData>;
  const inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;

  return {
    report: sanitizeReport(parsed, req),
    provider: `gemini/${model}`,
    inputTokens,
    outputTokens,
    estimatedCostUsd: estimateLlmCostUsd(model, inputTokens, outputTokens),
  };
}

export async function generateFeedbackReport(
  req: FeedbackApiRequest
): Promise<FeedbackLlmResult> {
  const attempts: Array<{ name: string; fn: () => Promise<FeedbackLlmResult> }> =
    [
      {
        name: "groq/openai/gpt-oss-120b",
        fn: () => runGroqFeedback("openai/gpt-oss-120b", req, true),
      },
      {
        name: "groq/openai/gpt-oss-20b",
        fn: () => runGroqFeedback("openai/gpt-oss-20b", req, true),
      },
      {
        name: "groq/qwen/qwen3.8-27b",
        fn: () => runGroqFeedback("qwen/qwen3.8-27b", req, false),
      },
      {
        name: "gemini/gemini-3.5-flash-lite",
        fn: () =>
          runGeminiBackupFeedback(
            process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite",
            req
          ),
      },
    ];

  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      return await attempt.fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${attempt.name}: ${msg}`);
      console.warn(`[Feedback Fallback] ${attempt.name} failed:`, msg);
    }
  }

  throw new Error(`All feedback LLM providers failed:\n${errors.join("\n")}`);
}