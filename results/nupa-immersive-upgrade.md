# Nupa immersive presentation upgrade — 10-minute release

**Status:** implemented and validated locally. Deployment follows approval of the amended 10-minute configuration.

## 1. Ten-minute Live policy

- `LIVE_SESSION_SECONDS=600` and `MAX_LIVE_SESSION_SECONDS=600`.
- Migration `0009_live_session_600.sql` sets the D1 `live_session_seconds` control to 600.
- Token expiry and session lease run for 600 seconds.
- Reservation: **$0.30** for 600 seconds at `$0.03/minute`; reservation hold: **15 minutes**.
- The Gemini audio-only provider maximum is 15 minutes. This release intentionally caps Nupa at 10 minutes. No complex session resumption is implemented.
- `/api/live/end` settles the reservation but **retains the concurrency lease** until the provider token expires. The browser cannot revoke the ephemeral token, so releasing the lease early would permit a second provider session.
- Explicit end and `pagehide` close the client socket, stop microphone tracks and send a keepalive end request.
- A 5-minute inactivity timer ends the session.
- Spending caps remain **$3 daily / $7 cumulative**; testing concurrency limits remain 20.

Local token evidence: 600 seconds, `$0.30` reservation, Sadachbia, `gemini-3.8-live`; explicit end retained one active lease. Public-mode tests confirm a different session remains blocked until the lease expires.

## 2. Adaptive depth and autonomous presentation

- Focused questions get brief answers; substantive explanations use coherent paragraphs; project walkthroughs use an opening, connected workflow segments and a conclusion.
- Workflow progression is now managed by the frontend. After the visitor starts a walkthrough, the interface selects the next verified node, opens and highlights it, and sends the model that step's title and explanation.
- The next step is selected only after the current segment's audio has been received and playback is idle. This is segment-level synchronization; no word-level timing is claimed.
- The model does not need to say “continue” and cannot drive workflow visuals through presentation tools during the managed Live walkthrough.
- Progression stops on interruption, pause, manual navigation, disconnect or end. Resume restarts the current step and then continues.
- A natural conclusion ends the presentation automatically after the final workflow segment.

**Full nine-node local run:** one visitor prompt produced the opening, all nine workflow steps (`target` → `find` → `improve` → `prioritize` → `demo` → `outreach` → `nurture` → replies/bookings → `crm`), and a conclusion. The model called `presentProject` once and `endPresentation` once; the interface emitted nine advance events. Final route: `/projects/acquisition/flow/crm`. Presentation inactive, voice still live, no bottom bar. Evidence: `results/nupa-immersive-walkthrough.json`.

## 3. Interface and visitor awareness

- Structured selection, containing element, hover/click/focus target, scroll, workflow zoom and recent interactions.
- Selection is preserved when the visitor clicks the Nupa pill or microphone, even if the browser clears the visible selection.
- Context updates use the silent `sendContextUpdate` channel and do not trigger speech.
- Selected text is capped at 500 characters; inputs, textareas, selects and contenteditable elements are excluded.
- Privacy disclosure and the Privacy Policy now state that Nupa receives the current portfolio view and selected portfolio text, with no screen capture, form values, credentials or unrelated browser content.

Selected-text test: selecting Nour's contribution paragraph and asking “Can you explain what I highlighted?” produced an answer about that exact contribution, not the project overview.

## 4. Visual storytelling and unified controls

- Sentence/phrase highlighting via an exact `quote`.
- Existing spotlight, cursor, zoom, pan, trace, compare and progressive reveal remain available for non-managed visual answers.
- Every managed workflow step receives a deterministic node highlight and cursor, cleared when the step changes or the presentation ends.
- The bottom presentation bar is completely removed: no previous/next, project title, step counter, progress bar or bottom pause/end.
- The top-right Nupa pill is the only control surface: mute/unmute, pause/resume while presenting, and end live session.
- End releases the microphone, stops audio, cancels pending actions, clears visual effects and preserves the visitor's page.

## 5. Interruption and control validation

- Interruption stops playback, pauses the presentation, keeps the voice session alive and answers the visitor's question with the current workflow context.
- Resume continues from the current context.
- Pill pause stops progression without disconnecting voice; resume restores it.
- End clears presentation state and visual effects while preserving the route.
- No bottom bar exists at desktop or mobile widths.

## 6. Local validation

| Check | Result | Evidence |
|---|---|---|
| Portfolio validator | **278/278** | `npm run validate` |
| Legal validator | **79/79** | `npm run validate:legal` |
| Nupa unit tests | **78/78** | `ai-nour && npm test` |
| Presentation browser test | **21/21** | `results/nupa-immersive-presentation.json` |
| Public-mode lifecycle/lease controls | **23/23** | `results/public-controls-tests.json` |
| 10-minute token/reservation | passed | `results/nupa-immersive-10m-token.json` |
| Full nine-node autonomous presentation | passed | `results/nupa-immersive-walkthrough.json` |
| Selected-text awareness | passed | `results/nupa-immersive-local-validation.json` |
| Interruption, resume, pause and end | 7/7 | `results/nupa-immersive-local-validation.json` |
| Unified pill and no bottom bar | passed | `results/nupa-immersive-local-validation.json` |
| Segment-level narration synchronization | passed | `results/nupa-immersive-walkthrough.json` |

## 7. Not yet tested

- A full 10-minute wall-clock session. Token and lease are set to 600 seconds, but the provider connection was not held open for the full 10 minutes.
- Provider-initiated network-drop recovery; no resumption implementation.
- Real iPhone Safari, Android Chrome, Bluetooth and physical microphones.
- Subjective listening quality, screen-reader and manual reduced-motion acceptance.

## 8. Deployment

1. Apply D1 migration `0009_live_session_600.sql` to production.
2. Deploy the Worker with `ai-nour/wrangler.production.toml`.
3. Deploy the Pages build from the release commit.
4. Validate production token `sessionSeconds=600`, reservation `300000` micros, Sadachbia, retained lease after end, privacy copy, selected-text awareness, unified pill, interruption and the nine-node walkthrough.
5. Preserve the $3/$7 caps and existing security controls.

## 9. Artifacts

- `results/nupa-immersive-local-validation.json`
- `results/nupa-immersive-10m-token.json`
- `results/nupa-immersive-walkthrough.json`
- `results/nupa-immersive-presentation.json`
- `ai-nour/migrations/0009_live_session_600.sql`
- `src/ai-nour/companion.js`
- `src/app/presentation.js`
- `ai-nour/src/config.js`
- `ai-nour/src/routes/session.js`
- `ai-nour/src/services/conversation.js`
- `ai-nour/src/sessions/manager.js`
- `ai-nour/src/knowledge/context.js`
- `ai-nour/src/tools/registry.js`
- `ai-nour/wrangler.toml` / `wrangler.production.toml`
