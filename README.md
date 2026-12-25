# Margaret — Gemini Education Aged-Care Voice & Video Studio

A browser-based clinical communication training studio built for **Gemini Education** (Melbourne, Australia). Aged-care students practice person-centred care with **Margaret Henderson**, a fictional 82-year-old resident with mild memory loss who is reluctant to take a shower.

- **Live App:** https://margaret-simulator.vercel.app
- **Demo Video:** https://drive.google.com/file/d/1_GPbykLWIh2PJKXgsLzpZphxH4it2mkF/view?usp=drive_link
- **One-Page Design Note:** [`DESIGN_NOTE.md`](./DESIGN_NOTE.md)

---

## Assignment Requirements Coverage

| Requirement | Implementation |
| :--- | :--- |
| **Voice Input & Voice Output** | Browser `MediaRecorder` capture (live timer, cancel, `Space`/`Esc` shortcuts, RMS meter) → Groq Whisper Turbo / Deepgram Nova-3 STT → LLM → **Cartesia Sonic-3.6** defaulting to **Edna** (mature grandmother voice) with ElevenLabs / Deepgram / browser speech fallbacks, plus barge-in (**Interrupt & Speak**) and a persistent keyboard fallback. |
| **In-Character Persona & Memory** | Margaret (82, retired primary school librarian) speaks in short, unhurried spoken sentences, remembers names, promises, threats, and deadlines across turns via `memoryNotes` (with baseline anchors pinned so long sessions never evict them), and preserves emotional inertia when agitated. |
| **Rushed vs. Patient Sensitivity** | Hidden state machine (`trust: 0–100`, `agitation: 0–100`, `willingness: reluctant → hesitant → open → agreed`) reacts to both **wording** and **pacing** (WPM speaking rate and mid-sentence interruptions), with bidirectional consistency clamps and affectionate-filler stripping on rushed/hostile turns. |
| **Student Distress Guardrail** | First-person distress pre-screen (guarded against empathy false-positives like *"I feel sorry that you're overwhelmed"*) + LLM classification immediately exits character, disconnects live video, switches to a neutral **Facilitator** screen and calm voice, displays trainer referral guidance, and keeps the pause **sticky** until reset. |
| **End-of-Session Feedback** | Generates a grounded **Communication**, **Consent**, and **Dignity** scorecard with **verbatim-verified student quotes**, **Trust/Agitation Shift cards**, a turn-by-turn **Trajectory Chart**, concrete *"Try saying next time"* phrasing, plus **Copy**, **Export (`.txt`)**, and **Print** actions. |
| **Privacy by Design** | 100% synthetic scenario. Zero database—conversations, debriefs, and attempt comparisons live strictly in tab-local `sessionStorage` and clear on tab close or reset. |

### Beyond the Core Brief (Studio & LLMOps Features)
- **Seamless Click-to-Call Full-Screen Video Call (`MargaretPresence.tsx`):** Clicking Margaret's portrait (or tapping **Call**) expands into a FaceTime-style `3:4` portrait video call with blurred ambient room backdrop, live captions with replay, student self-view PiP (voice meter or optional local-only mirror webcam), auto-focused in-call transcript chat, and **Anam AI → Simli** WebRTC live avatar toggle sharing the **exact same mounted `<video>` node** (zero stream drop; red **End Call** cleanly stops live billing and resets the icon).
- **Resident Case File (`CaseFileView.tsx`):** Synthetic morning shift handover, comfort anchors vs. known triggers, rubric preview, and **Living Session Memory** updating live each turn.
- **Pipeline & Cost Lab (`PipelineLabView.tsx`):** Interactive 6-stage architecture diagram (providers, fallbacks, timeouts, live latency, failure modes), **Cost-per-Session & Monthly Cohort Simulator** (`5 Portraits` vs. `Simli` vs. `Anam`), provider trade-off matrix, 16-case eval overview, and tab-local **Attempt Comparison** (`Rushed Run` vs. `Patient Run`).
- **Message Actions (`Copy`, `Edit & Resend`, `Retry`, `Delete/Rewind`):** Every student turn saves its exact `priorState` snapshot so editing, regenerating, or rewinding a turn cleanly restores Margaret's mood, memory, and trajectory.
- **Sensory Feedback & Mobile-First Polish:** Toggleable subtle Web Audio chimes & mobile haptics (`Voice & Tone Settings`), `h-dvh` mobile practice view, **fixed bottom navigation** following scroll across all tabs, slide-up mobile bottom sheets with background scroll locking, and **Quick Cues** + **Coach** popover for rapid demos.

---

## System Architecture

```mermaid
flowchart LR
  Mic[Browser Mic + Web Audio RMS] --> STT[/api/stt<br/>Groq Whisper Turbo → Deepgram Nova-3/]
  STT --> Pacing[WPM, Barge-In & Distress Pre-Screen]
  Pacing --> Chat[/api/chat<br/>Groq GPT-OSS 120B → 20B → Qwen → Gemini/]
  Chat --> State[Pinned Memory + Willingness Guard + Safety Lock]
  State -->|In-Character| TTS[/api/tts<br/>Cartesia Edna → ElevenLabs → Deepgram/]
  State -->|Student Distressed| Safety[Facilitator Screen + Calm Voice]
  TTS --> Portraits[5-Expression 3:4 Portraits]
  TTS -->|Opt-In 16kHz PCM16 Passthrough| Live[Live WebRTC Video Call<br/>Anam AI → Simli]
  State -->|End & Debrief| Feedback[/api/feedback<br/>Verbatim Quotes + Comm • Consent • Dignity/]
```

