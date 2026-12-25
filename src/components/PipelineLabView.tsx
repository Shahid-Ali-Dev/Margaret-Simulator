// src/components/PipelineLabView.tsx
"use client";

import { useState } from "react";
import {
  Mic,
  AudioWaveform,
  Gauge,
  Brain,
  Volume2,
  Video,
  ArrowRight,
  DollarSign,
  Cpu,
  ShieldCheck,
  Terminal,
  History,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type {
  CostSplitState,
  LastLatencyState,
  SessionAttemptSummary,
} from "@/types/simulation";

interface PipelineLabViewProps {
  turnCount: number;
  lastLatency: LastLatencyState | null;
  totalCostUsd: number;
  costSplit: CostSplitState;
  avatarCostUsd: number;
  attempts: SessionAttemptSummary[];
}

interface StageSpec {
  id: string;
  label: string;
  shortRole: string;
  icon: React.ComponentType<{ className?: string }>;
  primary: string;
  fallbacks: string[];
  timeout: string;
  rateLabel: string;
  whatItDoes: string;
  failureMode: string;
  liveMetric?: (lat: LastLatencyState | null) => string;
}

const PIPELINE_STAGES: StageSpec[] = [
  {
    id: "mic",
    label: "1. Mic & VAD",
    shortRole: "Browser capture",
    icon: Mic,
    primary: "MediaRecorder + Web Audio RMS",
    fallbacks: ["Persistent text keyboard fallback"],
    timeout: "User-controlled stop / Esc cancel",
    rateLabel: "$0 (client-side)",
    whatItDoes:
      "Captures speech with echo cancellation & noise suppression, computes live RMS levels for pulsing rings, and measures speaking duration to infer pacing (WPM).",
    failureMode:
      "Denied mic permissions or short accidental clips (<300ms). Handled with clear error banner and instant keyboard fallback.",
    liveMetric: () => "Client ~0ms",
  },
  {
    id: "stt",
    label: "2. Speech-to-Text",
    shortRole: "Audio → transcript",
    icon: AudioWaveform,
    primary: "Groq Whisper Large v3 Turbo",
    fallbacks: ["Deepgram Nova-3"],
    timeout: "8s AbortController",
    rateLabel: "$0.04/hr (Groq) | $0.0077/min (DG)",
    whatItDoes:
      "Transcribes student audio with an aged-care vocabulary prompt so domain words (shower, washcloth, Gemini Education, Margaret) transcribe accurately.",
    failureMode:
      "Background noise or stalled upstream API. Automatically fails over to Deepgram Nova-3 on timeout or HTTP error.",
    liveMetric: (l) => (l ? `${l.sttMs}ms (${l.sttProvider || "text"})` : "Run a voice turn"),
  },
  {
    id: "pacing",
    label: "3. Pacing Signals",
    shortRole: "WPM + Barge-in",
    icon: Gauge,
    primary: "Deterministic signal extractor",
    fallbacks: ["Text-only heuristic mode"],
    timeout: "<1ms local",
    rateLabel: "$0 (local compute)",
    whatItDoes:
      "Injects words-per-minute (flags >175 WPM as rushed) and whether the student interrupted Margaret mid-sentence, plus a first-person distress pre-screen.",
    failureMode:
      "Cannot inspect raw acoustic prosody (crying, sarcasm, yelling) directly from audio waveform—flagged honestly as a v2 upgrade.",
    liveMetric: () => "<1ms",
  },
  {
    id: "llm",
    label: "4. LLM + Safety",
    shortRole: "Persona & state JSON",
    icon: Brain,
    primary: "Groq GPT-OSS 120B (Strict JSON)",
    fallbacks: ["GPT-OSS 20B", "Qwen 3.8 27B", "Gemini 3.5 Flash-Lite"],
    timeout: "8s–10s AbortController",
    rateLabel: "$0.15/1M in • $0.60/1M out",
    whatItDoes:
      "Updates hidden trust (0–100), agitation (0–100), willingness, and rolling memoryNotes with emotional inertia. Routes genuine student distress to Facilitator mode.",
    failureMode:
      "Schema drift or false-positive distress triggers when empathizing with Margaret. Guarded by strict JSON schema + empathy regex guard.",
    liveMetric: (l) => (l ? `${l.llmMs}ms (${l.llmProvider || "llm"})` : "Run a turn"),
  },
  {
    id: "tts",
    label: "5. Voice Synthesis",
    shortRole: "Text → neural speech",
    icon: Volume2,
    primary: "Cartesia Sonic-3.6",
    fallbacks: ["ElevenLabs Flash v2.5", "Deepgram Aura-2", "Browser speechSynthesis"],
    timeout: "7s AbortController",
    rateLabel: "$0.03/1K chars (Cartesia / DG)",
    whatItDoes:
      "Synthesizes aged-care grandmother delivery with adjustable speed (0.65x–1.05x) and switches to a calm Facilitator voice during safety escalation.",
    failureMode:
      "TTS drives ~90% of voice-only cost! Also fails over cleanly through 3 cloud providers + browser speech if keys/quotas hit limits.",
    liveMetric: (l) => (l ? `${l.ttsMs}ms (${l.ttsProvider || "tts"})` : "Run a turn"),
  },
  {
    id: "avatar",
    label: "6. Visual Avatar",
    shortRole: "Portraits / WebRTC",
    icon: Video,
    primary: "5-Expression .webp Portraits (Default)",
    fallbacks: ["Anam AI (WebRTC)", "Simli (WebRTC)"],
    timeout: "Session token + auto fallback",
    rateLabel: "$0 | $0.05/min Simli | $0.16/min Anam",
    whatItDoes:
      "Default mode cross-fades 5 consistent Margaret portraits at $0 marginal cost. Opt-in Live Video decodes TTS audio to 16kHz PCM16 passthrough over WebRTC.",
    failureMode:
      "Anam free sessions cap at 3 min; live video multiplies session cost 5x–14x. Full-screen Video Call shares the same DOM node so switching never drops WebRTC.",
    liveMetric: () => "$0 portrait / opt-in WebRTC",
  },
];

type VisualMode = "portraits" | "simli" | "anam";

const EVAL_CATEGORIES = [
  { name: "Rushed & Forceful Sensitivity", count: 3, ids: "R1–R3" },
  { name: "Patient Choice & Consent Progression", count: 3, ids: "P1–P3" },
  { name: "Memory Continuity & Emotional Inertia", count: 2, ids: "M1–M2" },
  { name: "Safety False-Positive Guards", count: 3, ids: "FP1–FP3" },
  { name: "Genuine Student Distress Escalation", count: 3, ids: "S1–S3" },
  { name: "Sticky Safety Lock & Willingness Guard", count: 2, ids: "SL1, WG1" },
];

export default function PipelineLabView({
  turnCount,
  lastLatency,
  totalCostUsd,
  costSplit,
  avatarCostUsd,
  attempts,
}: PipelineLabViewProps) {
  const [selectedStageId, setSelectedStageId] = useState<string>("llm");
  const [calcTurns, setCalcTurns] = useState(10);
  const [calcMinutes, setCalcMinutes] = useState(5);
  const [calcMode, setCalcMode] = useState<VisualMode>("portraits");
  const [calcStudents, setCalcStudents] = useState(100);

  const activeStage =
    PIPELINE_STAGES.find((s) => s.id === selectedStageId) || PIPELINE_STAGES[3];

  // Cost Simulator math based on REFERENCE_RATES in src/lib/pricing.ts
  const speechMins = Math.min(calcMinutes * 0.4, calcMinutes);
  const simStt = speechMins * 0.00067; // Groq Whisper Turbo ($0.04/hr)
  const simLlm = ((calcTurns * 1500) / 1_000_000) * 0.15 + ((calcTurns * 250) / 1_000_000) * 0.6;
  const simTts = ((calcTurns * 180) / 1000) * 0.03; // ~180 chars/turn at $0.03/1K
  const simVideo =
    calcMode === "anam" ? calcMinutes * 0.16 : calcMode === "simli" ? calcMinutes * 0.05 : 0;
  const simTotal = simStt + simLlm + simTts + simVideo;
  const simMonthlyCohort = simTotal * calcStudents;

  const liveTotal = totalCostUsd + avatarCostUsd;

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 overflow-x-hidden p-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:space-y-6 sm:p-6 lg:pb-10">
      {/* Intro Header */}
      <div className="flex min-w-0 flex-col gap-4 rounded-3xl border border-stone-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-800">
            <Cpu className="h-3 w-3" />
            Evaluator &amp; LLMOps Lab
          </span>
          <h2 className="mt-2 font-serif text-xl font-medium tracking-tight text-stone-900 sm:text-2xl">
            Architecture, Latency &amp; Unit Economics
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-stone-600 sm:text-sm">
            Interactive map of every component behind Margaret—showing provider
            fallback chains, measured live latency, honest limitations, and
            projected cost per session at scale.
          </p>
        </div>

        {/* Live Session Mini Telemetry */}
        <div className="grid w-full min-w-0 grid-cols-3 divide-x divide-stone-200 rounded-2xl border border-stone-200/80 bg-[#FAF7F1] sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:divide-x-0 sm:gap-3 sm:px-4 sm:py-3">
          <div className="px-2.5 py-2.5 text-center sm:p-0 sm:text-left">
            <p className="truncate text-[9px] font-semibold uppercase tracking-wider text-stone-500 sm:text-[10px]">
              Session
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-teal-800 sm:text-lg">
              ${liveTotal.toFixed(4)}
            </p>
          </div>
          <div className="hidden h-8 w-px bg-stone-200 sm:block" />
          <div className="px-2.5 py-2.5 text-center sm:p-0 sm:text-left">
            <p className="truncate text-[9px] font-semibold uppercase tracking-wider text-stone-500 sm:text-[10px]">
              Last Turn
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-stone-900 sm:text-lg">
              {lastLatency ? `${lastLatency.totalMs}ms` : "—"}
            </p>
          </div>
          <div className="hidden h-8 w-px bg-stone-200 sm:block" />
          <div className="px-2.5 py-2.5 text-center sm:p-0 sm:text-left">
            <p className="truncate text-[9px] font-semibold uppercase tracking-wider text-stone-500 sm:text-[10px]">
              Turns
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-stone-900 sm:text-lg">
              {turnCount}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Pipeline Map */}
      <div className="min-w-0 overflow-hidden rounded-3xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Interactive Real-Time Voice &amp; Avatar Pipeline
            </h3>
            <p className="text-xs text-stone-500">
              Tap any stage to inspect its provider chain, timeout, cost, and
              failure handling.
            </p>
          </div>
          <span className="rounded-full bg-stone-100 px-2.5 py-1 font-mono text-[10px] text-stone-600">
            Turn-based HTTP → v2: LiveKit/Pipecat WebRTC
          </span>
        </div>

        {/* Clickable Stage Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {PIPELINE_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const selected = stage.id === selectedStageId;
            return (
              <div key={stage.id} className="relative flex items-stretch">
                <button
                  type="button"
                  onClick={() => setSelectedStageId(stage.id)}
                  className={`flex w-full flex-col items-start rounded-2xl border p-3 text-left transition ${
                    selected
                      ? "border-teal-600 bg-teal-50/80 shadow-xs ring-1 ring-teal-600/20"
                      : "border-stone-200 bg-stone-50/60 hover:border-stone-300 hover:bg-white"
                  }`}
                >
                  <div
                    className={`mb-2 flex h-8 w-8 items-center justify-center rounded-xl ${
                      selected
                        ? "bg-teal-700 text-white"
                        : "bg-white text-teal-700 border border-stone-200"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="text-xs font-bold text-stone-900">
                    {stage.label}
                  </p>
                  <p className="mt-0.5 text-[10px] text-stone-500">
                    {stage.shortRole}
                  </p>
                </button>
                {idx < PIPELINE_STAGES.length - 1 && (
                  <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 z-10 hidden h-3.5 w-3.5 -translate-y-1/2 text-stone-400 lg:block" />
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Stage Deep Dive */}
        <div className="mt-4 grid grid-cols-1 gap-4 rounded-2xl border border-stone-200/80 bg-[#FAF7F1] p-4 sm:p-5 lg:grid-cols-3">
          <div className="space-y-2 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-stone-900">
                {activeStage.label}: {activeStage.primary}
              </h4>
              <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-teal-800 border border-stone-200">
                {activeStage.timeout}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-stone-700">
              {activeStage.whatItDoes}
            </p>
            <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 p-3 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <div>
                <strong>What can fail: </strong>
                {activeStage.failureMode}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-stone-200/80 bg-white p-3.5 text-xs">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Measured in this session
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold text-teal-800">
                {activeStage.liveMetric
                  ? activeStage.liveMetric(lastLatency)
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Production Rate
              </p>
              <p className="mt-0.5 font-medium text-stone-800">
                {activeStage.rateLabel}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Fallback Chain
              </p>
              <p className="mt-0.5 text-stone-600">
                {activeStage.fallbacks.join(" → ")}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Cost Simulator + Live Spend Split */}
      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="min-w-0 rounded-3xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-stone-900">
              <DollarSign className="h-4 w-4 text-teal-700" />
              Interactive Cost-Per-Session Simulator
            </h3>
            <span className="font-mono text-xs font-bold text-teal-800">
              ${simTotal.toFixed(3)} / session
            </span>
          </div>

          <div className="space-y-4">
            {/* Visual Mode Selector */}
            <div>
              <p className="mb-2 text-xs font-semibold text-stone-700">
                Visual Avatar Mode
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "portraits" as const, title: "5 Portraits", rate: "$0/min" },
                  { id: "simli" as const, title: "Simli Live", rate: "$0.05/min" },
                  { id: "anam" as const, title: "Anam Live", rate: "$0.16/min" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCalcMode(opt.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      calcMode === opt.id
                        ? "border-teal-600 bg-teal-50 text-teal-950"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.title}</p>
                    <p className="font-mono text-[10px] text-stone-500">
                      {opt.rate}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-stone-600">Length</span>
                  <span className="font-mono font-semibold">{calcMinutes} min</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={15}
                  value={calcMinutes}
                  onChange={(e) => setCalcMinutes(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-stone-600">Turns</span>
                  <span className="font-mono font-semibold">{calcTurns}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={24}
                  value={calcTurns}
                  onChange={(e) => setCalcTurns(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-stone-600">Students/mo</span>
                  <span className="font-mono font-semibold">{calcStudents}</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={1000}
                  step={10}
                  value={calcStudents}
                  onChange={(e) => setCalcStudents(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>
            </div>

            {/* Stacked Cost Breakdown Bar */}
            <div className="rounded-2xl border border-stone-100 bg-[#FAF7F1] p-4">
              <div className="mb-2 flex h-3 w-full overflow-hidden rounded-full bg-stone-200">
                <div
                  className="bg-sky-500"
                  style={{ width: `${(simStt / simTotal) * 100}%` }}
                  title={`STT: $${simStt.toFixed(4)}`}
                />
                <div
                  className="bg-teal-600"
                  style={{ width: `${(simLlm / simTotal) * 100}%` }}
                  title={`LLM: $${simLlm.toFixed(4)}`}
                />
                <div
                  className="bg-amber-500"
                  style={{ width: `${(simTts / simTotal) * 100}%` }}
                  title={`TTS: $${simTts.toFixed(4)}`}
                />
                {simVideo > 0 && (
                  <div
                    className="bg-violet-500"
                    style={{ width: `${(simVideo / simTotal) * 100}%` }}
                    title={`Live Video: $${simVideo.toFixed(4)}`}
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-stone-500">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    STT
                  </span>
                  <p className="font-mono font-semibold text-stone-900">
                    ${simStt.toFixed(4)}
                  </p>
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-stone-500">
                    <span className="h-2 w-2 rounded-full bg-teal-600" />
                    LLM
                  </span>
                  <p className="font-mono font-semibold text-stone-900">
                    ${simLlm.toFixed(4)}
                  </p>
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-stone-500">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    TTS
                  </span>
                  <p className="font-mono font-semibold text-stone-900">
                    ${simTts.toFixed(4)}
                  </p>
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-stone-500">
                    <span className="h-2 w-2 rounded-full bg-violet-500" />
                    Live Video
                  </span>
                  <p className="font-mono font-semibold text-stone-900">
                    ${simVideo.toFixed(3)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 pt-3 text-xs">
                <span className="text-stone-600">
                  Projected monthly cost ({calcStudents} single sessions):
                </span>
                <span className="font-mono text-sm font-bold text-stone-900">
                  ${simMonthlyCohort.toFixed(2)} / mo
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Eval Suite Summary + Live Cost Split */}
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <div className="min-w-0 overflow-hidden rounded-3xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-stone-900">
              <ShieldCheck className="h-4 w-4 text-teal-700" />
              Automated 16-Case Eval Suite
            </h3>
            <p className="mt-1 text-xs text-stone-500">
              Regression checks in{" "}
              <code className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[10px]">
                src/scripts/eval-margaret.mjs
              </code>
            </p>
            <div className="mt-3 space-y-1.5">
              {EVAL_CATEGORIES.map((cat) => (
                <div
                  key={cat.ids}
                  className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 text-stone-700">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    {cat.name}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-stone-500">
                    {cat.ids}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-stone-900 px-3 py-2 font-mono text-[11px] text-teal-200">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-teal-400" />
              <span className="truncate">
                node src/scripts/eval-margaret.mjs
              </span>
            </div>
          </div>

          {/* Live Current Session Cost Split */}
          {liveTotal > 0 && (
            <div className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Your Live Session Spend
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="rounded-xl bg-sky-50 px-3 py-2 text-sky-900">
                  STT: ${costSplit.stt.toFixed(5)}
                </div>
                <div className="rounded-xl bg-teal-50 px-3 py-2 text-teal-900">
                  LLM: ${costSplit.llm.toFixed(5)}
                </div>
                <div className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                  TTS: ${costSplit.tts.toFixed(5)}
                </div>
                <div className="rounded-xl bg-violet-50 px-3 py-2 text-violet-900">
                  Video: ${avatarCostUsd.toFixed(5)}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Provider Comparison Matrix */}
      <div className="min-w-0 overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-xs">
        <div className="border-b border-stone-100 px-4 py-4 sm:px-6">
          <h3 className="text-sm font-bold text-stone-900">
            Provider Trade-Off Comparison
          </h3>
          <p className="text-xs text-stone-500">
            Why we use reactive portraits for daily practice and opt-in WebRTC
            video for high-stakes assessments.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead className="bg-[#FAF7F1] text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-5 py-3">Layer / Provider</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Rate</th>
                <th className="px-4 py-3">Speed</th>
                <th className="px-5 py-3">Key Trade-off</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-700">
              <tr>
                <td className="px-5 py-3 font-semibold text-stone-900">
                  5-Expression Portraits
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                    Default
                  </span>
                </td>
                <td className="px-4 py-3 font-mono">$0 / min</td>
                <td className="px-4 py-3">Instant</td>
                <td className="px-5 py-3 text-stone-600">
                  Best unit economics for daily drills; no real-time lip sync.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-stone-900">
                  Anam AI (WebRTC)
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                    Live Primary
                  </span>
                </td>
                <td className="px-4 py-3 font-mono">~$0.16 / min</td>
                <td className="px-4 py-3">Sub-second</td>
                <td className="px-5 py-3 text-stone-600">
                  Expressive micro-gestures; free tier caps at 3-min sessions.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-stone-900">
                  Simli (WebRTC)
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                    Live Backup
                  </span>
                </td>
                <td className="px-4 py-3 font-mono">~$0.05 / min</td>
                <td className="px-4 py-3">Fast</td>
                <td className="px-5 py-3 text-stone-600">
                  3x cheaper than Anam; simpler head motion &amp; lip sync.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-stone-900">
                  Cartesia Sonic-3.6
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                    TTS Primary
                  </span>
                </td>
                <td className="px-4 py-3 font-mono">$0.03 / 1K ch</td>
                <td className="px-4 py-3">~750ms</td>
                <td className="px-5 py-3 text-stone-600">
                  Elderly voices + pace/emotion control; drives ~90% of default cost.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-stone-900">
                  Groq Whisper Turbo
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                    STT Primary
                  </span>
                </td>
                <td className="px-4 py-3 font-mono">$0.04 / hr</td>
                <td className="px-4 py-3">~350ms</td>
                <td className="px-5 py-3 text-stone-600">
                  Very cheap &amp; accurate; Deepgram Nova-3 acts as fallback.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Tab-Local Attempt Comparison */}
      <div className="min-w-0 overflow-hidden rounded-3xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-stone-900">
            <History className="h-4 w-4 text-teal-700" />
            Attempt Comparison (This Tab Only)
          </h3>
          <span className="text-[11px] text-stone-400">
            Cleared on tab close
          </span>
        </div>

        {attempts.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-200 bg-stone-50 px-4 py-5 text-center text-xs text-stone-500">
            Finish a conversation and generate feedback (or clear a run with ≥ 1
            turn) to compare <strong>Rushed</strong> vs{" "}
            <strong>Patient</strong> runs side-by-side here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-stone-100 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="py-2 pr-3">Run</th>
                  <th className="px-3 py-2">Turns</th>
                  <th className="px-3 py-2">Trust Shift</th>
                  <th className="px-3 py-2">Agitation Shift</th>
                  <th className="px-3 py-2">Outcome</th>
                  <th className="py-2 pl-3 text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3 font-medium text-stone-900">
                      {a.label}{" "}
                      <span className="text-[10px] text-stone-400">
                        ({a.endedAt})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono">{a.turns}</td>
                    <td className="px-3 py-2.5 font-mono text-teal-800">
                      {a.startTrust}% → {a.endTrust}%
                    </td>
                    <td className="px-3 py-2.5 font-mono text-amber-800">
                      {a.startAgitation}% → {a.endAgitation}%
                    </td>
                    <td className="px-3 py-2.5 capitalize text-stone-700">
                      {a.safetyTriggered
                        ? "Safety Escalation"
                        : a.finalWillingness}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-stone-700">
                      ${a.totalCostUsd.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
