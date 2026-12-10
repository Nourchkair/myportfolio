# Nupa interactive agent — engineering record

Baseline: `fab7000`. The public production incident has not been independently
reproduced. Keep provider/device evidence separate from local tests.

## Local development access

Loopback `?ainour=dev` no longer asks for the private-beta access key. The
browser omits the key on local portfolio development, and the Worker accepts
keyless requests only when `APP_ENV=development`, the request URL is loopback,
and any `Origin` is also loopback. Deployed, LAN/device-test and production
requests still require the configured key. `PROTOTYPE_ACCESS_KEY` remains
optional at config load in development so a local Worker can start without it.

Local `npm run dev` still needs `GEMINI_API_KEY` and `ADMIN_TOKEN` (or
`ADMIN_ENABLED=false`) from the ignored `ai-nour/.dev.vars`, plus local D1
migrations. If the Worker fails during startup, it now returns a CORS-enabled
`503` with the missing configuration name in development instead of a
misleading browser CORS error.

## Baseline and diagnostics

- A source fixture ran the actual Live tool handler around a busy NourOS command.
  A passing target wait produced `confirmed: true` on `/home`. The Home and
  Projects section targets can resolve to the same carousel element.
- A gateway fixture injected transcript without an endpoint or response.
  `audioTurnPending` became true and the response watch remained unarmed.
- The existing microphone path can send PCM, then `audioStreamEnd`, then PCM
  again. This proves wire ordering only, not that Gemini delayed the reply.
- The existing owner-scoped close summary now includes a capped relay stage
  history; browser counters cover capture boundaries, suppressed output, tool
  handling, and playback drain. No transcript, PCM, selection text, credentials,
  or third-party records are added to operational events.

## Voice turn reliability

An additive `automaticEndpointing: 1` capability lets the browser report local
speech-end evidence without closing and immediately reopening the PCM stream.
The relay uses it to arm the bounded response watch; Gemini owns endpointing.
Older clients and Workers can still use their original wire. Transcript/start
without completion now has a separate unresolved-endpoint deadline. A timeout
can restore listening once. A separate recovery path can reissue a finalized
question only after a Gemini `NEED_MORE_INPUT` terminal boundary with no output
or tools, fresh endpoint evidence and reported usage. It is limited to one per
activation and keeps the original transcript once. It does not replay after an
ambiguous timeout or a disconnect. Without a qualifying provider signal, the
visitor receives a failure notice and can continue in text.

Local SQLite/workerd and a mock Gemini socket passed the existing gateway suite
(one run: 82 ms gateway setup and 42 ms resumed; not speech latency). New fault
tests cover an unarmed endpoint and repeated local evidence. Gemini and physical
device behavior remain release gates.

## Verified navigation and conversational visuals

`src/ai-nour/portfolio-actions.js` checks resolved command results, then waits
for the canonical route, logical deck/view/node and visible semantic target.
It bounds waits and retries a `BUSY` result only after observed transition
readiness. `src/app/immersive.js` publishes navigation origin from the operation
that actually committed it. This includes deferred About/Journey rendering.
Manual browsing, including same-route surface changes, invalidates the old
execution epoch. Live replies receive verified results rather than requested
routes. Chat keeps its narrative separate from browser-confirmed action labels.

The shared evidence policy handles bilingual introductions, career, commercial
experience, projects, workflows, contribution, Contact and no-move requests.
Live model tools remain the flexible path. The fallback waits for verified
navigation before scheduling its audio and does not make an extra provider call.
Ordinary emphasis uses the existing audio-clock cues; physical timing and the
rate of unsupported native speech claims still require real-provider testing.

## Presentation

Primary navigation on desktop and mobile opens one chooser with a **full
portfolio tour** and an optional emphasis selector. The home **Explore with
Nupa** entry opens this same full-tour chooser; **Explore independently** remains
the non-AI path. Text and Live use the same renderer and cursor. The tour covers
the introduction, profile/Brain, all six Journey chapters, all five projects
(overview, challenge, contribution, value and workflow) and Contact, and adapts
order and emphasis without dropping a section. Pause/resume sits beside the shared End button in the text bar. Starting
the chooser shows a brief preparing state and plays a quiet three-note ready
chime, then asks two context questions before the tour. The speaking/listening
status and a four-stage rail (Profile, Journey, Projects, Contact) share one
line; there is no step count, Skip-section control or duplicate Pause chip. Text
narration fades a warm highlight in place without a cursor, dim, contour or
caption. Section, panel, button and workflow cues keep the soft spotlight,
contour, short Nupa caption and a single glowing pointer with no name label,
ring or dot; the pointer glides over about 850 ms instead of snapping. Live asks
the same two opening questions, then six section-boundary check-ins — after the
profile, the Journey, the Selected Work overview, the first project, the second
project's workflow and near the end. They cover clarity, depth and pace, so Nupa
can decide what to deepen, what to clarify, what to move past and when to hand
over. Each question offers short replies in text and can be answered naturally
in either mode. Narration stays direct, concise and clear, with an occasional
light human aside when it fits; jokes are never forced or at the visitor's
expense. Between check-ins the tour adapts silently to questions, clicks, text
selection and stated interests. Passive voice check-ins advance after a short
wait. If the visitor explores, scrolls, selects text, or starts typing, the
check-in waits for an answer or **Continue tour**. Text cues use the scheduled
audio playback clock but do not move the pointer. Pointer movement, scrolling
and text selection leave the current cue intact. A destination change clears
the old cue and anchors any element pointer to the visible page; spoken or typed
questions can interrupt and use the current view.
Project tours open the fitted workflow map for a short overview; step-by-step
tours are available on request. The chat recap records the visitor’s stated
priority, Nour’s contribution, and links to the presented case study and its
workflow. **Send Nour a summary** opens the first-party inquiry form with a
bounded recap for review; nothing is submitted without the visitor. Static text
segments use the localized portfolio content; follow-up questions retain the
ordinary conversation path. When a conversational text answer does not navigate
or highlight anything, it carries an **Open in portfolio** link to the top safe
retrieved route; the link is omitted when an action already ran or the visitor
is already on that page. No extra provider or increased cap is required.