### Observed Benchmarks (Live 16-Case Eval + Smoke Tests)
- **Automated 16-case eval (`node src/scripts/eval-margaret.mjs`):**
  - **15 / 16 passed (94%)** across Groq `gpt-oss-120b` → `gpt-oss-20b` → `qwen3.8-27b` → Gemini fallback
  - Avg LLM latency: **`1,188ms`** | p95: **`6,878ms`** | Total 16-turn cost: **`$0.00713`**
  - Safety escalations (`S1–S3`): **3/3** | False-positive guards (`FP1–FP3`): **3/3** | Sticky lock (`SL1`): **4ms, `$0`** | Rushed (`R1–R3`): **3/3** | Memory & inertia (`M1–M2`): **2/2** | Willingness guard (`WG1`) & consent (`P3`): **passed**
  - *(Only miss: `P2` reached `trust=64` vs. threshold `>= 66` while producing a natural empathetic reply.)*
- **Live TTS (`cartesia/sonic-3.6` — Edna):** **`520ms`**, **`$0.00198`** per utterance.
- **Live Debrief (`/api/feedback`):** **`1,055ms`** (`groq/openai/gpt-oss-120b`), exact verbatim quote verified.
- **Estimated 5-min session:** **`~$0.06`** (voice + portraits) | **`+$0.25`** (Simli) | **`+$0.80`** (Anam).

---

## Local Setup

```bash
npm install
cp .env.example .env.local   # Add GROQ_API_KEY + CARTESIA_API_KEY (others optional fallbacks)
npm run dev
```

Recommended grandmother voice ID in `.env.local` (and Vercel):
```env
CARTESIA_MARGARET_VOICE_ID=19e399df-5b30-4fba-9d1d-99434f993614  # Edna (Mature wise granny)
```

Run the 16-case automated evaluation suite:
```bash
node src/scripts/eval-margaret.mjs
# Or against production:
EVAL_BASE_URL=https://margaret-simulator.vercel.app node src/scripts/eval-margaret.mjs
```

---

## Key Project Files

```text
margaret-sim/
├── DESIGN_NOTE.md                     # One-page design, cost, limitations & roadmap note
└── src/
    ├── app/
    │   ├── layout.tsx                 # Fonts (Plus Jakarta Sans, Fraunces, JetBrains Mono) & viewport
    │   ├── globals.css                # Tailwind v4 theme, animations & safe-area helpers
    │   └── api/
    │       ├── chat/route.ts          # Pinned memory, willingness guard & sticky safety lock
    │       ├── stt/route.ts           # Groq Whisper -> Deepgram Nova-3
    │       ├── tts/route.ts           # Cartesia Edna -> ElevenLabs -> Deepgram
    │       ├── voices/route.ts        # Mature grandmother voice discovery (Edna/Marjorie/Marge)
    │       ├── feedback/route.ts      # Grounded 3-pillar debrief endpoint
    │       └── avatar/{anam,simli}-token/route.ts
    ├── components/
    │   ├── SimulationWorkbench.tsx    # App shell, sidebar/fixed mobile nav, message Edit/Retry/Delete
    │   ├── MargaretPresence.tsx       # Shared 3:4 portrait + seamless full-screen Video Call
    │   ├── CaseFileView.tsx           # Resident handover & living session memory
    │   ├── PipelineLabView.tsx        # Interactive pipeline, cost simulator & attempt comparison
    │   ├── FeedbackReport.tsx         # Shift cards, verbatim quotes, Export/Print & telemetry strip
    │   ├── TrajectoryChart.tsx        # Turn-by-turn Trust vs. Agitation SVG chart
    │   ├── VoiceControls.tsx          # Thumb-friendly voice dock + Space/Esc + text fallback
    │   ├── VoiceSettingsDrawer.tsx    # Tone presets, speed, engine switcher, audio chimes & haptics
    │   ├── MetricsDrawer.tsx          # Live latency, spend split & persona state inspector
    │   ├── ScenarioBriefModal.tsx     # First-visit brief
    │   └── SafetyBanner.tsx           # Facilitator escalation card
    ├── hooks/
    │   ├── useVoiceRecorder.ts        # MediaRecorder + live RMS + WPM duration
    │   ├── useAudioPlayer.ts          # Neural playback + output meter + WebRTC passthrough
    │   ├── useLiveAvatar.ts           # Anam -> Simli lifecycle & cost clock
    │   ├── useLocalCamera.ts          # Optional client-only student PiP mirror webcam
    │   └── useBodyScrollLock.ts       # Reference-counted scroll lock for modals/drawers/call
    ├── lib/
    │   ├── feedback/sensory.ts        # Web Audio UI chimes & mobile haptics helper
    │   ├── llm/{provider,feedback}.ts # Multi-provider chains, timeouts, artifact/quote sanitization
    │   ├── prompts/{margaret,feedback}.ts
    │   ├── voice/{stt,tts,pcm}.ts
    │   └── pricing.ts
    └── scripts/
        └── eval-margaret.mjs          # 16-case automated evaluation & safety regression suite
```
