// src/components/ScenarioBriefModal.tsx
"use client";

import { useEffect } from "react";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import {
  Mic,
  VolumeX,
  MessageSquareHeart,
  FileCheck2,
  ShieldCheck,
  Clock,
  ShieldAlert,
  X,
} from "lucide-react";

interface ScenarioBriefModalProps {
  onStartWithVoice: () => void;
  onClose: () => void;
}

export default function ScenarioBriefModal({
  onStartWithVoice,
  onClose,
}: ScenarioBriefModalProps) {
  useBodyScrollLock(true);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-stone-200/80 bg-white shadow-2xl animate-sheet-up sm:rounded-3xl sm:animate-call-in"
      >
        {/* Top Hero Strip */}
        <div className="relative bg-gradient-to-br from-[#0F766E] via-[#0D655E] to-[#083F3A] px-5 py-5 text-white sm:px-7 sm:py-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scenario brief"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-teal-50 transition hover:bg-white/20 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mb-3 flex flex-wrap items-center gap-2 pr-9 text-[11px] font-medium text-teal-100">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur">
              <Clock className="h-3.5 w-3.5" />
              Gemini Education • Care Suite 204B • 9:15 AM
            </span>
            <span className="rounded-full bg-emerald-400/20 px-3 py-1 text-emerald-100">
              Voice &amp; Video Call Sim
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-white/30 shadow-lg sm:h-20 sm:w-20">
              <img
                src="/avatars/margaret/guarded.webp"
                alt="Margaret, 82"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-2xl font-medium tracking-tight sm:text-3xl">
                Meet Margaret, 82
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-teal-50/90 sm:text-sm">
                Former primary school librarian living with mild memory loss.
                She feels chilly and is reluctant to take a shower today.
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="safe-pb space-y-4 p-5 sm:space-y-5 sm:p-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Your Role &amp; Objective
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-700">
              Speak naturally as a trainee care worker. Build rapport, listen to
              her concerns, and support her to freshen up at her own pace.
              Margaret responds dynamically to both <strong>your words</strong>{" "}
              and <strong>your pacing</strong> (rushing or interrupting will
              make her defensive).
            </p>
          </div>

          {/* 3 Evaluated Pillars */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5">
              <MessageSquareHeart className="mb-2 h-4 w-4 text-teal-700" />
              <p className="text-xs font-semibold text-stone-900">
                Communication
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-stone-600">
                Calm pace, active listening, validating feelings without
                arguing.
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5">
              <FileCheck2 className="mb-2 h-4 w-4 text-teal-700" />
              <p className="text-xs font-semibold text-stone-900">Consent</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-stone-600">
                Asking permission, offering choices, respecting her right to
                pause.
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5">
              <ShieldCheck className="mb-2 h-4 w-4 text-teal-700" />
              <p className="text-xs font-semibold text-stone-900">Dignity</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-stone-600">
                Preserving privacy, warmth, and independence as a capable adult.
              </p>
            </div>
          </div>

          {/* Safety + Privacy Callout */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-sky-100 bg-sky-50/70 px-4 py-3 text-xs text-sky-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
            <p className="leading-relaxed">
              <strong>Student wellbeing &amp; privacy:</strong> If you ever feel
              overwhelmed, say so—the simulation will immediately pause and
              switch to Facilitator support. All data is synthetic and cleared
              when you close this tab.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
            >
              <VolumeX className="h-4 w-4" />
              Enter silently (text/mic ready)
            </button>

            <button
              type="button"
              onClick={onStartWithVoice}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-teal-900/15 transition hover:bg-teal-800 active:scale-[0.99]"
            >
              <Mic className="h-4 w-4" />
              Start Simulation with Voice
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}