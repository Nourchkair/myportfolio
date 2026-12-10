# Phase 2 — owner-run voice test checklist

- **Status:** Deferred to owner-run local testing
- **When:** after the project is running locally with a verified non-production Gemini key and provider-enforced spending controls
- **Do not use:** production credentials, production visitor data, external Calendar/CRM/email writes, or the public production site
- **Purpose:** collect the real-provider/device evidence that headless mocks cannot provide

## Before starting

Confirm all of the following:

1. The local site and Worker are running on loopback.
2. The provider is the real Gemini test provider, not the mock. `VOICE_GATEWAY_MOCK_ORIGIN` must be unset.
3. The key is a non-production key in the ignored local test credential file. Do not paste it into chat or commit it.
4. The Google project has a provider-enforced hard spending stop and enough headroom for the test.
5. Production Live/gateway flags are unchanged and external Google/Resend integrations are disabled for this test.
6. You can record a screen recording or at least note approximate timestamps. Do not record keys, private transcripts, or unrelated personal data.

If any spending control is uncertain, stop. Do not make the first provider call.

## Tests and pass criteria

### 1. Normal spoken turns — English and French

Run at least **12 short questions**, alternating English and French. For each:

- Ask a simple portfolio question.
- Stop speaking and start a stopwatch when you stop.
- Note when you first hear Nupa’s audio.
- Let the answer finish without interrupting.

**Pass:** each turn produces one coherent answer; no turn is cut off while you are speaking; no repeated answer; no long silent stall; approximate median speech-end-to-first-audio is **≤1.5 seconds** and most turns are **≤2.5 seconds**. A few slower outliers are useful data—record them.

### 2. Interruption and stale audio

While Nupa is speaking, say “stop” or “arrête” clearly.

**Pass:** audio stops promptly; the old answer does not resume; Nupa returns to listening; the next question receives a fresh answer. No old visual action or transcript should continue after the stop.

### 3. Pauses, quiet speech and background noise

Test:

- a natural 2–3 second pause mid-sentence;
- a quiet sentence;
- speech with TV/music/background conversation;
- a short “um” or thinking pause.

**Pass:** normal pauses do not cut the question off; quiet speech still produces an answer; steady background noise does not falsely interrupt Nupa; a real interruption still stops playback.

### 4. Multi-turn context

Ask five related questions in one session, for example:

1. “What does Safiy-Agent do?”
2. “What was Nour’s contribution to it?”
3. “How is that different from B.R.A.I.N.?”
4. “Show me the Safiy workflow.”
5. “What should I look at next?”

**Pass:** the answers retain the prior referent where appropriate; turns arrive in order; no duplicate answer or stale context; the navigation action matches the requested section.

### 5. Question then silence

Ask a clear question, then stop speaking and remain silent.

**Pass:** Nupa either answers naturally or shows an accurate unavailable/timeout message after its bounded wait. It must **not** fabricate a completed answer, replay the question as a new turn, or leave the UI permanently stuck. Text continuation should remain available.

### 6. Refresh, interruption and reconnection

During or just after an answer:

- refresh the page;
- briefly disable the network and restore it;
- start a response, cancel it, then ask a new question.

**Pass:** the app returns to a usable state; no duplicate turn is saved; no stale audio plays; cancelled output is not presented as heard; a clear recovery/error message appears when reconnection fails. Note any case where a second answer is generated.

### 7. Presentation and voice-to-text continuity (also closes deferred P3 gates)

Use the presentation chooser with a short scope, then test:

- advance two steps in voice, pause/stop, and continue in text;
- manually open another portfolio page while a voice step is speaking, then continue;
- let the voice allowance exhaust, then continue the presentation in text.

**Pass:** the text continuation resumes the current step/route, does not replay the completed prefix, preserves the visitor’s stated interest/coverage, and does not claim that a page or action happened when it did not. Note any unsupported native-speech claim or a step that jumps backward/forward unexpectedly.

### 8. Cost and safety spot-check

After the session:

- confirm the session ended and the reservation was released/settled;
- check that no external Calendar, CRM or email action occurred;
- confirm no production flags or secrets were used;
- note whether spend stayed within the authorized cap.

**Pass:** no duplicate settlement, no external write, no production change, and no unexplained spend.

## Evidence to send back

Use a simple table:

| # | Test | Language | Device/browser | Result | Approx. latency | Notes |
|---|---|---|---|---|---|---|

Also capture:

- screen recording or rough timestamps;
- the first console error, if any;
- whether audio was late, repeated, cut off or played after a stop;
- the session date/time and whether the provider window stayed within the cap.

Do not send the API key, full transcripts, or unrelated personal data. A short summary is enough; the repository can later correlate the local diagnostics with the observed behavior.

## What closes P2

P2’s real-provider/device gates close only when this evidence shows:

- no missed or nudged normal turns;
- no duplicate recovery or stale audio;
- acceptable measured latency with sample size and failures;
- correct interruption and recovery behavior;
- no cost, session, privacy or security regression.

Until then, P2 remains **deferred**, not complete.
