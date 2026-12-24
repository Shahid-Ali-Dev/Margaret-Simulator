// src/components/VoiceSettingsDrawer.tsx
"use client";

import { useEffect, useState } from "react";
import { X, SlidersHorizontal, Volume2, RotateCcw, Sparkles } from "lucide-react";
import {
  DEFAULT_VOICE_SETTINGS,
  type TtsProviderPreference,
  type VoiceOption,
  type VoiceSettings,
  type VoiceTonePreset,
} from "@/types/simulation";

interface VoiceSettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: VoiceSettings;
  onChange: (next: VoiceSettings) => void;
  onPreviewVoice: (sampleText: string, previewSettings: VoiceSettings) => void;
  isPreviewing: boolean;
}

const TONE_PRESETS: Array<{
  id: VoiceTonePreset;
  title: string;
  vibe: string;
  recommendedSpeed: number;
  sampleLine: string;
}> = [
  {
    id: "gentle_measured",
    title: "Gentle & Measured",
    vibe: "Retired librarian • Unhurried pauses, polite & quietly reluctant",
    recommendedSpeed: 0.74,
    sampleLine:
      "Well, now... thank you for asking, dear, but it really is a bit chilly for a shower just yet.",
  },
  {
    id: "warm_affectionate",
    title: "Warm & Grandmotherly",
    vibe: "Soft-hearted & expressive • Opens up warmly to kindness",
    recommendedSpeed: 0.78,
    sampleLine:
      "Oh, bless you, love... you're very kind to check on me, though I'd much rather a nice cuppa first.",
  },
  {
    id: "proud_independent",
    title: "Proud & Independent",
    vibe: "Crisp & dignified • Dislikes being fussed over or rushed",
    recommendedSpeed: 0.82,
    sampleLine:
      "I am quite capable of deciding when I'd like a wash, thank you very much. There's no need to fuss.",
  },
  {
    id: "frail_cautious",
    title: "Frail & Cautious",
    vibe: "Extra slow & gentle • Worried about cold tiles & slipping",
    recommendedSpeed: 0.68,
    sampleLine:
      "Oh... I don't know... my knees are aching a bit this morning, and those tiles get awfully slippery.",
  },
];

const PROVIDER_OPTIONS: Array<{
  id: TtsProviderPreference;
  label: string;
  note: string;
}> = [
  { id: "auto", label: "Auto (Best Fallback)", note: "Cartesia → ElevenLabs → Deepgram" },
  { id: "cartesia", label: "Cartesia Sonic-3.6", note: "Fastest • Emotion + Grandma library" },
  { id: "elevenlabs", label: "ElevenLabs Flash", note: "Warm British voices • 0.7x–1.2x" },
  { id: "deepgram", label: "Deepgram Aura-2", note: "Athena mature voice • High quota" },
];

export default function VoiceSettingsDrawer({
  isOpen,
  onClose,
  settings,
  onChange,
  onPreviewVoice,
  isPreviewing,
}: VoiceSettingsDrawerProps) {
  const [cartesiaVoices, setCartesiaVoices] = useState<VoiceOption[]>([]);
  const [elevenVoices, setElevenVoices] = useState<VoiceOption[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);

  useEffect(() => {
    if (!isOpen || cartesiaVoices.length > 0) return;
    setLoadingVoices(true);
    fetch("/api/voices")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.cartesia)) setCartesiaVoices(data.cartesia);
        if (Array.isArray(data?.elevenlabs)) setElevenVoices(data.elevenlabs);
      })
      .catch(() => {})
      .finally(() => setLoadingVoices(false));
  }, [isOpen, cartesiaVoices.length]);

  if (!isOpen) return null;

  const activePreset =
    TONE_PRESETS.find((p) => p.id === settings.tonePreset) || TONE_PRESETS[0];

  function handleSelectPreset(preset: (typeof TONE_PRESETS)[number]) {
    onChange({
      ...settings,
      tonePreset: preset.id,
      speechSpeed: preset.recommendedSpeed,
    });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-stone-950/30 backdrop-blur-[2px]">
      <div className="flex-1" onClick={onClose} />

      <aside className="flex h-full w-full max-w-md flex-col border-l border-stone-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-teal-700" />
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                Margaret Voice &amp; Tone Settings
              </h3>
              <p className="text-[11px] text-stone-500">
                Tune speaking pace, grandmother voice &amp; delivery vibe
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* 1. Tone & Personality Vibe */}
          <div>
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-stone-800">
              <Sparkles className="h-3.5 w-3.5 text-teal-700" />
              Grandma Tone &amp; Delivery Vibe
            </div>
            <div className="space-y-2">
              {TONE_PRESETS.map((preset) => {
                const selected = settings.tonePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      selected
                        ? "border-teal-600 bg-teal-50/70 shadow-xs"
                        : "border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900">
                        {preset.title}
                      </span>
                      <span className="font-mono text-[10px] text-stone-500">
                        {preset.recommendedSpeed.toFixed(2)}x pace
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-stone-600">
                      {preset.vibe}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Speaking Speed Slider */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-800">
                Speaking Pace
              </span>
              <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold text-teal-800 shadow-2xs">
                {settings.speechSpeed.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.05}
              step={0.02}
              value={settings.speechSpeed}
              onChange={(e) =>
                onChange({
                  ...settings,
                  speechSpeed: Number(e.target.value),
                })
              }
              className="w-full accent-teal-700"
            />
            <div className="mt-1 flex justify-between text-[10px] text-stone-500">
              <span>0.65x (Very Slow)</span>
              <span>0.74x (Natural 82yo)</span>
              <span>1.05x (Brisk)</span>
            </div>
          </div>

          {/* 3. TTS Provider Switcher */}
          <div>
            <label className="mb-2 block text-xs font-bold text-stone-800">
              Voice Engine (Live Comparison)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDER_OPTIONS.map((opt) => {
                const active = settings.providerPreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChange({ ...settings, providerPreference: opt.id })
                    }
                    className={`rounded-xl border p-2.5 text-left transition ${
                      active
                        ? "border-teal-600 bg-teal-50/70"
                        : "border-stone-200 bg-white hover:bg-stone-50"
                    }`}
                  >
                    <p className="text-xs font-semibold text-stone-900">
                      {opt.label}
                    </p>
                    <p className="mt-0.5 text-[10px] text-stone-500">
                      {opt.note}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Grandma Voice Picker */}
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-stone-800">
                Cartesia Grandmother Voice
              </label>
              <select
                value={settings.cartesiaVoiceId}
                onChange={(e) =>
                  onChange({ ...settings, cartesiaVoiceId: e.target.value })
                }
                disabled={loadingVoices}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="">
                  {loadingVoices
                    ? "Loading Cartesia elderly voices..."
                    : "Auto (Best Match — Edna / Marjorie)"}
                </option>
                {cartesiaVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-stone-800">
                ElevenLabs Fallback Voice
              </label>
              <select
                value={settings.elevenLabsVoiceId}
                onChange={(e) =>
                  onChange({ ...settings, elevenLabsVoiceId: e.target.value })
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="">Default (Lily — Warm British)</option>
                {elevenVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3.5">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_VOICE_SETTINGS)}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-200/70"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Defaults
          </button>

          <button
            type="button"
            disabled={isPreviewing}
            onClick={() => onPreviewVoice(activePreset.sampleLine, settings)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-50"
          >
            <Volume2 className="h-3.5 w-3.5" />
            {isPreviewing ? "Speaking..." : "Preview Voice"}
          </button>
        </div>
      </aside>
    </div>
  );
}