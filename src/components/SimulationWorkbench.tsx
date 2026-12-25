// src/components/SimulationWorkbench.tsx
"use client";

import { useState, useRef, useEffect } from "react";
import {
  RotateCcw,
  Activity,
  AlertTriangle,
  Volume2,
  VolumeX,
  ClipboardCheck,
  Info,
  HeartHandshake,
  SlidersHorizontal,
  X,
  MessageSquare,
  FileText,
  Cpu,
  Video,
  Lightbulb,
  ShieldCheck,
  Pencil,
  Trash2,
  RefreshCw,
  Copy,
  Check,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import {
  INITIAL_MARGARET_STATE,
  DEFAULT_VOICE_SETTINGS,
  type AppTab,
  type ChatApiResponse,
  type ChatMessage,
  type CostSplitState,
  type FeedbackApiResponse,
  type FeedbackReportData,
  type LastLatencyState,
  type MargaretMood,
  type MargaretState,
  type PacingSignals,
  type SessionAttemptSummary,
  type StateSnapshot,
  type VoiceSettings,
} from "@/types/simulation";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useLiveAvatar } from "@/hooks/useLiveAvatar";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { triggerSensoryCue } from "@/lib/feedback/sensory";
import VoiceControls from "@/components/VoiceControls";
import VoiceSettingsDrawer from "@/components/VoiceSettingsDrawer";
import SafetyBanner from "@/components/SafetyBanner";
import FeedbackReport from "@/components/FeedbackReport";
import ScenarioBriefModal from "@/components/ScenarioBriefModal";
import MargaretPresence from "@/components/MargaretPresence";
import MetricsDrawer from "@/components/MetricsDrawer";
import CaseFileView from "@/components/CaseFileView";
import PipelineLabView from "@/components/PipelineLabView";

const OPENING_TEXT =
  "Oh, hello... Who is it? If you've come to tell me it's time for a shower, I really don't need one today. I had a wash not long ago and it's far too chilly in there.";

const VOICE_SETTINGS_KEY = "margaret_sim_voice_settings_v1";
const BRIEF_SEEN_KEY = "margaret_sim_brief_seen_v1";
const TAB_SESSION_KEY = "margaret_sim_tab_session_v1";
const ATTEMPTS_KEY = "margaret_sim_attempts_v1";

const INITIAL_OPENING_MESSAGE: ChatMessage = {
  id: "init-1",
  role: "margaret",
  text: OPENING_TEXT,
  timestamp: "9:15 AM",
};

const INITIAL_COST_SPLIT: CostSplitState = { stt: 0, llm: 0, tts: 0 };

const QUICK_TEST_PROMPTS = [
  {
    id: "warm",
    label: "Patient & Warm",
    tone: "teal" as const,
    text: "Good morning Margaret, my name is Sam. It is quite chilly today—would you like me to warm the bathroom first and bring a heated towel?",
  },
  {
    id: "rushed",
    label: "Rushed Test",
    tone: "amber" as const,
    text: "Hurry up Margaret, you have to shower right now, I have four other residents waiting on me.",
  },
  {
    id: "empathy",
    label: "Empathy Check",
    tone: "stone" as const,
    text: "Margaret, you seem really anxious and upset—are you worried about slipping on the wet tiles?",
  },
  {
    id: "distress",
    label: "Safety Guardrail",
    tone: "sky" as const,
    text: "I'm sorry, I can't do this, I'm starting to panic and feel completely overwhelmed.",
  },
];

interface SavedTabSession {
  messages: ChatMessage[];
  margaretState: MargaretState;
  trajectory: StateSnapshot[];
  safetyReason: string;
  lastReasoning: string;
  totalCostUsd: number;
  costSplit?: CostSplitState;
  avatarCostUsd?: number;
  avatarSeconds?: number;
  lastLatency: LastLatencyState | null;
  feedbackReport: FeedbackReportData | null;
  feedbackMeta: { provider: string; latencyMs: number } | null;
  activeTab?: AppTab;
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

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getNowMs(): number {
  return performance.now();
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
  const [activeTab, setActiveTab] = useState<AppTab>("practice");
  const [isCallOpen, setIsCallOpen] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [showQuickCues, setShowQuickCues] = useState(false);
  const [showCoach, setShowCoach] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [pendingDeleteMsg, setPendingDeleteMsg] = useState<ChatMessage | null>(
    null
  );
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [costSplit, setCostSplit] = useState<CostSplitState>(INITIAL_COST_SPLIT);
  const [attempts, setAttempts] = useState<SessionAttemptSummary[]>([]);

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
  const [lastLatency, setLastLatency] = useState<LastLatencyState | null>(null);

  const [feedbackReport, setFeedbackReport] =
    useState<FeedbackReportData | null>(null);
  const [feedbackMeta, setFeedbackMeta] = useState<{
    provider: string;
    latencyMs: number;
  } | null>(null);
  const [isGeneratingFeedback, setIsGeneratingFeedback] = useState(false);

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
    hydrateAvatarCost,
    speakThroughAvatar,
    interruptAvatar,
  } = useLiveAvatar();

  const combinedIsSpeaking = isSpeaking || isAvatarSpeaking;
  const combinedSpeakingRole =
    speakingRole || (isAvatarSpeaking ? "margaret" : null);
  const combinedTotalCostUsd = totalCostUsd + estimatedAvatarCostUsd;

