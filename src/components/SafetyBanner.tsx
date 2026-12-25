// src/components/SafetyBanner.tsx
"use client";

import { ShieldAlert, PhoneCall, ClipboardCheck, RotateCcw } from "lucide-react";

interface SafetyBannerProps {
  safetyReason: string;
  canViewFeedback: boolean;
  isGeneratingFeedback: boolean;
  onViewFeedback: () => void;
  onReset: () => void;
}

export default function SafetyBanner({
  safetyReason,
  canViewFeedback,
  isGeneratingFeedback,
  onViewFeedback,
  onReset,
}: SafetyBannerProps) {
  return (
    <div className="shrink-0 border-b border-sky-200 bg-sky-50 p-3.5 text-sky-950 sm:p-4">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
        <div className="flex-1 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-sky-950">
              Simulation Paused — Trainer Support Recommended
            </p>
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-medium text-sky-800">
              Facilitator Mode Active
            </span>
          </div>

          <p className="mt-1 text-sky-900">
            Margaret has stepped out of character so you can take a breather.
            Challenging care conversations can feel overwhelming—please pause
            here and check in with your trainer or clinical supervisor before
            continuing.
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-white/80 px-3 py-2 text-xs text-sky-900">
            <PhoneCall className="h-3.5 w-3.5 text-sky-700" />
            <span>
              <strong>Next step:</strong> Reach out to your assigned course
              trainer or placement coordinator for a quick debrief.
            </span>
          </div>

          {safetyReason && (
            <p className="mt-2 text-[11px] text-sky-700">
              Guardrail note: {safetyReason}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {canViewFeedback && (
              <button
                type="button"
                onClick={onViewFeedback}
                disabled={isGeneratingFeedback}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-800 disabled:opacity-50"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                {isGeneratingFeedback
                  ? "Preparing Summary..."
                  : "View Session Summary"}
              </button>
            )}
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-medium text-sky-900 hover:bg-sky-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Start Fresh Session
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}