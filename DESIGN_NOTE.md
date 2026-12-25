# Margaret Aged-Care Simulator — One-Page Design Note

**Live App:** https://margaret-simulator.vercel.app | **Code:** https://github.com/Shahid-Ali-Dev/Margaret-Simulator | **Demo:** [YOUR_DEMO_VIDEO_LINK]

## 1. Design Choices
- **Single Next.js app on Vercel:** Co-locating the React UI and API routes gives instant HTTPS (required for browser microphones) and avoids separate backend cold-start hops during live demos.
- **Resilient voice loop with hard timeouts:** Audio flows through **Groq Whisper Turbo** with an aged-care vocabulary prompt (backup: Deepgram Nova-3) → **Groq GPT-OSS 120B** strict JSON (backups: GPT-OSS 20B, Qwen 3.8, Gemini Flash-Lite) → **Cartesia Sonic-3.6** (backups: ElevenLabs Flash, Deepgram Aura-2, browser speech). Every upstream call uses `AbortController` timeouts so stalled APIs fail over quietly.
- **Hidden state machine, emotional inertia & pacing cues:** Prompts alone lose track of earlier promises or soften too fast. Each turn updates `trust` (0–100), `agitation` (0–100), `willingness`, and rolling `memoryNotes` (including promises and rude remarks), while enforcing emotional inertia when agitation is high. Real-time speaking rate (WPM) and mid-sentence barge-in (`Interrupt & Speak`) feed directly into Margaret's reaction.
- **Student distress guardrail & visual break:** A first-person distress pre-screen paired with LLM classification (plus false-positive protection when empathizing with *Margaret*) immediately exits character, disconnects live video, replaces Margaret's portrait with a neutral **Facilitator** shield badge, switches to a calm Facilitator voice, and displays a **Trainer Support** card.
- **Zero-cost reactive portraits + opt-in live video:** Default mode cross-fades 5 consistent `.webp` portraits (`$0` marginal cost). An opt-in **Live Video** toggle streams 16 kHz PCM16 audio passthrough to **Anam AI** (backup: **Simli**). All chats stay in browser `sessionStorage` only—zero real student or resident data is stored.

## 2. Estimated Cost per 5-Minute Session (10 Turns + Feedback)
*Assumes ~2 min active student speech, ~15K input / ~2.5K output LLM tokens, and ~1,800 spoken characters from Margaret. Verified live at **$0.038** across a 7-turn session + feedback in the built-in Inspector.*

| Stage | Primary Provider & Production Rate | Est. 5-Min Cost |
| :--- | :--- | :--- |
| **Speech-to-Text** | Groq Whisper Turbo ($0.04/hr, ~2 min speech) *(DG Nova-3: $0.0077/min)* | **$0.001** *(DG: $0.015)* |
| **LLM (Chat + Feedback)** | Groq GPT-OSS 120B ($0.15/1M in, $0.60/1M out) | **$0.004** |
| **Voice (TTS)** | Cartesia Sonic-3.6 / Deepgram Aura-2 ($0.03/1K chars, ~1,800 chars) | **$0.054** |
| **Default Total** | **Voice + 5 Reactive Portraits** | **~$0.06 / session** |

*Optional Live Video adds **+$0.25** (Simli, $0.05/min) to **+$0.80** (Anam, $0.16/min) per 5 minutes.* TTS drives ~90% of default voice-only spend, while live video increases total session cost 5x–14x—so reactive portraits for daily student drills and live video for formal assessments gives the strongest unit economics.

## 3. Honest Limitations
- **~1.3–1.8s turn pause:** Audio is sent per turn over HTTP rather than streamed full-duplex (measured ~570ms LLM + ~760ms TTS + STT), so it is not yet as snappy as a live phone call.
- **No raw audio emotion detection:** The system infers rushing from wording, WPM, and interruptions—it cannot directly hear crying, yelling, or sarcasm in the raw waveform.
- **No database or trainer dashboard yet:** Because state lives only in `sessionStorage`, trainers cannot review session histories or receive live escalation alerts.
- **Avatar free-tier limits:** Anam free sessions cap at 3 minutes, and single-image avatars can look slightly stiff during sudden interruptions.

## 4. Next Steps
1. **Sub-second WebRTC streaming:** Move the voice loop to **LiveKit** or **Pipecat** for streaming STT/LLM/TTS under 800ms with natural voice barge-in.
2. **Curriculum RAG alignment:** Retrieve Australian Aged Care Quality Standards so feedback maps directly to Certificate III assessment criteria.
3. **Expand automated evals:** Scale the included 12-case regression script (`npm run eval`) into a 100-case weekly suite testing accents, edge cases, latency p95, and cost drift.
4. **Trainer portal & new scenarios:** Add opt-in de-identified session logs for trainers plus medication refusal and mealtime support cases.