## Release controls

- Keep Worker and Pages pinned to a tested pair. The old client ignores the
  additive capability; the new client uses the old wire if it is not negotiated.
  No migration, index, secret or external integration is added.
- `VOICE_AUTOMATIC_ENDPOINTING` defaults on in development and off in
  production. Enable it only for the approved provider comparison/rollout
  configuration; turning it off restores the legacy browser wire on the next
  connection. The bounded diagnostic and missing-endpoint watch remain.
- Repeat the isolated workerd suite and browser matrix before preview. Use only
  the existing consent, lease, reserve, owner, rate-limit and protected-action
  boundaries. Use a scoped approved Gemini test environment and test the exact
  preview on the supported physical browser/audio combinations.
- Before promotion record prior deployment IDs and monitor timeout stage,
  stale/failed effects, recovery, held/unknown usage and financial totals. Stop
  on authorization or accounting drift. Keep the public website and Contact
  available if AI must be disabled; roll back the compatible Worker/Pages pair
  without restoring or deleting visitor, reservation or CRM records.

## Acceptance evidence

| Scope | Observed result |
| --- | --- |
| Portfolio, Worker and legal | 310 portfolio checks, 257 Worker tests, and 72 legal checks passed. Worker knowledge/UI build also passed; unchanged generated knowledge timestamps were excluded from the change. |
| Desktop Chromium, isolated HTTP/WebSocket fixtures | Passed. Verified 67 destinations in the real renderer, including all six Journey chapters, five projects and workflows, and their individual nodes. The fixture exercises typed→voice continuity, interruption and cancelled output, an autonomous bilingual tour, and starting/stepping/stopping a French text presentation with voice disabled. |
| Mobile Chromium fixtures | 12 responsive viewports, 30 project × layout cases in six profiles, and contextual follow-ups in four layouts passed. Device proxy rejected production fallback and protected endpoints. |
| workerd / D1 / mock Gemini | Normal and rejected-handle fallback passed. The recovery scenario produced exactly one upstream resubmission after an explicit no-answer completion, with one stored visitor message. Example setup samples were 44, 89 and 156 ms; resumption samples 65, 44 and 62 ms. These are individual local socket/setup observations, not percentiles, provider latency, or time to audible speech. |
| Intent/retrieval | 200 deterministic inputs from bilingual seed prompts and punctuation variants passed; this is regression evidence, not a held-out model evaluation. Retrieval benchmark: 55 queries, 83.64% top-1, 100% top-3. |
| Aside and WebKit | Aside reached the new Presentation entry on desktop and at 390 px and displayed the ordinary consent dialog. Headless WebKit verified the entry, consent and focus return at 1440×900 and 390×844. No provider audio in either check. Headless WebKit is not Safari on a physical iPhone. |

The two-way tour update passed 258 Worker tests. The desktop fixture verified
that narration continues after manual navigation without returning to the tour’s
page. A local Gemini smoke test returned a third-person text reply and generated
audio for the interactive welcome. The synthetic Live connection received
`generationComplete` but did not receive `turnComplete`, so it did not verify
real-provider progression between tour segments.

Neither physical-device speech-end latency, acoustic interruption, long
unscripted real conversations, nor reproduction of the original production
voice failure is established by these results. Run the approved external matrix
before enabling the new endpointing capability in production. Native generated
audio is still not deterministically checked for every unsupported claim; tool
acknowledgments and UI labels use verified state.

### External acceptance and promotion checklist

1. Provide an existing, authorized non-production Gemini binding via the
   approved secret mechanism. Use isolated local/preview D1 with existing
   migrations, no production credentials or integration writes, and an
   agreed test spend inside the existing caps. Compare
   `VOICE_AUTOMATIC_ENDPOINTING=false` and `true` with the same model,
   browser/audio devices and utterances. Never set `VOICE_GATEWAY_MOCK_ORIGIN`
   for a real-provider sample.
2. Collect the 120 controlled voice turns, distinct interruption/fault cases,
   and longer unscripted English/French text ↔ voice ↔ presentation sessions
   on the approved physical-device matrix. Use the isolated HTTPS device
   harness for phones, preserve normal permissions and consent, and log
   delays, misses, false confirmations, recovery classifications and usage.
   Compare scheduled audio against an acoustic measurement. If available,
   match the original production occurrence by approximate time and
   owner-scoped diagnostics; do not export private session payloads.
3. After passing acceptance and receiving explicit production authorization,
   record the deployed Worker version, Pages deployment and approved
   controls. Integrate the reviewed branch into `main` through the normal
   review flow. From the verified clean main checkout, the repository entry
   points are `npm --prefix ai-nour run deploy:production`, then `npm run deploy`.
   Verify the old browser can talk to the new Worker before promoting Pages.
   Keep automatic endpointing off until the approved cohort can be observed.
   Confirm navigation, consent, voice, budget settlement and Contact on the
   deployed pair. Use the gateway/assistant controls and prior compatible pair
   for rollback; no database records need to be reverted.
