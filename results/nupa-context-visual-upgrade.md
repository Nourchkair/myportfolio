# Nupa — Contextual Intelligence & Immersive Visual Experience

**Status:** deployed 29 November 2026 from source `3da19a6`. Production Worker `75007f5d-28da-4061-927b-84b9c8222372`; Pages `a955e64d-9d94-4df4-8fd4-f9e080040f75`. Gemini 3.8 Live, Sadachbia, 10-minute sessions, the unified Nupa pill and the $3 daily / $7 cumulative caps are unchanged.

## 1. Audit findings

The main causes of the observed behaviour were:

1. **Context priority was recency-first, not selection-first.** The Live context used the most recent interaction as the primary referent. A selection was only explicitly preferred when the visitor said “highlighted” or “selected.” A new selection during narration could therefore lose to the current presentation topic.
2. **Context updates were deferred while Nupa was speaking.** Selection changes made during narration were queued, then often delivered after the model had already begun answering. The new selection was technically captured but not available early enough.
3. **Manual navigation paused, but did not invalidate, the old presentation.** The project/presentation state remained attached after a manual route change. That made it possible for previous project context to keep influencing the answer.
4. **The managed presentation used only whole-node highlights.** The visual orchestration opened the flow and highlighted a node, but did not use panel focus, text-range emphasis, zoom, connection tracing or a final system overview.
5. **The opening was performed over the flow view.** `presentProject` was started with `includeFlow`, so the opening’s project-level visual context was already gone.
6. **Model tool calls could interrupt narration.** Knowledge/visual tool calls made mid-sentence could produce partial transcript segments and audible cuts. Blocking only presentation tools was insufficient.

## 2. Contextual intelligence changes

- Added an interface-context **revision counter**.
- Latest selection is now the primary referent when present, ahead of older clicks, hovers and presentation context.
- Latest clicked/focused/hovered component remains available as a separate labelled referent so explicit wording such as “this node” can still resolve correctly.
- Context priority is explicit in both the Live system prompt and the text/tool context:
  1. explicit visitor instruction
  2. latest text selection
  3. latest clicked/focused/hovered component
  4. current route and visible content
  5. earlier conversation/presentation
- Selection and click/focus changes now send an **immediate silent context update**, even while Nupa is speaking.
- Context is also flushed:
  - when visitor speech starts,
  - on input transcription,
  - on interruption,
  - on manual route change.
- **Manual navigation now ends the active presentation**, clears its state and visual effects, and preserves the visitor’s new location. It no longer leaves the old project paused in the background.
- Route changes and selections now invalidate stale targets and update the context revision.
- The Live prompt explicitly says that a new selection or route outranks an older project/presentation.

## 3. Visual intelligence changes

### Opening

- The walkthrough starts on the **project overview**, not the flow.
- Nupa spotlights and centers the overview panel, subtly elevates it and dims the surrounding interface.
- The opening is split into two narration segments:
  1. problem and solution, with the overview sentence highlighted;
  2. Nour’s contribution, with a new panel focus and contribution quote.
- The transfer happens only after the first segment’s audio finishes, not on a fixed timer.

### Workflow steps

Each step first uses the application’s real node selection (`expandElement`) so the actual node state and detail panel open. The frontend visual planner then chooses a different emphasis plan based on the node’s role and topology:

- first node: selection, spotlight and highlight, no camera zoom;
- find: selection, spotlight, highlight and incoming connection trace;
- improve: selection, spotlight, highlight and a find/improve comparison;
- prioritize and demo: selection, spotlight, zoom, highlight and connection trace;
- outreach: selection, spotlight, highlight and demo/outreach comparison;
- nurture: selection, spotlight, highlight and incoming trace;
- replies: selection, spotlight, highlight and a three-node branch trace;
- CRM: selection, spotlight, highlight and incoming trace.

This is not one fixed animation sequence.

### Completion

