# Margaret Aged-Care Voice & Video Studio — One-Page Design Note

**Prepared for:** Gemini Education (Melbourne, Australia) | **Live App:** https://margaret-simulator.vercel.app | **Code:** https://github.com/Shahid-Ali-Dev/Margaret-Simulator | **Demo:** [YOUR_DEMO_VIDEO_LINK]

## 1. Design Choices
- **Single Next.js 16 app on Vercel:** Co-locating the React UI and API routes gives instant HTTPS (required for browser microphones and cameras) and avoids separate backend cold-start hops during live demos.
- **Multi-provider voice loop with hard timeouts:** Audio flows through **Groq Whisper Turbo** with an aged-care vocabulary prompt (backup: Deepgram Nova-3, 8s timeout) → **Groq GPT-OSS 120B** strict JSON (backups: GPT-OSS 20B, Qwen 3.8 27B, Gemini 3.8 Flash / Flash-Lite, 8s–10s timeouts) → **Cartesia Sonic-3.6** defaulting to **Edna** (mature grandmother voice, 7s timeout; backups: ElevenLabs Flash, Deepgram Aura-2, browser speech). A blocklist guards against accidentally pinning young-adult voices.
- **Hidden state machine, memory pinning & deterministic guardrails:** Each turn updates `trust` (0–100), `agitation` (0–100), `willingness`, and rolling `memoryNotes` while **pinning the 2 baseline scenario notes** so long sessions never lose core context. Bidirectional willingness clamps prevent fake Turn 1 agreement or stalled willingness at high trust, affectionate fillers (`"dear"`/`"love"`) are stripped on rushed/hostile turns, and `NaN`/markdown artifacts are sanitized before speech synthesis.
- **Student distress guardrail & sticky safety lock:** A first-person distress pre-screen (guarded against bridging across *"you're"* so empathy for *Margaret* never false-positives) paired with LLM classification immediately exits character, disconnects live video, switches to a neutral **Facilitator** badge and calm voice, and locks the session out of character until reset.
- **Seamless portrait-to-video-call stage & built-in LLMOps Lab:** Default mode renders 5 consistent `3:4` `.webp` portraits (`$0` marginal cost). Clicking Margaret opens a full-screen **Video Call** (captions, local-only mirror PiP, auto-focused in-call chat, and opt-in **Anam AI → Simli** WebRTC passthrough sharing the exact same mounted `<video>` node so streams never drop). A **Case File** view surfaces live memory, and a **Pipeline & Cost Lab** maps architecture, unit economics, provider trade-offs, and tab-local attempt comparisons.
- **Privacy by design:** 100% synthetic scenario. Conversations, debriefs, and attempt comparisons stay only in browser `sessionStorage` (tab-local, zero database). Messages support inline **Edit & Resend**, **Retry**, **Delete/Rewind**, and **Copy** with exact state snapshots.

## 2. Estimated Cost per 5-Minute Session (10 Turns + Debrief)
*Assumes ~2 min active student speech, ~15K input / ~2.5K output LLM tokens, and ~1,800 spoken characters from Margaret. Verified live at **$0.00713** across 16 LLM eval turns and **~$0.038** across a 7-turn voiced session + debrief.*

| Stage | Primary Provider & Production Rate | Est. 5-Min Cost |
| :--- | :--- | :--- |
| **Speech-to-Text** | Groq Whisper Turbo (`$0.04/hr`, ~2 min speech) *(DG Nova-3: `$0.0077/min`)* | **$0.001** *(DG: `$0.015`)* |
| **LLM (Chat + Debrief)** | Groq GPT-OSS 120B (`$0.15/1M` in, `$0.60/1M` out) | **$0.004** |
| **Voice (TTS)** | Cartesia Sonic-3.6 / Deepgram Aura-2 (`$0.03/1K` chars, ~1,800 chars) | **$0.054** |
| **Default Total** | **Voice + 5 Reactive `3:4` Portraits** | **~$0.06 / session** |

*Opt-in Live Video adds **+$0.25** (Simli, `$0.05/min`) to **+$0.80** (Anam, `$0.16/min`) per 5 minutes.* TTS drives ~90% of default voice-only cost, while live video raises session cost 5x–14x—so reactive portraits for daily student practice and live video for formal assessments gives the best unit economics.

## 3. Honest Limitations
- **~1.2–1.8s turn pause:** Audio runs per turn over HTTP rather than full-duplex streaming (measured `520ms` Cartesia TTS + `~750–1,188ms` avg LLM + STT), so it is slightly slower than a live phone call.
- **No raw audio emotion detection:** Rushing is inferred from wording, WPM, and interruptions rather than acoustic tone (crying, yelling, sarcasm).
- **Short STT mishearings:** Brief clips can occasionally transcribe imperfectly (mitigated by inline **Edit & Resend**, **Retry**, and **Delete/Rewind**).
- **No database or trainer portal yet:** Tab-local storage means trainers cannot review histories or receive live escalation alerts. Anam free sessions cap at 3 minutes.

## 4. Next Steps
1. **Sub-second WebRTC streaming:** Move the voice loop to **LiveKit** or **Pipecat** for streaming STT/LLM/TTS under 800ms with natural voice barge-in.
2. **Curriculum RAG alignment:** Retrieve Australian Aged Care Quality Standards so debrief feedback maps directly to Certificate III assessment criteria.
3. **Weekly 100-case eval suite:** Scale the included 16-case regression script (`15/16` passed, `1,188ms` avg) to 100 cases covering accents, multilingual prompts, latency p95, and cost drift.
4. **Trainer portal & more scenarios:** Add opt-in de-identified session logs plus medication refusal and mealtime support modules.
