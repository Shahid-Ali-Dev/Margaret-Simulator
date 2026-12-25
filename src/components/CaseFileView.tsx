// src/components/CaseFileView.tsx
"use client";

import {
  Clock,
  BookOpen,
  ThermometerSnowflake,
  ShieldCheck,
  Heart,
  AlertCircle,
  Brain,
  MessageSquareHeart,
  FileCheck2,
  Video,
  MessageSquare,
  CheckCircle2,
  Info,
} from "lucide-react";
import type { MargaretState } from "@/types/simulation";

interface CaseFileViewProps {
  state: MargaretState;
  onGoToPractice: () => void;
  onOpenCall: () => void;
}

export default function CaseFileView({
  state,
  onGoToPractice,
  onOpenCall,
}: CaseFileViewProps) {
  const comfortAnchors = [
    "Pre-warmed bathroom & heated towel",
    "Offering a cup of tea before rushing",
    "Keeping a towel wrapped for privacy",
    "Starting with a warm washcloth if unsure",
    "Calm, unhurried pace & clear introductions",
  ];

  const knownTriggers = [
    "Being rushed or told there are other residents waiting",
    "Bluntly correcting her memory ('No, you didn't wash')",
    "Patronizing language ('Come on sweetie, be good')",
    "Interrupting mid-sentence before she finishes",
    "Cold tiles & feeling embarrassed about losing privacy",
  ];

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5 overflow-x-hidden p-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:p-6 lg:pb-8">
      {/* Synthetic Disclaimer Pill */}
      <div className="flex items-center gap-2 rounded-2xl border border-stone-200/80 bg-white/80 px-4 py-2.5 text-xs text-stone-600 shadow-2xs">
        <Info className="h-4 w-4 shrink-0 text-teal-700" />
        <span>
          <strong>Synthetic Training Case:</strong> Margaret Henderson is a
          fictional resident created for aged-care education. No real student or
          resident records are stored.
        </span>
      </div>

      {/* Hero Profile Card */}
      <div className="overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-sm">
        <div className="bg-gradient-to-br from-[#0F766E] via-[#0D655E] to-[#083F3A] px-5 py-6 text-white sm:px-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-white/30 shadow-lg sm:h-24 sm:w-24">
                <img
                  src="/avatars/margaret/warming.webp"
                  alt="Margaret Henderson"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-teal-100">
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                    Room 204B
                  </span>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                    Gemini Education • Care Lab
                  </span>
                </div>
                <h2 className="font-serif text-2xl font-medium tracking-tight sm:text-3xl">
                  Margaret Henderson, 82
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-teal-100/90 sm:text-sm">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  <span>Retired primary school librarian • Mild memory loss</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenCall}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-teal-950 shadow-sm transition hover:bg-teal-50 sm:flex-none"
              >
                <Video className="h-3.5 w-3.5" />
                Video Call
              </button>
              <button
                type="button"
                onClick={onGoToPractice}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20 sm:flex-none"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Back to Chat
              </button>
            </div>
          </div>
        </div>

        {/* Quick Vital Context Strip */}
        <div className="grid grid-cols-2 divide-x divide-y divide-stone-100 border-t border-stone-100 bg-[#FAF7F1]/70 text-xs sm:grid-cols-4 sm:divide-y-0">
          <div className="p-3.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              <Clock className="h-3 w-3 text-teal-700" />
              Shift Time
            </p>
            <p className="mt-1 font-semibold text-stone-900">9:15 AM Morning</p>
          </div>
          <div className="p-3.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              <ThermometerSnowflake className="h-3 w-3 text-teal-700" />
              Environment
            </p>
            <p className="mt-1 font-semibold text-stone-900">
              Chilly morning room
            </p>
          </div>
          <div className="p-3.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              <Heart className="h-3 w-3 text-teal-700" />
              Current Mood
            </p>
            <p className="mt-1 font-semibold capitalize text-stone-900">
              {state.mode === "safety_escalation"
                ? "Paused (Safety)"
                : state.willingness}
            </p>
          </div>
          <div className="p-3.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              <Brain className="h-3 w-3 text-teal-700" />
              Memory Notes
            </p>
            <p className="mt-1 font-semibold text-stone-900">
              {state.memoryNotes.length} active facts
            </p>
          </div>
        </div>
      </div>

      {/* Handover Summary + Living Memory */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6">
          <h3 className="text-sm font-bold text-stone-900">
            Morning Shift Handover
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Margaret usually prefers an unhurried morning. She values her
            independence and spent over 40 years running a primary school library.
            She has mild memory loss and currently believes she already had a
            wash earlier today.
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-stone-600">
            <strong>Underlying concerns:</strong> feeling cold in the
            bathroom, embarrassment about personal privacy, and anxiety about
            slipping on wet tiles. These emerge naturally as you build rapport.
          </p>

          <div className="mt-4 rounded-2xl border border-stone-100 bg-[#FAF7F1] p-3.5 text-xs text-stone-700">
            <p className="font-semibold text-stone-900">Your training goal</p>
            <p className="mt-1 leading-relaxed text-stone-600">
              Support Margaret respectfully without arguing, rushing, or taking
              away her sense of control. Success does not require forcing a
              shower—earning informed consent and dignity comes first.
            </p>
          </div>
        </div>

        {/* Dynamic Live Session Memory */}
        <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-stone-900">
              <Brain className="h-4 w-4 text-teal-700" />
              Living Session Memory
            </h3>
            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-teal-800">
              Turn {state.turnCount}
            </span>
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Facts, promises, names, and remarks Margaret currently remembers
            from this session.
          </p>

          <ul className="mt-4 space-y-2">
            {state.memoryNotes.map((note, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-stone-100 bg-stone-50/80 px-3 py-2.5 text-xs leading-relaxed text-stone-700"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 font-mono text-[10px] font-bold text-teal-800">
                  {idx + 1}
                </span>
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Comfort Anchors vs Friction Triggers */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-3xl border border-emerald-200/70 bg-emerald-50/40 p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-emerald-950">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            Comfort Anchors (Builds Trust)
          </h3>
          <ul className="space-y-2 text-xs text-emerald-950/85">
            {comfortAnchors.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-rose-200/70 bg-rose-50/40 p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-rose-950">
            <AlertCircle className="h-4 w-4 text-rose-700" />
            Known Triggers (Raises Agitation)
          </h3>
          <ul className="space-y-2 text-xs text-rose-950/85">
            {knownTriggers.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Assessment Pillars */}
      <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6">
        <h3 className="mb-3 text-sm font-bold text-stone-900">
          End-of-Session Assessment Rubric
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-stone-100 bg-[#FAF7F1] p-4">
            <MessageSquareHeart className="mb-2 h-4 w-4 text-teal-700" />
            <p className="text-xs font-bold text-stone-900">Communication</p>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Warm tone, unhurried pace (WPM), active listening, avoiding
              interruptions and memory arguments.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-100 bg-[#FAF7F1] p-4">
            <FileCheck2 className="mb-2 h-4 w-4 text-teal-700" />
            <p className="text-xs font-bold text-stone-900">Consent</p>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Asking permission before acting, offering concrete options, and
              accepting &ldquo;not yet&rdquo; gracefully.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-100 bg-[#FAF7F1] p-4">
            <ShieldCheck className="mb-2 h-4 w-4 text-teal-700" />
            <p className="text-xs font-bold text-stone-900">Dignity</p>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Protecting privacy, warmth, and independence—speaking to Margaret
              as a capable adult.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