- The interface ends managed presentations after the final narration; model `endPresentation` calls are blocked during the managed walkthrough.
- The final view applies a fit-to-flow 0.6× camera from the canvas origin and force-highlights all nine nodes and their connections without changing the route.
- Visual timers and pending sequences are cancelled on pause, interruption, manual navigation and end.
- Closing clears highlights, text marks, spotlight, connectors, zoom and cursor.

### Focus treatment

- Added an application-level focus-panel state with increased brightness/elevation.
- Added `keepSpotlight` support so sentence highlights can live inside a focused panel instead of dismissing it.
- Added `cursorTargetId` for connection traces so the cursor stays on the current node.
- All effects remain temporary and do not modify the underlying layout.

### Visual decision-making

- Managed presentations no longer depend on the model calling visual tools. The frontend selects a different visual plan per node from its role, position and connections.
- At a narration boundary the model may retrieve verified facts with `getProjectStep`, `getProjectDossier`, `searchPortfolio`, `getCurrentView`, `getVisibleElements` or `getElementDetails`.
- Mid-speech tool calls are rejected with a “wait until the segment ends” response. Visual/navigation tools remain interface-managed during autonomous progression.
- When the visitor interrupts or redirects, `autoPresentation` is disabled and the full tool set is immediately available again for reasoning and visual answers.
- Outside managed presentations, the model keeps its visual tools and receives explicit visual-grammar guidance: panel focus, sentence quotes, node tracing, comparison and clear/transfer emphasis.

## 4. Validation

### Automated

| Check | Result |
|---|---|
| Portfolio validator | **282/282** |
| Legal validator | **79/79** |
| Nupa unit tests | **80/80** |
| Presentation browser test | **21/21** |
| Public-mode voice/spending controls | **23/23** |

Added tests cover latest-selection priority, route/presentation invalidation text, and Live tool exclusion of the model-driven step tool.

### Context scenarios

| Scenario | Result |
|---|---|
| New selection while Nupa is presenting; “How about this?” | **Pass** — visible demo selection was captured while Nupa was speaking and the answer addressed the selected demo node. |
| Visible/rapid contextual run | **8/8** — consecutive selections, rapid interruptions, manual navigation and passive selection passed. The earlier 4/5 run selected a hidden, non-visible flow node. |
| Manual navigation from Customer Acquisition to My Journey | **Pass** — presentation ended, highlights and spotlight cleared |
| Journey selection; “Can you explain what I highlighted?” | **Pass** — answered the University of Ottawa/political science/economics paragraph, not Customer Acquisition |

Evidence: `results/nupa-context-intelligence.json`.

### Visual capabilities

| Capability | Observed |
|---|---|
| Panel focus | Contribution moved from x=953 to x=534 (center 729 vs viewport 720), focus panel active, quote highlighted, effects cleared and layout restored |
| Text-range highlight | Sentence-level highlights inside the focused panel |
| Workflow node | Real `expandElement` selected the node (`nodeId=find`, `is-active`), opened the existing detail tooltip, then applied spotlight/highlight/trace |
| Comparison | Two-node emphasis plus connector line |
| Whole-system view | Fit-to-flow 0.6× from canvas origin; 19 highlights (all 9 nodes + 10 connections), route preserved |
| Panel restoration | Focus class removed, text highlights cleared, spotlight hidden, original element layout restored |
| Restoration | `resetZoom` + `clearVisualEffects` removed all highlights, text marks, cursor, spotlight, compare and zoom |
| Bottom bar | Absent in every state |

Evidence: `results/nupa-visual-intelligence.json`.

### End-to-end presentation

A complete local Live run with the final code:

- one visitor prompt;
- opening covering the problem, solution and contribution;
- all nine workflow nodes narrated;
- node spotlight/zoom/connection tracing applied by the frontend;
- final CRM step and conclusion;
- presentation ended naturally at `/projects/acquisition/flow/crm`;
- voice remained live;
- no bottom bar;
- no persisted partial narration segments.

Only `presentProject` appeared in the server tool timeline; the frontend drove the two-part opening, nine adaptive steps and final end. No persisted partial narration segments appeared. Evidence: `results/nupa-visual-intelligence.json`.

### Production deployment and smoke tests

