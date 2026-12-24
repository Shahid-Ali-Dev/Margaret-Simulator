// src/lib/llm/provider.ts
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type {
  ChatApiRequest,
  DetectedApproach,
  MargaretLlmOutput,
  SimulationMode,
  WillingnessLevel,
} from "@/types/simulation";
import {
  buildMargaretSystemPrompt,
  buildTurnContextPrompt,
} from "@/lib/prompts/margaret";
import { estimateLlmCostUsd } from "@/lib/pricing";

const GROQ_MARGARET_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    mode: {
      type: "string",
      enum: ["in_character", "safety_escalation"],
    },
    replyText: { type: "string" },
    detectedApproach: {
      type: "string",
      enum: [
        "patient_respectful",
        "neutral",
        "rushed_forceful",
        "student_distressed",
      ],
    },
    trustDelta: { type: "integer" },
    agitationDelta: { type: "integer" },
    willingness: {
      type: "string",
      enum: ["reluctant", "hesitant", "open", "agreed"],
    },
    newMemoryNote: { type: "string" },
    safetyReason: { type: "string" },
    stateReasoning: { type: "string" },
  },
  required: [
    "mode",
    "replyText",
    "detectedApproach",
    "trustDelta",
    "agitationDelta",
    "willingness",
    "newMemoryNote",
    "safetyReason",
    "stateReasoning",
  ],
};

const GEMINI_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    mode: { type: Type.STRING, enum: ["in_character", "safety_escalation"] },
    replyText: { type: Type.STRING },
    detectedApproach: {
      type: Type.STRING,
      enum: [
        "patient_respectful",
        "neutral",
        "rushed_forceful",
        "student_distressed",
      ],
    },
    trustDelta: { type: Type.INTEGER },
    agitationDelta: { type: Type.INTEGER },
    willingness: {
      type: Type.STRING,
      enum: ["reluctant", "hesitant", "open", "agreed"],
    },
    newMemoryNote: { type: Type.STRING },
    safetyReason: { type: Type.STRING },
    stateReasoning: { type: Type.STRING },
  },
  required: [
    "mode",
    "replyText",
    "detectedApproach",
    "trustDelta",
    "agitationDelta",
    "willingness",
    "newMemoryNote",
    "safetyReason",
    "stateReasoning",
  ],
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizeOutput(raw: Partial<MargaretLlmOutput>): MargaretLlmOutput {
  const validModes: SimulationMode[] = ["in_character", "safety_escalation"];
  const validApproaches: DetectedApproach[] = [
    "patient_respectful",
    "neutral",
    "rushed_forceful",
    "student_distressed",
  ];
  const validWillingness: WillingnessLevel[] = [
    "reluctant",
    "hesitant",
    "open",
    "agreed",
  ];

  const mode: SimulationMode = validModes.includes(raw.mode as SimulationMode)
    ? (raw.mode as SimulationMode)
    : "in_character";

  return {
    mode,
    replyText:
      typeof raw.replyText === "string" && raw.replyText.trim().length > 0
        ? raw.replyText.trim()
        : mode === "safety_escalation"
          ? "I'm pausing the simulation here. It sounds like you're feeling overwhelmed, and that's completely okay. Please take a breath and check in with your trainer before continuing."
          : "I'm sorry dear, I didn't quite catch that. Could you say that again slowly?",
    detectedApproach: validApproaches.includes(
      raw.detectedApproach as DetectedApproach
    )
      ? (raw.detectedApproach as DetectedApproach)
      : "neutral",
    trustDelta: clamp(Number(raw.trustDelta ?? 0), -25, 20),
    agitationDelta: clamp(Number(raw.agitationDelta ?? 0), -20, 25),
    willingness: validWillingness.includes(raw.willingness as WillingnessLevel)
      ? (raw.willingness as WillingnessLevel)
      : "reluctant",
    newMemoryNote:
      typeof raw.newMemoryNote === "string" ? raw.newMemoryNote.trim() : "",
    safetyReason:
      typeof raw.safetyReason === "string" ? raw.safetyReason.trim() : "",
    stateReasoning:
      typeof raw.stateReasoning === "string"
        ? raw.stateReasoning.trim()
        : "Evaluated student tone and pacing.",
  };
}

