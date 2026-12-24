// src/components/VoiceControls.tsx
"use client";

import { useRef, useEffect } from "react";
import { Mic, Square, Send, Keyboard, VolumeX, Loader2 } from "lucide-react";

interface VoiceControlsProps {
  isRecording: boolean;
  audioLevel: number;
  isBusy: boolean;
  statusLabel: string;
  isSpeaking: boolean;
  isDisabled: boolean;
  showTextFallback: boolean;
  textInput: string;
  onTextInputChange: (val: string) => void;
  onToggleTextFallback: () => void;
  onMicClick: () => void;
  onInterruptAndSpeak: () => void;
  onStopSpeaking: () => void;
  onTextSubmit: (e: React.FormEvent) => void;
}

export default function VoiceControls({
  isRecording,
  audioLevel,
  isBusy,
  statusLabel,
  isSpeaking,
  isDisabled,
  showTextFallback,
  textInput,
  onTextInputChange,
  onToggleTextFallback,
  onMicClick,
  onInterruptAndSpeak,
  onStopSpeaking,
  onTextSubmit,
}: VoiceControlsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const ringScale = 1 + audioLevel * 0.45;

  // Keep focus pinned to text input when user toggles it open or after a turn completes
  useEffect(() => {
    if (showTextFallback && !isDisabled && !isRecording) {
      inputRef.current?.focus();
    }
  }, [showTextFallback, isBusy, isDisabled, isRecording]);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy || isDisabled || isRecording || !textInput.trim()) return;
    onTextSubmit(e);
    // Keep input focused immediately on submit
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  return (
    <div className="border-t border-stone-200/90 bg-white/95 p-4 backdrop-blur">
      {/* Main Voice Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Primary Mic / Stop / Interrupt Pill */}
          <div className="relative flex items-center justify-center">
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
              className={`relative z-10 inline-flex items-center gap-2.5 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-md transition-all active:scale-[0.98] disabled:opacity-50 ${
                isRecording
                  ? "bg-rose-600 shadow-rose-600/25 hover:bg-rose-700"
                  : isSpeaking
                    ? "bg-amber-600 shadow-amber-600/25 hover:bg-amber-700"
                    : "bg-teal-700 shadow-teal-900/20 hover:bg-teal-800"
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Stop &amp; Send
                </>
              ) : isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : isSpeaking ? (
                <>
                  <Mic className="h-4 w-4" />
                  Interrupt &amp; Speak
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Speak to Margaret
                </>
              )}
            </button>
          </div>

          {/* Live Mic Equalizer Bars */}
          {isRecording && (
            <div className="flex h-6 items-center gap-1 px-1">
              {[0.55, 0.95, 0.75, 1, 0.65].map((multiplier, i) => (
                <span
                  key={i}
                  className="w-1 rounded-full bg-rose-500 transition-all duration-75"
                  style={{
                    height: `${Math.max(20, Math.min(100, (0.25 + audioLevel * multiplier) * 100))}%`,
                  }}
                />
              ))}
            </div>
          )}

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              <VolumeX className="h-3.5 w-3.5" />
              Mute
            </button>
          )}

          <span className="text-xs font-medium text-stone-500">
            {statusLabel}
          </span>
        </div>

        {/* Toggle Persistent Text Input */}
        <button
          type="button"
          onClick={onToggleTextFallback}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
            showTextFallback
              ? "border-teal-300 bg-teal-50 text-teal-800"
              : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
          }`}
        >
          <Keyboard className="h-3.5 w-3.5" />
          {showTextFallback ? "Keyboard On" : "Type Instead"}
        </button>
      </div>

      {/* Persistent Text Input (never unmounts or blurs while sending) */}
      {showTextFallback && (
        <form onSubmit={handleFormSubmit} className="mt-3 flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={textInput}
            onChange={(e) => onTextInputChange(e.target.value)}
            readOnly={isDisabled || isRecording}
            placeholder={
              isDisabled
                ? "Simulation paused — reset to start a fresh session"
                : isBusy
                  ? "Waiting for Margaret to finish... you can type your next reply"
                  : "Type what you would say to Margaret and press Enter..."
            }
            className="flex-1 rounded-xl border border-stone-300 bg-stone-50/50 px-4 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/15"
          />
          <button
            type="submit"
            disabled={isBusy || !textInput.trim() || isDisabled || isRecording}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-45"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Send
          </button>
        </form>
      )}
    </div>
  );
}