# Nupa — reliable natural interruption detection

**Status:** deployed on 30 November 2026 as source `c263491` on Worker `1138dc88-4b07-4866-8986-71f51b98f8d4` and Pages `5507861e-1bb3-4540-b211-eeb2192e230d`. Production smoke passed **8/8**; physical MacBook speakers/microphone/headphones acceptance remains with the owner.

The personality, Sadachbia voice, `gemini-3.8-live`, visual effects, token optimization, spending caps, reservations, ten-minute sessions and concurrency limits are unchanged.

## 1. Chosen mechanism

The single-block `level > 500` trigger is replaced by a confirmed-speech gate in `src/ai-nour/speech-gate.js`.

A local candidate must:

- clear an adaptive threshold;
- persist for about **80 ms** outside playback;
- persist for about **200 ms** during playback;
- show at least modest modulation (`CV >= 0.08`), so steady fan/room noise is rejected;
- or be confirmed by Gemini start-of-speech activity.

Confirmed speech alone may cancel narration and pause an active presentation. A candidate or an isolated spike cannot.

### Thresholds

| Parameter | Starting value |
|---|---:|
| Calibration at voice start | 350 ms |
| Minimum threshold | 500 RMS (-36.3 dBFS) |
| Adaptive threshold | `max(500, noiseFloor × 1.6 + 120)` |
| Idle confirmation | 80 ms |
| Playback confirmation | 200 ms |
| Playback threshold multiplier | 1.25 |
| No-echo threshold multiplier | 2.0 |
| Playback strong-energy ratio | 1.6× |
| Minimum modulation `CV` | 0.08 |
| Steady-noise rejection | 240 ms |
| End-of-speech silence | 420 ms |
| End hysteresis | 0.62× |
| Provider confirmation window | 1500 ms |
| Duplicate-interruption guard | 900 ms |

These are evaluation values, not claims of final tuning.

### Playback and self-audio

During Nupa playback the local path is deliberately stricter. It requires stronger, longer, modulated energy; otherwise the provider voice-activity signal must confirm. The microphone is **not muted** during playback. The gate uses the actual `getSettings()` values for echo cancellation, noise suppression and AGC in its playback threshold decision.

If echo cancellation is reported as unavailable, the threshold multiplier rises from 1.25 to 2.0 and local-only confirmation requires stronger evidence.

### Provider voice activity

The previous code checked `START_OF_SPEECH` / `END_OF_SPEECH`, but the SDK emits `ACTIVITY_START` / `ACTIVITY_END` and `VAD_SIGNAL_TYPE_SOS` / `VAD_SIGNAL_TYPE_EOS`. The gate now normalizes all supported forms.

Provider activity is used as confirmation, not as a second independent cancellation path. `providerInterrupted` only confirms when:

- a local candidate exists;
- or a provider start-of-speech event is recent.

A provider interruption with no local evidence is logged but does **not** cancel playback or pause the presentation.

### One interruption path

`confirmInterruption()` is the only path that cancels playback, pauses the presentation and switches to Listening. It has a 900 ms duplicate guard. Local and provider confirmation therefore cannot cancel twice.

### Audio stream end

`audioStreamEnd` is sent only after a **confirmed** local speech segment ends, once per segment. Candidates, rejected noise and unconfirmed input do not send it. Provider end-of-speech does not duplicate it.

## 2. Synthetic validation

Validated in a local browser harness against the real companion functions, with no provider token, microphone or paid call.

| Scenario | Before (single-block detector) | After |
|---|---:|---:|
| Isolated 20 ms spike | false interruption | **no confirmation, no pause** |
| 40 ms click | false interruption | **no confirmation, no pause** |
| Steady background 520 RMS | false interruption | **rejected**, floor raised to 468 |
| Playback leakage 700 RMS | false interruption | **rejected**, no cancellation |
| Genuine local speech | interruption | **confirmed**, 68 ms |
| Genuine speech during playback | interruption | **confirmed**, 195 ms, one cancellation |
| Quiet provider-confirmed speech | provider path ignored | **confirmed**, 22 ms |
| Provider interruption without local evidence | cancellation | **not confirmed**, no pause |
| Provider interruption with candidate | cancellation | **confirmed**, duplicate prevented |
| Rapid context change plus false spike | pause | **no pause**, auto-presentation preserved |
| 10 repeated false spikes during presentation | pause | **no pause**, auto-presentation preserved |
| Confirmed speech end | — | **one** `audioStreamEnd` |

