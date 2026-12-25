# Margaret — Architecture & Design Note

**Gemini Education Assignment** | [Live App](https://margaret-simulator.vercel.app) · [GitHub](https://github.com/Shahid-Ali-Dev/Margaret-Simulator) · [Demo Video](https://drive.google.com/file/d/1_GPbykLWIh2PJKXgsLzpZphxH4it2mkF/view?usp=drive_link)

## 1. Design Choices

Built as a single **Next.js** app on Vercel so the UI and API routes share HTTPS (required for mic/camera access) with zero cross-server cold-start hops.

| Layer | Implementation & Resilience |
| :--- | :--- |
| **Voice Loop** | **Groq Whisper Turbo** (backup: Deepgram Nova-3) → **Groq GPT-OSS 120B** strict JSON (backups: GPT-OSS 20B, Qwen 3.8, Gemini) → **Cartesia Sonic-3.6** (*Edna*, mature voice; backups: ElevenLabs, Deepgram Aura-2, browser speech). Every upstream call enforces a 7–10s timeout. |
| **State & Pacing** | Tracks hidden `trust` (0–100), `agitation` (0–100), `willingness`, and rolling `memoryNotes` (2 baseline facts pinned). WPM speed and mid-sentence interruptions shift Margaret's tone; guardrails block turn-1 agreement and affectionate words ("dear"/"love") during hostile turns. |
| **Safety Break** | A first-person distress pre-screen (guarded so empathizing with *Margaret* never false-positives) works with the LLM to drop character, stop live video, switch to a calm **Facilitator** screen and voice, and lock the session until reset. |
| **Visuals & Call** | Clicking Margaret opens a full-screen **Video Call** with captions, local-only mirror camera, and in-call chat. Defaults to 5 cross-fading 3:4 portraits ($0); opt-in **Live AI Video** connects **Anam** (backup: **Simli**) over WebRTC on the same `<video>` element so streams never drop. |
| **Privacy & Lab** | Zero database and zero real data—chats, debriefs, and attempt comparisons stay in tab-local `sessionStorage`. Includes inline **Edit & Resend**, **Retry**, **Delete/Rewind**, and a **Pipeline & Cost Lab** showing live latency and spend splits. |

## 2. Estimated Cost per 5-Minute Session (10 Turns + Debrief)

**Assumptions & live verification:** ~2 min student speech, ~15K input / ~2.5K output tokens, ~1,800 spoken characters. Live eval measured **&#36;0.0071** across 16 LLM turns, **&#36;0.0020** per Cartesia utterance, and **~&#36;0.038** on a 7-turn voiced session + debrief.

| Stage | Primary Provider & Rate | Est. 5-Min Cost |
| :--- | :--- | :--- |
| Speech-to-Text | Groq Whisper Turbo (&#36;0.04/hr, ~2 min) | **&#36;0.001** |
| LLM (Chat + Debrief) | Groq GPT-OSS 120B (&#36;0.15/1M in, &#36;0.60/1M out) | **&#36;0.004** |
| Voice (TTS) | Cartesia Sonic-3.6 (&#36;0.03/1K chars, ~1,800 chars) | **&#36;0.054** |
| **Default Total** | **Voice + 5 Reactive Portraits** | **~&#36;0.06 / session** |

**Optional Live Video:** Adds **+&#36;0.25** (Simli, &#36;0.05/min) or **+&#36;0.80** (Anam, &#36;0.16/min). Because TTS drives ~90% of default cost and live video multiplies total spend 5x–14x, reactive portraits for daily practice and live video for formal assessments offers the best cost balance.

## 3. Limitations

- **~1.2–1.8s turn pause:** Per-turn HTTP audio (~520ms TTS + ~1.19s avg LLM in my 16-case test + STT) is not yet as instant as full-duplex streaming.
- **No raw audio emotion reading:** Rushing is inferred from wording, WPM, and interruptions—not acoustic cues like crying, shouting, or sarcasm.
- **Short STT edge cases:** Very brief mic clips can occasionally mishear words (mitigated via inline Edit & Retry).
- **Tab-local storage & video cap:** No trainer dashboard or live escalation alerts yet, and Anam's free tier caps sessions at 3 minutes.

## 4. Next Steps

1. **Streaming WebRTC voice:** Move the loop to **LiveKit** or **Pipecat** for sub-800ms replies and natural voice barge-in.
2. **Curriculum RAG:** Ground debriefs in Australian Aged Care Quality Standards for Certificate III alignment.
3. **100-case eval suite:** Scale the included 16-case script (15/16 passing, 1.19s avg) to weekly tests across accents, p95 latency, and cost drift.
4. **Trainer portal & scenarios:** Add opt-in de-identified trainer logs plus medication refusal and mealtime support cases.