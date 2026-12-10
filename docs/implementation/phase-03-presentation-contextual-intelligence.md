# Phase 3 — presentation and contextual intelligence

**Status:** IN PROGRESS — local deterministic/browser acceptance passed; real-provider/device voice acceptance deferred with Phase 2 owner testing.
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
2. Define one honest full-portfolio tour contract: every section, personalized order/emphasis, no standalone scope shortcuts.
3. Make presentation adaptation replace/reorder only the remaining itinerary while preserving completed steps and exclusions.
4. Improve grounded multi-section professional explanations without fabricating facts or adding a model call to every turn.
5. Extend interruption, manual-browse, skip/revisit, pause/resume, conclusion and text-fallback tests around the existing presentation controller.
6. Document approximate narration synchronization and ensure every UI success claim is based on verified execution; keep real speech limits explicit.

## Candidate implementation and local evidence

### Current owner revision — 2026-12-10

The presentation UI has **one mode: the full portfolio tour**. The old Quick introduction, About & Journey, This project, Personalized and Portfolio highlights entries are removed from the chooser. A single optional emphasis select (Balanced, Hiring, Consulting, Applied AI, Projects, Sales) changes order/emphasis only; it never removes a section.

| Current tour contract | Itinerary | Evidence |
|---|---|---|
| Full portfolio tour | 37 expanded steps: profile/Brain, all six Journey chapters, Selected Work, all five project overview/challenge/contribution/value/workflow segments, and Contact | Bilingual source IDs, full-section assertions, focus ordering, rail/check-in and 37-step continuity tests |

The introduction is the opening step of this tour, not a standalone mode. Focus/interest reorders projects and Journey emphasis while preserving full coverage. Explicit project exclusions remain an explicit visitor opt-out. The dock shows a **four-stage section rail** (Profile → Journey → Projects → Contact) on the same line as the speaking/listening status. No step count, Pause chip or Skip-section control is displayed; pause/resume, next/previous, end and text fallback remain available in the control row. Project-specific explanations remain contextual actions rather than public presentation scopes.

### Check-ins and page attention — 2026-12-10 refinement

The old index-based cadence (a question after every fourth step) is removed. It produced nine interruptions, could land mid-project, and asked visitors to choose portfolio content they had not seen yet. The public tour now has **two opening questions plus six boundary check-ins**.

Before the tour starts, the chooser loads for a moment, plays a quiet three-note ready chime, and asks two context questions. They are asked even when an emphasis was selected; the emphasis only changes their wording. The answers set the tour's order, emphasis and opening context. The ready sound is generated with the Web Audio API after the initiating click, so it does not require an audio asset or a provider call.

The six check-ins sit at section boundaries:

1. After the profile/Brain: whether the background makes sense or one part needs clarifying.
2. After the Journey: whether to go deeper on how Nour thinks and works, or move to the project evidence.
3. After Selected Work: whether the five projects make sense together or the selection needs explaining.
4. After the first project: whether seeing how it was built would help, or whether the business outcome is enough.
5. After the second project's workflow: whether the workflow was clear or should be walked through more slowly.
6. Near the end: whether the detail level is right or the tour should move faster to Contact.

Every question offers short replies in text mode, stays answerable in the visitor's own words in both text and voice, and never repeats. Between check-ins the tour adapts silently from explicit statements, clicks, text selection, questions and manual navigation. The opening states the persistent hint: the visitor can ask Nupa anytime to focus on a role, project or skill. In text mode, a check-in answer is acknowledged by Nupa and the tour advances automatically; a plain question still pauses the tour for a normal answer. In voice, a passive check-in advances after a short wait unless the visitor explores, scrolls, selects text or starts typing — then it waits for an answer or **Continue tour**. The narration prompt asks for direct, concise, clear speech with an occasional light, warm aside when it fits; jokes are never forced or at the visitor's expense.

The presentation layer now separates text attention from structural emphasis:

