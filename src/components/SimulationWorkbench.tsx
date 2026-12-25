// src/components/SimulationWorkbench.tsx
"use client";

import { useState, useRef, useEffect } from "react";
import {
  RotateCcw,
  Activity,
  AlertTriangle,
  Volume2,
  ClipboardCheck,
  Info,
  Sparkles,
  SlidersHorizontal,
  X,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import {
  INITIAL_MARGARET_STATE,
  DEFAULT_VOICE_SETTINGS,
  type ChatApiResponse,
  type ChatMessage,
  type FeedbackApiResponse,
  type FeedbackReportData,
  type MargaretMood,
  type MargaretState,
  type PacingSignals,
  type StateSnapshot,
  type VoiceSettings,
} from "@/types/simulation";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useLiveAvatar } from "@/hooks/useLiveAvatar";
import VoiceControls from "@/components/VoiceControls";
import VoiceSettingsDrawer from "@/components/VoiceSettingsDrawer";
import SafetyBanner from "@/components/SafetyBanner";
import FeedbackReport from "@/components/FeedbackReport";
import ScenarioBriefModal from "@/components/ScenarioBriefModal";
import MargaretPresence from "@/components/MargaretPresence";
import MetricsDrawer from "@/components/MetricsDrawer";

const OPENING_TEXT =
  "Oh, hello... Who is it? If you've come to tell me it's time for a shower, I really don't need one today. I had a wash not long ago and it's far too chilly in there.";

const VOICE_SETTINGS_KEY = "margaret_sim_voice_settings_v1";
const BRIEF_SEEN_KEY = "margaret_sim_brief_seen_v1";
const TAB_SESSION_KEY = "margaret_sim_tab_session_v1";

const INITIAL_OPENING_MESSAGE: ChatMessage = {
  id: "init-1",
  role: "margaret",
  text: OPENING_TEXT,
  timestamp: "9:15 AM",
};

interface CostSplitState {
  stt: number;
  llm: number;
  tts: number;
}

const INITIAL_COST_SPLIT: CostSplitState = { stt: 0, llm: 0, tts: 0 };

interface SavedTabSession {
  messages: ChatMessage[];
  margaretState: MargaretState;
  trajectory: StateSnapshot[];
  safetyReason: string;
  lastReasoning: string;
  totalCostUsd: number;
  costSplit?: CostSplitState;
  lastLatency: {
    sttMs: number;
    llmMs: number;
    ttsMs: number;
    totalMs: number;
    sttProvider?: string;
    llmProvider?: string;
    ttsProvider?: string;
  } | null;
  feedbackReport: FeedbackReportData | null;
  feedbackMeta: { provider: string; latencyMs: number } | null;
  viewMode: "simulation" | "feedback";
}

const INITIAL_TRAJECTORY: StateSnapshot[] = [
  {
    turn: 0,
    trust: INITIAL_MARGARET_STATE.trust,
    agitation: INITIAL_MARGARET_STATE.agitation,
    willingness: INITIAL_MARGARET_STATE.willingness,
  },
];