Synthetic false-interruption rate: **4/4 (100%) before → 0/4 (0%) after** for the four false scenarios above. True interruption remained available in all tested paths.

Interruption latency:

- local, outside playback: **68 ms**;
- local, during playback: **195 ms**;
- provider-confirmed quiet speech: **22 ms** after the provider event.

The provider number excludes network/VAD delay and should not be read as end-to-end physical latency.

## 3. Diagnostics preserved and extended

Existing diagnostics remain, plus:

- `microphone_settings`
- `local_speech_candidate`
- `local_speech_rejected`
- `local_barge_in` (now only on confirmation)
- `local_speech_end`
- `interruption_confirmed`
- `interruption_duplicate`
- `provider_voice_activity`
- `provider_interrupted`
- `playback_started` / `playback_cancelled` / `playback_completed`
- `presentation_pause` / `presentation_resume`

No raw microphone audio is stored. Levels, thresholds, latency, block count and modulation only.

## 3b. Production smoke (30 November 2026)

Source `c263491` is live on Worker `1138dc88-4b07-4866-8986-71f51b98f8d4` and Pages `5507861e-1bb3-4540-b211-eeb2192e230d`.

The essential production smoke passed **8/8**:

- production voice started;
- Nupa began narration;
- a **40 ms synthetic speaker/click spike** during narration did not confirm an interruption;
- it did not cancel playback;
- the session remained connected;
- `gemini-3.8-live` / `Sadachbia` were preserved;
- `microphone_settings` diagnostics were delivered;
- the session ended cleanly.

The synthetic microphone reports null AEC/NS/AGC values, which is expected for the fake MediaStream; actual MacBook values remain part of physical acceptance. The smoke settled one **$0.30** reservation and left one retained lease until **07:37:37 UTC**. Evidence: `results/nupa-gate-production-smoke.json`.

## 4. What was checked

- `npm run build`: passed.
- `npm test`: **123/123** passed, including 13 new speech-gate tests.
- `npm run validate`: **295/295** passed.
- `npm run validate:legal`: **79/79** passed.

## 5. Physical-device acceptance test

Still required; the synthetic harness cannot prove the MacBook acoustic path.

### A. Speakers and built-in microphone

1. Use the diagnostic build in a quiet room.
2. Start voice and ask for a 20–30 second B.R.A.I.N. explanation.
3. Do not speak, click or hover for the full response.
4. Confirm Nupa does not stop or pause.
5. Check `microphone_settings` reports the actual AEC/NS/AGC values.
6. Confirm no `interruption_confirmed` or `playback_cancelled` occurs during the playback.

### B. Normal background noise

1. Add ordinary room noise or a fan at normal level.
2. Repeat a continuous explanation.
3. Confirm no false pause; `local_speech_rejected` may appear, but no confirmed interruption.

### C. Headphones

1. Repeat with wired/Bluetooth headphones.
2. Compare `local_speech_candidate` and `local_barge_in` counts with speakers.
3. This distinguishes speaker leakage from room noise or a genuine click.

### D. Genuine interruption

1. During narration, say “wait” or “stop” after 0.5–1 second.
2. Confirm playback stops and the presentation pauses.
3. Measure the delay from speech onset to pause.
4. Confirm only one `interruption_confirmed` and one `playback_cancelled`.

### E. Continuous presentation and passive interaction

1. Run a multi-step autonomous presentation.
2. Hover and scroll passively; confirm no pause.
3. Select text; a selection may pause by design.
4. Confirm the pill returns to Listening only after a confirmed interruption or natural turn completion.

## 6. Remaining uncertainties

- Actual MacBook AEC/NS/AGC behavior is not yet measured; `getSettings()` reports intent, not cancellation quality.
- Provider VAD sensitivity and end-to-end provider latency are not yet measured with the real model.
- The `CV` threshold may reject an unusually steady vowel; provider confirmation is the fallback.
- The playback fallback (200 ms, 1.6× strong energy) is a starting point, not a final tuning.
- A background television or nearby conversation could still produce modulated speech-like energy; provider confirmation and physical testing will determine whether the threshold is sufficient.
- No production deployment or paid reproduction has been performed.

## 7. Deployment readiness

The gate is deployed as a controlled release. Physical acceptance remains required before treating the thresholds as final. The current asset versions are **`main.js?v=165` / `companion.js?v=126`**.

Evidence: `results/nupa-speech-gate-local.json`.
