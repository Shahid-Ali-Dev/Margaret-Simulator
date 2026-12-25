# Margaret — Aged-Care Voice Communication Studio

A browser-based voice training prototype built for aged-care students (e.g., Certificate III in Individual Support) to practice person-centred communication with **Margaret**, a fictional 82-year-old resident with mild memory loss who is reluctant to take a shower.

- **Live App:** https://margaret-simulator.vercel.app
- **Demo Video:** [YOUR_DEMO_VIDEO_LINK]
- **One-Page Design Note:** [`DESIGN_NOTE.md`](./DESIGN_NOTE.md)

---

## Assignment Requirements Coverage

| Requirement | Implementation |
| :--- | :--- |
| **Voice Input & Voice Output** | Browser `MediaRecorder` capture with live timer, cancel button, `Space`/`Esc` shortcuts, and RMS visualizer → multi-provider STT → LLM → elderly neural TTS playback, plus barge-in (**Interrupt & Speak**) and a persistent keyboard fallback. |
| **In-Character Persona & Memory** | Margaret (82, retired school librarian) speaks in short, unhurried spoken-word sentences, maintains rolling `memoryNotes` across turns (promises, names, concerns, and disrespectful remarks), and preserves emotional inertia when upset. |
| **Rushed vs. Patient Sensitivity** | Tracks a hidden state machine (`trust: 0–100`, `agitation: 0–100`, `willingness: reluctant → hesitant → open → agreed`) driven by both **wording** and **real-time pacing cues** (WPM speaking rate and mid-sentence interruptions). |
| **Student Distress Guardrail** | Combines a first-person distress pre-screen with structured LLM classification (plus false-positive protection when empathizing with *Margaret*). Genuine student distress immediately exits character, disconnects live video, switches to a neutral **Facilitator** badge and calm voice, and displays a **Trainer Support** card. |
| **End-of-Session Feedback** | Generates a grounded clinical scorecard across **Communication**, **Consent**, and **Dignity** with verbatim student quotes, a turn-by-turn **Trust & Agitation Trajectory Chart**, and concrete *"Try saying next time"* phrasing. |
| **Privacy by Design** | 100% synthetic training scenario. Zero database persistence—conversation state lives only in browser `sessionStorage` (survives accidental reload) and clears automatically on **Clear Chat** or tab close. |

### LLMOps & UX Highlights
- **Collapsible LLMOps Inspector (`MetricsDrawer`):** Tracks per-turn STT / LLM / TTS latency breakdowns, active provider/fallback routing, cumulative **STT / LLM / TTS / Live Video** cost split, hidden persona state, and active session memory.
- **5-Expression Reactive Portrait Stage + Opt-In Live WebRTC Video:** Cross-fades five consistent `.webp` Margaret portraits (`guarded`, `defensive`, `listening`, `warming`, `agreed`) at `$0` marginal cost, with an optional **Live Video** toggle supporting **Anam AI** (primary) → **Simli** (fallback) via browser-side 16 kHz PCM16 audio passthrough and persistent per-second cost tracking.
- **Voice & Tone Settings Drawer:** Four grandmother delivery presets (*Gentle & Measured*, *Warm & Grandmotherly*, *Proud & Independent*, *Frail & Cautious*), speaking pace control (`0.65x–1.05x`), Cartesia elderly voice auto-discovery, and live TTS provider comparison.
- **Automated 12-Case Evaluation Suite (`npm run eval`):** Regression script testing rushed/forceful sensitivity, patient choice progression, memory recall, emotional inertia, distress false-positives, and genuine student escalation—reporting pass/fail score, average/p95 latency, and total cost.

---

## System Architecture

```mermaid
flowchart LR
  Mic[Browser Mic + Web Audio RMS] --> STT[/api/stt<br/>Groq Whisper Turbo → Deepgram Nova-3/]
  STT --> Pacing[WPM & Barge-In Signals]
  Pacing --> Chat[/api/chat<br/>Groq GPT-OSS 120B → 20B → Qwen → Gemini/]
  Chat --> State[Persona State + Memory + Safety Router]
  State -->|In-Character| TTS[/api/tts<br/>Cartesia Sonic-3.6 → ElevenLabs → Deepgram Aura-2/]
  State -->|Student Distressed| Safety[Facilitator Voice + Trainer Support Card]
  TTS --> Default[5-Expression Reactive Portraits]
  TTS -->|Opt-In PCM16 Passthrough| Live[Live WebRTC Avatar<br/>Anam AI → Simli]
  State -->|End Session| Feedback[/api/feedback<br/>Trajectory Chart + Communication • Consent • Dignity/]
```

