// src/components/MargaretPresence.tsx
"use client";

import { useState, type RefObject } from "react";
import {
  Volume2,
  ShieldAlert,
  Sparkles,
  Mic,
  Video,
  VideoOff,
  Loader2,
} from "lucide-react";
import type { MargaretState } from "@/types/simulation";
import {
  AVATAR_VIDEO_ELEMENT_ID,
  type LiveAvatarProvider,
  type LiveAvatarStatus,
} from "@/hooks/useLiveAvatar";

export type MargaretExpression =
  | "guarded"
  | "defensive"
  | "listening"
  | "warming"
  | "agreed";

const EXPRESSIONS: MargaretExpression[] = [
  "guarded",
  "defensive",
  "listening",
  "warming",
  "agreed",
];

interface MargaretPresenceProps {
  state: MargaretState;
  isRecording: boolean;
  audioLevel: number;
  isSpeaking: boolean;
  outputAudioLevel: number;
  speakingRole: "margaret" | "facilitator" | null;
  pipelineStage: "idle" | "transcribing" | "thinking" | "synthesizing";
  onReplayLastLine: () => void;
  canReplay: boolean;
  // Live WebRTC Video Avatar props
  avatarVideoRef: RefObject<HTMLVideoElement | null>;
  avatarAudioRef: RefObject<HTMLAudioElement | null>;
  liveAvatarStatus: LiveAvatarStatus;
  liveAvatarProvider: LiveAvatarProvider;
  liveAvatarError: string | null;
  liveAvatarSeconds: number;
  onToggleLiveAvatar: () => void;
}

