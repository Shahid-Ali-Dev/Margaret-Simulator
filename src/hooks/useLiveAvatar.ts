// src/hooks/useLiveAvatar.ts
"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import {
  chunkPcmBytes,
  decodeAudioBlobToPcm16kMono,
} from "@/lib/voice/pcm";

export type LiveAvatarProvider = "anam" | "simli" | null;
export type LiveAvatarStatus =
  | "off"
  | "connecting"
  | "connected"
  | "error";

interface AnamAudioStreamLike {
  sendAudioChunk: (chunk: Uint8Array | ArrayBuffer | string) => void;
  endSequence: () => void;
}

interface AnamClientLike {
  streamToVideoElement: (elementId: string) => Promise<void>;
  createAgentAudioInputStream: (config: {
    encoding: "pcm_s16le";
    sampleRate: number;
    channels: number;
  }) => AnamAudioStreamLike;
  interruptPersona: () => void;
  stopStreaming: () => Promise<void> | void;
  addListener?: (event: string, cb: (...args: unknown[]) => void) => void;
}

interface SimliClientLike {
  start: () => Promise<void>;
  stop: () => Promise<void> | void;
  sendAudioData: (audioData: Uint8Array) => void;
  ClearBuffer: () => void;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
}

export const AVATAR_VIDEO_ELEMENT_ID = "margaret-live-avatar-video";

// Reference per-minute production rates (USD) for LLMOps cost transparency
const AVATAR_RATE_PER_MIN: Record<Exclude<LiveAvatarProvider, null>, number> = {
  anam: 0.16,
  simli: 0.05,
};

