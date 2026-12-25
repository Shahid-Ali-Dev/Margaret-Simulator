// src/components/FeedbackReport.tsx
"use client";

import { useState } from "react";
import {
  MessageSquareHeart,
  FileCheck2,
  ShieldCheck,
  Quote,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  ArrowLeft,
} from "lucide-react";
import type {
  FeedbackRating,
  FeedbackReportData,
  PillarFeedback,
  StateSnapshot,
} from "@/types/simulation";
import TrajectoryChart from "@/components/TrajectoryChart";

interface FeedbackReportProps {
  report: FeedbackReportData;
  trajectory: StateSnapshot[];
  totalCostUsd: number;
  feedbackProvider: string;
  feedbackLatencyMs: number;
  onBackToTranscript: () => void;
  onStartNewSession: () => void;
}

const RATING_STYLES: Record<FeedbackRating, string> = {
  Strong: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Developing: "bg-amber-100 text-amber-800 border-amber-200",
  "Needs Attention": "bg-rose-100 text-rose-800 border-rose-200",
};

const OUTCOME_LABELS: Record<FeedbackReportData["sessionOutcome"], string> = {
  consent_gained: "Margaret Agreed to Proceed",
  progress_made: "Rapport Improved",
  remained_reluctant: "Margaret Remained Reluctant",
  paused_for_safety: "Paused for Student Support",
};

function PillarCard({
  title,
  icon,
  pillar,
}: {
  title: string;
  icon: React.ReactNode;
  pillar: PillarFeedback;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          {icon}
          <span>{title}</span>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${RATING_STYLES[pillar.rating]}`}
        >
          {pillar.rating}
        </span>
      </div>

      <p className="text-sm leading-relaxed text-stone-700">{pillar.summary}</p>

      {pillar.evidenceQuotes.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            From your conversation
          </p>
          {pillar.evidenceQuotes.map((q, idx) => (
            <div
              key={idx}
              className="flex gap-2 rounded-xl bg-stone-50 p-2.5 text-xs italic text-stone-700"
            >
              <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
              <span>&ldquo;{q}&rdquo;</span>
            </div>
          ))}
        </div>
      )}

      {pillar.strengths.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            What worked well
          </p>
          <ul className="space-y-1 text-xs text-stone-600">
            {pillar.strengths.map((s, idx) => (
              <li key={idx} className="flex gap-1.5">
                <span className="text-teal-600">•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto pt-4">
        <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
            Try saying next time
          </p>
          <p className="mt-1 text-xs leading-relaxed text-teal-950">
            &ldquo;{pillar.trySayingNextTime}&rdquo;
          </p>
        </div>
      </div>
    </div>
  );
}

export default function FeedbackReport({
  report,
  trajectory,
  totalCostUsd,
  feedbackProvider,
  feedbackLatencyMs,
  onBackToTranscript,
  onStartNewSession,
}: FeedbackReportProps) {
  const [copied, setCopied] = useState(false);

  const startSnap = trajectory[0];
  const endSnap = trajectory[trajectory.length - 1];

  async function handleCopySummary() {
    const text = [
      `Margaret Simulation — Session Feedback`,
      `Outcome: ${OUTCOME_LABELS[report.sessionOutcome]}`,
      `Trust: ${startSnap?.trust ?? 35}% -> ${endSnap?.trust ?? 35}% | Agitation: ${startSnap?.agitation ?? 40}% -> ${endSnap?.agitation ?? 40}%`,
      ``,
      `Overall: ${report.overallSummary}`,
      ``,
      `1. Communication (${report.communication.rating}): ${report.communication.summary}`,
      `   Try saying: "${report.communication.trySayingNextTime}"`,
      `2. Consent (${report.consent.rating}): ${report.consent.summary}`,
      `   Try saying: "${report.consent.trySayingNextTime}"`,
      `3. Dignity (${report.dignity.rating}): ${report.dignity.summary}`,
      `   Try saying: "${report.dignity.trySayingNextTime}"`,
      ``,
      `Key Takeaway: ${report.keyTakeaway}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS context
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {/* Top Action & Overview Card */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                {OUTCOME_LABELS[report.sessionOutcome]}
              </span>
              {startSnap && endSnap && (
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-700">
                  Trust {startSnap.trust}% → {endSnap.trust}% • Agitation{" "}
                  {startSnap.agitation}% → {endSnap.agitation}%
                </span>
              )}
            </div>
            <h2 className="text-xl font-semibold text-stone-900">
              End-of-Session Care Feedback
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">
              {report.overallSummary}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onBackToTranscript}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Review Transcript
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Summary
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onStartNewSession}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Session
            </button>
          </div>
        </div>

        {/* Key Takeaway Strip */}
        <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-stone-50 p-3.5 text-sm text-stone-800">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
          <div>
            <span className="font-semibold">Key takeaway for next practice: </span>
            <span>{report.keyTakeaway}</span>
          </div>
        </div>
      </div>

      <TrajectoryChart trajectory={trajectory} />

      {/* 3 Core Pillars Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <PillarCard
          title="Communication"
          icon={<MessageSquareHeart className="h-4 w-4 text-teal-700" />}
          pillar={report.communication}
        />
        <PillarCard
          title="Consent"
          icon={<FileCheck2 className="h-4 w-4 text-teal-700" />}
          pillar={report.consent}
        />
        <PillarCard
          title="Dignity"
          icon={<ShieldCheck className="h-4 w-4 text-teal-700" />}
          pillar={report.dignity}
        />
      </div>

      {/* Footer Note */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
        <span>
          Synthetic training feedback only • No student or resident data is
          saved.
        </span>
        <span>
          Feedback generated in {feedbackLatencyMs}ms ({feedbackProvider}) •
          Total est. session cost: ${totalCostUsd.toFixed(5)}
        </span>
      </div>
    </div>
  );
}