function getExpressionAndDemeanor(state: MargaretState): {
  expression: MargaretExpression;
  label: string;
  dotClass: string;
  pillClass: string;
} {
  if (state.mode === "safety_escalation") {
    return {
      expression: "listening",
      label: "Simulation Paused • Facilitator Support",
      dotClass: "bg-sky-500",
      pillClass: "border-sky-200 bg-sky-50 text-sky-900",
    };
  }
  if (state.willingness === "agreed") {
    return {
      expression: "agreed",
      label: "Comfortable & willing to proceed",
      dotClass: "bg-emerald-500",
      pillClass: "border-emerald-200 bg-emerald-50 text-emerald-900",
    };
  }
  if (state.agitation >= 65) {
    return {
      expression: "defensive",
      label: "Feeling pressured & defensive",
      dotClass: "bg-rose-500",
      pillClass: "border-rose-200 bg-rose-50 text-rose-900",
    };
  }
  if (state.trust >= 65) {
    return {
      expression: "warming",
      label: "Warming up & listening openly",
      dotClass: "bg-teal-500",
      pillClass: "border-teal-200 bg-teal-50 text-teal-900",
    };
  }
  if (state.trust >= 48) {
    return {
      expression: "listening",
      label: "Cautious, starting to engage",
      dotClass: "bg-amber-500",
      pillClass: "border-amber-200 bg-amber-50 text-amber-900",
    };
  }
  return {
    expression: "guarded",
    label: "Guarded, chilly & reluctant",
    dotClass: "bg-amber-500",
    pillClass: "border-stone-200 bg-stone-100 text-stone-700",
  };
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function MargaretPresence({
  state,
  isRecording,
  audioLevel,
  isSpeaking,
  outputAudioLevel,
  speakingRole,
  pipelineStage,
  onReplayLastLine,
  canReplay,
  avatarVideoRef,
  avatarAudioRef,
  liveAvatarStatus,
  liveAvatarProvider,
  liveAvatarError,
  liveAvatarSeconds,
  onToggleLiveAvatar,
}: MargaretPresenceProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const isFacilitator = state.mode === "safety_escalation";
  const isLiveVideoActive =
    liveAvatarStatus === "connected" && !isFacilitator;
  const isConnectingVideo = liveAvatarStatus === "connecting";

  const { expression, label, dotClass, pillClass } =
    getExpressionAndDemeanor(state);

  const isThinking =
    pipelineStage === "transcribing" ||
    pipelineStage === "thinking" ||
    pipelineStage === "synthesizing";

  const activeLevel = isRecording
    ? audioLevel
    : isSpeaking
      ? Math.max(outputAudioLevel, isLiveVideoActive ? 0.45 : 0)
      : 0;

  const haloScale = 1 + activeLevel * 0.14;
  const portraitSpeakScale =
    isSpeaking && !isLiveVideoActive ? 1 + outputAudioLevel * 0.025 : 1;
  const activeImageAvailable = !failedImages[expression];

  const activityText = isConnectingVideo
    ? "Connecting live WebRTC avatar..."
    : isRecording
      ? "Listening to you..."
      : pipelineStage === "transcribing"
        ? "Transcribing voice..."
        : pipelineStage === "thinking"
          ? isFacilitator
            ? "Facilitator responding..."
            : "Margaret is considering..."
          : pipelineStage === "synthesizing"
            ? "Preparing voice..."
            : isSpeaking
              ? speakingRole === "facilitator"
                ? "Facilitator speaking"
                : "Margaret is speaking"
              : isFacilitator
                ? "Paused for trainer support"
                : isLiveVideoActive
                  ? `Live video active (${liveAvatarProvider === "anam" ? "Anam" : "Simli"} • ${formatTimer(liveAvatarSeconds)})`
                  : "Waiting for your reply";

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border p-6 shadow-sm transition-colors duration-500 ${
        isFacilitator
          ? "border-sky-200 bg-gradient-to-b from-sky-50 via-white to-white"
          : "border-stone-200/90 bg-gradient-to-b from-[#FBF8F3] via-white to-white"
      }`}
    >
      {/* Top Status & Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          {isFacilitator ? "Support Mode" : "Resident Room • 9:15 AM"}
        </span>

        <div className="flex items-center gap-1.5">
          {!isFacilitator && (
            <button
              type="button"
              onClick={onToggleLiveAvatar}
              disabled={isConnectingVideo}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                isLiveVideoActive
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-stone-200 bg-white text-stone-700 hover:border-teal-300 hover:text-teal-800"
              }`}
            >
              {isConnectingVideo ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Connecting...
                </>
              ) : isLiveVideoActive ? (
                <>
                  <VideoOff className="h-3 w-3" />
                  Stop Live
                </>
              ) : (
                <>
                  <Video className="h-3 w-3 text-teal-700" />
                  Live Video
                </>
              )}
            </button>
          )}

          {canReplay && (
            <button
              type="button"
              onClick={onReplayLastLine}
              disabled={isThinking || isRecording}
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 shadow-xs transition hover:border-teal-300 hover:text-teal-800 disabled:opacity-40"
            >
              <Volume2 className="h-3 w-3" />
              Replay
            </button>
          )}
        </div>
      </div>

      {/* Centerpiece Avatar Stage */}
      <div className="my-5 flex flex-col items-center justify-center">
        <div className="relative flex h-56 w-56 items-center justify-center">
          {/* Audio-Reactive Outer Halo */}
          <div
            className={`absolute inset-1 rounded-full transition-all duration-100 ${
              isRecording
                ? "bg-rose-400/25"
                : isSpeaking
                  ? isFacilitator
                    ? "bg-sky-400/30"
                    : "bg-teal-400/30"
                  : isThinking
                    ? "animate-pulse bg-amber-300/25"
                    : isFacilitator
                      ? "animate-orb-breathe bg-sky-300/20"
                      : "animate-orb-breathe bg-teal-300/15"
            }`}
            style={{ transform: `scale(${haloScale})` }}
          />

          {/* Frame (Video + Cross-fading Portraits + Facilitator) */}
          <div
            className={`relative z-10 flex h-48 w-48 items-center justify-center overflow-hidden rounded-full border-4 shadow-xl transition-all duration-300 ${
              isRecording
                ? "border-rose-400 shadow-rose-500/20"
                : isFacilitator
                  ? "border-sky-300 bg-gradient-to-br from-sky-600 to-blue-800 shadow-sky-600/20"
                  : isLiveVideoActive
                    ? "border-emerald-500 shadow-emerald-700/25"
                    : isSpeaking
                      ? "border-teal-500 shadow-teal-700/25"
                      : state.agitation >= 65
                        ? "border-amber-400 shadow-amber-600/20"
                        : "border-white shadow-stone-900/15"
            }`}
            style={{ transform: `scale(${portraitSpeakScale})` }}
          >
            {/* Always-mounted WebRTC video/audio elements (visible only when Live Video is connected) */}
            <video
              id={AVATAR_VIDEO_ELEMENT_ID}
              ref={avatarVideoRef}
              autoPlay
              playsInline
              className={`absolute inset-0 z-20 h-full w-full object-cover object-top transition-opacity duration-500 ${
                isLiveVideoActive ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            />
            <audio ref={avatarAudioRef} autoPlay playsInline className="hidden" />

            {isFacilitator ? (
              <div className="flex flex-col items-center justify-center text-white">
                <ShieldAlert className="h-12 w-12" />
                <span className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-sky-100">
                  Facilitator
                </span>
              </div>
            ) : activeImageAvailable ? (
              <div className="relative h-full w-full bg-stone-200">
                {EXPRESSIONS.map((exp) => (
                  <img
                    key={exp}
                    src={`/avatars/margaret/${exp}.webp`}
                    alt={`Margaret looking ${exp}`}
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [exp]: true }))
                    }
                    className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-700 ease-in-out ${
                      expression === exp ? "opacity-100" : "opacity-0"
                    }`}
                  />
                ))}
              </div>
            ) : (
              <div
                className={`flex h-full w-full items-center justify-center text-white ${
                  state.agitation >= 65
                    ? "bg-gradient-to-br from-amber-600 to-orange-700"
                    : "bg-gradient-to-br from-teal-700 to-emerald-900"
                }`}
              >
                <span className="text-4xl font-bold tracking-tight">M</span>
              </div>
            )}

            {/* Live Badge */}
            {isLiveVideoActive && (
              <div className="absolute top-3 left-1/2 z-30 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-stone-950/70 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                {liveAvatarProvider === "anam" ? "ANAM LIVE" : "SIMLI LIVE"}
              </div>
            )}

            {/* Bottom Speaking / Listening Overlay Pill */}
            {(isSpeaking || isRecording || isThinking) && (
              <div className="absolute bottom-2.5 left-1/2 z-30 -translate-x-1/2 rounded-full bg-stone-950/70 px-3 py-1 backdrop-blur-sm">
                {isRecording ? (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-rose-200">
                    <Mic className="h-3 w-3 text-rose-400" />
                    <span>Listening</span>
                  </div>
                ) : isSpeaking ? (
                  <div className="flex h-3.5 items-center gap-1">
                    <span className="animate-eq-1 h-3 w-1 rounded-full bg-teal-300" />
                    <span className="animate-eq-2 h-3.5 w-1 rounded-full bg-white" />
                    <span className="animate-eq-3 h-2.5 w-1 rounded-full bg-teal-300" />
                    <span className="animate-eq-2 h-3 w-1 rounded-full bg-white" />
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-[10px] font-medium text-amber-200">
                    <Sparkles className="h-3 w-3 animate-pulse" />
                    <span>Thinking</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Identity & Live Activity */}
        <h2 className="mt-2 text-lg font-bold text-stone-900">
          {isFacilitator ? "Simulation Facilitator" : "Margaret, 82"}
        </h2>
        <p className="text-xs font-medium text-stone-500">{activityText}</p>

        {/* Qualitative Demeanor Pill */}
        <div
          className={`mt-3.5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium ${pillClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${dotClass}`} />
          <span>{label}</span>
        </div>

        {/* Non-blocking Avatar Fallback Notice */}
        {liveAvatarError && !isFacilitator && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-[11px] leading-relaxed text-amber-900">
            {liveAvatarError}
          </p>
        )}
      </div>

      {/* Subtle Context Footer */}
      <div className="border-t border-stone-100 pt-4 text-xs text-stone-600">
        <p className="font-semibold text-stone-800">Scenario Reminder</p>
        <p className="mt-1 leading-relaxed text-stone-500">
          {isFacilitator
            ? "Roleplay is paused. Take a moment to breathe and reach out to your trainer whenever you are ready."
            : "Mild memory loss • Values independence & privacy • Offer choices rather than instructions."}
        </p>
      </div>
    </div>
  );
}