- Text narration fades a warm highlight in place. It does not move the AI cursor over the passage and adds no dim, contour, caption or floating key-phrase bubble; the rest of the page stays readable.
- Section, panel, button and workflow cues keep the soft four-panel spotlight dim, contour and short **Nupa** caption. The pointer is now a single glowing arrow with no name label, ring or dot; it glides over roughly 850 ms with an ease-in-out path instead of snapping between targets.
- The dock uses one line: speaking/listening status on the left and the four-stage rail on the right. No step count, Pause chip or Skip-section control is shown; the pause icon and End remain in the control row.

The recap now offers **Send Nour a summary** with explicit review. It opens the first-party inquiry form with a bounded summary of covered topics and the visitor's stated interest; nothing is submitted until the visitor reviews and sends it. The tour modal states the action boundary directly: Nupa can navigate and highlight, and will not submit anything without the visitor.

When a text answer is purely conversational and no visual action ran, the API returns a `sourceLink` to the top safe retrieved portfolio route. The answer renders an **Open in portfolio** button under the text. It is suppressed when an action already navigated or highlighted something, when the visitor is already on that route, or when no safe route was retrieved. This is the answer-only fallback in the shared answer → show → guide → present model.

The historical checkpoint `02df05d` previously exposed seven scopes; that compatibility implementation remains internal for old continuity records and contextual project actions, but it is no longer the public presentation contract.

Workflow overviews are placed after the related project overview facts so contribution/value cues do not point at a workflow route where their targets are hidden. Project challenge/value segments include all localized source bullets (within the existing 1,500-character fact bound). Full presentations retain all projects while reordering only the remaining project groups. The recap distinguishes entirely uncovered projects from remaining sections skipped after partial coverage. No professional facts or evidence were added.

The chooser computes an approximate voice-duration range from the full itinerary, a brief opening, check-ins and transition pauses, and refreshes the available-voice status from the read-only `/api/meta` route when opening. The reported availability can still change before voice starts. The existing voice-end resume path retains the current tour object and its cursor, focus, priority, presented set and exclusions when switching to text; this is a local code-path observation, not integrated interruption/device acceptance.

The shared action executor now has a 73-case deterministic matrix across registered section, Journey, project-card, project overview, workflow and workflow-node destinations, plus tests for wrong views, missing rendered targets and visitor cancellation. Existing bilingual visual-intent regression coverage includes 200 inputs generated from 20 seed pairs with punctuation variants; this is regression coverage, **not** the held-out evaluation required by G3.2.

### Candidate test results

- `npm test`: **310/310** root build/validation checks passed.
- `npm --prefix ai-nour test`: **270/270** Worker tests passed (including nested subtests).
- Focused action, presentation, visual-intent and narration-segment tests: **21/21**.
- Local desktop browser smoke (historical 02df05d checkpoint): the static localhost preview rendered with no console errors; all six old scope options and the polite live estimate node were present in the mounted DOM.
- Current owner revision (2026-12-10): the chooser exposes one **Full portfolio tour**, an optional emphasis select, and no standalone scope list. The 37-step tour, focus ordering, two-question text intake, six boundary check-in definitions, text fade without cursor/dim/caption, one-line status/rail, recap copy/download/summary handover, full-section coverage and recap continuity pass locally.
- No Gemini/provider request, browser/device voice session, acoustic acceptance or production action was performed.

## Evidence boundary

Deterministic tests, mocked model responses, local browser execution and route fixtures are reported separately. None prove native Gemini intent, generated speech claims, audible timing or physical-device behavior. No provider call or device acceptance is part of the Phase 3 baseline.

## 2026-12-09 local acceptance addendum

Phase 3’s local deterministic and browser evidence is now complete; only provider/device voice evidence remains deferred with Phase 2.

