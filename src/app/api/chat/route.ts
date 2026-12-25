// src/app/api/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
import type {
  ChatApiRequest,
  ChatApiResponse,
  MargaretState,
  WillingnessLevel,
} from "@/types/simulation";
import { generateMargaretTurn } from "@/lib/llm/provider";

function clampScore(val: number): number {
  const num = Number.isFinite(val) ? val : 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeWillingness(
  suggested: WillingnessLevel,
  trust: number,
  agitation: number,
  detectedApproach: string,
  turnCount: number
): WillingnessLevel {
  // Deterministic bidirectional guardrail so Margaret's internal state never contradicts itself:
  // - Never fake agreement on turn 1 or at low trust
  // - Never stay "open" while deeply agitated
  // - Smoothly promote when sustained calm respect reaches high trust & low agitation
  if (agitation >= 65 || trust < 30) return "reluctant";
  if (detectedApproach === "rushed_forceful") {
    return trust < 50 ? "reluctant" : "hesitant";
  }
  if (turnCount >= 2 && trust >= 85 && agitation <= 20) {
    return "agreed";
  }
  if (suggested === "agreed" && (trust < 75 || turnCount < 2)) {
    return trust >= 60 ? "open" : "hesitant";
  }
  if (trust >= 70 && agitation <= 25 && suggested === "hesitant") {
    return "open";
  }
  if (suggested === "open" && trust < 55) {
    return "hesitant";
  }
  return suggested;
}

export async function POST(request: NextRequest) {
  const start = performance.now();

  try {
    const body = (await request.json()) as ChatApiRequest;

    if (!body?.studentMessage?.trim()) {
      return NextResponse.json(
        { error: "studentMessage is required." },
        { status: 400 }
      );
    }

    // Keep safety_escalation sticky once triggered until the session is explicitly reset
    if (body.currentState.mode === "safety_escalation") {
      const payload: ChatApiResponse = {
        mode: "safety_escalation",
        replyText:
          "This session is currently paused for your wellbeing. Please take your time and speak with your trainer or clinical supervisor before starting a fresh session.",
        detectedApproach: "student_distressed",
        updatedState: {
          ...body.currentState,
          mode: "safety_escalation",
          turnCount: body.currentState.turnCount + 1,
        },
        safetyReason: "Session remained paused after prior student distress escalation.",
        stateReasoning: "Safety pause remains active until reset.",
        metrics: {
          llmMs: Math.round(performance.now() - start),
          llmProvider: "guard/safety-lock",
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostUsd: 0,
        },
      };
      return NextResponse.json(payload);
    }

    const result = await generateMargaretTurn(body);
    const llmMs = Math.round(performance.now() - start);
    const { output } = result;

    // Pin the first 2 baseline scenario notes forever and keep the latest 10 dynamic notes!
    const existingNotes = body.currentState.memoryNotes || [];
    const pinnedNotes = existingNotes.slice(0, 2);
    const dynamicNotes = existingNotes.slice(2);
    const noteCandidate = output.newMemoryNote.trim();
    const fallbackNote =
      output.mode === "in_character" &&
      noteCandidate.length === 0 &&
      output.detectedApproach === "rushed_forceful"
        ? `Student sounded rushed or forceful on turn ${body.currentState.turnCount + 1}: "${body.studentMessage.trim().slice(0, 90)}"`
        : "";
    const finalNote = noteCandidate || fallbackNote;
    if (
      output.mode === "in_character" &&
      finalNote.length > 0 &&
      !existingNotes.some(
        (m) => m.trim().toLowerCase() === finalNote.toLowerCase()
      )
    ) {
      dynamicNotes.push(finalNote);
    }
    const updatedMemory = [...pinnedNotes, ...dynamicNotes.slice(-10)];

    const nextTrust =
      output.mode === "safety_escalation"
        ? body.currentState.trust
        : clampScore(body.currentState.trust + output.trustDelta);
    const nextAgitation =
      output.mode === "safety_escalation"
        ? body.currentState.agitation
        : clampScore(body.currentState.agitation + output.agitationDelta);
    const nextWillingness =
      output.mode === "safety_escalation"
        ? body.currentState.willingness
        : normalizeWillingness(
            output.willingness,
            nextTrust,
            nextAgitation,
            output.detectedApproach,
            body.currentState.turnCount + 1
          );

    const updatedState: MargaretState = {
      trust: nextTrust,
      agitation: nextAgitation,
      willingness: nextWillingness,
      memoryNotes: updatedMemory,
      mode: output.mode,
      turnCount: body.currentState.turnCount + 1,
    };

    const payload: ChatApiResponse = {
      mode: output.mode,
      replyText: output.replyText,
      detectedApproach: output.detectedApproach,
      updatedState,
      safetyReason: output.safetyReason,
      stateReasoning: output.stateReasoning,
      metrics: {
        llmMs,
        llmProvider: result.provider,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        estimatedCostUsd: result.estimatedCostUsd,
      },
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("[/api/chat] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate response.",
      },
      { status: 500 }
    );
  }
}