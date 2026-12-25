// src/hooks/useVoiceRecorder.ts
"use client";

import { useState, useRef, useCallback, useEffect } from "react";

export interface RecordedClip {
  blob: Blob;
  durationMs: number;
  mimeType: string;
}

function getSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startTimeRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const resolveStopRef = useRef<((clip: RecordedClip | null) => void) | null>(
    null
  );
  

  const cleanupAudioResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    return () => cleanupAudioResources();
  }, [cleanupAudioResources]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(
        "Microphone access is not supported in this browser. Switch to text input below."
      );
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // Live mic volume meter via Web Audio API
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateMeter = () => {
        analyser.getByteTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const normalized = (dataArray[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        setAudioLevel(Math.min(1, rms * 4.5));
        rafRef.current = requestAnimationFrame(updateMeter);
      };
      rafRef.current = requestAnimationFrame(updateMeter);

      const mimeType = getSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const durationMs = Math.max(100, Date.now() - startTimeRef.current);
        const resolvedMime =
          recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        cleanupAudioResources();
        setIsRecording(false);

        if (resolveStopRef.current) {
          const resolver = resolveStopRef.current;
          resolveStopRef.current = null;
          resolver(durationMs < 300 ? null : { blob, durationMs, mimeType: resolvedMime });
        }
      };

      mediaRecorderRef.current = recorder;
      startTimeRef.current = Date.now();
      recorder.start();
      setIsRecording(true);
      return true;
    } catch (err) {
      cleanupAudioResources();
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission was denied. Allow mic access or switch to text mode."
          : "Could not access your microphone. Check device settings or use text mode.";
      setMicError(msg);
      return false;
    }
  }, [cleanupAudioResources]);

  const stopRecording = useCallback((): Promise<RecordedClip | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === "inactive") {
        cleanupAudioResources();
        setIsRecording(false);
        resolve(null);
        return;
      }
      resolveStopRef.current = resolve;
      recorder.stop();
    });
  }, [cleanupAudioResources]);

  const cancelRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    resolveStopRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    cleanupAudioResources();
    setIsRecording(false);
  }, [cleanupAudioResources]);

  return {
    isRecording,
    audioLevel,
    micError,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}