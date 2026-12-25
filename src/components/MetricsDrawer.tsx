// src/components/MetricsDrawer.tsx
"use client";

import { useEffect } from "react";
import {
  X,
  HeartHandshake,
  Brain,
  Activity,
  DollarSign,
  Cpu,
} from "lucide-react";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import type { MargaretState } from "@/types/simulation";

export interface CostBreakdown {
  stt: number;
  llm: number;
  tts: number;
  avatar: number;
}

interface LastLatency {
  sttMs: number;
  llmMs: number;
  ttsMs: number;
  totalMs: number;
  sttProvider?: string;
  llmProvider?: string;
  ttsProvider?: string;
}

interface MetricsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  state: MargaretState;
  lastReasoning: string;
  lastLatency: LastLatency | null;
  totalCostUsd: number;
  costBreakdown: CostBreakdown;
}

export default function MetricsDrawer({
  isOpen,
  onClose,
  state,
  lastReasoning,
  lastLatency,
  totalCostUsd,
  costBreakdown,
}: MetricsDrawerProps) {
  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSafety = state.mode === "safety_escalation";
  const totalMs = Math.max(lastLatency?.totalMs || 1, 1);
  const sttPct = lastLatency ? Math.round((lastLatency.sttMs / totalMs) * 100) : 0;
  const llmPct = lastLatency ? Math.round((lastLatency.llmMs / totalMs) * 100) : 0;
  const ttsPct = lastLatency
    ? Math.max(0, 100 - sttPct - llmPct)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end overflow-hidden bg-stone-950/45 backdrop-blur-[2px] sm:flex-row sm:justify-end">
      {/* Backdrop click to close */}
      <div className="flex-1 touch-none" onClick={onClose} />

      <aside className="safe-pb flex max-h-[88dvh] w-full flex-col rounded-t-3xl border-t border-stone-200 bg-white shadow-2xl animate-sheet-up sm:h-full sm:max-h-none sm:max-w-md sm:rounded-none sm:border-l sm:border-t-0 sm:animate-drawer-in">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-stone-300" />
        </div>
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-teal-700" />
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                LLMOps &amp; State Inspector
              </h3>
              <p className="text-[11px] text-stone-500">
                Live latency, unit economics &amp; persona state
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="studio-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {/* Unit Economics & Latency */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                <DollarSign className="h-3.5 w-3.5 text-teal-700" />
                Session Unit Economics
              </span>
              <span className="font-mono text-sm font-bold text-teal-800">
                ${totalCostUsd.toFixed(5)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-white p-2.5 border border-stone-200/70">
                <p className="text-[11px] text-stone-500">Turns Completed</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-stone-900">
                  {state.turnCount}
                </p>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-stone-200/70">
                <p className="text-[11px] text-stone-500">Last Turn Total</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-stone-900">
                  {lastLatency ? `${lastLatency.totalMs} ms` : "—"}
                </p>
              </div>
            </div>

            {/* Cumulative Cost Split (STT / LLM / TTS / Live Video) */}
            {totalCostUsd > 0 && (() => {
              const safeTotal = Math.max(totalCostUsd, 0.000001);
              const items = [
                { label: "STT", value: costBreakdown.stt, color: "bg-sky-500" },
                { label: "LLM", value: costBreakdown.llm, color: "bg-teal-600" },
                { label: "TTS", value: costBreakdown.tts, color: "bg-amber-500" },
                { label: "Live Video", value: costBreakdown.avatar, color: "bg-violet-500" },
              ].filter((item) => item.value > 0);

              return (
                <div className="mt-3 rounded-xl border border-stone-200/70 bg-white p-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-stone-700">
                      Cumulative Spend Split
                    </span>
                    <span className="font-mono text-stone-400">
                      share of session
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-stone-100">
                    {items.map((item) => (
                      <div
                        key={item.label}
                        className={item.color}
                        style={{
                          width: `${Math.max(2, (item.value / safeTotal) * 100)}%`,
                        }}
                        title={`${item.label}: $${item.value.toFixed(5)}`}
                      />
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-stone-600">
                    {items.map((item) => {
                      const pct = Math.round((item.value / safeTotal) * 100);
                      return (
                        <div
                          key={item.label}
                          className="flex items-center justify-between"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className={`h-2 w-2 rounded-full ${item.color}`} />
                            {item.label}
                          </span>
                          <span>
                            ${item.value.toFixed(4)} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {lastLatency && (
              <div className="mt-3 space-y-2">
                {/* Stacked Latency Bar */}
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
                  {sttPct > 0 && (
                    <div
                      className="bg-sky-500"
                      style={{ width: `${sttPct}%` }}
                      title={`STT: ${lastLatency.sttMs}ms`}
                    />
                  )}
                  <div
                    className="bg-teal-600"
                    style={{ width: `${llmPct}%` }}
                    title={`LLM: ${lastLatency.llmMs}ms`}
                  />
                  <div
                    className="bg-amber-500"
                    style={{ width: `${ttsPct}%` }}
                    title={`TTS: ${lastLatency.ttsMs}ms`}
                  />
                </div>

                <div className="space-y-1 font-mono text-[11px] text-stone-600">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-sky-500" />
                      STT ({lastLatency.sttProvider || "text input"})
                    </span>
                    <span>{lastLatency.sttMs}ms</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-teal-600" />
                      LLM ({lastLatency.llmProvider || "—"})
                    </span>
                    <span>{lastLatency.llmMs}ms</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      TTS ({lastLatency.ttsProvider || "—"})
                    </span>
                    <span>{lastLatency.ttsMs}ms</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Persona Internal State */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-stone-800">
              <HeartHandshake className="h-4 w-4 text-teal-700" />
              Hidden Persona State
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-stone-600">Trust</span>
                  <span className="font-mono font-semibold text-stone-900">
                    {state.trust}/100
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-stone-100">
                  <div
                    className="h-2 rounded-full bg-teal-600 transition-all duration-300"
                    style={{ width: `${state.trust}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-stone-600">Agitation</span>
                  <span className="font-mono font-semibold text-stone-900">
                    {state.agitation}/100
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-stone-100">
                  <div
                    className="h-2 rounded-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${state.agitation}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-stone-100 pt-2.5 text-xs">
                <span className="text-stone-500">Willingness</span>
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 font-semibold capitalize text-stone-800">
                  {state.willingness}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-500">Active Voice Mode</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    isSafety
                      ? "bg-sky-100 text-sky-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {isSafety ? "Facilitator (Safety)" : "Margaret (In-Character)"}
                </span>
              </div>
            </div>

            <div className="mt-3 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
              <span className="font-semibold text-stone-800">
                Model reasoning:{" "}
              </span>
              {lastReasoning}
            </div>
          </div>

          {/* Session Memory */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-stone-800">
              <Brain className="h-4 w-4 text-teal-700" />
              Active Session Memory ({state.memoryNotes.length})
            </div>
            <ul className="space-y-1.5 text-xs leading-relaxed text-stone-600">
              {state.memoryNotes.map((note, idx) => (
                <li
                  key={idx}
                  className="flex gap-2 rounded-lg bg-stone-50 px-2.5 py-1.5"
                >
                  <span className="font-mono text-teal-600">{idx + 1}.</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Fallback Stack Summary */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-[11px] text-stone-600">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-stone-800">
              <Cpu className="h-3.5 w-3.5 text-teal-700" />
              Resilient Multi-Provider Chain
            </div>
            <p>
              <strong>STT:</strong> Groq Whisper Turbo → Deepgram Nova-3
            </p>
            <p className="mt-0.5">
              <strong>LLM:</strong> Groq GPT-OSS 120B → 20B → Qwen 3.8 → Gemini
              Flash-Lite
            </p>
            <p className="mt-0.5">
              <strong>TTS:</strong> Cartesia Sonic → ElevenLabs Flash → Deepgram
              Aura-2 → Browser Speech
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}