// src/app/api/feedback/route.ts
import { NextRequest, NextResponse } from "next/server";
import type {
  FeedbackApiRequest,
  FeedbackApiResponse,
} from "@/types/simulation";
import { generateFeedbackReport } from "@/lib/llm/feedback";

export async function POST(request: NextRequest) {
  const start = performance.now();

  try {
    const body = (await request.json()) as FeedbackApiRequest;

    const studentTurns =
      body?.transcript?.filter((m) => m.role === "student") ?? [];
    if (studentTurns.length === 0) {
      return NextResponse.json(
        {
          error:
            "Complete at least one turn with Margaret before generating feedback.",
        },
        { status: 400 }
      );
    }

    const result = await generateFeedbackReport(body);
    const llmMs = Math.round(performance.now() - start);

    const payload: FeedbackApiResponse = {
      report: result.report,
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
    console.error("[/api/feedback] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate session feedback.",
      },
      { status: 500 }
    );
  }
}