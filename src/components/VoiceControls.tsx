// src/components/VoiceControls.tsx
"use client";

import { useRef, useEffect, useState } from "react";
import {
  Mic,
  Square,
  Send,
  Keyboard,
  VolumeX,
  Loader2,
  X,
} from "lucide-react";

interface VoiceControlsProps {
  isRecording: boolean;
  audioLevel: number;
  isBusy: boolean;
  statusLabel: string;
  isSpeaking: boolean;
  isDisabled: boolean;
  shortcutsEnabled: boolean;
  showTextFallback: boolean;
  textInput: string;
  onTextInputChange: (val: string) => void;
  onToggleTextFallback: () => void;
  onMicClick: () => void;
  onCancelRecording: () => void;
  onInterruptAndSpeak: () => void;
  onStopSpeaking: () => void;
  onTextSubmit: (e: React.FormEvent) => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function VoiceControls({
  isRecording,
  audioLevel,
  isBusy,
  statusLabel,
  isSpeaking,
  isDisabled,
  shortcutsEnabled,
  showTextFallback,
  textInput,
  onTextInputChange,
  onToggleTextFallback,
  onMicClick,
  onCancelRecording,
  onInterruptAndSpeak,
  onStopSpeaking,
  onTextSubmit,
}: VoiceControlsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const ringScale = 1 + audioLevel * 0.42;

  useEffect(() => {
    if (!isRecording) return;
    const start = Date.now();
    const intervalId = window.setInterval(() => {
      setRecordingSeconds(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(intervalId);
  }, [isRecording]);

  const displayedRecordingSeconds = isRecording ? recordingSeconds : 0;

  useEffect(() => {
    if (showTextFallback && !isDisabled && !isRecording) {
      inputRef.current?.focus();
    }
  }, [showTextFallback, isBusy, isDisabled, isRecording]);

  useEffect(() => {
    if (!shortcutsEnabled) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Escape" && isRecording) {
        e.preventDefault();
        onCancelRecording();
        return;
      }

      if (e.code !== "Space") return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        tag === "BUTTON" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (isDisabled || (isBusy && !isRecording)) return;

      e.preventDefault();
      if (isSpeaking && !isRecording) {
        onInterruptAndSpeak();
      } else {
        onMicClick();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    shortcutsEnabled,
    isRecording,
    isSpeaking,
    isBusy,
    isDisabled,
    onMicClick,
    onInterruptAndSpeak,
    onCancelRecording,
  ]);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy || isDisabled || isRecording || !textInput.trim()) return;
    onTextSubmit(e);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  return (
    <div className="shrink-0 border-t border-stone-200/90 bg-white/95 px-3 py-2.5 backdrop-blur sm:px-5 sm:py-3">
      {/* Main Voice Dock */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {/* Primary Mic / Stop / Interrupt Pill */}
          <div className="relative flex shrink-0 items-center justify-center">
            {isRecording && (
              <span
                className="pointer-events-none absolute inset-0 rounded-full bg-rose-400/35 transition-transform duration-75"
                style={{ transform: `scale(${ringScale})` }}
              />
            )}
            <button
              type="button"
              onClick={
                isSpeaking && !isRecording ? onInterruptAndSpeak : onMicClick
              }
              disabled={isDisabled || (isBusy && !isRecording)}
              className={`relative z-10 inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white shadow-md transition-all active:scale-[0.97] disabled:opacity-50 sm:px-5 ${
                isRecording
                  ? "bg-rose-600 shadow-rose-600/25 hover:bg-rose-700"
                  : isSpeaking
                    ? "bg-amber-600 shadow-amber-600/25 hover:bg-amber-700"
                    : "bg-teal-700 shadow-teal-900/20 hover:bg-teal-800"
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span className="sm:hidden">Send</span>
                  <span className="hidden sm:inline">Stop &amp; Send</span>
                </>
              ) : isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Thinking...</span>
                </>
              ) : isSpeaking ? (
                <>
                  <Mic className="h-4 w-4" />
                  <span className="sm:hidden">Interrupt</span>
                  <span className="hidden sm:inline">Interrupt &amp; Speak</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span className="sm:hidden">Speak</span>
                  <span className="hidden sm:inline">Speak to Margaret</span>
                </>
              )}
            </button>
          </div>

          {/* Active Recording Pill */}
          {isRecording && (
            <div className="flex min-w-0 items-center gap-2 rounded-full border border-rose-200 bg-rose-50/90 py-1.5 pl-2.5 pr-1.5">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                <span className="font-mono text-xs font-semibold tabular-nums text-rose-700">
                  {formatDuration(displayedRecordingSeconds)}
                </span>
              </div>

              <div className="hidden h-4 items-center gap-0.5 px-0.5 sm:flex">
                {[0.55, 0.95, 0.75, 1, 0.65].map((multiplier, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-rose-500 transition-all duration-75"
                    style={{
                      height: `${Math.max(
                        22,
                        Math.min(100, (0.25 + audioLevel * multiplier) * 100)
                      )}%`,
                    }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={onCancelRecording}
                title="Discard recording (Esc)"
                aria-label="Cancel recording"
                className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-2 text-[11px] font-semibold text-stone-600 shadow-2xs transition hover:bg-rose-100 hover:text-rose-800"
              >
                <X className="h-3 w-3" />
                <span className="hidden sm:inline">Cancel</span>
              </button>
            </div>
          )}

          {isSpeaking && !isRecording && (
            <button
              type="button"
              onClick={onStopSpeaking}
              aria-label="Mute speaker"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 text-xs font-medium text-stone-700 transition hover:bg-stone-100"
            >
              <VolumeX className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mute</span>
            </button>
          )}

          {!isRecording && (
            <div className="hidden min-w-0 items-center gap-2 md:flex">
              <span className="truncate text-xs font-medium text-stone-500">
                {statusLabel}
              </span>
              {!isBusy && !isDisabled && !isSpeaking && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
                  Space
                </span>
              )}
            </div>
          )}
        </div>

        {/* Toggle Persistent Text Input */}
        <button
          type="button"
          onClick={onToggleTextFallback}
          aria-label="Toggle keyboard input"
          className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
            showTextFallback
              ? "border-teal-300 bg-teal-50 text-teal-800"
              : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
          }`}
        >
          <Keyboard className="h-4 w-4" />
          <span className="hidden sm:inline">
            {showTextFallback ? "Keyboard On" : "Type Instead"}
          </span>
          <span className="sm:hidden">Type</span>
        </button>
      </div>

      {/* Persistent Text Input */}
      {showTextFallback && (
        <form onSubmit={handleFormSubmit} className="mt-2.5 flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={textInput}
            onChange={(e) => onTextInputChange(e.target.value)}
            readOnly={isDisabled || isRecording}
            placeholder={
              isDisabled
                ? "Simulation paused — reset to start fresh"
                : isBusy
                  ? "Waiting for Margaret... type your next reply"
                  : "Type what you'd say to Margaret..."
            }
            className="h-11 flex-1 rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/15"
          />
          <button
            type="submit"
            disabled={isBusy || !textInput.trim() || isDisabled || isRecording}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-45 sm:px-4"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      )}
    </div>
  );
}
