# Nupa — Contextual Intelligence & Immersive Visual Experience

**Status:** implemented and validated locally. **Not deployed.** Production remains the approved 10-minute release (`10de271b…`, Worker `acb0f2cd…`).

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

- The walkthrough now starts on the **project overview**, not the flow.
- Nupa spotlights the overview panel with reduced surrounding emphasis.
- The opening’s key sentence is highlighted with text-range marks.
- After the opening’s problem/solution portion, emphasis transfers to Nour’s contribution with a new spotlight and text-range highlight.

### Workflow steps

Each managed step now applies, in order:

1. real workflow navigation;
2. node spotlight with surrounding dim;
3. app-level workflow camera zoom at 1.16×;
4. node highlight and virtual cursor;
5. one verified incoming connection trace with a directional pulse.

### Completion

- On the final step, the presentation zooms out and traces the complete workflow before ending.
- Visual timers are cancelled on pause, interruption, manual navigation and end.
- Closing the presentation clears highlights, text marks, spotlight, connectors, zoom and cursor.

### Focus treatment

- Added an application-level focus-panel state with increased brightness/elevation.
- Added `keepSpotlight` support so sentence highlights can live inside a focused panel instead of dismissing it.
- Added `cursorTargetId` for connection traces so the cursor stays on the current node.
- All effects remain temporary and do not modify the underlying layout.

### Visual decision-making

- Managed presentations no longer depend on the model calling visual tools. The frontend selects the next verified target and applies the visual grammar deterministically.
- During a managed walkthrough, all tools except `endPresentation` are blocked. This removes mid-sentence tool calls, transcript fragments and accidental visual resets.
- Outside managed presentations, the model keeps its visual tools and now receives explicit visual-grammar guidance: panel focus, sentence quotes, node tracing, comparison and clear/transfer emphasis.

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
| New selection while Nupa is presenting; “How about this?” | **Pass** — selected demo node, answered about personalized demonstrations, not the current target step |
| Manual navigation from Customer Acquisition to My Journey | **Pass** — presentation ended, highlights and spotlight cleared |
| Journey selection; “Can you explain what I highlighted?” | **Pass** — answered the University of Ottawa/political science/economics paragraph, not Customer Acquisition |

Evidence: `results/nupa-context-intelligence.json`.

### Visual capabilities

| Capability | Observed |
|---|---|
| Panel focus | Spotlight on project overview; focus panel active; 4 text-range highlight rectangles |
| Text-range highlight | Sentence-level highlights inside the focused panel |
| Workflow node | Spotlight, 1.16× zoom, node highlight, incoming link trace, directional pulse |
| Comparison | Two-node emphasis plus connector line |
| Whole-system view | `traceWorkflow all` with fit-to-flow 0.6× zoom; 18 node/link highlights (8 visible nodes + links), route preserved |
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

Only `presentProject` and `endPresentation` appeared in the server tool timeline; the frontend drove the nine-step progression. Evidence: `results/nupa-visual-intelligence.json`.

## 5. Remaining limitations

- **Not deployed.** This is a local validation release.
- Full 10-minute wall-clock session and provider-initiated disconnect recovery were not re-run in this iteration.
- No session resumption was added.
- Real Safari/Chrome desktop microphone, Bluetooth, screen reader and reduced-motion acceptance remain manual.
- Synchronization is segment-level. No word-level timing is claimed.
- The opening’s transition from overview to contribution is timed relative to the opening segment (6.5s), not derived from word timestamps. It is intentionally a segment-level heuristic.
- The final system overview highlighted eight of the nine nodes plus the connections; one node remained outside the clipped flow viewport in the check.
- Visual effects are application-level; browser-wide zoom is not used.
- No screenshots, desktop capture, form values or credentials are collected.
- No video recording was produced in this environment; the evidence is a transcript/tool timeline plus measured visual-state snapshots.

## 6. Artifacts

- `results/nupa-context-intelligence.json`
- `results/nupa-visual-intelligence.json`
- `src/ai-nour/companion.js`
- `src/ai-nour/companion.css`
- `src/app/presentation.js`
- `ai-nour/src/knowledge/context.js`
- `ai-nour/src/sessions/manager.js`
- `ai-nour/src/tools/registry.js`
- `ai-nour/tests/context.test.mjs`
- `ai-nour/tests/tools.test.mjs`
- `scripts/validate.mjs`

## 7. Deployment state

Local only. Production remains the approved 10-minute release. Deployment requires explicit approval after reviewing this report and the local demonstrations.
