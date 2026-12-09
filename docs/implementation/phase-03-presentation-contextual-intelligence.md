# Phase 3 — presentation and contextual intelligence

**Status:** IN PROGRESS — implementation checkpoint committed locally; model-realism and voice/device evidence remain dependent on Phase 2 gates.
**Recorded:** 2026-12-09
**Branch:** `feature/nupa-interactive-agent`
**Starting baseline:** `43914dce19820c71e418b179358de2f61749bd5c`
**Canonical status:** [`docs/nour-os-master-implementation.md`](../nour-os-master-implementation.md)

## Scope and dependency

Phase 3 is authorized on the feature branch only. This record covers P3.01–P3.06; it does not authorize Phase 4, merge, production settings, or deployment.

Phase 2 remains **IN PROGRESS**. Its approved 2026-12-09 voice-test window expired without a real-provider request, and the test key's project plus provider-enforced spend boundary/headroom were not independently verified. The relevant Phase 2 report records the read-only billing check and unresolved G2.1–G2.3 evidence. This blocks new paid-model acceptance and physical voice acceptance until the required authorization, hard-stop/headroom verification, and device participation are available. It does not block deterministic source changes, mock evaluations, or local browser testing.

## Baseline

At `43914dce19820c71e418b179358de2f61749bd5c`:

- `npm test`: **310/310** root validation checks passed.
- `npm --prefix ai-nour test`: **267/267** Worker tests passed.
- Working tree was clean; branch matched `origin/feature/nupa-interactive-agent`.
- No Phase 3 changes had been made.

### Existing implementation

- `src/ai-nour/portfolio-actions.js` is the shared action executor. It waits for app readiness, executes registered commands, and verifies canonical route, logical view and the requested rendered semantic target. `src/app/commands.js` exposes one command API to text, Live and presentation code.
- `src/app/presentation.js` provides semantic target visibility and visual effects. `src/app/immersive.js` and `src/ai-nour/companion.js` report navigation ownership/revisions and cancel stale actions after deliberate visitor navigation.
- The backend exposes registered portfolio navigation/visual tools; `src/ai-nour/visual-evidence.js` adds a deterministic bilingual fallback and explicit no-move handling. Gemini tool selection remains the model-assisted path; no separate paid classification request is required.
- `createPortfolioPresentation()` constructs **31** grounded top-level source entries for the complete plan; five project overview entries contain nested workflow overviews. The baseline selector flattened only one workflow, so the baseline itinerary had seven steps rather than comprehensive coverage.
- `src/ai-nour/narration-cues.js` matches spoken phrases to rendered copy; scheduled audio cues use the playback clock. This is approximate phrase/segment coordination, not verified word-level alignment.
- `src/ai-nour/companion.js` owns the shared chooser, presentation state, narration and text/voice interaction. Presentation progress and recap are currently in-memory frontend/session state, not proven durable across reload.

### Confirmed starting gaps

- The chooser advertises **Complete portfolio**, but `shortPortfolioPresentation(..., 'all')` selects seven steps: Nour's intro, three Brain/career sections, two Journey chapters, one project overview and one workflow overview. It omits the other Journey chapters and four projects.
- The Projects presentation currently selects three of five projects by default.
- The `career` fallback truncates its seven source entries to six; a step-by-step project walkthrough truncates registered nodes to seven.
- The quick-introduction source is concise, but its actual content/duration and progression contract have not yet been measured against P3.02.
- `personalizePresentation()` returns the original plan once any project is in the completed prefix; the active presentation therefore cannot reliably replace an upcoming project after the visitor changes priority.
- Ranking and fallback visual intent rely on regex/trait weights. Native model behavior, held-out semantics, multi-section plans and actual Live narration remain unmeasured.
- Existing source verifies many destinations, but exact route/view/target coverage, missing/hidden target cases, stale speech claims, multiple-action cancellation and every manual-navigation race need expanded acceptance.
- Voice allowance/session state is enforced by Phase 2, but presentation duration estimates, proactive exhaustion messaging and voice-to-text continuity need an explicit test matrix. Cross-reload persistence is outside the evidence currently present.

## Planned implementation areas

1. Preserve one shared action executor; complete the destination/view/target and visitor-revision failure matrix.
2. Define honest scope contracts and a scope coverage matrix. Separate a truthful highlight itinerary from comprehensive Complete portfolio coverage.
3. Make presentation adaptation replace/reorder only the remaining itinerary while preserving completed steps and exclusions.
4. Improve grounded multi-section professional explanations without fabricating facts or adding a model call to every turn.
5. Extend interruption, manual-browse, skip/revisit, pause/resume, conclusion and text-fallback tests around the existing presentation controller.
6. Document approximate narration synchronization and ensure every UI success claim is based on verified execution; keep real speech limits explicit.

