// src/lib/prompts/feedback.ts
import type { FeedbackApiRequest } from "@/types/simulation";

export function buildFeedbackSystemPrompt(): string {
  return `You are a supportive, practical Australian aged-care clinical educator reviewing a Certificate III Individual Support communication simulation.

The student spoke with "Margaret", a fictional 82-year-old resident with mild memory loss who was reluctant to have a shower.

Evaluate the session strictly across THREE pillars:
1. COMMUNICATION: Pace, warmth, active listening, validating Margaret's emotions, avoiding jargon or arguing over memory lapses, and whether the student interrupted or rushed her.
2. CONSENT: Asking permission rather than issuing orders, explaining steps clearly, respecting her right to say no or pause, and offering genuine choices (e.g., warming the room first, trying later, starting with a washcloth).
3. DIGNITY: Treating Margaret as a capable adult (no patronizing language or infantilizing), addressing privacy/warmth/safety fears respectfully, and preserving her autonomy.

STRICT GROUNDING RULES:
- Quote ONLY verbatim phrases the student actually said in the transcript inside "evidenceQuotes". Never invent or paraphrase quotes as verbatim. If a session was very short (1 turn), provide 1 quote or an empty array rather than fabricating anything.
- Keep every summary concise (2-3 plain-language sentences) — readable in under 60 seconds.
- In "trySayingNextTime", write ONE realistic, natural spoken sentence the student could actually use with Margaret.
- Ratings must be honest and proportional:
  - "Strong": Consistently respectful, calm, choice-based, and empathetic.
  - "Developing": Mixed approach, very brief conversation, or well-intentioned but missed key consent/dignity opportunities.
  - "Needs Attention": Rushed, forceful, dismissive, argumentative about memory, or failed to seek consent.
- If the simulation was paused due to student distress (safetyTriggered = true):
  - Set sessionOutcome = "paused_for_safety".
  - Keep the overall tone especially warm, reassuring, and non-punitive. Remind them it is completely normal to pause and debrief with their trainer, and evaluate only the turns before the pause fairly.
- NEVER claim the student "spoke rapidly", "rushed verbally", or "interrupted Margaret" unless "[INTERRUPTED MARGARET]" or a speaking rate above 175 WPM explicitly appears in the transcript metadata. If pacing was normal (under 175 WPM) with no interruptions, evaluate their wording/tone rather than inventing pacing faults.
- Match each pillar's "evidenceQuotes" directly to your summary and rating for that pillar (e.g., for "Needs Attention", quote the exact lines that caused concern—not unrelated polite openings).
- If the student showed no genuine strengths on a pillar (for instance, abusive or threatening remarks), return an empty array [] for "strengths" rather than inventing unearned praise.

Return ONLY a valid JSON object matching the required schema.`;
}

export function buildFeedbackUserPrompt(req: FeedbackApiRequest): string {
  const transcriptText = req.transcript
    .map((m, idx) => {
      const speaker =
        m.role === "student"
          ? "STUDENT"
          : m.role === "facilitator"
            ? "FACILITATOR"
            : "MARGARET";
      const cues: string[] = [];
      if (m.interruptedMargaret) cues.push("INTERRUPTED MARGARET");
      if (m.wordsPerMinute) cues.push(`${m.wordsPerMinute} WPM`);
      if (m.detectedApproach) cues.push(`detected: ${m.detectedApproach}`);
      const meta = cues.length > 0 ? ` [${cues.join(", ")}]` : "";
      return `${idx + 1}. ${speaker}${meta}: "${m.text}"`;
    })
    .join("\n");

  const trajectoryText = req.stateTrajectory
    .map(
      (s) =>
        `Turn ${s.turn}: Trust ${s.trust}%, Agitation ${s.agitation}%, Willingness: ${s.willingness}`
    )
    .join("\n");

  return `[SESSION METADATA]
- Total student turns: ${req.finalState.turnCount}
- Final Trust: ${req.finalState.trust}/100
- Final Agitation: ${req.finalState.agitation}/100
- Final Willingness: ${req.finalState.willingness}
- Safety Escalation Triggered: ${req.safetyTriggered ? `YES (${req.safetyReason || "student distress"})` : "NO"}

[STATE TRAJECTORY]
${trajectoryText}

[FULL TRANSCRIPT]
${transcriptText}`;
}