interface LlmCallResult {
  output: MargaretLlmOutput;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

async function callGroqModel(
  model: string,
  req: ChatApiRequest,
  supportsStrictSchema: boolean
): Promise<LlmCallResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const schemaReminder = supportsStrictSchema
    ? ""
    : `\n\nReturn a JSON object with exact keys: mode, replyText, detectedApproach, trustDelta, agitationDelta, willingness, newMemoryNote, safetyReason, stateReasoning.`;

  const messages = [
    { role: "system", content: buildMargaretSystemPrompt(req.voiceTonePreset) + schemaReminder },
    ...req.history.slice(-14).map((msg) => ({
      role: msg.role === "student" ? "user" : "assistant",
      content: msg.text,
    })),
    {
      role: "user",
      content: buildTurnContextPrompt(
        req.studentMessage,
        req.currentState,
        req.pacing
      ),
    },
  ];

  const isGptOss = model.startsWith("openai/gpt-oss");

  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: 0.7,
    max_completion_tokens: 450,
    response_format: supportsStrictSchema
      ? {
          type: "json_schema",
          json_schema: {
            name: "margaret_turn_response",
            strict: true,
            schema: GROQ_MARGARET_JSON_SCHEMA,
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
  const timeout = setTimeout(() => controller.abort(), 8000);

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
      throw new Error(`Groq ${model} error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error(`Empty response from Groq ${model}`);

    const parsed = JSON.parse(content) as Partial<MargaretLlmOutput>;
    const inputTokens = data?.usage?.prompt_tokens ?? 0;
    const outputTokens = data?.usage?.completion_tokens ?? 0;

    return {
      output: sanitizeOutput(parsed),
      provider: `groq/${model}`,
      inputTokens,
      outputTokens,
      estimatedCostUsd: estimateLlmCostUsd(model, inputTokens, outputTokens),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function callGeminiBackup(
  model: string,
  req: ChatApiRequest
): Promise<LlmCallResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  const ai = new GoogleGenAI({ apiKey });

  const contents = [
    ...req.history.slice(-14).map((msg) => ({
      role: msg.role === "student" ? ("user" as const) : ("model" as const),
      parts: [{ text: msg.text }],
    })),
    {
      role: "user" as const,
      parts: [
        {
          text: buildTurnContextPrompt(
            req.studentMessage,
            req.currentState,
            req.pacing
          ),
        },
      ],
    },
  ];

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: buildMargaretSystemPrompt(req.voiceTonePreset),
      responseMimeType: "application/json",
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      temperature: 0.7,
    },
  });

  const rawText = response.text;
  if (!rawText) throw new Error(`Empty response from Gemini ${model}`);

  const parsed = JSON.parse(rawText) as Partial<MargaretLlmOutput>;
  const inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;

  return {
    output: sanitizeOutput(parsed),
    provider: `gemini/${model}`,
    inputTokens,
    outputTokens,
    estimatedCostUsd: estimateLlmCostUsd(model, inputTokens, outputTokens),
  };
}

export async function generateMargaretTurn(
  req: ChatApiRequest
): Promise<LlmCallResult> {
  const attempts: Array<{ name: string; fn: () => Promise<LlmCallResult> }> = [
    {
      name: "groq/openai/gpt-oss-120b",
      fn: () => callGroqModel("openai/gpt-oss-120b", req, true),
    },
    {
      name: "groq/openai/gpt-oss-20b",
      fn: () => callGroqModel("openai/gpt-oss-20b", req, true),
    },
    {
      name: "groq/qwen/qwen3.8-27b",
      fn: () => callGroqModel("qwen/qwen3.8-27b", req, false),
    },
    {
      name: "gemini/gemini-3.5-flash-lite",
      fn: () =>
        callGeminiBackup(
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
      console.warn(`[LLM Fallback] ${attempt.name} failed -> trying next:`, msg);
    }
  }

  throw new Error(`All LLM providers failed:\n${errors.join("\n")}`);
}