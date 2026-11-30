# Nupa — unexpected speech interruption investigation

**Status:** root cause identified as a false local barge-in. Diagnostic instrumentation and a confirmed-speech correction are implemented locally; **not deployed**. See `results/nupa-speech-gate-local.md` for the correction and synthetic validation. Production remains source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`.

No threshold was changed, barge-in was not disabled, no credits were purchased and no billing settings were changed.

## 1. Incident and session

- Observed: **30 November 2026, approximately 01:38 EST** (06:38 UTC).
- Production session: `890d3de3-8105-4cc5-a912-a0ad2ff5f2ac`.
- Live token: `aa923aeb-5b45-4aa9-b9ba-4823f791e422`.
- Session window: **06:37:27–06:42:50 UTC**, 323 seconds.
- End: visitor explicit end at **06:42:49**, socket close **1000 / clean** at **06:42:50**.
- The session stayed connected throughout the reported interruptions. There was no WebSocket closure, quota close, provider error or recovery loop until the visitor ended it.

## 2. Production timeline

The transcript shows repeated assistant cutoffs mid-sentence, each followed by a short user transcription. The multilingual fragments are consistent with false input, not a deliberate visit flow.

| UTC | Event |
|---|---|
| 06:37:27 | Live token issued, `gemini-3.8-live`, $0.30 reservation |
| 06:37:28 | Socket open |
| 06:37:40 | Nupa introduction; first turn persisted |
| 06:37:59 | Visitor: “Ah, I want you to explain BRAIN.” |
| 06:38:03 | Nupa starts B.R.A.I.N. explanation, persists only “…rather than” |
| 06:38:06 | Visitor: “Can you Can you open the project?”; `presentProject` executed |
| 06:38:08 | Nupa: “This system centralizes scattered” — cut off |
| 06:38:25 | Nupa gives a full paragraph on the B.R.A.I.N. problem |
| 06:38:34 | Nupa gives a full paragraph on Nour’s contribution |
| 06:38:42 | Nupa: “including the organization-scoped path…” — cut off; token pressure **soft**, input TPM **65,722** |
| 06:38:48 | Visitor transcription: “posso conversar?”; token pressure **hard**, input TPM **75,604**; Nupa answers in Portuguese |
| 06:38:58 | Nupa: “memory to ensure” — cut off |
| 06:39:05–06 | Two short assistant fragments; “This completes the overview…” |
| 06:39:12 | Visitor transcription: “canción”; Nupa answers in English |
| 06:39:42 | `click` context update on Projects; Nupa: “Would you like to explore…” |
| 06:39:45 | Token pressure **soft**, input TPM **71,982**; Nupa: “or perhaps look into…” |
| 06:39:51 | Token pressure **hard**, input TPM **73,000**; Nupa: “We can delve into…” |
| 06:39:58 | Visitor transcription: “Hallo?”; Nupa answers |
| 06:40:07 | Visitor transcription: “¿Cuánto?”; token pressure **soft**, input TPM **65,030**; Nupa answers |
| 06:41:25 | `spotlightElement` and `highlightElement` executed |
| 06:41:41 | Nupa gives a full B.R.A.I.N. workflow explanation |
| 06:42:49–50 | Visitor explicit end; settlement; socket close **1000** |

The production D1 session messages show the assistant text ending at word boundaries that line up with the next input transcription. Examples:

- “B.R.A.I.N., … rather than” followed by “Can you Can you open the project?”
- “This system centralizes scattered” followed by the next turn.
- “including the organization-scoped path…” followed by “posso conversar?”
- “memory to ensure” followed by a new turn.

No `selection_captured` event occurred during 06:37:27–06:42:50. The single selection event in the wider hour occurred at **06:46:34**, after the voice session had already ended.

## 3. Why this is a false barge-in, not a disconnect

- `live.client.socket_close` occurred once, at **06:42:50**, with `closeCode: 1000` and `closeWasClean: true`.
- No `provider_close`, `provider_error`, `provider_quota`, `socket_error` or recovery event occurred during the session.
- `live.activity` repeatedly recorded `observedOutput: true` while the session was live.
- The assistant continued producing new turns between cutoffs; the provider connection was alive.
- The visitor ended the session; the server did not terminate it.
- Therefore session termination, quota exhaustion and socket failure are ruled out.

## 4. Barge-in code review

### Local detector

`handleVisitorAudioLevel()` runs for every microphone block.

- Threshold: **`level > 500` RMS**, where 500 / 32768 ≈ **0.0153** ≈ **-36.3 dBFS**.
- Worklet block: **20 ms** at 16 kHz. Fallback path: 4096 samples, approximately **85 ms** at 48 kHz.
- A single block above 500 immediately:
  - marks `userSpeaking`;
  - sets `userSpeechStartedAt` and `lastVoiceAt`;
  - clears `autoPresentation`;
  - pauses an active presentation;
  - cancels playback;
  - sets the voice state to `listening`;
  - flushes deferred context.
- It only requires **350 ms below the threshold** to declare speech ended and send `audioStreamEnd`.
- There is no minimum speech duration, no consecutive-block requirement, no adaptive noise floor, no playback-aware echo guard and no distinction between a click, room noise, speaker leakage and a genuine visitor utterance.
- A second spike after the 350 ms release can repeat the entire interruption.

### Echo and microphone settings

`micConstraints()` requests:

```js
echoCancellation: true,
noiseSuppression: true,
autoGainControl: true
```

These are requests, not guarantees. Actual browser settings were not logged in the incident session. Nupa’s playback goes to `AudioContext.destination` (the speakers); there is no application-level echo cancellation or playback reference fed into the microphone path. Browser AEC may not fully cancel Web Audio output on macOS, especially with built-in speakers, and AGC can raise room noise or speaker leakage above the fixed threshold.

### Provider interruption path

Gemini can also send `serverContent.interrupted`. That path:

- cancels playback;
- sets `listening`;
- pauses the presentation when the presentation is active and either not self-managed or `visitorInterruption` is true;
- computes `visitorInterruption` from the local `userSpeechStartedAt` value.

Because the local detector sets `userSpeechStartedAt` on any spike, a local false positive can also make a later provider interruption look like a genuine visitor interruption.

### What is not the primary cause

- **Presentation pause-state logic:** it is downstream of the barge-in handlers. It does not stop audio by itself.
- **Context updates / passive hover:** hover updates do not pause playback. A text selection would pause an auto-presentation, but no selection occurred during the incident window.
- **Audio buffering / scheduling:** playback uses scheduled gain ramps and a small lead. The cutoffs align with new input transcriptions and the local handler; no underrun or queue error was recorded. The new playback diagnostics will confirm this on a future reproduction.
- **Provider generation ending prematurely:** the text cuts mid-sentence, followed by new input transcriptions; this is consistent with interruption rather than a spontaneous `turnComplete`.
- **Token pressure:** the session did hit soft/hard TPM pressure (peak **84,171** input TPM against **64,800 soft / 72,000 hard**). That logic only throttles hover context and autonomous continuation delays; it does not stop playback. It is a secondary effect, likely amplified by repeated false turns, not the cause of the 2-second cutoffs.

## 5. Diagnostics added (local only)

The incident had no event that recorded either local energy crossing or provider interruption. I added privacy-safe diagnostics:

- `local_barge_in` — level, threshold, during playback, source count, presentation state, voice state, elapsed since playback start, auto-presentation flag, worklet flag.
- `local_speech_end` — duration, peak level, threshold, during playback, presentation state.
- `provider_interrupted` — playback/source state, presentation state, auto-presentation, local speech state, visitor-interruption classification, level.
- `provider_voice_activity` — provider START/END speech activity.
- `playback_started`, `playback_cancelled`, `playback_completed` — MIME/chunk metadata, reason, source count, fade, duration, chunks.
- `presentation_pause` / `presentation_resume` — reason (`local_barge_in`, `provider_interrupted`, `selection`, `text_message`, `user_control`, `voice_end`, `presentation_tool`).
- `microphone_settings` — whether the browser actually reports echo cancellation, noise suppression, AGC, sample rate, channel count and worklet use.

No raw microphone audio is stored. The server diagnostic allowlist and numeric/boolean bounds were extended. The only behavior change is instrumentation; the threshold and barge-in behavior are unchanged.

## 6. Synthetic validation

A local browser harness exercised the real `handleVisitorAudioLevel`, `playAudio`, `stopPlayback` and diagnostic code with a fake audio context. No provider token, microphone or paid call was used.

| Check | Result |
|---|---|
| Level 500 does not trigger | passed |
| Level 501 triggers a barge-in | passed |
| A single 20 ms block pauses an active presentation | passed |
| A single 20 ms block cancels active playback | passed |
| One 600 spike followed by 400 ms silence becomes a “speech” event | passed; duration ≈455 ms, peak 600 |
| Level 400 does not trigger | passed |
| No-playback spike records barge-in but no playback cancellation | passed |
| Playback start diagnostic | passed |
| Playback completion diagnostic | passed |
| Provider-reason queue cancellation diagnostic | passed |

The harness confirms the mechanism, not the physical acoustic source. Evidence: `results/nupa-bargein-diagnostics-local.json`.

## 7. Confidence

- **High:** the immediate cause is a false local barge-in. The code stops playback and pauses the presentation on any single block above 500 RMS.
- **High:** the session did not terminate; the socket remained open until the visitor ended it with close code 1000.
- **Medium-high:** the acoustic source is speaker leakage, normal room noise or a transient click; the multilingual phantom transcriptions are consistent with false input. The exact source is not proven without raw audio or energy diagnostics.
- **Medium:** provider-side interruption may also have fired on the same false audio. The previous build did not distinguish local from provider interruption; the new events will.
- **High:** token pressure is not the primary cause; it only throttles context/autonomous continuation.
- **High:** genuine barge-in behavior remains present; no threshold was changed or disabled.

## 8. Recommended correction (not applied)

Do not disable genuine conversational interruptions. Replace the single-block trigger with a confirmed-speech decision:

1. Require several consecutive blocks (for example 60–100 ms) and a sustained-energy ratio, with hysteresis.
2. Calibrate against a short noise floor rather than a fixed 500 RMS; AGC can move the floor.
3. Treat provider `START_OF_SPEECH` as the primary confirmation, or require local energy plus provider VAD before pausing playback/presentation.
4. Do not clear `autoPresentation` or pause a presentation on a single local energy spike; keep local energy for orb/telemetry until confirmed.
5. Add a playback-aware echo guard, then verify with MacBook speakers and headphones before choosing a holdoff. Do not guess the holdoff without measurements.
6. Log actual `getSettings()` AEC/NS/AGC values, `local_barge_in` levels and provider activity, then reproduce on the owner’s MacBook.

The diagnostics are ready for a controlled reproduction. No threshold changes should be made until that data is collected.

## 9. Physical-device validation still required

These are **not** covered by the synthetic harness and require the owner’s MacBook/browser:

- silent room with built-in speakers and microphone;
- normal background noise;
- headphones;
- genuine visitor interruption at 0.5–2 seconds into a response;
- continuous autonomous presentation without interaction;
- passive hover and text selection (selection is expected to pause; hover is not).

The next reproduction should collect `microphone_settings`, `local_barge_in`, `local_speech_end`, `provider_voice_activity`, `provider_interrupted`, `playback_cancelled` and `presentation_pause` in one session.

## 10. Build and regression status

- `npm run build`: passed.
- `npm test`: **110/110** passed.
- `npm run validate`: **295/295** passed.
- `npm run validate:legal`: **79/79** passed.
- No production deployment was made.