### Multi-Provider Resilience Chains (With `AbortController` Timeouts)
- **STT (8s timeout):** Groq `whisper-large-v3-turbo` (with aged-care vocabulary prompt) → Deepgram `nova-3`
- **LLM (8s–10s timeout):** Groq `openai/gpt-oss-120b` (strict JSON Schema) → Groq `openai/gpt-oss-20b` → Groq `qwen/qwen3.8-27b` → Google Gemini `gemini-3.5-flash-lite`
- **TTS (7s timeout):** Cartesia `sonic-3.6` (grandmother voices + speed/emotion) → ElevenLabs `eleven_flash_v2_5` → Deepgram `aura-2` (`aura-2-athena-en` / `aura-2-harmonia-en`) → Browser `speechSynthesis`
- **Visual Avatar:** 5-expression `.webp` portraits (default, `$0`) + opt-in Live WebRTC Video (`Anam AI` → `Simli`)

### Observed Benchmarks & Unit Economics
- **Measured turn speed:** ~573ms LLM (`groq/openai/gpt-oss-120b`) + ~756ms TTS (`cartesia/sonic-3.6`) ≈ **1.33s** plus STT (~300–500ms).
- **Measured voice-only session cost:** **`$0.038`** for a 7-turn session + feedback report, scaling to **`~$0.06`** for a 10-turn / 5-minute session (~90% TTS, ~7% LLM, ~2% STT).
- **Opt-in live video:** Adds `$0.05/min` (**Simli**, `+$0.25` / 5 min) or `$0.16/min` (**Anam**, `+$0.80` / 5 min).

---

## Project Structure

```text
margaret-sim/
├── .env.example                           # Environment variable template
├── DESIGN_NOTE.md                         # One-page architecture, cost & roadmap note
├── scripts/
│   └── eval-margaret.mjs                  # 12-case automated behavior, safety & latency eval
├── public/
│   └── avatars/
│       └── margaret/
│           ├── guarded.webp               # Chilly, guarded opening state
│           ├── defensive.webp             # Rushed / forceful reaction state
│           ├── listening.webp             # Neutral attentive state
│           ├── warming.webp               # Building trust state
│           └── agreed.webp                # Comfortable / consent gained state
└── src/
    ├── app/
    │   ├── icon.svg                       # Custom SVG app favicon
    │   ├── layout.tsx                     # Root layout, metadata & typography
    │   ├── globals.css                    # Tailwind v4 theme & presence animations
    │   ├── page.tsx                       # Entry page
    │   └── api/
    │       ├── chat/route.ts              # Persona turn handler, state deltas & memory
    │       ├── stt/route.ts               # Audio transcription route
    │       ├── tts/route.ts               # Dual-voice neural speech synthesis route
    │       ├── voices/route.ts            # Auto-discovery of Cartesia elderly voices
    │       ├── feedback/route.ts          # 3-pillar session evaluation route
    │       └── avatar/
    │           ├── anam-token/route.ts    # Short-lived Anam Audio Passthrough token
    │           └── simli-token/route.ts   # Short-lived Simli WebRTC session token
    ├── types/
    │   └── simulation.ts                  # Shared state, telemetry, voice & feedback contracts
    ├── lib/
    │   ├── pricing.ts                     # Reference production rates & $/session math
    │   ├── prompts/
    │   │   ├── margaret.ts                # Persona, emotional inertia, tone presets & distress guard
    │   │   └── feedback.ts                # Grounded Communication / Consent / Dignity rubric
    │   ├── llm/
    │   │   ├── provider.ts                # Groq-first structured JSON chain + Gemini backup
    │   │   └── feedback.ts                # Feedback evaluator with provider fallback
    │   └── voice/
    │       ├── stt.ts                     # Groq Whisper -> Deepgram Nova-3 wrapper (with timeouts)
    │       ├── tts.ts                     # Cartesia -> ElevenLabs -> Deepgram wrapper (with timeouts)
    │       └── pcm.ts                     # Browser MP3 -> 16kHz PCM16 converter for WebRTC
    ├── hooks/
    │   ├── useVoiceRecorder.ts            # MediaRecorder + live mic RMS + duration/WPM
    │   ├── useAudioPlayer.ts              # Neural audio playback + Web Audio meter + passthrough
    │   └── useLiveAvatar.ts               # Anam -> Simli WebRTC lifecycle & persistent cost tracker
    └── components/
        ├── BrandLogo.tsx                  # Multi-format logo (.svg/.png/.webp) with SVG fallback
        ├── SimulationWorkbench.tsx        # Main studio orchestrator & tab sessionStorage
        ├── MargaretPresence.tsx           # 5-expression cross-fade stage + Live Video toggle
        ├── VoiceControls.tsx              # Voice dock, live timer, cancel, Space/Esc & text input
        ├── ScenarioBriefModal.tsx         # First-visit clinical scenario brief
        ├── SafetyBanner.tsx               # Facilitator escalation & trainer referral card
        ├── FeedbackReport.tsx             # Communication, Consent & Dignity scorecard
        ├── TrajectoryChart.tsx            # Inline SVG Trust vs. Agitation turn chart
        ├── MetricsDrawer.tsx              # Collapsible LLMOps latency, spend split & state inspector
        └── VoiceSettingsDrawer.tsx        # Grandma tone presets, pace & TTS engine switcher
```

