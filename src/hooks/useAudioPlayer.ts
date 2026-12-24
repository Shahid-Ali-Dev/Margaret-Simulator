// src/hooks/useAudioPlayer.ts
"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type { MargaretMood, VoiceSettings } from "@/types/simulation";

export interface PlaybackTelemetry {
  ttsMs: number;
  ttsProvider: string;
  ttsCostUsd: number;
}

export interface SpeakOptions {
  mood?: MargaretMood;
  voiceSettings?: VoiceSettings;
  /** If returns true, audio was routed to a live WebRTC avatar (skip local <audio> playback). */
  onAudioBlobReady?: (blob: Blob) => Promise<boolean>;
}

export function useAudioPlayer() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingRole, setSpeakingRole] = useState<
    "margaret" | "facilitator" | null
  >(null);
  const [outputAudioLevel, setOutputAudioLevel] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const fallbackPulseRef = useRef<number | null>(null);

  const cleanupAnalyser = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (fallbackPulseRef.current !== null) {
      window.clearInterval(fallbackPulseRef.current);
      fallbackPulseRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setOutputAudioLevel(0);
  }, []);

  const stopPlayback = useCallback(() => {
    cleanupAnalyser();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSpeakingRole(null);
  }, [cleanupAnalyser]);

  useEffect(() => {
    return () => stopPlayback();
  }, [stopPlayback]);

  const attachAudioMeter = useCallback(
    (audio: HTMLAudioElement) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;

        const source = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;

        source.connect(analyser);
        analyser.connect(ctx.destination);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const norm = (dataArray[i] - 128) / 128;
            sumSquares += norm * norm;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);
          setOutputAudioLevel(Math.min(1, rms * 5));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // If Web Audio meter fails, audio still plays normally
        cleanupAnalyser();
      }
    },
    [cleanupAnalyser]
  );

  const speakWithBrowserFallback = useCallback(
    (text: string, role: "margaret" | "facilitator") => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setIsSpeaking(false);
        setSpeakingRole(null);
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-GB";
      utterance.rate = role === "margaret" ? 0.88 : 0.98;
      utterance.pitch = role === "margaret" ? 0.92 : 1.0;

      utterance.onstart = () => {
        fallbackPulseRef.current = window.setInterval(() => {
          setOutputAudioLevel(0.25 + Math.random() * 0.55);
        }, 110);
      };
      utterance.onend = () => {
        cleanupAnalyser();
        setIsSpeaking(false);
        setSpeakingRole(null);
      };
      utterance.onerror = () => {
        cleanupAnalyser();
        setIsSpeaking(false);
        setSpeakingRole(null);
      };

      setIsSpeaking(true);
      setSpeakingRole(role);
      window.speechSynthesis.speak(utterance);
    },
    [cleanupAnalyser]
  );

  const speak = useCallback(
    async (
      text: string,
      role: "margaret" | "facilitator",
      options?: SpeakOptions
    ): Promise<PlaybackTelemetry> => {
      stopPlayback();
      const start = performance.now();
      const settings = options?.voiceSettings;

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            role,
            mood: options?.mood,
            speed: settings?.speechSpeed,
            tonePreset: settings?.tonePreset,
            providerPreference: settings?.providerPreference,
            cartesiaVoiceId: settings?.cartesiaVoiceId,
            elevenLabsVoiceId: settings?.elevenLabsVoiceId,
          }),
        });

        if (!res.ok) {
          throw new Error(`TTS API returned ${res.status}`);
        }

        const ttsProvider =
          res.headers.get("X-TTS-Provider") || "server/tts";
        const ttsMs =
          Number(res.headers.get("X-TTS-Latency-Ms")) ||
          Math.round(performance.now() - start);
        const ttsCostUsd = Number(res.headers.get("X-TTS-Cost-Usd")) || 0;
        const nativeSpeedApplied =
          res.headers.get("X-TTS-Native-Speed") === "true";

        const blob = await res.blob();

        // Route to live WebRTC avatar (Anam / Simli) when active
        if (options?.onAudioBlobReady) {
          const handledByAvatar = await options.onAudioBlobReady(blob);
          if (handledByAvatar) {
            return { ttsMs, ttsProvider, ttsCostUsd };
          }
        }

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        // Gentle client-side pacing fallback for providers without native speed control (e.g., Deepgram)
        if (!nativeSpeedApplied && role === "margaret") {
          const targetSpeed = settings?.speechSpeed ?? 0.74;
          // Keep pitch natural by clamping client playbackRate to 0.85..1.05
          audio.playbackRate = Math.max(0.85, Math.min(1.05, targetSpeed + 0.14));
          audio.preservesPitch = true;
        }
        audioRef.current = audio;

        attachAudioMeter(audio);
        setIsSpeaking(true);
        setSpeakingRole(role);

        audio.onended = () => {
          cleanupAnalyser();
          setIsSpeaking(false);
          setSpeakingRole(null);
        };
        audio.onerror = () => {
          cleanupAnalyser();
          setIsSpeaking(false);
          setSpeakingRole(null);
        };

        await audio.play();

        return { ttsMs, ttsProvider, ttsCostUsd };
      } catch (err) {
        console.warn(
          "[AudioPlayer] Falling back to browser speechSynthesis:",
          err
        );
        speakWithBrowserFallback(text, role);
        return {
          ttsMs: Math.round(performance.now() - start),
          ttsProvider: "browser/speech-synthesis",
          ttsCostUsd: 0,
        };
      }
    },
    [stopPlayback, attachAudioMeter, cleanupAnalyser, speakWithBrowserFallback]
  );

  return {
    isSpeaking,
    speakingRole,
    outputAudioLevel,
    speak,
    stopPlayback,
  };
}