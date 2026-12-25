// src/components/MargaretPresence.tsx
"use client";

import { useState, useEffect, useRef, type RefObject } from "react";
import {
  Volume2,
  VolumeX,
  ShieldAlert,
  Brain,
  Mic,
  Video,
  VideoOff,
  Loader2,
  Maximize2,
  Minimize2,
  PhoneOff,
  PhoneCall,
  Square,
  X,
  MessageSquare,
  Send,
  Camera,
  CameraOff,
  Activity,
  Subtitles,
  RotateCcw,
  ClipboardCheck,
  User,
} from "lucide-react";
import type {
  ChatMessage,
  MargaretState,
  WillingnessLevel,
} from "@/types/simulation";
import {
  AVATAR_VIDEO_ELEMENT_ID,
  type LiveAvatarProvider,
  type LiveAvatarStatus,
} from "@/hooks/useLiveAvatar";
import { useLocalCamera } from "@/hooks/useLocalCamera";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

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

const WILLINGNESS_STEPS: Array<{ key: WillingnessLevel; label: string }> = [
  { key: "reluctant", label: "Reluctant" },
  { key: "hesitant", label: "Hesitant" },
  { key: "open", label: "Open" },
  { key: "agreed", label: "Agreed" },
];

interface MargaretPresenceProps {
  state: MargaretState;
  messages: ChatMessage[];
  lastAssistantText: string;
  lastAssistantRole: "margaret" | "facilitator";
  isRecording: boolean;
  audioLevel: number;
  isSpeaking: boolean;
  outputAudioLevel: number;
  speakingRole: "margaret" | "facilitator" | null;
  pipelineStage: "idle" | "transcribing" | "thinking" | "synthesizing";
  isGeneratingFeedback: boolean;
  canEndForFeedback: boolean;
  safetyReason: string;
  isCallOpen: boolean;
  onOpenCall: () => void;
  onCloseCall: () => void;
  onEndCall: () => void;
  onReplayLastLine: () => void;
  onReplayMessage: (text: string, role: "margaret" | "facilitator") => void;
  canReplay: boolean;
  // Voice & call actions
  onMicClick: () => void;
  onCancelRecording: () => void;
  onInterruptAndSpeak: () => void;
  onStopSpeaking: () => void;
  textInput: string;
  onTextInputChange: (val: string) => void;
  onTextSubmit: (e: React.FormEvent) => void;
  onOpenInspector: () => void;
  onEndAndFeedback: () => void;
  onReset: () => void;
  // Live WebRTC Video Avatar props
  avatarVideoRef: RefObject<HTMLVideoElement | null>;
  avatarAudioRef: RefObject<HTMLAudioElement | null>;
  liveAvatarStatus: LiveAvatarStatus;
  liveAvatarProvider: LiveAvatarProvider;
  liveAvatarError: string | null;
  liveAvatarSeconds: number;
  onToggleLiveAvatar: () => void;
  // Hide docked card on non-practice tabs while keeping <video> mounted seamlessly
  hiddenWhenDocked?: boolean;
}