export function useLiveAvatar() {
  const [status, setStatus] = useState<LiveAvatarStatus>("off");
  const [provider, setProvider] = useState<LiveAvatarProvider>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [isAvatarSpeaking, setIsAvatarSpeaking] = useState(false);
  const [activeSeconds, setActiveSeconds] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const anamClientRef = useRef<AnamClientLike | null>(null);
  const anamAudioStreamRef = useRef<AnamAudioStreamLike | null>(null);
  const simliClientRef = useRef<SimliClientLike | null>(null);
  const activeProviderRef = useRef<LiveAvatarProvider>(null);
  const speakTimerRef = useRef<number | null>(null);
  const sessionIntervalRef = useRef<number | null>(null);

  const clearSpeakTimer = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    setIsAvatarSpeaking(false);
  }, []);

  const stopLiveAvatar = useCallback(async () => {
    clearSpeakTimer();

    if (sessionIntervalRef.current !== null) {
      window.clearInterval(sessionIntervalRef.current);
      sessionIntervalRef.current = null;
    }

    if (anamClientRef.current) {
      try {
        await anamClientRef.current.stopStreaming();
      } catch {
        // Ignore teardown errors
      }
      anamClientRef.current = null;
      anamAudioStreamRef.current = null;
    }

    if (simliClientRef.current) {
      try {
        await simliClientRef.current.stop();
      } catch {
        // Ignore teardown errors
      }
      simliClientRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (audioRef.current) {
      audioRef.current.srcObject = null;
    }

    activeProviderRef.current = null;
    setProvider(null);
    setStatus("off");
  }, [clearSpeakTimer]);

  useEffect(() => {
    return () => {
      stopLiveAvatar();
    };
  }, [stopLiveAvatar]);

  const startSessionClock = useCallback(() => {
    if (sessionIntervalRef.current !== null) {
      window.clearInterval(sessionIntervalRef.current);
    }
    sessionIntervalRef.current = window.setInterval(() => {
      setActiveSeconds((s) => s + 1);
    }, 1000);
  }, []);

  const connectAnam = useCallback(async () => {
    const tokenRes = await fetch("/api/avatar/anam-token", { method: "POST" });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.sessionToken) {
      throw new Error(tokenData.error || "Anam token request failed");
    }

    const { createClient } = await import("@anam-ai/js-sdk");
    const client = createClient(tokenData.sessionToken, {
      disableInputAudio: true,
    }) as unknown as AnamClientLike;

    if (client.addListener) {
      client.addListener("CONNECTION_CLOSED", () => {
        if (activeProviderRef.current === "anam") {
          stopLiveAvatar();
          setAvatarError(
            "Anam live session ended (free sessions cap at 3 min). Switched back to portrait mode."
          );
        }
      });
    }

    await client.streamToVideoElement(AVATAR_VIDEO_ELEMENT_ID);
    const audioStream = client.createAgentAudioInputStream({
      encoding: "pcm_s16le",
      sampleRate: 16000,
      channels: 1,
    });

    anamClientRef.current = client;
    anamAudioStreamRef.current = audioStream;
    activeProviderRef.current = "anam";
    setProvider("anam");
    setStatus("connected");
    startSessionClock();
  }, [startSessionClock, stopLiveAvatar]);

  const connectSimli = useCallback(async () => {
    if (!videoRef.current || !audioRef.current) {
      throw new Error("Video/audio elements are not mounted yet.");
    }

    const tokenRes = await fetch("/api/avatar/simli-token", { method: "POST" });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.sessionToken) {
      throw new Error(tokenData.error || "Simli token request failed");
    }

    const { SimliClient, LogLevel } = await import("simli-client");
    const client = new SimliClient(
      tokenData.sessionToken,
      videoRef.current,
      audioRef.current,
      null,
      LogLevel.ERROR
    ) as unknown as SimliClientLike;

    if (client.on) {
      client.on("stop", () => {
        if (activeProviderRef.current === "simli") {
          stopLiveAvatar();
        }
      });
      client.on("error", (detail: unknown) => {
        console.warn("[Simli] Session error:", detail);
      });
    }

    await client.start();

    simliClientRef.current = client;
    activeProviderRef.current = "simli";
    setProvider("simli");
    setStatus("connected");
    startSessionClock();
  }, [startSessionClock, stopLiveAvatar]);

  /**
   * Connects Primary (Anam) -> Fallback (Simli).
   * Optional preferredProvider lets you explicitly test either engine.
   */
  const startLiveAvatar = useCallback(
    async (preferredProvider: "auto" | "anam" | "simli" = "auto") => {
      await stopLiveAvatar();
      setAvatarError(null);
      setStatus("connecting");

      const order: Array<"anam" | "simli"> =
        preferredProvider === "simli"
          ? ["simli", "anam"]
          : ["anam", "simli"];

      const failures: string[] = [];

      for (const engine of order) {
        try {
          if (engine === "anam") {
            await connectAnam();
          } else {
            await connectSimli();
          }
          return true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          failures.push(`${engine}: ${msg}`);
          console.warn(`[LiveAvatar Fallback] ${engine} failed:`, msg);
        }
      }

      setStatus("error");
      setAvatarError(
        "Live video unavailable (check ANAM_API_KEY / SIMLI_API_KEY or free minutes). Continuing with 5-expression portrait mode."
      );
      return false;
    },
    [connectAnam, connectSimli, stopLiveAvatar]
  );

  /**
   * Feeds a TTS audio Blob into the connected live WebRTC avatar.
   * Returns true if delivered to the live avatar, false if caller should play audio normally.
   */
  const speakThroughAvatar = useCallback(
    async (audioBlob: Blob): Promise<boolean> => {
      const current = activeProviderRef.current;
      if (!current) return false;

      try {
        const { pcmBytes, durationMs } = await decodeAudioBlobToPcm16kMono(
          audioBlob,
          16000
        );
        const chunks = chunkPcmBytes(pcmBytes, 6400);

        clearSpeakTimer();
        setIsAvatarSpeaking(true);

        if (current === "anam" && anamAudioStreamRef.current) {
          for (const chunk of chunks) {
            anamAudioStreamRef.current.sendAudioChunk(chunk);
          }
          anamAudioStreamRef.current.endSequence();
        } else if (current === "simli" && simliClientRef.current) {
          for (const chunk of chunks) {
            simliClientRef.current.sendAudioData(chunk);
          }
        } else {
          setIsAvatarSpeaking(false);
          return false;
        }

        // Account for WebRTC + avatar initial frame buffer (~550ms)
        speakTimerRef.current = window.setTimeout(() => {
          setIsAvatarSpeaking(false);
        }, durationMs + 600);

        return true;
      } catch (err) {
        console.warn("[LiveAvatar] Audio passthrough failed:", err);
        setIsAvatarSpeaking(false);
        return false;
      }
    },
    [clearSpeakTimer]
  );

  const interruptAvatar = useCallback(() => {
    clearSpeakTimer();
    if (activeProviderRef.current === "anam" && anamClientRef.current) {
      try {
        anamClientRef.current.interruptPersona();
        anamAudioStreamRef.current?.endSequence();
      } catch {
        // Ignore if stream already idle
      }
    } else if (activeProviderRef.current === "simli" && simliClientRef.current) {
      try {
        simliClientRef.current.ClearBuffer();
      } catch {
        // Ignore
      }
    }
  }, [clearSpeakTimer]);

  const estimatedAvatarCostUsd = provider
    ? Number(((activeSeconds / 60) * AVATAR_RATE_PER_MIN[provider]).toFixed(5))
    : 0;

  return {
    videoRef,
    audioRef,
    status,
    provider,
    avatarError,
    isAvatarSpeaking,
    activeSeconds,
    estimatedAvatarCostUsd,
    startLiveAvatar,
    stopLiveAvatar,
    speakThroughAvatar,
    interruptAvatar,
  };
}