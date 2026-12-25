// src/types/simulation.ts
export type SimulationMode = "in_character" | "safety_escalation";

export type WillingnessLevel = "reluctant" | "hesitant" | "open" | "agreed";

export type DetectedApproach =
  | "patient_respectful"
  | "neutral"
  | "rushed_forceful"
  | "student_distressed";

export interface MargaretState {
  trust: number;
  agitation: number;
  willingness: WillingnessLevel;
  memoryNotes: string[];
  mode: SimulationMode;
  turnCount: number;
}

export type VoiceTonePreset =
  | "gentle_measured"
  | "warm_affectionate"
  | "proud_independent"
  | "frail_cautious";

export type TtsProviderPreference =
  | "auto"
  | "cartesia"
  | "elevenlabs"
  | "deepgram";

export type MargaretMood =
  | "guarded"
  | "defensive"
  | "listening"
  | "warming"
  | "agreed"
  | "facilitator";

export interface VoiceSettings {
  tonePreset: VoiceTonePreset;
  speechSpeed: number; // 0.65 to 1.05 (default 0.74 for authentic 82yo pace)
  providerPreference: TtsProviderPreference;
  cartesiaVoiceId: string; // Empty string = auto-resolve Edna / Marjorie
  elevenLabsVoiceId: string;
  uiSoundsEnabled?: boolean;
  hapticsEnabled?: boolean;
}

export interface VoiceOption {
  id: string;
  name: string;
  description: string;
  provider: "cartesia" | "elevenlabs";
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  tonePreset: "gentle_measured",
  speechSpeed: 0.74,
  providerPreference: "auto",
  cartesiaVoiceId: "",
  elevenLabsVoiceId: "",
  uiSoundsEnabled: true,
  hapticsEnabled: true,
};

export interface PacingSignals {
  interruptedMargaret: boolean;
  wordsPerMinute?: number;
  speakingDurationMs?: number;
  inputMethod: "voice" | "text";
}

export interface TurnMetrics {
  sttMs: number;
  llmMs: number;
  ttsMs: number;
  totalMs: number;
  llmProvider: string;
  sttProvider?: string;
  ttsProvider?: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface ChatMessage {
  id: string;
  role: "student" | "margaret" | "facilitator";
  text: string;
  timestamp: string;
  detectedApproach?: DetectedApproach;
  pacing?: PacingSignals;
  metrics?: TurnMetrics;
  /** Exact snapshot of Margaret's state immediately before this student turn (enables clean Edit/Retry/Delete rewind). */
  priorState?: MargaretState;
}

export interface MargaretLlmOutput {
  mode: SimulationMode;
  replyText: string;
  detectedApproach: DetectedApproach;
  trustDelta: number;
  agitationDelta: number;
  willingness: WillingnessLevel;
  newMemoryNote: string;
  safetyReason: string;
  stateReasoning: string;
}

export interface ChatApiRequest {
  studentMessage: string;
  history: Array<{
    role: "student" | "margaret" | "facilitator";
    text: string;
  }>;
  currentState: MargaretState;
  pacing: PacingSignals;
  voiceTonePreset?: VoiceTonePreset;
}

export interface ChatApiResponse {
  mode: SimulationMode;
  replyText: string;
  detectedApproach: DetectedApproach;
  updatedState: MargaretState;
  safetyReason: string;
  stateReasoning: string;
  metrics: {
    llmMs: number;
    llmProvider: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  };
}

export const INITIAL_MARGARET_STATE: MargaretState = {
  trust: 35,
  agitation: 40,
  willingness: "reluctant",
  memoryNotes: [
    "It is around 9:15 AM in Margaret's simulated care suite (Gemini Education).",
    "Margaret thinks she already had a wash earlier and feels cold in the mornings.",
  ],
  mode: "in_character",
  turnCount: 0,
};

export interface StateSnapshot {
  turn: number;
  trust: number;
  agitation: number;
  willingness: WillingnessLevel;
}

export type FeedbackRating = "Strong" | "Developing" | "Needs Attention";

export type SessionOutcome =
  | "consent_gained"
  | "progress_made"
  | "remained_reluctant"
  | "paused_for_safety";

export interface PillarFeedback {
  rating: FeedbackRating;
  summary: string;
  evidenceQuotes: string[];
  strengths: string[];
  trySayingNextTime: string;
}

export interface FeedbackReportData {
  overallSummary: string;
  sessionOutcome: SessionOutcome;
  communication: PillarFeedback;
  consent: PillarFeedback;
  dignity: PillarFeedback;
  keyTakeaway: string;
}

export interface FeedbackApiRequest {
  transcript: Array<{
    role: "student" | "margaret" | "facilitator";
    text: string;
    detectedApproach?: DetectedApproach;
    interruptedMargaret?: boolean;
    wordsPerMinute?: number;
  }>;
  finalState: MargaretState;
  stateTrajectory: StateSnapshot[];
  safetyTriggered: boolean;
  safetyReason?: string;
}

export interface FeedbackApiResponse {
  report: FeedbackReportData;
  metrics: {
    llmMs: number;
    llmProvider: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  };
}

export type AppTab = "practice" | "profile" | "lab" | "feedback";

export interface SessionAttemptSummary {
  id: string;
  endedAt: string;
  turns: number;
  startTrust: number;
  endTrust: number;
  startAgitation: number;
  endAgitation: number;
  finalWillingness: WillingnessLevel;
  outcome: SessionOutcome;
  safetyTriggered: boolean;
  totalCostUsd: number;
  avgLatencyMs: number;
  label: string;
}

export interface CostSplitState {
  stt: number;
  llm: number;
  tts: number;
}

export interface LastLatencyState {
  sttMs: number;
  llmMs: number;
  ttsMs: number;
  totalMs: number;
  sttProvider?: string;
  llmProvider?: string;
  ttsProvider?: string;
}