function getExpressionAndDemeanor(state: MargaretState): {
  expression: MargaretExpression;
  label: string;
  shortLabel: string;
  dotClass: string;
  pillClass: string;
  callPillClass: string;
} {
  if (state.mode === "safety_escalation") {
    return {
      expression: "listening",
      label: "Simulation Paused • Facilitator Support",
      shortLabel: "Facilitator Mode",
      dotClass: "bg-sky-500",
      pillClass: "border-sky-200 bg-sky-50 text-sky-900",
      callPillClass: "border-sky-400/40 bg-sky-500/20 text-sky-100",
    };
  }
  if (state.willingness === "agreed") {
    return {
      expression: "agreed",
      label: "Comfortable & willing to proceed",
      shortLabel: "Comfortable",
      dotClass: "bg-emerald-500",
      pillClass: "border-emerald-200 bg-emerald-50 text-emerald-900",
      callPillClass: "border-emerald-400/40 bg-emerald-500/20 text-emerald-100",
    };
  }
  if (state.agitation >= 65) {
    return {
      expression: "defensive",
      label: "Feeling pressured & defensive",
      shortLabel: "Defensive",
      dotClass: "bg-rose-500",
      pillClass: "border-rose-200 bg-rose-50 text-rose-900",
      callPillClass: "border-rose-400/40 bg-rose-500/25 text-rose-100",
    };
  }
  if (state.trust >= 65) {
    return {
      expression: "warming",
      label: "Warming up & listening openly",
      shortLabel: "Warming up",
      dotClass: "bg-teal-500",
      pillClass: "border-teal-200 bg-teal-50 text-teal-900",
      callPillClass: "border-teal-400/40 bg-teal-500/20 text-teal-100",
    };
  }
  if (state.trust >= 48) {
    return {
      expression: "listening",
      label: "Cautious, starting to engage",
      shortLabel: "Listening",
      dotClass: "bg-amber-500",
      pillClass: "border-amber-200 bg-amber-50 text-amber-900",
      callPillClass: "border-amber-400/40 bg-amber-500/20 text-amber-100",
    };
  }
  return {
    expression: "guarded",
    label: "Guarded, chilly & reluctant",
    shortLabel: "Guarded & chilly",
    dotClass: "bg-amber-500",
    pillClass: "border-stone-200 bg-stone-100 text-stone-700",
    callPillClass: "border-white/20 bg-black/35 text-stone-100",
  };
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function MargaretPresence({
  state,
  messages,
  lastAssistantText,
  lastAssistantRole,
  isRecording,
  audioLevel,
  isSpeaking,
  outputAudioLevel,
  speakingRole,
  pipelineStage,
  isGeneratingFeedback,
  canEndForFeedback,
  safetyReason,
  isCallOpen,
  onOpenCall,
  onCloseCall,
  onEndCall,
  onReplayLastLine,
  onReplayMessage,
  canReplay,
  onMicClick,
  onCancelRecording,
  onInterruptAndSpeak,
  onStopSpeaking,
  textInput,
  onTextInputChange,
  onTextSubmit,
  onOpenInspector,
  onEndAndFeedback,
  onReset,
  avatarVideoRef,
  avatarAudioRef,
  liveAvatarStatus,
  liveAvatarProvider,
  liveAvatarError,
  liveAvatarSeconds,
  onToggleLiveAvatar,
  hiddenWhenDocked = false,
}: MargaretPresenceProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [showCaptions, setShowCaptions] = useState(true);
  const [showCallChat, setShowCallChat] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const callChatEndRef = useRef<HTMLDivElement>(null);
  const callInputRef = useRef<HTMLInputElement>(null);

  const {
    videoRef: selfCamRef,
    isCameraOn,
    cameraError,
    toggleCamera,
    stopCamera,
  } = useLocalCamera();

  const isFacilitator = state.mode === "safety_escalation";
  const isLiveVideoActive = liveAvatarStatus === "connected" && !isFacilitator;
  const isLiveVideoVisible = isLiveVideoActive && isVideoFrameReady;
  const isConnectingVideo = liveAvatarStatus === "connecting";

  useBodyScrollLock(isCallOpen);

  // Only expand the Video Call stage & cross-fade from static portrait AFTER
  // real WebRTC video frames arrive (fixes split-second zoom flash on Anam/Simli start!)
  useEffect(() => {
    const videoEl = avatarVideoRef.current;
    if (!videoEl || liveAvatarStatus !== "connected") return;

    const markReady = () => setIsVideoFrameReady(true);
    const markNotReady = () => setIsVideoFrameReady(false);
    if (videoEl.readyState >= 2) {
      const id = window.setTimeout(markReady, 0);
      videoEl.addEventListener("emptied", markNotReady);
      return () => {
        window.clearTimeout(id);
        videoEl.removeEventListener("emptied", markNotReady);
      };
    }

    videoEl.addEventListener("loadeddata", markReady);
    videoEl.addEventListener("playing", markReady);
    videoEl.addEventListener("emptied", markNotReady);
    return () => {
      videoEl.removeEventListener("loadeddata", markReady);
      videoEl.removeEventListener("playing", markReady);
      videoEl.removeEventListener("emptied", markNotReady);
    };
  }, [avatarVideoRef, liveAvatarStatus]);

  function handleToggleLiveAvatarClick() {
    if (isLiveVideoActive) {
      setIsVideoFrameReady(false);
    }
    onToggleLiveAvatar();
  }

  function handleEndCallClean() {
    setIsVideoFrameReady(false);
    setCallSeconds(0);
    setShowCallChat(false);
    stopCamera();
    onEndCall();
  }
  const isThinking =
    pipelineStage === "transcribing" ||
    pipelineStage === "thinking" ||
    pipelineStage === "synthesizing";
  const isBusy = isThinking || isGeneratingFeedback;

  const { expression, label, shortLabel, dotClass, pillClass, callPillClass } =
    getExpressionAndDemeanor(state);

  const activeImageAvailable = !failedImages[expression];

  // Track elapsed call timer when Video Call is open
  useEffect(() => {
    if (!isCallOpen) {
      stopCamera();
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setCallSeconds(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => {
      window.clearInterval(id);
      stopCamera();
    };
  }, [isCallOpen, stopCamera]);

  const displayedCallSeconds = isCallOpen ? callSeconds : 0;

  function handleCloseCallClean() {
    setCallSeconds(0);
    setShowCallChat(false);
    stopCamera();
    onCloseCall();
  }

  // Escape minimizes call (unless recording — VoiceControls/mic handles Escape)
  useEffect(() => {
    if (!isCallOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isRecording) {
        if (showCallChat) {
          setShowCallChat(false);
        } else {
          setCallSeconds(0);
          setShowCallChat(false);
          stopCamera();
          onCloseCall();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCallOpen, isRecording, showCallChat, onCloseCall, stopCamera]);

  // Live recording timer inside Call UI
  useEffect(() => {
    if (!isRecording) return;
    const start = Date.now();
    const id = window.setInterval(() => {
      setRecordingSeconds(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const displayedRecordingSeconds = isRecording ? recordingSeconds : 0;

  // Scroll call chat drawer & auto-focus text input whenever opened
  useEffect(() => {
    if (isCallOpen && showCallChat) {
      callChatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      const id = window.setTimeout(() => {
        callInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [messages, isCallOpen, showCallChat]);

  const activityText = isConnectingVideo
    ? "Connecting live WebRTC avatar..."
    : isRecording
      ? "Listening to you..."
      : pipelineStage === "transcribing"
        ? "Transcribing your voice..."
        : pipelineStage === "thinking"
          ? isFacilitator
            ? "Facilitator responding..."
            : "Margaret is thinking..."
          : pipelineStage === "synthesizing"
            ? "Preparing voice..."
            : isSpeaking
              ? speakingRole === "facilitator"
                ? "Facilitator speaking"
                : "Margaret is speaking"
              : isFacilitator
                ? "Paused for trainer support"
                : isLiveVideoActive
                  ? `Live (${liveAvatarProvider === "anam" ? "Anam" : "Simli"} • ${formatTimer(liveAvatarSeconds)})`
                  : "Tap portrait for video call";

  const willingnessIndex = WILLINGNESS_STEPS.findIndex(
    (s) => s.key === state.willingness
  );

  // If hidden on another tab while docked, keep the <video>/<audio> elements mounted in an offscreen node
  const offscreenHidden = hiddenWhenDocked && !isCallOpen;

  const mediaLayer = (
    <>
      {/* Always-mounted single WebRTC video & audio elements */}
      <video
        id={AVATAR_VIDEO_ELEMENT_ID}
        ref={avatarVideoRef}
        autoPlay
        playsInline
        className={`absolute inset-0 z-20 h-full w-full object-cover object-top transition-opacity duration-500 ${
          isLiveVideoVisible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <audio ref={avatarAudioRef} autoPlay playsInline className="hidden" />

      {isFacilitator ? (
        <div
          className={`relative z-10 flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-sky-900 via-sky-800 to-slate-900 text-white ${
            isCallOpen ? "px-6 text-center" : "p-2 text-center"
          }`}
        >
          <div
            className={`flex items-center justify-center rounded-full border border-sky-300/40 bg-sky-500/20 backdrop-blur ${
              isCallOpen ? "h-20 w-20 sm:h-24 sm:w-24" : "h-10 w-10 lg:h-16 lg:w-16"
            }`}
          >
            <ShieldAlert
              className={isCallOpen ? "h-10 w-10 sm:h-12 sm:w-12 text-sky-100" : "h-5 w-5 lg:h-8 lg:w-8 text-sky-100"}
            />
          </div>
          {isCallOpen ? (
            <div className="mt-5 max-w-md space-y-3">
              <span className="inline-flex rounded-full border border-sky-300/30 bg-sky-400/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-sky-100">
                Facilitator Support Active
              </span>
              <h2 className="font-serif text-2xl font-medium tracking-tight text-white sm:text-3xl">
                Let&apos;s pause right here.
              </h2>
              <p className="text-sm leading-relaxed text-sky-100/90">
                Margaret has stepped out of character so you can catch your
                breath. Challenging care scenarios can feel heavy—please check
                in with your trainer or clinical supervisor before continuing.
              </p>
              {safetyReason && (
                <p className="rounded-xl border border-sky-300/20 bg-sky-950/50 px-3 py-2 text-xs text-sky-200">
                  Note: {safetyReason}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {canEndForFeedback && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseCallClean();
                      onEndAndFeedback();
                    }}
                    disabled={isGeneratingFeedback}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-sky-950 shadow-sm transition hover:bg-sky-50"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    View Session Summary
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleCloseCallClean();
                    onReset();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/40 bg-sky-800/50 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-700/60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Start Fresh
                </button>
              </div>
            </div>
          ) : (
            <span className="mt-1 hidden text-[11px] font-semibold uppercase tracking-wider text-sky-100 lg:inline">
              Facilitator Mode
            </span>
          )}
        </div>
      ) : activeImageAvailable ? (
        <div className="relative h-full w-full overflow-hidden bg-stone-800">
          {EXPRESSIONS.map((exp) => (
            <img
              key={exp}
              src={`/avatars/margaret/${exp}.webp`}
              alt={expression === exp ? `Margaret looking ${exp}` : ""}
              aria-hidden={expression !== exp}
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [exp]: true }))
              }
              className={`absolute inset-0 h-full w-full transition-opacity duration-700 ease-in-out ${
                isCallOpen ? "object-cover object-[50%_18%]" : "object-cover object-top"
              } ${
                expression === exp
                  ? `opacity-100 ${!isLiveVideoActive && !isCallOpen ? "animate-portrait-alive" : ""}`
                  : "opacity-0"
              }`}
            />
          ))}
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-700 to-emerald-900 text-white">
          <span className="font-serif text-5xl font-semibold">M</span>
        </div>
      )}
    </>
  );

  // Full-screen Video Call overlay vs Docked Card sharing the SAME DOM tree for WebRTC safety
  return (
    <div
      className={
        isCallOpen
          ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0E1110] text-white animate-call-in"
          : offscreenHidden
            ? "pointer-events-none fixed -left-[9999px] top-0 h-1 w-1 overflow-hidden opacity-0"
            : "w-full lg:h-full"
      }
      role={isCallOpen ? "dialog" : undefined}
      aria-modal={isCallOpen ? true : undefined}
      aria-label={isCallOpen ? "Video call with Margaret" : undefined}
    >
      {/* Background blurred ambient glow inside Full Video Call */}
      {isCallOpen && !isFacilitator && activeImageAvailable && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <img
            src={`/avatars/margaret/${expression}.webp`}
            alt=""
            className="h-full w-full scale-110 object-cover object-center opacity-28 blur-3xl saturate-125"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-stone-950/65 via-stone-950/35 to-stone-950/90" />
        </div>
      )}

      {/* ========================================================
          CALL MODE: TOP GLASS HUD
         ======================================================== */}
      {isCallOpen && (
        <header className="safe-pt relative z-30 flex items-center justify-between gap-2 px-4 pb-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5 rounded-full border border-white/12 bg-black/35 px-3 py-1.5 backdrop-blur-md">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isFacilitator
                    ? "bg-sky-400"
                    : isLiveVideoActive
                      ? "animate-pulse bg-emerald-400"
                      : "bg-teal-400"
                }`}
              />
              <span className="truncate text-xs font-semibold text-white sm:text-sm">
                {isFacilitator ? "Facilitator Support" : "Margaret, 82"}
              </span>
              <span className="hidden text-[11px] text-stone-300 sm:inline">
                • Room 204B
              </span>
              <span className="font-mono text-[11px] tabular-nums text-stone-300">
                {formatTimer(displayedCallSeconds)}
              </span>
            </div>

            {!isFacilitator && (
              <div
                className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md md:inline-flex ${callPillClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                <span>{shortLabel}</span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Engine / Mode Pill */}
            {!isFacilitator && (
              <span className="hidden items-center gap-1.5 rounded-full border border-white/12 bg-black/35 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-stone-200 backdrop-blur-md lg:inline-flex">
                {isLiveVideoActive
                  ? liveAvatarProvider === "anam"
                    ? "Anam WebRTC"
                    : "Simli WebRTC"
                  : "HD Reactive Portrait"}
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowCaptions((v) => !v)}
              title={showCaptions ? "Hide captions" : "Show captions"}
              aria-label={showCaptions ? "Hide captions" : "Show captions"}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
                showCaptions
                  ? "border-teal-400/50 bg-teal-600/30 text-teal-100"
                  : "border-white/15 bg-black/35 text-stone-300 hover:bg-white/15"
              }`}
            >
              <Subtitles className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenInspector}
              title="Open LLMOps Inspector"
              aria-label="Open LLMOps Inspector"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/35 text-stone-200 backdrop-blur-md transition hover:bg-white/15"
            >
              <Activity className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleCloseCallClean}
              title="Minimize back to studio (Esc)"
              aria-label="Minimize video call"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-3 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/15"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Minimize</span>
            </button>
          </div>
        </header>
      )}

      {/* ========================================================
          DOCKED OR CALL STAGE WRAPPER
         ======================================================== */}
      <div
        className={
          isCallOpen
            ? "relative z-20 flex min-h-0 flex-1 items-center justify-center px-3 py-1 sm:px-6 sm:py-2"
            : "overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-sm transition-colors duration-300 lg:h-full"
        }
      >
        {/* ---- DOCKED MOBILE HEADER / DESKTOP PORTRAIT CARD ---- */}
        {!isCallOpen ? (
          <div className="flex flex-col lg:h-full">
            {/* Top Row (Desktop only above portrait) */}
            <div className="hidden shrink-0 items-center justify-between border-b border-stone-100 bg-[#FAF7F1]/80 px-4 py-2.5 lg:flex">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isFacilitator
                      ? "bg-sky-500"
                      : isLiveVideoActive
                        ? "animate-pulse bg-emerald-500"
                        : "bg-teal-500"
                  }`}
                />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                  {isFacilitator ? "Support Mode" : "Room 204B • 9:15 AM"}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {canReplay && (
                  <button
                    type="button"
                    onClick={onReplayLastLine}
                    disabled={isThinking || isRecording}
                    title="Replay Margaret's last line"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 transition hover:border-teal-300 hover:text-teal-800 disabled:opacity-40"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCall}
                  title="Open full Video Call"
                  className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-teal-800"
                >
                  <Video className="h-3 w-3" />
                  <span>Call</span>
                </button>
              </div>
            </div>

            {/* Responsive Body: compact horizontal row on mobile, balanced flex column on desktop */}
            <div className="flex items-center gap-3 p-2.5 sm:p-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:items-stretch lg:gap-2.5 lg:p-3">
              {/* CLICKABLE SHARED VIDEO/PORTRAIT ELEMENT */}
              <div
                onClick={onOpenCall}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenCall();
                  }
                }}
                aria-label="Tap to open full video call with Margaret"
                className={`group relative shrink-0 cursor-pointer overflow-hidden bg-stone-200 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-teal-600 ${
                  // Mobile compact avatar | Desktop flex-1 portrait so ALL footer buttons stay visible in one glance!
                  "h-14 w-14 rounded-2xl lg:min-h-[220px] lg:h-auto lg:w-full lg:flex-1 lg:rounded-2xl"
                } ${
                  isRecording
                    ? "ring-2 ring-rose-500 ring-offset-2"
                    : isSpeaking
                      ? "ring-2 ring-teal-500 ring-offset-2"
                      : isLiveVideoActive
                        ? "ring-2 ring-emerald-500 ring-offset-2"
                        : "ring-1 ring-stone-200/80"
                }`}
              >
                {mediaLayer}

                {/* Subtle bottom dark scrim (Desktop) */}
                {!isFacilitator && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 hidden h-28 bg-gradient-to-t from-stone-950/75 via-stone-950/25 to-transparent lg:block" />
                )}

                {/* Live WebRTC badge */}
                {isLiveVideoActive && (
                  <div className="absolute left-2 top-2 z-30 hidden items-center gap-1.5 rounded-full bg-stone-950/75 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 backdrop-blur-sm lg:inline-flex">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    {liveAvatarProvider === "anam" ? "ANAM LIVE" : "SIMLI LIVE"}
                  </div>
                )}

                {/* Tap-to-call hover chip (Desktop) */}
                {!isFacilitator && (
                  <div className="pointer-events-none absolute right-2.5 top-2.5 z-30 hidden items-center gap-1.5 rounded-full border border-white/25 bg-stone-950/55 px-2.5 py-1 text-[10px] font-semibold text-white opacity-85 backdrop-blur-sm transition group-hover:scale-105 group-hover:bg-teal-700/90 group-hover:opacity-100 lg:inline-flex">
                    <Maximize2 className="h-3 w-3" />
                    <span>Video Call</span>
                  </div>
                )}

                {/* Mobile live speaking dot */}
                {isSpeaking && (
                  <div className="pointer-events-none absolute bottom-1 right-1 z-30 flex h-4 items-end gap-[2px] rounded-full bg-stone-950/75 px-1.5 py-0.5 lg:hidden">
                    <span className="animate-eq-1 h-2.5 w-[2px] rounded-full bg-teal-300" />
                    <span className="animate-eq-2 h-3 w-[2px] rounded-full bg-white" />
                    <span className="animate-eq-3 h-2 w-[2px] rounded-full bg-teal-300" />
                  </div>
                )}

                {/* Desktop overlaid Identity & Live Status */}
                {!isFacilitator && (
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 hidden lg:block">
                    <div className="flex items-end justify-between gap-2">
                      <div>
                        <p className="font-serif text-xl font-medium leading-tight text-white drop-shadow">
                          Margaret, 82
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-stone-200">
                          {activityText}
                        </p>
                      </div>
                      {(isSpeaking || isRecording || isThinking) && (
                        <div className="rounded-full bg-stone-950/65 px-2.5 py-1.5 backdrop-blur-sm">
                          {isRecording ? (
                            <Mic className="h-3.5 w-3.5 text-rose-400" />
                          ) : isSpeaking ? (
                            <div className="flex h-3.5 items-center gap-0.5">
                              <span className="animate-eq-1 h-2.5 w-0.5 rounded-full bg-teal-300" />
                              <span className="animate-eq-2 h-3.5 w-0.5 rounded-full bg-white" />
                              <span className="animate-eq-3 h-2 w-0.5 rounded-full bg-teal-300" />
                              <span className="animate-eq-4 h-3 w-0.5 rounded-full bg-white" />
                            </div>
                          ) : (
                            <Brain className="h-3.5 w-3.5 animate-pulse text-amber-300" />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile compact info + Call CTA */}
              <div className="min-w-0 flex-1 lg:hidden">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenCall}
                    className="truncate text-left text-sm font-bold text-stone-900"
                  >
                    {isFacilitator ? "Facilitator" : "Margaret, 82"}
                  </button>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${pillClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                    {shortLabel}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-stone-500">
                  {activityText}
                </p>
              </div>

              {/* Mobile quick actions */}
              <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
                {canReplay && (
                  <button
                    type="button"
                    onClick={onReplayLastLine}
                    disabled={isThinking || isRecording}
                    aria-label="Replay Margaret's last line"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 active:scale-95 disabled:opacity-40"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCall}
                  aria-label="Open full video call with Margaret"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs font-semibold text-white shadow-xs active:scale-95"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>Call</span>
                </button>
              </div>

              {/* Desktop Details Footer */}
              <div className="hidden shrink-0 space-y-2.5 px-0.5 pb-0.5 lg:block">
                {/* Qualitative Demeanor + Live Video Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${pillClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                    <span>{label}</span>
                  </div>
                </div>

                {/* Willingness Progress Track (No raw numbers exposed during roleplay!) */}
                {!isFacilitator && (
                  <div className="rounded-xl bg-[#FAF7F1] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      <span>Comfort Progression</span>
                      <span className="capitalize text-teal-800">
                        {state.willingness}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {WILLINGNESS_STEPS.map((step, idx) => {
                        const reached = idx <= willingnessIndex;
                        const activeColor =
                          step.key === "agreed"
                            ? "bg-emerald-500"
                            : step.key === "open"
                              ? "bg-teal-600"
                              : step.key === "hesitant"
                                ? "bg-amber-400"
                                : "bg-stone-400";
                        return (
                          <div key={step.key} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full transition-colors duration-500 ${
                                reached ? activeColor : "bg-stone-200"
                              }`}
                            />
                            <p
                              className={`truncate text-center text-[9px] font-medium ${
                                idx === willingnessIndex
                                  ? "text-stone-900 font-semibold"
                                  : "text-stone-400"
                              }`}
                            >
                              {step.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Dual Action Bar: Expand Call vs Enable Live WebRTC */}
                {!isFacilitator && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onOpenCall}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      Video Call
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleLiveAvatarClick}
                      disabled={isConnectingVideo}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        isLiveVideoActive
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          : "border-stone-200 bg-white text-stone-700 hover:border-teal-300 hover:text-teal-800"
                      }`}
                    >
                      {isConnectingVideo ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Linking
                        </>
                      ) : isLiveVideoActive ? (
                        <>
                          <VideoOff className="h-3.5 w-3.5" />
                          Stop Live
                        </>
                      ) : (
                        <>
                          <Video className="h-3.5 w-3.5 text-teal-700" />
                          Live AI Video
                        </>
                      )}
                    </button>
                  </div>
                )}

                {liveAvatarError && !isFacilitator && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                    {liveAvatarError}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ---- FULL-SCREEN VIDEO CALL CINEMA FRAME ---- */
          <div className="relative flex h-full min-h-0 w-full max-w-6xl items-center justify-center gap-4">
            {/* Ambient Stage Container: Portrait 3:4 for HD Photos (NO crop/zoom!), wide 16:9 for Live WebRTC */}
            <div className="relative flex h-full min-h-0 flex-1 items-center justify-center">
              <div
                className={`relative overflow-hidden border shadow-2xl transition-all duration-500 ${
                  isFacilitator
                    ? "h-full w-full max-w-2xl rounded-3xl border-sky-400/35 bg-sky-950"
                    : isLiveVideoVisible
                      ? "h-full w-full max-w-4xl rounded-2xl border-emerald-400/50 sm:rounded-3xl"
                      : "h-full w-auto max-w-full aspect-[3/4] rounded-2xl border-white/20 bg-stone-900 sm:rounded-3xl"
                } ${
                  isRecording
                    ? "ring-2 ring-rose-400/70 shadow-rose-950/40"
                    : isSpeaking && !isFacilitator
                      ? "ring-2 ring-teal-400/70 shadow-teal-950/45"
                      : ""
                }`}
                style={{
                  maxHeight: "calc(100dvh - 186px)",
                }}
              >
                {mediaLayer}

                {/* Subtle speaking glow halo */}
                {isSpeaking && !isFacilitator && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-30 rounded-2xl border-2 border-teal-400/50 transition-opacity duration-150 sm:rounded-3xl"
                    style={{ opacity: 0.22 + outputAudioLevel * 0.65 }}
                  />
                )}

                {/* Soft bottom readability gradient (gentle so cardigan & face stay bright!) */}
                {!isFacilitator && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-32 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                )}

                {/* Live WebRTC indicator chip */}
                {isLiveVideoActive && !isFacilitator && (
                  <div className="absolute left-3 top-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-emerald-300 backdrop-blur-md">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    <span>
                      {liveAvatarProvider === "anam" ? "ANAM LIVE" : "SIMLI LIVE"}{" "}
                      • {formatTimer(liveAvatarSeconds)}
                    </span>
                  </div>
                )}

                {/* Connecting WebRTC spinner overlay */}
                {isConnectingVideo && !isFacilitator && (
                  <div className="absolute left-3 top-3 z-30 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/65 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-300" />
                    <span>Connecting live avatar...</span>
                  </div>
                )}

                {/* Non-blocking live video error pill */}
                {liveAvatarError && !isFacilitator && (
                  <div className="absolute left-3 top-14 z-30 max-w-xs rounded-xl border border-amber-300/40 bg-amber-950/85 px-3 py-2 text-[11px] leading-snug text-amber-100 backdrop-blur-md">
                    {liveAvatarError}
                  </div>
                )}
              </div>

              {/* Student Self-View PiP Tile — positioned in stage corner so it NEVER hides Margaret's face */}
              {!isFacilitator && (
                <div
                  className={`absolute right-1 top-1 z-30 overflow-hidden rounded-2xl border backdrop-blur-md transition-all sm:right-2 sm:top-2 lg:bottom-4 lg:top-auto ${
                    isRecording
                      ? "border-rose-400/80 bg-rose-950/65 shadow-lg shadow-rose-950/50"
                      : "border-white/20 bg-stone-900/75"
                  } ${
                    isCameraOn
                      ? "h-24 w-20 sm:h-32 sm:w-44"
                      : "h-14 w-24 sm:h-16 sm:w-32"
                  }`}
                >
                  {isCameraOn ? (
                    <video
                      ref={selfCamRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full -scale-x-100 object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 px-2">
                      {isRecording ? (
                        <div className="flex h-5 items-center gap-1">
                          {[0.5, 0.95, 0.7, 1, 0.6].map((m, i) => (
                            <span
                              key={i}
                              className="w-1 rounded-full bg-rose-400 transition-all duration-75"
                              style={{
                                height: `${Math.max(
                                  20,
                                  Math.min(100, (0.22 + audioLevel * m) * 100)
                                )}%`,
                              }}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-stone-200">
                          <User className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <span className="text-[9px] font-medium text-stone-300">
                        {isRecording ? "Speaking..." : "You"}
                      </span>
                    </div>
                  )}

                  {isCameraOn && (
                    <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      You
                    </span>
                  )}
                </div>
              )}

              {/* Camera Error Notice */}
              {cameraError && !isFacilitator && (
                <div className="absolute right-2 top-20 z-30 max-w-[190px] rounded-xl border border-white/15 bg-black/75 px-2.5 py-1.5 text-[10px] text-stone-200 backdrop-blur">
                  {cameraError}
                </div>
              )}

              {/* Live Subtitles / Captions Bar floating gracefully near bottom */}
              {showCaptions && !isFacilitator && (
                <div className="absolute inset-x-2 bottom-2 z-30 flex flex-col items-center gap-1.5 sm:inset-x-6 sm:bottom-3">
                  {/* Mobile demeanor pill */}
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-medium backdrop-blur-md md:hidden ${callPillClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                    <span>{shortLabel}</span>
                  </div>

                  {/* Live status / subtitles */}
                  <div className="flex w-full max-w-xl items-start gap-2.5 rounded-2xl border border-white/15 bg-black/65 px-3.5 py-2.5 text-left shadow-xl backdrop-blur-md sm:px-4 sm:py-3">
                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
                        <span
                          className={
                            isRecording
                              ? "text-rose-300"
                              : isThinking
                                ? "text-amber-300"
                                : "text-teal-300"
                          }
                        >
                          {isRecording
                            ? `Listening • ${formatTimer(displayedRecordingSeconds)}`
                            : isThinking
                              ? pipelineStage === "transcribing"
                                ? "Transcribing..."
                                : "Margaret is thinking..."
                              : lastAssistantRole === "facilitator"
                                ? "Facilitator"
                                : "Margaret"}
                        </span>
                        {isSpeaking && (
                          <span className="inline-flex h-2.5 items-center gap-[2px]">
                            <span className="animate-eq-1 h-2 w-[2px] rounded-full bg-teal-300" />
                            <span className="animate-eq-2 h-2.5 w-[2px] rounded-full bg-white" />
                            <span className="animate-eq-3 h-1.5 w-[2px] rounded-full bg-teal-300" />
                          </span>
                        )}
                      </div>
                      <p className="line-clamp-3 text-[13px] leading-relaxed text-white sm:text-sm">
                        {lastAssistantText}
                      </p>
                    </div>

                    {canReplay && (
                      <button
                        type="button"
                        onClick={onReplayLastLine}
                        disabled={isThinking || isRecording}
                        aria-label="Replay Margaret's last line"
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-stone-200 transition hover:bg-white/20 hover:text-white disabled:opacity-40"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Slide-In In-Call Transcript Drawer (desktop side-panel / mobile overlay sheet) */}
            {showCallChat && (
              <div className="fixed inset-x-0 bottom-0 z-40 flex h-[62dvh] flex-col rounded-t-3xl border border-white/15 bg-stone-950/95 shadow-2xl backdrop-blur-xl animate-sheet-up md:static md:h-full md:w-80 md:shrink-0 md:rounded-3xl md:animate-none lg:w-96"
                style={{
                  maxHeight: "calc(100dvh - 178px)",
                }}
              >
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                  <span className="text-xs font-semibold text-white">
                    In-Call Transcript ({state.turnCount} turns)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCallChat(false)}
                    className="rounded-full p-1.5 text-stone-400 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="studio-scroll flex-1 space-y-3 overflow-y-auto px-4 py-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === "student" ? "items-end" : "items-start"
                      }`}
                    >
                      <span className="mb-1 text-[10px] font-medium text-stone-400">
                        {msg.role === "student"
                          ? "You"
                          : msg.role === "facilitator"
                            ? "Facilitator"
                            : "Margaret"}{" "}
                        • {msg.timestamp}
                      </span>
                      <div className="flex max-w-[90%] items-start gap-1.5">
                        <p
                          className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                            msg.role === "student"
                              ? "rounded-tr-sm bg-teal-600 text-white"
                              : msg.role === "facilitator"
                                ? "rounded-tl-sm border border-sky-400/30 bg-sky-900/60 text-sky-50"
                                : "rounded-tl-sm bg-white/10 text-stone-100"
                          }`}
                        >
                          {msg.text}
                        </p>
                        {msg.role !== "student" && (
                          <button
                            type="button"
                            onClick={() =>
                              onReplayMessage(
                                msg.text,
                                msg.role === "facilitator"
                                  ? "facilitator"
                                  : "margaret"
                              )
                            }
                            className="mt-1 rounded-full p-1 text-stone-400 hover:bg-white/10 hover:text-white"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={callChatEndRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!textInput.trim() || isBusy || isFacilitator || isRecording)
                      return;
                    onTextSubmit(e);
                  }}
                  className="safe-pb flex gap-2 border-t border-white/10 p-3"
                >
                  <input
                    ref={callInputRef}
                    type="text"
                    value={textInput}
                    onChange={(e) => onTextInputChange(e.target.value)}
                    disabled={isFacilitator || isRecording}
                    placeholder={
                      isFacilitator ? "Paused for safety" : "Type a message..."
                    }
                    className="flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-stone-400 focus:border-teal-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      !textInput.trim() || isBusy || isFacilitator || isRecording
                    }
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================
          CALL MODE: BOTTOM ERGONOMIC CONTROL BAR
         ======================================================== */}
      {isCallOpen && (
        <footer className="safe-pb relative z-30 flex flex-col items-center gap-2 px-4 pt-2 sm:px-6">
          {/* Active recording chip */}
          {isRecording && (
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-400/40 bg-rose-950/75 px-3 py-1 text-xs font-medium text-rose-100 backdrop-blur-md">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
              <span className="font-mono tabular-nums">
                {formatTimer(displayedRecordingSeconds)}
              </span>
              <span className="text-rose-200/80">Tap square to send</span>
              <button
                type="button"
                onClick={onCancelRecording}
                className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-white/25"
              >
                <X className="h-3 w-3" />
                Cancel
              </button>
            </div>
          )}

          <div className="flex w-full max-w-xl items-center justify-center gap-2.5 rounded-full border border-white/12 bg-black/55 px-3 py-2.5 shadow-2xl backdrop-blur-xl sm:gap-3.5 sm:px-5">
            {/* Mute Speaker */}
            <button
              type="button"
              onClick={onStopSpeaking}
              disabled={!isSpeaking}
              title="Mute / stop Margaret speaking"
              aria-label="Mute speaker"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-35 sm:h-12 sm:w-12"
            >
              <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>

            {/* Live AI Video Toggle (Anam / Simli WebRTC) */}
            {!isFacilitator && (
              <button
                type="button"
                onClick={handleToggleLiveAvatarClick}
                disabled={isConnectingVideo}
                title={
                  isLiveVideoActive
                    ? "Stop Live AI Video (switch back to HD Portrait)"
                    : "Start Live AI Video (Anam/Simli WebRTC, ~$0.05–$0.16/min)"
                }
                aria-label="Toggle live AI video"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition sm:h-12 sm:w-12 ${
                  isLiveVideoActive
                    ? "border-emerald-400 bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35"
                    : "border-white/15 bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {isConnectingVideo ? (
                  <Loader2 className="h-4 w-4 animate-spin sm:h-5 sm:w-5" />
                ) : isLiveVideoActive ? (
                  <Video className="h-4 w-4 sm:h-5 sm:w-5" />
                ) : (
                  <VideoOff className="h-4 w-4 sm:h-5 sm:w-5" />
                )}
              </button>
            )}

            {/* Giant Primary Mic / Stop / Interrupt Button */}
            <div className="relative flex items-center justify-center">
              {isRecording && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full bg-rose-500/50 animate-pulse-ring"
                  style={{ transform: `scale(${1 + audioLevel * 0.25})` }}
                />
              )}
              <button
                type="button"
                onClick={
                  isSpeaking && !isRecording ? onInterruptAndSpeak : onMicClick
                }
                disabled={isFacilitator || (isBusy && !isRecording)}
                title={
                  isRecording
                    ? "Stop & Send"
                    : isSpeaking
                      ? "Interrupt & Speak"
                      : "Speak to Margaret"
                }
                aria-label={
                  isRecording
                    ? "Stop and send voice message"
                    : isSpeaking
                      ? "Interrupt and speak"
                      : "Speak to Margaret"
                }
                className={`relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 disabled:opacity-45 sm:h-16 sm:w-16 ${
                  isRecording
                    ? "bg-rose-600 shadow-rose-600/40 hover:bg-rose-500"
                    : isSpeaking
                      ? "bg-amber-500 shadow-amber-500/40 hover:bg-amber-400"
                      : "bg-teal-600 shadow-teal-600/40 hover:bg-teal-500"
                }`}
              >
                {isRecording ? (
                  <Square className="h-5 w-5 fill-current" />
                ) : isBusy ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Mic className="h-6 w-6" />
                )}
              </button>
            </div>

            {/* Student Local Mirror Camera Toggle */}
            {!isFacilitator && (
              <button
                type="button"
                onClick={toggleCamera}
                title={
                  isCameraOn
                    ? "Turn off local camera preview"
                    : "Turn on local camera preview (stays on your device)"
                }
                aria-label="Toggle local self-view camera"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition sm:h-12 sm:w-12 ${
                  isCameraOn
                    ? "border-teal-400 bg-teal-500/25 text-teal-100"
                    : "border-white/15 bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {isCameraOn ? (
                  <Camera className="h-4 w-4 sm:h-5 sm:w-5" />
                ) : (
                  <CameraOff className="h-4 w-4 sm:h-5 sm:w-5" />
                )}
              </button>
            )}

            {/* In-Call Transcript / Type Toggle */}
            <button
              type="button"
              onClick={() => setShowCallChat((v) => !v)}
              title="In-call transcript & text input"
              aria-label="Toggle in-call transcript"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition sm:h-12 sm:w-12 ${
                showCallChat
                  ? "border-teal-400 bg-teal-500/25 text-teal-100"
                  : "border-white/15 bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <MessageSquare className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>

            {/* Red End Call — stops Live AI Video cleanly so icon resets & billing stops! */}
            <button
              type="button"
              onClick={handleEndCallClean}
              title="End video call & disconnect live avatar"
              aria-label="End video call"
              className="flex h-11 w-12 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-900/40 transition hover:bg-rose-500 active:scale-95 sm:h-12 sm:w-14"
            >
              <PhoneOff className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