- `npm run evaluate:phase3-intents` ran **63 held-out cases**: 62 passed, 1 failed. Category results: implicit initiative **21/21 (100%)**, unnecessary movement **15/15 (100%)**, explicit no-move **7/7 (100%)**, presentation starts **6/6**, professional-fit **13/14 (92.86%)**. All provisional G3.2 thresholds passed. This is deterministic local rule evaluation, not LLM/provider quality.
- The one fit miss is `en-internal-automation`: expected `knowledge` + `safiy`, actual `knowledge`. It is recorded rather than hidden; the category rate still exceeds the provisional 90% threshold.
- A real gap was fixed for contribution questions: “What did Nour do on the dispatch project?” now moves to the project instead of staying conversational. The `what did/ has` substantive pattern and contribution targeting were extended.
- The communications presentation summary now says **release preparation**, matching the Phase 4-approved project and résumé boundary.
- Focused action/presentation/intent/continuity/retrieval tests pass. Root validation passes **388/388**; Worker tests pass **302/302**.
- Extended desktop mock coverage verifies the one full tour, optional focus, two-question text intake, six check-in definitions in unit tests, profile-boundary reply chips in the browser, in-place text fade with no cursor/dim/caption, one-line status/rail, answer-only source links, recap copy/download/summary handover, active-tour reload/resume, legacy aliases and all registered destinations. Mobile portfolio checks verify Quick View and case-study routes; mobile workflows pass 30 project/profile cases. Axe remains 0 violations with 112 contrast findings marked `incomplete`.
- The voice intake prompt path is wired to the Live session and is code-reviewed, but real spoken question/answer acceptance remains deferred with P2.

### Gate update

- **G3.1 — PASS (local controlled tests):** shared-executor matrix, wrong-view/missing-target/cancellation cases, 67 browser destinations and explicit no-move cases pass.
- **G3.2 — PASS (local held-out rules):** all provisional thresholds met on 63 new cases; the result remains deterministic/local, not a provider/model evaluation.
- **G3.3 — PARTIAL / VOICE DEFERRED:** one full 37-step tour covers every section; two-question intake, six section-boundary check-ins, focus ordering, exclusions, pause/resume, in-place text fade, element spotlight and text continuity pass locally. The spoken intake and voice-to-text transition remain deferred with P2 owner testing.
- **G3.4 — DEFERRED with P2:** native speech limitations and real-provider progression cannot be established from mocks.

## Phase record

- Start date / baseline: 2026-12-09 / `43914dce19820c71e418b179358de2f61749bd5c`
- Task status: P3.01–P3.03, P3.05 and the local parts of P3.04/P3.06 are complete; provider/device speech acceptance remains deferred. P3.06 duration estimates and text reload/resume are locally verified; provider allowance timing remains part of P2.
- Gate outcomes: G3.1 and G3.2 pass at the documented local/held-out scope. G3.3 is partial with real voice-to-text deferred. G3.4 is deferred with P2. No voice-dependent gate is claimed from mocks alone.
- Latest local commands: `npm run validate` (388/388); `npm --prefix ai-nour test` (302/302); focused Phase 3/presentation/continuity/retrieval tests pass; `npm run evaluate:phase3-intents` (63 cases, thresholds pass); extended desktop and mobile route/browser checks pass.
- Candidate implementation checkpoint: `02df05d`; local P3/P5 acceptance `66d8205`; one-tour revision `967482d163d370b46c2ab4c2d23e0f86a58bc6a1`; check-in/attention refinement `b3e670afc59f3046796bb080af06b37822f931e3`; UI refinement `c4ed612948fef8cf25ec7f860b84cad8200c6ed7`; intake/voice-cue refinement `2328f601c1000748b2ad56f60bc7263bdb8b54d0`; answer-only source-link refinement `6a30075`; unified home/tour panel `a3bc4a5` (local, not pushed).
- Phase 2 dependency: G2.1–G2.3 remain deferred to owner-run local testing; G3.3/G3.4 voice portions remain deferred with them.
- Phase 4: complete with owner-approved facts/case study.