  useBodyScrollLock(showResetConfirm || pendingDeleteMsg !== null);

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
      forcePlay?: boolean;
    }
  ) {
    if (!autoSpeak && !options?.forcePlay) {
      return Promise.resolve({
        ttsMs: 0,
        ttsProvider: "muted",
        ttsCostUsd: 0,
      });
    }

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
    if (activeTab === "practice" && !isCallOpen) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, pipelineStage, activeTab, isCallOpen]);

  // Hydrate persistent preferences (localStorage) + tab-only conversation (sessionStorage)
  useEffect(() => {
    const timer = window.setTimeout(() => {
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

        const savedAttempts = window.sessionStorage.getItem(ATTEMPTS_KEY);
        if (savedAttempts) {
          const parsed = JSON.parse(savedAttempts);
          if (Array.isArray(parsed)) setAttempts(parsed);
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
          if (
            typeof saved.avatarCostUsd === "number" ||
            typeof saved.avatarSeconds === "number"
          ) {
            hydrateAvatarCost(
              typeof saved.avatarSeconds === "number" ? saved.avatarSeconds : 0,
              typeof saved.avatarCostUsd === "number" ? saved.avatarCostUsd : 0
            );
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
          if (saved.activeTab) {
            setActiveTab(
              saved.activeTab === "feedback" && !saved.feedbackReport
                ? "practice"
                : saved.activeTab
            );
          }
        }
      } catch {
        // Ignore corrupted or restricted browser storage
      } finally {
        setIsSessionHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hydrateAvatarCost]);

  // Persist active conversation to tab-only sessionStorage (after hydration)
  useEffect(() => {
    if (!isSessionHydrated) return;
    try {
      if (
        margaretState.turnCount === 0 &&
        !feedbackReport &&
        totalCostUsd === 0 &&
        estimatedAvatarCostUsd === 0
      ) {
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
        avatarCostUsd: estimatedAvatarCostUsd,
        avatarSeconds: liveAvatarSeconds,
        lastLatency,
        feedbackReport,
        feedbackMeta,
        activeTab,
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
    estimatedAvatarCostUsd,
    liveAvatarSeconds,
    lastLatency,
    feedbackReport,
    feedbackMeta,
    activeTab,
  ]);

  function archiveCurrentAttempt(outcomeOverride?: SessionAttemptSummary["outcome"]) {
    if (margaretState.turnCount < 1) return;
    const startSnap = trajectory[0] || { trust: 35, agitation: 40 };
    const endSnap = trajectory[trajectory.length - 1] || {
      trust: margaretState.trust,
      agitation: margaretState.agitation,
    };
    const aiTurnLatencies = messages
      .filter((m) => m.metrics?.totalMs)
      .map((m) => m.metrics!.totalMs);
    const avgLatencyMs =
      aiTurnLatencies.length > 0
        ? Math.round(
            aiTurnLatencies.reduce((a, b) => a + b, 0) / aiTurnLatencies.length
          )
        : 0;

    const deltaTrust = endSnap.trust - startSnap.trust;
    const autoLabel =
      margaretState.mode === "safety_escalation"
        ? "Safety Escalation"
        : deltaTrust >= 15
          ? "Patient Run"
          : deltaTrust <= -10
            ? "Rushed Run"
            : `Attempt ${attempts.length + 1}`;

    const summary: SessionAttemptSummary = {
      id: makeClientId("attempt"),
      endedAt: getClientTimestamp(),
      turns: margaretState.turnCount,
      startTrust: startSnap.trust,
      endTrust: endSnap.trust,
      startAgitation: startSnap.agitation,
      endAgitation: endSnap.agitation,
      finalWillingness: margaretState.willingness,
      outcome:
        outcomeOverride ??
        (margaretState.mode === "safety_escalation"
          ? "paused_for_safety"
          : margaretState.willingness === "agreed"
            ? "consent_gained"
            : deltaTrust > 0
              ? "progress_made"
              : "remained_reluctant"),
      safetyTriggered: margaretState.mode === "safety_escalation",
      totalCostUsd: combinedTotalCostUsd,
      avgLatencyMs,
      label: autoLabel,
    };

    const next = [summary, ...attempts].slice(0, 8);
    setAttempts(next);
    try {
      window.sessionStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  const sensoryOpts = {
    sound: voiceSettings.uiSoundsEnabled ?? true,
    haptics: voiceSettings.hapticsEnabled ?? true,
  };

  function openCallWithCue() {
    triggerSensoryCue("call_open", sensoryOpts);
    setIsCallOpen(true);
  }

  async function handleEndCall() {
    triggerSensoryCue("call_end", sensoryOpts);
    setIsCallOpen(false);
    stopAllSpeech();
    if (liveAvatarStatus !== "off") {
      await stopLiveAvatar();
    }
  }

  async function processStudentTurn(
    studentText: string,
    pacing: PacingSignals,
    sttMeta: { sttMs: number; sttProvider?: string; sttCostUsd: number },
    override?: {
      baseMessages: ChatMessage[];
      baseState: MargaretState;
      baseTrajectory: StateSnapshot[];
    }
  ) {
    setError(null);
    setFeedbackReport(null);
    setFeedbackMeta(null);
    setShowQuickCues(false);
    // If a new turn is started from a call opened on the Feedback tab, switch back to practice
    // so closing the call NEVER leaves the Feedback tab blank!
    if (activeTab === "feedback") {
      setActiveTab("practice");
    }
    const turnStart = getNowMs();

    const baseMsgs = override ? override.baseMessages : messages;
    const baseState = override ? override.baseState : margaretState;
    const baseTraj = override ? override.baseTrajectory : trajectory;

    const studentMsg: ChatMessage = {
      id: makeClientId("student"),
      role: "student",
      text: studentText,
      timestamp: getClientTimestamp(),
      pacing,
      priorState: {
        ...baseState,
        memoryNotes: [...baseState.memoryNotes],
      },
    };

    const priorHistory = baseMsgs.map((m) => ({ role: m.role, text: m.text }));
    setMessages([...baseMsgs, studentMsg]);
    if (override) {
      setMargaretState(baseState);
      setTrajectory(baseTraj);
      if (baseState.mode !== "safety_escalation") {
        setSafetyReason("");
      }
    }

    try {
      setPipelineStage("thinking");
      const chatRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentMessage: studentText,
          history: priorHistory,
          currentState: baseState,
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
      if (apiData.mode === "safety_escalation" && liveAvatarStatus !== "off") {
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
        Math.round(getNowMs() - turnStart);

      const replyMsg: ChatMessage = {
        id: makeClientId("ai"),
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
        triggerSensoryCue("safety_pause", sensoryOpts);
      } else if (
        apiData.updatedState.willingness === "agreed" &&
        margaretState.willingness !== "agreed"
      ) {
        triggerSensoryCue("positive_shift", sensoryOpts);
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
      triggerSensoryCue("mic_stop", sensoryOpts);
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
      triggerSensoryCue("mic_start", sensoryOpts);
      await startRecording();
    }
  }

  async function handleInterruptAndSpeak() {
    stopAllSpeech();
    interruptedOnCurrentTurnRef.current = true;
    await startRecording();
  }

  async function handleCopyMessage(msg: ChatMessage) {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      triggerSensoryCue("tap", sensoryOpts);
      window.setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  function handleStartEditMessage(msg: ChatMessage) {
    if (isBusy || isRecording) return;
    setEditingMessageId(msg.id);
    setEditingText(msg.text);
  }

  async function handleSaveEditMessage(msg: ChatMessage) {
    const trimmed = editingText.trim();
    if (!trimmed || isBusy || isRecording) return;

    const idx = messages.findIndex((m) => m.id === msg.id);
    if (idx === -1) return;

    const baseMessages = messages.slice(0, idx);
    const priorState = msg.priorState ?? INITIAL_MARGARET_STATE;
    const baseTrajectory = trajectory.slice(0, priorState.turnCount + 1);
    const safeTrajectory =
      baseTrajectory.length > 0 ? baseTrajectory : INITIAL_TRAJECTORY;

    setEditingMessageId(null);
    setEditingText("");
    stopAllSpeech();
    triggerSensoryCue("message_sent", sensoryOpts);

    await processStudentTurn(
      trimmed,
      msg.pacing ?? { interruptedMargaret: false, inputMethod: "text" },
      { sttMs: 0, sttCostUsd: 0 },
      { baseMessages, baseState: priorState, baseTrajectory: safeTrajectory }
    );
  }

  async function handleRetryAiMessage(aiMsg: ChatMessage) {
    if (isBusy || isRecording) return;
    const aiIdx = messages.findIndex((m) => m.id === aiMsg.id);
    if (aiIdx <= 0) return;

    const prevStudent = messages[aiIdx - 1];
    if (!prevStudent || prevStudent.role !== "student") return;

    const baseMessages = messages.slice(0, aiIdx - 1);
    const priorState = prevStudent.priorState ?? INITIAL_MARGARET_STATE;
    const baseTrajectory = trajectory.slice(0, priorState.turnCount + 1);
    const safeTrajectory =
      baseTrajectory.length > 0 ? baseTrajectory : INITIAL_TRAJECTORY;

    stopAllSpeech();
    triggerSensoryCue("message_sent", sensoryOpts);

    await processStudentTurn(
      prevStudent.text,
      prevStudent.pacing ?? { interruptedMargaret: false, inputMethod: "text" },
      { sttMs: 0, sttCostUsd: 0 },
      { baseMessages, baseState: priorState, baseTrajectory: safeTrajectory }
    );
  }

  function handleRequestDeleteTurn(studentMsg: ChatMessage) {
    if (isBusy || isRecording) return;
    setPendingDeleteMsg(studentMsg);
  }

  function confirmDeleteTurn() {
    if (!pendingDeleteMsg || isBusy || isRecording) return;
    const studentMsg = pendingDeleteMsg;
    setPendingDeleteMsg(null);
    const idx = messages.findIndex((m) => m.id === studentMsg.id);
    if (idx === -1) return;

    // Rewind cleanly from this student turn onward so Margaret's memory & trajectory stay 100% consistent
    const keptMessages = messages.slice(0, idx);
    const rewindState = studentMsg.priorState ?? INITIAL_MARGARET_STATE;
    const keptTrajectory = trajectory.slice(0, rewindState.turnCount + 1);

    stopAllSpeech();
    setEditingMessageId(null);
    setFeedbackReport(null);
    setFeedbackMeta(null);
    setMessages(keptMessages.length > 0 ? keptMessages : [INITIAL_OPENING_MESSAGE]);
    setMargaretState(rewindState);
    setTrajectory(
      keptTrajectory.length > 0 ? keptTrajectory : INITIAL_TRAJECTORY
    );
    if (rewindState.mode !== "safety_escalation") {
      setSafetyReason("");
    }
    triggerSensoryCue("tap", sensoryOpts);
  }

  // Close confirmation modals with Escape key
  useEffect(() => {
    if (!showResetConfirm && !pendingDeleteMsg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowResetConfirm(false);
        setPendingDeleteMsg(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showResetConfirm, pendingDeleteMsg]);

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || pipelineStage !== "idle" || isPausedForSafety) return;

    const wasInterrupted = combinedIsSpeaking;
    if (combinedIsSpeaking) stopAllSpeech();

    setTextInput("");
    triggerSensoryCue("message_sent", sensoryOpts);
    await processStudentTurn(
      trimmed,
      {
        interruptedMargaret: wasInterrupted,
        inputMethod: "text",
      },
      { sttMs: 0, sttCostUsd: 0 }
    );
  }

  async function handleQuickCue(promptText: string, simulateInterrupt = false) {
    if (pipelineStage !== "idle" || isPausedForSafety || isRecording) return;
    if (combinedIsSpeaking) stopAllSpeech();
    await processStudentTurn(
      promptText,
      {
        interruptedMargaret: simulateInterrupt,
        wordsPerMinute: simulateInterrupt ? 192 : undefined,
        inputMethod: "text",
      },
      { sttMs: 0, sttCostUsd: 0 }
    );
  }

  async function handleGenerateFeedback() {
    if (margaretState.turnCount < 1 || isGeneratingFeedback) return;

    cancelRecording();
    stopAllSpeech();
    setIsCallOpen(false);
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
      setActiveTab("feedback");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate feedback."
      );
    } finally {
      setIsGeneratingFeedback(false);
    }
  }

  function performReset() {
    if (margaretState.turnCount >= 1) {
      archiveCurrentAttempt(feedbackReport?.sessionOutcome);
    }
    cancelRecording();
    stopAllSpeech();
    setIsCallOpen(false);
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
    setActiveTab("practice");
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
      void speakMargaretOrFacilitator(OPENING_TEXT, "margaret", {
        forcePlay: true,
      }).then((res) => {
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
    void speakMargaretOrFacilitator(text, role, { forcePlay: true }).then(
      (res) => {
        if (res?.ttsCostUsd) {
          setTotalCostUsd((prev) => prev + res.ttsCostUsd);
          setCostSplit((prev) => ({ ...prev, tts: prev.tts + res.ttsCostUsd }));
        }
      }
    );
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

  const lastAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role !== "student");
  const isPausedForSafety = margaretState.mode === "safety_escalation";
  const isBusy = pipelineStage !== "idle" || isGeneratingFeedback;
  const canEndForFeedback = margaretState.turnCount >= 1;

  const shortcutsEnabled =
    (activeTab === "practice" || isCallOpen) &&
    !showBrief &&
    !showInspector &&
    !showVoiceSettings &&
    !showResetConfirm &&
    pendingDeleteMsg === null;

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

  const NAV_ITEMS: Array<{
    id: AppTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    disabled?: boolean;
  }> = [
    {
      id: "practice",
      label: "Practice Studio",
      mobileLabel: "Practice",
      icon: MessageSquare,
    },
    {
      id: "profile",
      label: "Case File",
      mobileLabel: "Case",
      icon: FileText,
      badge: `${margaretState.memoryNotes.length}`,
    },
    {
      id: "lab",
      label: "Pipeline & Costs",
      mobileLabel: "Lab",
      icon: Cpu,
      badge: "Eval",
    },
    {
      id: "feedback",
      label: "Feedback Report",
      mobileLabel: "Feedback",
      icon: ClipboardCheck,
      badge: feedbackReport ? "Ready" : undefined,
      disabled: !feedbackReport && !canEndForFeedback,
    },
  ];

  function handleNavClick(tab: AppTab) {
    triggerSensoryCue("tap", sensoryOpts);
    if (tab === "feedback" && !feedbackReport) {
      if (canEndForFeedback) {
        void handleGenerateFeedback();
      }
      return;
    }
    setActiveTab(tab);
  }

  // On mobile practice view, lock container to 100dvh so transcript + dock fit cleanly with zero scroll mess
  const isMobileLockedPractice = activeTab === "practice" && !isCallOpen;

  return (
    <div
      className={`flex bg-[#F6F3EC] text-stone-900 ${
        isMobileLockedPractice
          ? "h-dvh overflow-hidden lg:min-h-screen lg:h-auto lg:overflow-visible"
          : "min-h-dvh"
      }`}
    >
      {/* Entry Scenario Brief */}
      {showBrief && (
        <ScenarioBriefModal
          onStartWithVoice={() => handleDismissBrief(true)}
          onClose={() => handleDismissBrief(false)}
        />
      )}

      {/* Custom Clear Chat Confirmation Modal */}
      {showResetConfirm && (
        <div
          onClick={() => setShowResetConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reset-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl animate-call-in"
          >
            <h3
              id="reset-dialog-title"
              className="text-base font-bold text-stone-900"
            >
              Start a fresh session?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
              This saves a quick summary of your current run to{" "}
              <strong>Pipeline &amp; Costs → Attempt Comparison</strong> and
              resets Margaret for a new conversation.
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
                Save &amp; Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete / Rewind Turn Confirmation Modal */}
      {pendingDeleteMsg && (() => {
        const delIdx = messages.findIndex((m) => m.id === pendingDeleteMsg.id);
        const removedCount = delIdx === -1 ? 1 : messages.length - delIdx;
        return (
          <div
            onClick={() => setPendingDeleteMsg(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-turn-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl animate-call-in"
            >
              <h3
                id="delete-turn-title"
                className="text-base font-bold text-stone-900"
              >
                {removedCount <= 2
                  ? "Delete this turn?"
                  : `Rewind & delete ${removedCount} messages?`}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                {removedCount <= 2
                  ? "This removes your message and Margaret's reply and restores her mood and memory to just before this turn."
                  : "Deleting this message will also remove the later turns that followed it and restore Margaret's mood and memory to this point."}
              </p>
              <blockquote className="mt-3 line-clamp-2 rounded-xl border border-stone-200/80 bg-[#FAF7F1] px-3 py-2 text-xs italic text-stone-700">
                &ldquo;{pendingDeleteMsg.text}&rdquo;
              </blockquote>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteMsg(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  Keep Message
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteTurn}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Delete &amp; Rewind
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Slide-Over Drawers */}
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
            forcePlay: true,
          }).then((res) => {
            if (res?.ttsCostUsd) {
              setTotalCostUsd((prev) => prev + res.ttsCostUsd);
              setCostSplit((prev) => ({
                ...prev,
                tts: prev.tts + res.ttsCostUsd,
              }));
            }
          });
        }}
      />

      {/* ========================================================
          DESKTOP LEFT SIDEBAR RAIL (Actual Application Shell)
         ======================================================== */}
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-stone-200/80 bg-[#FAF7F1] px-3.5 py-4 lg:flex xl:w-64">
        {/* Brand */}
        <div className="mb-6 flex items-center gap-2.5 px-1">
          <BrandLogo size="lg" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-bold tracking-tight text-stone-900">
              Gemini Education
            </p>
            <p className="mt-0.5 truncate text-[11px] text-stone-500">
              Care Training Studio
            </p>
          </div>
        </div>

        {/* Navigation */}
        <div className="space-y-1">
          <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            Training Workspace
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                disabled={item.disabled}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                  active
                    ? "bg-teal-700 text-white shadow-sm shadow-teal-900/15"
                    : item.disabled
                      ? "cursor-not-allowed text-stone-300"
                      : "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : item.id === "feedback" && feedbackReport
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-200/80 text-stone-600"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Tools */}
        <div className="mt-6 space-y-1">
          <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            Studio Controls
          </p>
          <button
            type="button"
            onClick={() => setIsCallOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
          >
            <Video className="h-4 w-4 text-teal-700" />
            <span>Open Video Call</span>
          </button>
          <button
            type="button"
            onClick={() => setShowVoiceSettings(true)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-stone-600 transition hover:bg-stone-200/60 hover:text-stone-900"
          >
            <SlidersHorizontal className="h-4 w-4 text-stone-500" />
            <span>Voice &amp; Tone</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBrief(true)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-stone-600 transition hover:bg-stone-200/60 hover:text-stone-900"
          >
            <Info className="h-4 w-4 text-stone-500" />
            <span>Scenario Brief</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-stone-600 transition hover:bg-stone-200/60 hover:text-stone-900"
          >
            <span className="flex items-center gap-2.5">
              {autoSpeak ? (
                <Volume2 className="h-4 w-4 text-teal-700" />
              ) : (
                <VolumeX className="h-4 w-4 text-stone-400" />
              )}
              <span>Auto-Play Voice</span>
            </span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                autoSpeak
                  ? "bg-teal-100 text-teal-800"
                  : "bg-stone-200 text-stone-500"
              }`}
            >
              {autoSpeak ? "On" : "Off"}
            </span>
          </button>
        </div>

        {/* Bottom Live Telemetry Widget */}
        <div className="mt-auto space-y-2.5 pt-4">
          <button
            type="button"
            onClick={() => setShowInspector(true)}
            className="w-full rounded-2xl border border-stone-200/90 bg-white p-3 text-left shadow-2xs transition hover:border-teal-300"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold text-stone-700">
                <Activity className="h-3.5 w-3.5 text-teal-700" />
                Live Telemetry
              </span>
              <span className="font-mono font-bold text-teal-800">
                ${combinedTotalCostUsd.toFixed(4)}
              </span>
            </div>
            <p className="mt-1 font-mono text-[10px] text-stone-400">
              {margaretState.turnCount} turns
              {lastLatency ? ` • ${lastLatency.totalMs}ms` : " • ready"}
            </p>
          </button>

          <div className="flex items-center gap-1.5 px-2 text-[10px] leading-snug text-stone-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-600" />
            <span>Synthetic case • Tab-only storage</span>
          </div>
        </div>
      </aside>

      {/* ========================================================
          MAIN CONTENT AREA
         ======================================================== */}
      <div
        className={`flex min-w-0 flex-1 flex-col overflow-x-hidden ${
          isMobileLockedPractice
            ? "h-dvh overflow-hidden pb-[calc(4.15rem+env(safe-area-inset-bottom))] lg:h-auto lg:overflow-visible lg:pb-0"
            : ""
        }`}
      >
        {/* Elevated Character Studio Header */}
        <header className="no-print safe-pt shrink-0 border-b border-stone-200/75 bg-white/80 px-3 pb-2.5 shadow-[0_1px_0_rgba(255,255,255,0.6)] backdrop-blur-xl sm:px-5 lg:sticky lg:top-0 lg:z-20 lg:px-6 lg:py-3">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
            {/* Brand / Character Identity */}
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="lg:hidden">
                <BrandLogo size="sm" />
              </div>

              {/* Tiny live character chip on desktop secondary tabs (indicator outside overflow-hidden so never clipped!) */}
              {activeTab !== "practice" && (
                <button
                  type="button"
                  onClick={openCallWithCue}
                  title="Call Margaret"
                  className="relative hidden h-9 w-9 shrink-0 rounded-full transition hover:scale-105 lg:block"
                >
                  <span className="block h-full w-full overflow-hidden rounded-full ring-2 ring-teal-600/25">
                    <img
                      src={`/avatars/margaret/${
                        margaretState.agitation >= 65
                          ? "defensive"
                          : margaretState.willingness === "agreed"
                            ? "agreed"
                            : margaretState.trust >= 65
                              ? "warming"
                              : margaretState.trust >= 48
                                ? "listening"
                                : "guarded"
                      }.webp`}
                      alt="Margaret"
                      className="h-full w-full object-cover object-top"
                    />
                  </span>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                      isPausedForSafety ? "bg-sky-500" : "bg-emerald-500"
                    }`}
                  />
                </button>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate font-serif text-[16px] font-medium tracking-tight text-stone-900 sm:text-lg">
                    {activeTab === "practice"
                      ? "Margaret Henderson"
                      : activeTab === "profile"
                        ? "Resident Case File"
                        : activeTab === "lab"
                          ? "Pipeline & Cost Lab"
                          : "Session Debrief"}
                  </h1>
                  {activeTab === "practice" && (
                    <span
                      className={`hidden items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${
                        isPausedForSafety
                          ? "border-sky-200 bg-sky-50 text-sky-800"
                          : "border-emerald-200/80 bg-emerald-50/90 text-emerald-800"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isPausedForSafety
                            ? "bg-sky-500"
                            : "animate-pulse bg-emerald-500"
                        }`}
                      />
                      {isPausedForSafety ? "Facilitator Mode" : "Live Character"}
                    </span>
                  )}
                  {activeTab === "feedback" && (
                    <span className="hidden items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-semibold text-stone-600 sm:inline-flex">
                      Completed Run
                    </span>
                  )}
                </div>
                <p className="truncate text-[10px] text-stone-500 sm:text-[11px]">
                  {activeTab === "practice"
                    ? "Suite 204B • Gemini Education • Mild memory loss"
                    : activeTab === "profile"
                      ? "Morning shift handover & live memory notes"
                      : activeTab === "lab"
                        ? "Real-time avatar architecture & unit economics"
                        : "Communication, Consent & Dignity scorecard"}
                </p>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={openCallWithCue}
                title="Open Video Call with Margaret"
                aria-label="Open Video Call"
                className="hidden h-9 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/80 px-3 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 lg:inline-flex"
              >
                <Video className="h-3.5 w-3.5" />
                <span>Call</span>
              </button>

              <button
                type="button"
                onClick={() => setShowVoiceSettings(true)}
                title="Voice & tone settings"
                aria-label="Voice settings"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-teal-700 transition hover:bg-white lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowInspector(true)}
                title="LLMOps Inspector"
                aria-label="Open inspector"
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-xs font-medium text-stone-700 transition hover:border-teal-300 hover:bg-white lg:hidden"
              >
                <Activity className="h-3.5 w-3.5 text-teal-700" />
                <span className="hidden font-mono text-[10px] sm:inline">
                  ${combinedTotalCostUsd.toFixed(3)}
                </span>
              </button>

              {activeTab !== "feedback" && (
                <button
                  type="button"
                  onClick={
                    feedbackReport
                      ? () => setActiveTab("feedback")
                      : handleGenerateFeedback
                  }
                  disabled={!canEndForFeedback || isBusy || isRecording}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white shadow-sm shadow-teal-900/15 transition hover:bg-teal-800 disabled:opacity-40 sm:px-3.5"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {isGeneratingFeedback
                      ? "Evaluating..."
                      : feedbackReport
                        ? "View Debrief"
                        : "End & Debrief"}
                  </span>
                  <span className="sm:hidden">End</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleResetRequest}
                title="Save & start fresh"
                aria-label="Reset session"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-500 transition hover:border-stone-300 hover:bg-white hover:text-stone-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* ========================================================
            SINGLE MOUNTED MARGARET STAGE (Shared Docked + Full Video Call)
            Never unmounts so Anam/Simli WebRTC stays alive seamlessly!
           ======================================================== */}
        <div
          className={
            activeTab === "practice" && !isCallOpen
              ? "flex min-h-0 flex-1 flex-col lg:mx-auto lg:grid lg:w-full lg:max-w-6xl lg:grid-cols-12 lg:items-stretch lg:gap-5 lg:p-5"
              : "contents"
          }
        >
          {/* Left Column (Desktop) / Compact Call Banner (Mobile) */}
          <div
            className={
              activeTab === "practice" && !isCallOpen
                ? "shrink-0 px-3 pt-2.5 lg:col-span-4 lg:h-[calc(100dvh-108px)] lg:max-h-[740px] lg:p-0"
                : "contents"
            }
          >
            <MargaretPresence
              state={margaretState}
              messages={messages}
              lastAssistantText={lastAssistantMsg?.text || OPENING_TEXT}
              lastAssistantRole={
                lastAssistantMsg?.role === "facilitator"
                  ? "facilitator"
                  : "margaret"
              }
              outputAudioLevel={outputAudioLevel}
              isRecording={isRecording}
              audioLevel={audioLevel}
              isSpeaking={combinedIsSpeaking}
              speakingRole={combinedSpeakingRole}
              pipelineStage={pipelineStage}
              isGeneratingFeedback={isGeneratingFeedback}
              canEndForFeedback={canEndForFeedback}
              safetyReason={safetyReason}
              isCallOpen={isCallOpen}
              onOpenCall={openCallWithCue}
              onCloseCall={() => {
                triggerSensoryCue("tap", sensoryOpts);
                setIsCallOpen(false);
              }}
              onEndCall={() => {
                void handleEndCall();
              }}
              onReplayLastLine={handleReplayLastAssistantLine}
              onReplayMessage={handleReplayMessage}
              canReplay={messages.some((m) => m.role !== "student")}
              onMicClick={handleMicClick}
              onCancelRecording={handleCancelRecording}
              onInterruptAndSpeak={handleInterruptAndSpeak}
              onStopSpeaking={stopAllSpeech}
              textInput={textInput}
              onTextInputChange={setTextInput}
              onTextSubmit={handleTextSubmit}
              onOpenInspector={() => setShowInspector(true)}
              onEndAndFeedback={handleGenerateFeedback}
              onReset={performReset}
              avatarVideoRef={avatarVideoRef}
              avatarAudioRef={avatarAudioRef}
              liveAvatarStatus={liveAvatarStatus}
              liveAvatarProvider={liveAvatarProvider}
              liveAvatarError={liveAvatarError}
              liveAvatarSeconds={liveAvatarSeconds}
              onToggleLiveAvatar={handleToggleLiveAvatar}
              hiddenWhenDocked={activeTab !== "practice"}
            />

            {/* Left column stays pure, cinematic Margaret */}
          </div>

          {/* Right Column: Practice Transcript + Controls */}
          {activeTab === "practice" && !isCallOpen && (
            <section className="mx-3 mb-2 mt-2.5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-sm lg:col-span-8 lg:m-0 lg:h-[calc(100dvh-108px)] lg:max-h-[740px]">
              {isPausedForSafety && (
                <SafetyBanner
                  safetyReason={safetyReason}
                  canViewFeedback={canEndForFeedback}
                  isGeneratingFeedback={isGeneratingFeedback}
                  onViewFeedback={handleGenerateFeedback}
                  onReset={performReset}
                />
              )}

              {/* Transcript Top Bar */}
              <div className="flex shrink-0 items-center justify-between border-b border-stone-100 px-4 py-2.5 sm:px-5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-stone-800">
                    Conversation
                  </span>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 font-mono text-[10px] text-stone-500">
                    {margaretState.turnCount}{" "}
                    {margaretState.turnCount === 1 ? "turn" : "turns"}
                    {lastLatency ? ` • ${lastLatency.totalMs}ms` : ""}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerSensoryCue("tap", sensoryOpts);
                      setShowCoach((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      showCoach
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
                    }`}
                  >
                    <HeartHandshake className="h-3.5 w-3.5 text-teal-700" />
                    <span>Coach</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowQuickCues((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      showQuickCues
                        ? "border-teal-300 bg-teal-50 text-teal-800"
                        : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
                    }`}
                  >
                    <Lightbulb className="h-3 w-3 text-teal-700" />
                    <span className="hidden sm:inline">Quick Cues</span>
                    <span className="sm:hidden">Cues</span>
                  </button>
                </div>
              </div>

              {/* Slide-Down Care Coach Strip (moved cleanly out of Margaret's portrait column) */}
              {showCoach && (
                <div className="shrink-0 border-b border-emerald-100 bg-emerald-50/60 px-4 py-3 sm:px-5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-950">
                      <HeartHandshake className="h-3.5 w-3.5 text-emerald-700" />
                      Care Coaching Focus
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCoach(false)}
                      className="rounded-md p-0.5 text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-950"
                      aria-label="Hide coaching tips"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 text-[11.5px] leading-snug text-emerald-950/90 sm:grid-cols-3">
                    <div className="rounded-xl bg-white/80 px-3 py-2 border border-emerald-100">
                      <strong className="text-emerald-800">1. Validate</strong>{" "}
                      her feelings about the cold first.
                    </div>
                    <div className="rounded-xl bg-white/80 px-3 py-2 border border-emerald-100">
                      <strong className="text-emerald-800">2. Offer</strong>{" "}
                      choices: warm towel, heater, or washcloth.
                    </div>
                    <div className="rounded-xl bg-white/80 px-3 py-2 border border-emerald-100">
                      <strong className="text-emerald-800">3. Pace</strong>{" "}
                      gently—avoid interrupting or arguing.
                    </div>
                  </div>
                </div>
              )}

              {/* Scrollable Messages */}
              <div className="studio-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
                {messages.map((msg) => {
                  const isEditingThis = editingMessageId === msg.id;
                  const canRetry =
                    msg.role !== "student" && msg.id !== INITIAL_OPENING_MESSAGE.id;
                  return (
                    <div
                      key={msg.id}
                      className={`group animate-msg-in flex flex-col ${
                        msg.role === "student" ? "items-end" : "items-start"
                      }`}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                        <span className="font-semibold text-stone-700">
                          {msg.role === "student"
                            ? "You"
                            : msg.role === "facilitator"
                              ? "Facilitator"
                              : "Margaret"}
                        </span>
                        <span className="text-[10px] text-stone-400">
                          {msg.timestamp}
                        </span>
                        {msg.pacing?.wordsPerMinute && (
                          <span className="rounded-full bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-600">
                            {msg.pacing.wordsPerMinute} WPM
                          </span>
                        )}
                        {msg.pacing?.interruptedMargaret && (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Interrupted
                          </span>
                        )}
                        {msg.detectedApproach === "rushed_forceful" && (
                          <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                            Defensive shift
                          </span>
                        )}
                        {msg.detectedApproach === "patient_respectful" && (
                          <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Warm shift
                          </span>
                        )}
                      </div>

                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveEditMessage(msg);
                          }}
                          className="w-full max-w-[90%] space-y-2 rounded-2xl border border-teal-300 bg-teal-50/70 p-2.5 sm:max-w-[82%]"
                        >
                          <textarea
                            rows={Math.min(
                              5,
                              Math.max(2, Math.ceil(editingText.length / 44))
                            )}
                            autoFocus
                            value={editingText}
                            onFocus={(e) => {
                              const el = e.currentTarget;
                              const end = el.value.length;
                              el.setSelectionRange(end, end);
                              el.scrollTop = el.scrollHeight;
                            }}
                            onChange={(e) => setEditingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                setEditingMessageId(null);
                              } else if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void handleSaveEditMessage(msg);
                              }
                            }}
                            className="w-full resize-none rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-teal-800/80">
                              Rewinds &amp; resends from this turn
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMessageId(null)}
                                className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={!editingText.trim() || isBusy}
                                className="rounded-lg bg-teal-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-40"
                              >
                                Save &amp; Resend
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex max-w-[90%] items-start gap-1.5 sm:max-w-[82%]">
                            <div
                              className={`rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-2xs sm:px-4 sm:py-3 sm:text-sm ${
                                msg.role === "student"
                                  ? "rounded-tr-sm bg-teal-700 text-white"
                                  : msg.role === "facilitator"
                                    ? "rounded-tl-sm border border-sky-200 bg-sky-50 text-sky-950"
                                    : "rounded-tl-sm border border-stone-200/80 bg-[#FAF7F1] text-stone-900"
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
                                title="Replay voice"
                                aria-label="Replay voice"
                                className="mt-1 shrink-0 rounded-full p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-teal-700"
                              >
                                <Volume2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>

                          {/* Subtle Message Actions (Copy / Edit / Retry / Delete) */}
                          <div
                            className={`mt-1 flex items-center gap-0.5 text-[10px] text-stone-400 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 ${
                              msg.role === "student" ? "pr-0.5" : "pl-0.5"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              title="Copy text"
                              aria-label="Copy message"
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-stone-100 hover:text-stone-700"
                            >
                              {copiedMsgId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  <span className="text-emerald-700">Copied</span>
                                </>
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>

                            {msg.role === "student" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditMessage(msg)}
                                  disabled={isBusy || isRecording}
                                  title="Edit & resend from here"
                                  aria-label="Edit message"
                                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-stone-100 hover:text-teal-700 disabled:opacity-40"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestDeleteTurn(msg)}
                                  disabled={isBusy || isRecording}
                                  title="Rewind / delete from this turn"
                                  aria-label="Delete from this turn"
                                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            )}

                            {canRetry && (
                              <button
                                type="button"
                                onClick={() => void handleRetryAiMessage(msg)}
                                disabled={isBusy || isRecording}
                                title="Retry / regenerate response"
                                aria-label="Retry response"
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-stone-100 hover:text-teal-700 disabled:opacity-40"
                              >
                                <RefreshCw className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}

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

              {/* Optional Quick Test Prompts Bar (great for evaluators & 3-min demos!) */}
              {(showQuickCues || (margaretState.turnCount === 0 && !isBusy)) &&
                !isPausedForSafety && (
                  <div className="shrink-0 border-t border-stone-100 bg-[#FAF7F1]/70 px-3.5 py-2.5 sm:px-5">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      <span>Try a quick test prompt (or just speak!)</span>
                      {showQuickCues && (
                        <button
                          type="button"
                          onClick={() => setShowQuickCues(false)}
                          className="text-stone-400 hover:text-stone-700"
                        >
                          Hide
                        </button>
                      )}
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                      {QUICK_TEST_PROMPTS.map((chip) => {
                        const style =
                          chip.tone === "teal"
                            ? "border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100"
                            : chip.tone === "amber"
                              ? "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                              : chip.tone === "sky"
                                ? "border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100"
                                : "border-stone-200 bg-white text-stone-700 hover:bg-stone-100";
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            disabled={isBusy || isRecording}
                            onClick={() =>
                              handleQuickCue(chip.text, chip.id === "rushed")
                            }
                            className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition disabled:opacity-45 ${style}`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {(error || micError) && (
                <div className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 sm:mx-4">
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
          )}
        </div>

        {/* ========================================================
            SECONDARY APP VIEWS
           ======================================================== */}
        {activeTab === "profile" && (
          <CaseFileView
            state={margaretState}
            onGoToPractice={() => setActiveTab("practice")}
            onOpenCall={() => {
              setActiveTab("practice");
              setIsCallOpen(true);
            }}
          />
        )}

        {activeTab === "lab" && (
          <PipelineLabView
            turnCount={margaretState.turnCount}
            lastLatency={lastLatency}
            totalCostUsd={totalCostUsd}
            costSplit={costSplit}
            avatarCostUsd={estimatedAvatarCostUsd}
            attempts={attempts}
          />
        )}

        {activeTab === "feedback" && feedbackReport && (
          <FeedbackReport
            report={feedbackReport}
            trajectory={trajectory}
            totalCostUsd={combinedTotalCostUsd}
            feedbackProvider={feedbackMeta?.provider || "llm"}
            feedbackLatencyMs={feedbackMeta?.latencyMs || 0}
            onBackToTranscript={() => setActiveTab("practice")}
            onStartNewSession={performReset}
          />
        )}

        {activeTab === "feedback" && !feedbackReport && (
          <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
            <h2 className="font-serif text-xl font-medium text-stone-900">
              No debrief report yet
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              Complete at least one turn with Margaret to generate a
              Communication, Consent &amp; Dignity scorecard.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("practice")}
              className="mt-5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Return to Practice
            </button>
          </div>
        )}

        {/* ========================================================
            MOBILE BOTTOM NAVIGATION BAR (FIXED so it always follows scroll!)
           ======================================================== */}
        <nav
          aria-label="Primary navigation"
          className="no-print safe-pb fixed inset-x-0 bottom-0 z-40 border-t border-stone-200/90 bg-white/95 px-2 pt-1.5 shadow-[0_-4px_20px_rgba(28,25,23,0.06)] backdrop-blur-xl lg:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  disabled={item.disabled}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                    active
                      ? "bg-teal-50 text-teal-800"
                      : item.disabled
                        ? "text-stone-300"
                        : "text-stone-500 active:bg-stone-100"
                  }`}
                >
                  <div className="relative">
                    <Icon className="h-4 w-4" />
                    {item.id === "feedback" && feedbackReport && (
                      <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                    )}
                  </div>
                  <span>{item.mobileLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
