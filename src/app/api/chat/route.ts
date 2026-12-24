// src/app/api/chat/route.ts
import { NextRequest, NextResponse } from "next/server";
import type {
  ChatApiRequest,
  ChatApiResponse,
  MargaretState,
} from "@/types/simulation";
import { generateMargaretTurn } from "@/lib/llm/provider";

function clampScore(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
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

    const result = await generateMargaretTurn(body);
    const llmMs = Math.round(performance.now() - start);
    const { output } = result;

    const updatedMemory = [...body.currentState.memoryNotes];
    if (
      output.newMemoryNote &&
      !updatedMemory.some(
        (m) => m.toLowerCase() === output.newMemoryNote.toLowerCase()
      )
    ) {
      updatedMemory.push(output.newMemoryNote);
    }

    const updatedState: MargaretState = {
      trust:
        output.mode === "safety_escalation"
          ? body.currentState.trust
          : clampScore(body.currentState.trust + output.trustDelta),
      agitation:
        output.mode === "safety_escalation"
          ? body.currentState.agitation
          : clampScore(body.currentState.agitation + output.agitationDelta),
      willingness:
        output.mode === "safety_escalation"
          ? body.currentState.willingness
          : output.willingness,
      memoryNotes: updatedMemory.slice(-10), // Keep context crisp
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