Deployed **29 November 2026** from commit `3da19a6`. No D1 migration or schema change was applied.

| Check | Result |
|---|---|
| Worker | `75007f5d-28da-4061-927b-84b9c8222372` |
| Pages | `a955e64d-9d94-4df4-8fd4-f9e080040f75` (source `3da19a6`) |
| Live token | **200**, 600 seconds, `$0.30` reservation, `gemini-3.8-live`, Sadachbia, token issued |
| Explicit end | **Pass** — reservation settled; concurrency lease retained until provider token expiry |
| Voice smoke | **Pass** — “Tell me about Nour and his experience.” answered in a natural spoken turn |
| Unified pill | **Pass** — active during the call; returned to idle and “Start voice with Nupa” after end |
| Bottom presentation bar | **Absent** in every production state |
| Route preserved | `/home` before, during and after the smoke conversation |
| Production ledger | **$1.500000 today / $5.914763 cumulative**; **$1.50** daily and **$1.085237** cumulative remaining |
| Protections | Public access with consent `2026-11-27-v1.4`; $3 / $7 caps; 20 concurrent / 20 per owner; Google and CRM writes disabled |

Evidence: `results/nupa-immersive-production-validation.json`.

## 5. Remaining limitations

- The corrected visible-selection and rapid-context runs pass; real-device desktop microphone barge-in still needs manual testing.
- The production smoke verified token issuance, the real spoken turn and controls, but did not re-run the full nine-node audio walkthrough in production; the same build passed the local nine-node run.
- Full 10-minute wall-clock session and provider-initiated disconnect recovery were not re-run in this iteration.
- No session resumption was added.
- Real Safari/Chrome desktop microphone, Bluetooth, screen reader and reduced-motion acceptance remain manual.
- Synchronization is segment-level. No word-level timing is claimed.
- Visual effects are application-level; browser-wide zoom is not used.
- No screenshots, desktop capture, form values or credentials are collected.
- Screenshot files could not be persisted from the sandboxed browser session, and no video recording was produced. The evidence is a transcript/tool timeline plus measured visual-state snapshots.
- With the very short synthetic recording, the automated mid-presentation case sometimes generated a clarifying question or a stale segment first; a normal narration interruption resolved to the selection.

## 6. Artifacts

- `results/nupa-context-intelligence.json`
- `results/nupa-visual-intelligence.json`
- `results/nupa-immersive-presentation.json`
- `results/nupa-immersive-production-validation.json`
- `ai-nour/docs/production-deployment.md`
- `src/ai-nour/companion.js`
- `src/ai-nour/companion.css`
- `src/app/presentation.js`
- `ai-nour/src/knowledge/context.js`
- `ai-nour/src/sessions/manager.js`
- `ai-nour/src/tools/registry.js`
- `ai-nour/tests/context.test.mjs`
- `ai-nour/tests/tools.test.mjs`
- `scripts/validate.mjs`

## 7. Deployment state and rollback

- Deployed source: commit `3da19a6`.
- Production Worker: `75007f5d-28da-4061-927b-84b9c8222372`.
- Production Pages: `a955e64d-9d94-4df4-8fd4-f9e080040f75`.
- Previous Worker: `acb0f2cd-9ffe-4cc9-9674-16b4e1ea4e7f`.
- Previous Pages: `10de271b-baee-40eb-98e6-e29c92285c4f` (source `60dd1a7`).
- No D1 migration or schema change was made in this release; the 600-second `live_session_seconds` control remains in place.
- Rollback: redeploy the previous Worker and Pages versions together. Do not change D1. If only the static client is rolled back, keep it paired with the matching Worker.
- Detailed runbook: `ai-nour/docs/production-deployment.md` §9.
- **Post-deployment acceptance:** personal testing found panel-focus layering and voice-session lifecycle concerns. The local fixes and current spending findings are in `results/nupa-acceptance-investigation.md` and `results/nupa-reliability-reconciliation.md`; they are **not deployed**. The earlier 4/5 context result came from selecting a hidden flow node that was not open; the corrected visible-selection test is 8/8.