## Candidate implementation and local evidence

The local implementation checkpoint `02df05d` changes the scope selector and controller as follows:

| Scope | Candidate itinerary | Local evidence |
|---|---|---|
| Quick introduction | 4 steps | Concise English/French source, tested |
| About & Journey | 7 steps: intro plus all 6 Journey chapters | Tested against localized source |
| This project | 5 overview steps; step-by-step adds the workflow summary and every registered flow node | Both normal and complete node coverage tested |
| Personalized | Up to 2 interest-ranked projects with profile context; falls back to the named 7-step highlights itinerary before a clear fit is available | Source-backed project facts; local scope tests |
| Portfolio highlights | 7 steps | Explicitly distinct from Complete |
| Projects | 26 steps: selected-work intro and 5 entries for each of all 5 projects | Bilingual five-project coverage tested |
| Complete portfolio | 36 steps: profile/Brain/Journey and all 5 project overview, challenge, contribution, value and workflow segments | Bilingual source IDs, all six Journey chapters and project ordering tested |

Workflow overviews are placed after the related project overview facts so contribution/value cues do not point at a workflow route where their targets are hidden. Project challenge/value segments now include all localized source bullets (within the existing 1,500-character fact bound). Complete presentations retain all projects while reordering only the remaining project groups. Focused presentations can pivot to newly ranked work without replaying the visited prefix; explicit project exclusions remove upcoming segments, and recap wording distinguishes entirely uncovered projects from remaining sections skipped after partial coverage. No professional facts or evidence were added.

The chooser now distinguishes Personalized, Portfolio highlights and Complete portfolio. It computes an approximate voice-duration range from segment count, a brief opening, check-ins and transition pauses, and refreshes the available-voice status from the read-only `/api/meta` route when opening the chooser. The reported availability can still change before voice starts. The existing voice-end resume path retains the current tour object and its cursor, priority, presented set and exclusions when switching to text; this is a local code-path observation, not integrated interruption/device acceptance.

The shared action executor now has a 73-case deterministic matrix across registered section, Journey, project-card, project overview, workflow and workflow-node destinations, plus tests for wrong views, missing rendered targets and visitor cancellation. Existing bilingual visual-intent regression coverage includes 200 inputs generated from 20 seed pairs with punctuation variants; this is regression coverage, **not** the held-out evaluation required by G3.2.

### Candidate test results

- `npm test`: **310/310** root build/validation checks passed.
- `npm --prefix ai-nour test`: **270/270** Worker tests passed (including nested subtests).
- Focused action, presentation, visual-intent and narration-segment tests: **21/21**.
- Local desktop browser smoke: the static localhost preview rendered with no console errors; all six scope options and the polite live estimate node were present in the mounted DOM. The API override was pinned to an unused loopback port, no non-local request occurred, and consent was left untouched, so the chooser was not opened.
- No Gemini/provider request, browser/device voice session, acoustic acceptance or production action was performed.

## Evidence boundary

Deterministic tests, mocked model responses, local browser execution and route fixtures are reported separately. None prove native Gemini intent, generated speech claims, audible timing or physical-device behavior. No provider call or device acceptance is part of the Phase 3 baseline.

## Phase record

- Start date / baseline: 2026-12-09 / `43914dce19820c71e418b179358de2f61749bd5c`
- Task status: P3.01–P3.03 implementation changes are present; P3.04–P3.05 remain source-backed but acceptance-pending; P3.06 chooser estimates and in-memory continuation path are implemented, with integrated validation pending.
- Gate outcomes: G3.1 and G3.3 remain open pending integrated browser/visitor interruption and resume evidence; the landing-page smoke did not exercise the consented chooser or tour. G3.2 remains open pending the held-out evaluation; G3.4 remains open pending authorized native speech evidence. Passing deterministic tests does not close these gates.
- Latest local commands: `npm test` (310/310); `npm --prefix ai-nour test` (270/270 total including nested tests); focused Phase 3/intent/narration tests (21/21).
- Candidate commit: `02df05d` on the feature branch; not pushed. Phase acceptance remains open.
- Phase 2 dependency: G2.1–G2.3 remain open; no Phase 3 voice-dependent gate will be claimed complete from mocks alone.
- Phase 4: not started.