function getClientTimestamp(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function deriveMood(state: MargaretState): MargaretMood {
  if (state.mode === "safety_escalation") return "facilitator";
  if (state.willingness === "agreed") return "agreed";
  if (state.agitation >= 65) return "defensive";
  if (state.trust >= 65) return "warming";
  if (state.trust >= 48) return "listening";
  return "guarded";
}

export default function SimulationWorkbench() {
  const [showBrief, setShowBrief] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [costSplit, setCostSplit] = useState<CostSplitState>(INITIAL_COST_SPLIT);

  const [messages, setMessages] = useState<ChatMessage[]>([
    INITIAL_OPENING_MESSAGE,
  ]);
  const [margaretState, setMargaretState] = useState<MargaretState>(
    INITIAL_MARGARET_STATE
  );
  const [trajectory, setTrajectory] =
    useState<StateSnapshot[]>(INITIAL_TRAJECTORY);

  const [textInput, setTextInput] = useState("");
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [pipelineStage, setPipelineStage] = useState<
    "idle" | "transcribing" | "thinking" | "synthesizing"
  >("idle");
  const [error, setError] = useState<string | null>(null);
  const [safetyReason, setSafetyReason] = useState<string>("");
  const [lastReasoning, setLastReasoning] = useState<string>(
    "Session ready. Waiting for the student's opening turn."
  );
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(
    DEFAULT_VOICE_SETTINGS
  );
  const [totalCostUsd, setTotalCostUsd] = useState(0);
  const [lastLatency, setLastLatency] = useState<{
    sttMs: number;
    llmMs: number;
    ttsMs: number;
    totalMs: number;
    sttProvider?: string;
    llmProvider?: string;
    ttsProvider?: string;
  } | null>(null);

  const [feedbackReport, setFeedbackReport] =
    useState<FeedbackReportData | null>(null);
  const [feedbackMeta, setFeedbackMeta] = useState<{
    provider: string;
    latencyMs: number;
  } | null>(null);
  const [isGeneratingFeedback, setIsGeneratingFeedback] = useState(false);
  const [viewMode, setViewMode] = useState<"simulation" | "feedback">(
    "simulation"
  );

  const interruptedOnCurrentTurnRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const {
    isRecording,
    audioLevel,
    micError,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoiceRecorder();

  const { isSpeaking, speakingRole, outputAudioLevel, speak, stopPlayback } =
    useAudioPlayer();

  const {
    videoRef: avatarVideoRef,
    audioRef: avatarAudioRef,
    status: liveAvatarStatus,
    provider: liveAvatarProvider,
    avatarError: liveAvatarError,
    isAvatarSpeaking,
    activeSeconds: liveAvatarSeconds,
    estimatedAvatarCostUsd,
    startLiveAvatar,
    stopLiveAvatar,
    resetAvatarCost,
    speakThroughAvatar,
    interruptAvatar,
  } = useLiveAvatar();

  const combinedIsSpeaking = isSpeaking || isAvatarSpeaking;
  const combinedSpeakingRole =
    speakingRole || (isAvatarSpeaking ? "margaret" : null);
  const combinedTotalCostUsd = totalCostUsd + estimatedAvatarCostUsd;

  function stopAllSpeech() {
    stopPlayback();
    interruptAvatar();
  }

  function speakMargaretOrFacilitator(
    text: string,
    role: "margaret" | "facilitator",
    options?: {
      moodOverride?: MargaretMood;
      voiceSettingsOverride?: VoiceSettings;
    }
  ) {
    const activeSettings = options?.voiceSettingsOverride ?? voiceSettings;
    const mood =
      options?.moodOverride ??
      (role === "facilitator" ? "facilitator" : deriveMood(margaretState));

    return speak(text, role, {
      mood,
      voiceSettings: activeSettings,
      onAudioBlobReady:
        role === "margaret" && liveAvatarStatus === "connected"
          ? speakThroughAvatar
          : undefined,
    });
  }

  useEffect(() => {
    if (viewMode === "simulation") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, pipelineStage, viewMode]);

  // Hydrate persistent preferences (localStorage) + tab-only conversation (sessionStorage)
  useEffect(() => {
    try {
      if (window.localStorage.getItem(BRIEF_SEEN_KEY) !== "true") {
        setShowBrief(true);
      }

      const savedVoice = window.localStorage.getItem(VOICE_SETTINGS_KEY);
      if (savedVoice) {
        setVoiceSettings({
          ...DEFAULT_VOICE_SETTINGS,
          ...JSON.parse(savedVoice),
        });
      }

      const raw = window.sessionStorage.getItem(TAB_SESSION_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SavedTabSession>;
        if (Array.isArray(saved.messages) && saved.messages.length > 0) {
          setMessages(saved.messages);
        }
        if (saved.margaretState) setMargaretState(saved.margaretState);
        if (Array.isArray(saved.trajectory) && saved.trajectory.length > 0) {
          setTrajectory(saved.trajectory);
        }
        if (typeof saved.safetyReason === "string") {
          setSafetyReason(saved.safetyReason);
        }
        if (typeof saved.lastReasoning === "string") {
          setLastReasoning(saved.lastReasoning);
        }
        if (typeof saved.totalCostUsd === "number") {
          setTotalCostUsd(saved.totalCostUsd);
        }
        if (
          saved.costSplit &&
          typeof saved.costSplit.stt === "number" &&
          typeof saved.costSplit.llm === "number" &&
          typeof saved.costSplit.tts === "number"
        ) {
          setCostSplit(saved.costSplit);
        }
        if (saved.lastLatency !== undefined) {
          setLastLatency(saved.lastLatency);
        }
        if (saved.feedbackReport !== undefined) {
          setFeedbackReport(saved.feedbackReport);
        }
        if (saved.feedbackMeta !== undefined) {
          setFeedbackMeta(saved.feedbackMeta);
        }
        if (saved.viewMode === "feedback" && saved.feedbackReport) {
          setViewMode("feedback");
        }
      }
    } catch {
      // Ignore corrupted or restricted browser storage
    } finally {
      setIsSessionHydrated(true);
    }
  }, []);

  // Persist active conversation to tab-only sessionStorage (after hydration)
  useEffect(() => {
    if (!isSessionHydrated) return;
    try {
      if (margaretState.turnCount === 0 && !feedbackReport) {
        window.sessionStorage.removeItem(TAB_SESSION_KEY);
        return;
      }

      const snapshot: SavedTabSession = {
        messages,
        margaretState,
        trajectory,
        safetyReason,
        lastReasoning,
        totalCostUsd,
        costSplit,
        lastLatency,
        feedbackReport,
        feedbackMeta,
        viewMode,
      };
      window.sessionStorage.setItem(TAB_SESSION_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota/storage errors
    }
  }, [
    isSessionHydrated,
    messages,
    margaretState,
    trajectory,
    safetyReason,
    lastReasoning,
    totalCostUsd,
    costSplit,
    lastLatency,
    feedbackReport,
    feedbackMeta,
    viewMode,
  ]);

  async function processStudentTurn(
    studentText: string,
    pacing: PacingSignals,
    sttMeta: { sttMs: number; sttProvider?: string; sttCostUsd: number }
  ) {
    setError(null);
    setFeedbackReport(null);
    setFeedbackMeta(null);
    const turnStart = performance.now();

    const studentMsg: ChatMessage = {
      id: `student-${Date.now()}`,
      role: "student",
      text: studentText,
      timestamp: getClientTimestamp(),
      pacing,
    };

    const priorHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, studentMsg]);

    try {
      setPipelineStage("thinking");
      const chatRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentMessage: studentText,
          history: priorHistory,
          currentState: margaretState,
          pacing,
          voiceTonePreset: voiceSettings.tonePreset,
        }),
      });

      const chatJson = await chatRes.json();
      if (!chatRes.ok) {
        throw new Error(chatJson.error || "Failed to generate reply.");
      }

      const apiData = chatJson as ChatApiResponse;
      const speakerRole =
        apiData.mode === "safety_escalation" ? "facilitator" : "margaret";

      // Disconnect live video immediately when stepping out of character for safety
      if (
        apiData.mode === "safety_escalation" &&
        liveAvatarStatus !== "off"
      ) {
        await stopLiveAvatar();
      }

      setPipelineStage("synthesizing");
      const ttsResult = await speakMargaretOrFacilitator(
        apiData.replyText,
        speakerRole,
        {
          moodOverride: deriveMood(apiData.updatedState),
        }
      );

      const turnCost =
        sttMeta.sttCostUsd +
        apiData.metrics.estimatedCostUsd +
        ttsResult.ttsCostUsd;
      const totalMs =
        sttMeta.sttMs + apiData.metrics.llmMs + ttsResult.ttsMs ||
        Math.round(performance.now() - turnStart);

      const replyMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: speakerRole,
        text: apiData.replyText,
        timestamp: getClientTimestamp(),
        detectedApproach: apiData.detectedApproach,
        metrics: {
          sttMs: sttMeta.sttMs,
          llmMs: apiData.metrics.llmMs,
          ttsMs: ttsResult.ttsMs,
          totalMs,
          llmProvider: apiData.metrics.llmProvider,
          sttProvider: sttMeta.sttProvider,
          ttsProvider: ttsResult.ttsProvider,
          inputTokens: apiData.metrics.inputTokens,
          outputTokens: apiData.metrics.outputTokens,
          estimatedCostUsd: turnCost,
        },
      };

      setMessages((prev) => [...prev, replyMsg]);
      setMargaretState(apiData.updatedState);
      setTrajectory((prev) => [
        ...prev,
        {
          turn: apiData.updatedState.turnCount,
          trust: apiData.updatedState.trust,
          agitation: apiData.updatedState.agitation,
          willingness: apiData.updatedState.willingness,
        },
      ]);
      setLastReasoning(apiData.stateReasoning);
      setTotalCostUsd((prev) => prev + turnCost);
      setCostSplit((prev) => ({
        stt: prev.stt + sttMeta.sttCostUsd,
        llm: prev.llm + apiData.metrics.estimatedCostUsd,
        tts: prev.tts + ttsResult.ttsCostUsd,
      }));

      setLastLatency({
        sttMs: sttMeta.sttMs,
        llmMs: apiData.metrics.llmMs,
        ttsMs: ttsResult.ttsMs,
        totalMs,
        sttProvider: sttMeta.sttProvider,
        llmProvider: apiData.metrics.llmProvider,
        ttsProvider: ttsResult.ttsProvider,
      });

      if (apiData.mode === "safety_escalation") {
        setSafetyReason(apiData.safetyReason);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      interruptedOnCurrentTurnRef.current = false;
      setPipelineStage("idle");
    }
  }

  async function handleMicClick() {
    if (isRecording) {
      const clip = await stopRecording();
      if (!clip) {
        setError("Recording was too short. Tap Speak, talk, then tap Stop.");
        return;
      }

      setError(null);
      setPipelineStage("transcribing");

      try {
        const formData = new FormData();
        formData.append("audio", clip.blob, "speech.webm");
        formData.append("durationMs", String(clip.durationMs));

        const sttRes = await fetch("/api/stt", {
          method: "POST",
          body: formData,
        });
        const sttData = await sttRes.json();

        if (!sttRes.ok) {
          throw new Error(sttData.error || "Transcription failed.");
        }

        const transcript = (sttData.transcript || "").trim();
        if (!transcript) {
          setError(
            "Didn't catch any speech. Please try speaking a little closer to the mic."
          );
          setPipelineStage("idle");
          return;
        }

        const wordCount = transcript.split(/\s+/).filter(Boolean).length;
        const durationSec = Math.max(
          sttData.durationSeconds || clip.durationMs / 1000,
          0.8
        );
        const wordsPerMinute = Math.round((wordCount / durationSec) * 60);

        await processStudentTurn(
          transcript,
          {
            interruptedMargaret: interruptedOnCurrentTurnRef.current,
            wordsPerMinute,
            speakingDurationMs: clip.durationMs,
            inputMethod: "voice",
          },
          {
            sttMs: sttData.sttMs ?? 0,
            sttProvider: sttData.provider,
            sttCostUsd: sttData.estimatedCostUsd ?? 0,
          }
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Speech recognition failed."
        );
        setPipelineStage("idle");
      }
    } else {
      interruptedOnCurrentTurnRef.current = false;
      await startRecording();
    }
  }

  async function handleInterruptAndSpeak() {
    stopAllSpeech();
    interruptedOnCurrentTurnRef.current = true;
    await startRecording();
  }

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || pipelineStage !== "idle" || isPausedForSafety) return;

    const wasInterrupted = combinedIsSpeaking;
    if (combinedIsSpeaking) stopAllSpeech();

    setTextInput("");
    await processStudentTurn(
      trimmed,
      {
        interruptedMargaret: wasInterrupted,
        inputMethod: "text",
      },
      { sttMs: 0, sttCostUsd: 0 }
    );
  }

  async function handleGenerateFeedback() {
    if (margaretState.turnCount < 1 || isGeneratingFeedback) return;

    cancelRecording();
    stopAllSpeech();
    if (liveAvatarStatus !== "off") {
      await stopLiveAvatar();
    }
    setError(null);
    setIsGeneratingFeedback(true);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: messages.map((m) => ({
            role: m.role,
            text: m.text,
            detectedApproach: m.detectedApproach,
            interruptedMargaret: m.pacing?.interruptedMargaret,
            wordsPerMinute: m.pacing?.wordsPerMinute,
          })),
          finalState: margaretState,
          stateTrajectory: trajectory,
          safetyTriggered: margaretState.mode === "safety_escalation",
          safetyReason,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate feedback.");
      }

      const apiData = data as FeedbackApiResponse;
      setFeedbackReport(apiData.report);
      setFeedbackMeta({
        provider: apiData.metrics.llmProvider,
        latencyMs: apiData.metrics.llmMs,
      });
      setTotalCostUsd((prev) => prev + apiData.metrics.estimatedCostUsd);
      setCostSplit((prev) => ({
        ...prev,
        llm: prev.llm + apiData.metrics.estimatedCostUsd,
      }));
      setViewMode("feedback");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate feedback."
      );
    } finally {
      setIsGeneratingFeedback(false);
    }
  }

  function performReset() {
    cancelRecording();
    stopAllSpeech();
    void stopLiveAvatar();
    resetAvatarCost();
    try {
      window.sessionStorage.removeItem(TAB_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    setMessages([INITIAL_OPENING_MESSAGE]);
    setMargaretState(INITIAL_MARGARET_STATE);
    setTrajectory(INITIAL_TRAJECTORY);
    setSafetyReason("");
    setError(null);
    setTotalCostUsd(0);
    setCostSplit(INITIAL_COST_SPLIT);
    setLastLatency(null);
    setFeedbackReport(null);
    setFeedbackMeta(null);
    setViewMode("simulation");
    setPipelineStage("idle");
    setShowResetConfirm(false);
    setLastReasoning("Session cleared.");
  }

  function handleResetRequest() {
    if (margaretState.turnCount === 0) {
      performReset();
    } else {
      setShowResetConfirm(true);
    }
  }

  function handleDismissBrief(playGreeting = false) {
    try {
      window.localStorage.setItem(BRIEF_SEEN_KEY, "true");
    } catch {
      // Ignore if storage is restricted
    }
    setShowBrief(false);
    if (playGreeting) {
      void speakMargaretOrFacilitator(OPENING_TEXT, "margaret").then((res) => {
        if (res?.ttsCostUsd) {
          setTotalCostUsd((prev) => prev + res.ttsCostUsd);
          setCostSplit((prev) => ({ ...prev, tts: prev.tts + res.ttsCostUsd }));
        }
      });
    }
  }

  function handleUpdateVoiceSettings(next: VoiceSettings) {
    setVoiceSettings(next);
    try {
      window.localStorage.setItem(VOICE_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  function handleCancelRecording() {
    cancelRecording();
    interruptedOnCurrentTurnRef.current = false;
    setError(null);
  }

  function handleReplayMessage(
    text: string,
    role: "margaret" | "facilitator"
  ) {
    void speakMargaretOrFacilitator(text, role).then((res) => {
      if (res?.ttsCostUsd) {
        setTotalCostUsd((prev) => prev + res.ttsCostUsd);
        setCostSplit((prev) => ({ ...prev, tts: prev.tts + res.ttsCostUsd }));
      }
    });
  }

  function handleReplayLastAssistantLine() {
    const lastAi = [...messages].reverse().find((m) => m.role !== "student");
    if (!lastAi) return;
    handleReplayMessage(
      lastAi.text,
      lastAi.role === "facilitator" ? "facilitator" : "margaret"
    );
  }

  async function handleToggleLiveAvatar() {
    if (liveAvatarStatus === "connected") {
      await stopLiveAvatar();
    } else {
      stopPlayback();
      await startLiveAvatar("auto");
    }
  }

  const isPausedForSafety = margaretState.mode === "safety_escalation";
  const isBusy = pipelineStage !== "idle" || isGeneratingFeedback;
  const canEndForFeedback = margaretState.turnCount >= 1;

  const shortcutsEnabled =
    viewMode === "simulation" &&
    !showBrief &&
    !showInspector &&
    !showVoiceSettings &&
    !showResetConfirm;

  const statusLabel = isGeneratingFeedback
    ? "Reviewing communication, consent & dignity..."
    : isRecording
      ? "Listening... tap Stop when finished"
      : pipelineStage === "transcribing"
        ? "Transcribing voice..."
        : pipelineStage === "thinking"
          ? "Margaret is thinking..."
          : pipelineStage === "synthesizing"
            ? "Synthesizing voice..."
            : combinedIsSpeaking
              ? combinedSpeakingRole === "facilitator"
                ? "Facilitator speaking"
                : "Margaret is speaking"
              : "Ready for your response";

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#EEF5F3_0%,_#F7F5F0_48%,_#F3F0EA_100%)] text-stone-900">
      {/* Entry Scenario Brief */}
      {showBrief && (
        <ScenarioBriefModal
          onStartWithVoice={() => handleDismissBrief(true)}
          onClose={() => handleDismissBrief(false)}
        />
      )}

      {/* Custom Clear Chat Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-stone-900">
              Clear chat and start fresh?
            </h3>
            <p className="mt-1.5 text-sm text-stone-600">
              This clears the current conversation, removes temporary tab
              memory, and resets Margaret&apos;s state.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Keep Current
              </button>
              <button
                type="button"
                onClick={performReset}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top-Level Slide-Over Drawers */}
      <MetricsDrawer
        isOpen={showInspector}
        onClose={() => setShowInspector(false)}
        state={margaretState}
        lastReasoning={lastReasoning}
        lastLatency={lastLatency}
        totalCostUsd={combinedTotalCostUsd}
        costBreakdown={{
          stt: costSplit.stt,
          llm: costSplit.llm,
          tts: costSplit.tts,
          avatar: estimatedAvatarCostUsd,
        }}
      />

      <VoiceSettingsDrawer
        isOpen={showVoiceSettings}
        onClose={() => setShowVoiceSettings(false)}
        settings={voiceSettings}
        onChange={handleUpdateVoiceSettings}
        isPreviewing={combinedIsSpeaking}
        onPreviewVoice={(sample, previewSettings) => {
          void speakMargaretOrFacilitator(sample, "margaret", {
            moodOverride: "guarded",
            voiceSettingsOverride: previewSettings,
          });
        }}
      />

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/85 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          {/* Left: Brand Identity */}
          <div className="flex min-w-0 items-center gap-3">
            {/* Pass src="/logo.png" or "/logo.webp" or "/logo.svg" if not using NEXT_PUBLIC_BRAND_LOGO */}
            <BrandLogo size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold tracking-tight text-stone-900 sm:text-[15px]">
                  Margaret
                </h1>
                <span className="hidden rounded-full border border-teal-200/80 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal-800 sm:inline-block">
                  Aged-Care Sim
                </span>
              </div>
              <p className="truncate text-[11px] text-stone-500">
                Willowbrook Care Home • Communication Studio
              </p>
            </div>
          </div>

          {/* Right: Segmented Tools + Primary CTA */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Grouped Utility Cluster */}
            <div className="inline-flex items-center gap-0.5 rounded-xl border border-stone-200/90 bg-stone-100/80 p-1">
              <button
                type="button"
                onClick={() => setShowBrief(true)}
                title="Open scenario brief"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:bg-white hover:text-stone-900 hover:shadow-2xs"
              >
                <Info className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Brief</span>
              </button>

              <button
                type="button"
                onClick={() => setShowVoiceSettings(true)}
                title="Voice & tone settings"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:bg-white hover:text-stone-900 hover:shadow-2xs"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" />
                <span className="hidden sm:inline">Voice</span>
              </button>

              <button
                type="button"
                onClick={() => setShowInspector(true)}
                title="LLMOps latency, cost & state inspector"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-stone-700 shadow-2xs transition hover:text-teal-900"
              >
                <Activity className="h-3.5 w-3.5 text-teal-700" />
                <span className="hidden md:inline">Inspector</span>
                <span className="font-mono text-[10px] font-semibold text-teal-800">
                  ${combinedTotalCostUsd.toFixed(4)}
                </span>
              </button>
            </div>

            {viewMode === "simulation" && (
              <button
                type="button"
                onClick={
                  feedbackReport
                    ? () => setViewMode("feedback")
                    : handleGenerateFeedback
                }
                disabled={!canEndForFeedback || isBusy || isRecording}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-stone-800 disabled:opacity-40"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {isGeneratingFeedback
                    ? "Evaluating..."
                    : feedbackReport
                      ? "View Feedback"
                      : "End & Feedback"}
                </span>
                <span className="sm:hidden">Feedback</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetRequest}
              title="Clear chat & start fresh"
              aria-label="Clear chat and start fresh"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-500 transition hover:border-stone-300 hover:bg-stone-100 hover:text-stone-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {viewMode === "feedback" && feedbackReport ? (
        <FeedbackReport
          report={feedbackReport}
          trajectory={trajectory}
          totalCostUsd={combinedTotalCostUsd}
          feedbackProvider={feedbackMeta?.provider || "llm"}
          feedbackLatencyMs={feedbackMeta?.latencyMs || 0}
          onBackToTranscript={() => setViewMode("simulation")}
          onStartNewSession={performReset}
        />
      ) : (
        <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-5 lg:grid-cols-12">
          {/* Left Column: Margaret Presence Stage */}
          <div className="space-y-4 lg:col-span-4">
            <MargaretPresence
              state={margaretState}
              outputAudioLevel={outputAudioLevel}
              isRecording={isRecording}
              audioLevel={audioLevel}
              isSpeaking={combinedIsSpeaking}
              speakingRole={combinedSpeakingRole}
              pipelineStage={pipelineStage}
              onReplayLastLine={handleReplayLastAssistantLine}
              canReplay={messages.some((m) => m.role !== "student")}
              avatarVideoRef={avatarVideoRef}
              avatarAudioRef={avatarAudioRef}
              liveAvatarStatus={liveAvatarStatus}
              liveAvatarProvider={liveAvatarProvider}
              liveAvatarError={liveAvatarError}
              liveAvatarSeconds={liveAvatarSeconds}
              onToggleLiveAvatar={handleToggleLiveAvatar}
            />

            {/* Quick Coaching Tips Card */}
            <div className="rounded-3xl border border-stone-200/80 bg-white/80 p-5 shadow-xs backdrop-blur">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-stone-800">
                <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                Practice Focus
              </div>
              <ul className="space-y-2 text-xs leading-relaxed text-stone-600">
                <li className="flex gap-2">
                  <span className="font-bold text-teal-700">1.</span>
                  <span>
                    Acknowledge her feelings before mentioning the shower.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="font-bold text-teal-700">2.</span>
                  <span>
                    Offer small choices (warming the room, a warm towel, or
                    starting slowly).
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="font-bold text-teal-700">3.</span>
                  <span>
                    Avoid interrupting or correcting her memory bluntly.
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* Right Column: Live Conversation Transcript + Controls */}
          <section className="flex h-[72vh] min-h-[520px] flex-col overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-sm lg:col-span-8 lg:h-[calc(100vh-132px)]">
            {isPausedForSafety && (
              <SafetyBanner
                safetyReason={safetyReason}
                canViewFeedback={canEndForFeedback}
                isGeneratingFeedback={isGeneratingFeedback}
                onViewFeedback={handleGenerateFeedback}
                onReset={performReset}
              />
            )}

            {/* Transcript Header Bar */}
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
              <span className="text-xs font-semibold text-stone-600">
                Live Transcript
              </span>
              <span className="font-mono text-[11px] text-stone-400">
                {margaretState.turnCount}{" "}
                {margaretState.turnCount === 1 ? "turn" : "turns"}
                {lastLatency ? ` • ${lastLatency.totalMs}ms last turn` : ""}
              </span>
            </div>

            {/* Messages */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`animate-msg-in flex flex-col ${
                    msg.role === "student" ? "items-end" : "items-start"
                  }`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                    <span className="font-semibold text-stone-700">
                      {msg.role === "student"
                        ? "You (Student)"
                        : msg.role === "facilitator"
                          ? "Simulation Facilitator"
                          : "Margaret"}
                    </span>
                    <span>{msg.timestamp}</span>
                    {msg.pacing?.wordsPerMinute && (
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 font-mono text-[10px] text-stone-600">
                        {msg.pacing.wordsPerMinute} WPM
                      </span>
                    )}
                    {msg.pacing?.interruptedMargaret && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Interrupted
                      </span>
                    )}
                  </div>

                  <div className="flex max-w-[85%] items-start gap-2">
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-2xs ${
                        msg.role === "student"
                          ? "rounded-tr-sm bg-teal-700 text-white"
                          : msg.role === "facilitator"
                            ? "rounded-tl-sm border border-sky-200 bg-sky-50 text-sky-950"
                            : "rounded-tl-sm border border-stone-200/80 bg-[#FAF8F5] text-stone-900"
                      }`}
                    >
                      {msg.text}
                    </div>
                    {msg.role !== "student" && (
                      <button
                        type="button"
                        onClick={() =>
                          handleReplayMessage(
                            msg.text,
                            msg.role === "facilitator"
                              ? "facilitator"
                              : "margaret"
                          )
                        }
                        title="Replay line"
                        className="mt-1 rounded-full p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-teal-700"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {isBusy && (
                <div className="flex items-center gap-2 text-xs text-stone-400">
                  <span className="inline-flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500" />
                  </span>
                  <span>{statusLabel}</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {(error || micError) && (
              <div className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error || micError}</span>
                </div>
                {error && (
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    aria-label="Dismiss error"
                    className="rounded-md p-1 text-rose-500 hover:bg-rose-100 hover:text-rose-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <VoiceControls
              isRecording={isRecording}
              audioLevel={audioLevel}
              isBusy={isBusy}
              statusLabel={statusLabel}
              isSpeaking={combinedIsSpeaking}
              isDisabled={isPausedForSafety}
              shortcutsEnabled={shortcutsEnabled}
              showTextFallback={showTextFallback}
              textInput={textInput}
              onTextInputChange={setTextInput}
              onToggleTextFallback={() => setShowTextFallback((v) => !v)}
              onMicClick={handleMicClick}
              onCancelRecording={handleCancelRecording}
              onInterruptAndSpeak={handleInterruptAndSpeak}
              onStopSpeaking={stopAllSpeech}
              onTextSubmit={handleTextSubmit}
            />
          </section>
        </main>
      )}

      <footer className="mx-auto max-w-6xl px-6 pb-5 pt-1 text-center text-[11px] text-stone-400">
        Synthetic aged-care training scenario • Tab-only memory (cleared on
        reset or tab close) • No real resident or student data stored
      </footer>
    </div>
  );
}