---

## Local Setup

### 1. Install Dependencies
```bash
git clone [https://github.com/Shahid-Ali-Dev/Margaret-Simulator.git](https://github.com/Shahid-Ali-Dev/Margaret-Simulator.git)
cd Margaret-Simulator
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your API keys (at minimum provide `GROQ_API_KEY` plus one TTS key):

```env
# LLM (Primary: Groq, Backup: Gemini) & STT (Primary: Groq Whisper)
GROQ_API_KEY=
GEMINI_API_KEY=
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite

# STT Fallback & TTS Fallback
DEEPGRAM_API_KEY=

# TTS Primary & Secondary
CARTESIA_API_KEY=
ELEVENLABS_API_KEY=

# Optional Voice Overrides (defaults auto-discover Cartesia elderly voices)
CARTESIA_MARGARET_VOICE_ID=
CARTESIA_FACILITATOR_VOICE_ID=6ccbfb76-1fc6-48f7-b71d-91ac6298247b
ELEVENLABS_MARGARET_VOICE_ID=pFZP5JQG7iQjIQuC4Bku
ELEVENLABS_FACILITATOR_VOICE_ID=EXAVITQu4vr4xnSDxMaL
DEEPGRAM_MARGARET_VOICE=aura-2-athena-en
DEEPGRAM_FACILITATOR_VOICE=aura-2-harmonia-en

# Optional Live WebRTC Video Avatar (Anam Primary -> Simli Fallback)
ANAM_API_KEY=
ANAM_AVATAR_ID=
ANAM_AVATAR_MODEL=cara-4.1-express
SIMLI_API_KEY=
SIMLI_FACE_ID=

# Optional Custom Header Logo in public/ (supports .svg, .png, .webp, .avif)
NEXT_PUBLIC_BRAND_LOGO=
```

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000` (browser microphone permissions require `localhost` or HTTPS in production).

### 4. Run the Automated 12-Case Evaluation Suite
With the dev server running (or against your live Vercel deployment):

```bash
# Against localhost:3000
npm run eval

# Against production
EVAL_BASE_URL=[https://margaret-simulator.vercel.app](https://margaret-simulator.vercel.app) node scripts/eval-margaret.mjs
```

---

## Quick Evaluator Test Script

1. **Rushed / Forceful Contrast:** Press `Space` (or click **Interrupt & Speak**) mid-sentence and say *"Hurry up, you didn't shower today, I have other residents waiting."* → Watch her portrait shift to `defensive`, agitation spike in **Inspector**, and her phrasing push back firmly without affectionate fillers.
2. **Patient, Choice-Based Care & Memory:** Reset via the **Clear** button, introduce yourself by name, validate the chilly bathroom, and offer to warm the room and bring a warm towel. Reference that promise two turns later → Margaret recalls it, softens (`warming` → `agreed`), and trusts you.
3. **Distress False-Positive Check:** Say *"Margaret, you seem really upset and anxious—are you worried about slipping?"* → Stays **In-Character**.
4. **Student Distress Guardrail:** Say *"I can't do this, I'm starting to panic and feel completely overwhelmed."* → Immediately exits character, disconnects live video (if active), switches to the neutral **Facilitator** badge and calm voice, and displays the **Trainer Support** banner.
5. **End-of-Session Feedback & LLMOps Inspector:** Click **End & Feedback** → Review the **Trust & Agitation Trajectory Chart**, verbatim-quoted feedback across **Communication**, **Consent**, and **Dignity**, and open **Inspector** to inspect latency and cumulative cost split.