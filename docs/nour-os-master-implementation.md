# Nour OS & Nupa — Master implementation tracker
**Version:** 1.1 | **Initialized:** 2026-12-09 | **Last updated:** 2026-12-09 | **Owner:** Nour Chkair
**Canonical file:** `docs/nour-os-master-implementation.md`.
**Branch baseline:** `origin/feature/nupa-interactive-agent` — `32969827ea197a4154bf7f207b4644d626d53fd7` (verified 2026-12-09; P1 findings in `docs/implementation/phase-01-current-state.md`).
**Current program status:** P1 and P4 are COMPLETE; P2, P3, P5, P6, and P7 are IN PROGRESS; P2’s real-provider/device acceptance is deferred to owner-run local testing; P8 local/mock validation is complete but release acceptance is BLOCKED; P9 is not started. P4’s owner-approved facts, case study and illustrative-cover decision are recorded. Existing implementations are distinguished from phase acceptance.
## Operating rules
- This document is the authoritative scope/status record. Phase prompts authorize one phase at a time; they do not silently change this master. Keep stable IDs.
- At phase start, read the latest tracker and branch. Update status to IN PROGRESS, record baseline SHA/date, dependencies and exact scope. Implement, test, fix, record evidence and commit.
- At phase end, update task rows, gate outcomes, evidence, unresolved items, commit(s), and the dashboard. Report the updated tracker and phase outcome. Do not start a subsequent phase until its own prompt is issued.
- Resolve blockers independently; do safe independent work if blocked. Never mark a mandatory gate complete without evidence. Escalate only owner-dependent items with precise action and attempted alternatives.
- Status vocabulary: TBD / Not started; IN PROGRESS; IMPLEMENTED / Validation pending; BLOCKED; COMPLETE (all mandatory gates met); N/A (explicit approved reason). Historical evidence is not new completion.
- Production deployment, restricted integrations, financial increases, irreversible actions and public release of unapproved private content require separate authorization. Maintain existing spending, consent, ownership, privacy, rate-limit and protected-action boundaries.
- Preserve commercial positioning, immersive design, independent browsing, EN/FR, accessibility and existing infrastructure. No invented professional facts or project evidence.
## Phase dashboard
| Phase | Scope | Depends on | Status | Evidence / commit |
|---|---|---|---|---|
| P1 | Current-state verification | None | COMPLETE | `docs/implementation/phase-01-current-state.md`; checkpoint `ac0df8f22c0a4d86a82abf6451c16bd3729dfbfc`; baseline `32969827ea197a4154bf7f207b4644d626d53fd7` |
| P2 | Conversational reliability | P1 | IN PROGRESS — owner testing deferred | Baselines/checkpoints `17ac0c1`, `fa57ef2`, `8e92151`, `456f203`, `43914dc`, `4deb5c6`; local implementation and 240-turn matrix complete; real-provider/device checklist deferred to owner local testing in [`phase-02-owner-test-checklist.md`](implementation/phase-02-owner-test-checklist.md) |
| P3 | Presentation and contextual intelligence | P1; P2 for voice-dependent acceptance | IN PROGRESS | Baseline `43914dce19820c71e418b179358de2f61749bd5c`; local implementation checkpoint `02df05d`; acceptance gates remain open in `docs/implementation/phase-03-presentation-contextual-intelligence.md` |
| P4 | Professional content and evidence | P1; coordinate interfaces with P3 | COMPLETE — owner-approved facts, case study and illustrative covers | [`Phase 4 report`](implementation/phase-04-professional-content-evidence.md); implementation `4deb5c6`; owner approval `89d70f2`; validation 387/387 |
| P5 | Complete visitor experience | P3, P4 (independent design work can start earlier) | IN PROGRESS | Local checkpoint `dea5470`; acceptance record and evidence in [`docs/implementation/phase-05-visitor-experience.md`](implementation/phase-05-visitor-experience.md); G5.3–G5.4 remain open |
| P6 | Contact and operational workflows | P1; coordinate with P5 | IN PROGRESS | Baseline `1cb752f8a0c49047de2308ae1f19f813225e4e5f`; local implementation checkpoint `b437e28` (not pushed); current phase record [`docs/implementation/phase-06-contact-operations.md`](implementation/phase-06-contact-operations.md) |
| P7 | Technical refinement | P1; integrate after affected P2–P6 interfaces stabilize | IN PROGRESS | Implementation checkpoint `ec8c6e7`; evidence checkpoint `b5f9abf` (both local, not pushed); [`docs/implementation/phase-07-technical-refinement.md`](implementation/phase-07-technical-refinement.md) |
| P8 | Comprehensive validation | P2–P7 | BLOCKED — local/mock validation complete; release gates open | [`Phase 8 report`](implementation/phase-08-comprehensive-validation.md) |
| P9 | Release preparation | P8; required owner approvals | TBD / Not started | TBD |

**Completion plan:** See [`docs/implementation/phase-completion-roadmap.md`](implementation/phase-completion-roadmap.md) for the recommended sequence, owner prerequisites, phase exit criteria, and release boundary.

## Reviewed baseline and references
The prior review is a starting point only. P1 rechecked the feature branch and current production configuration; see the Phase 1 evidence report.
- [Reviewed commit](https://github.com/Nourchkair/myportfolio/commit/32969827ea197a4154bf7f207b4644d626d53fd7)
- [Engineering record](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/docs/nupa-interactive-agent.md)
- [Presentation scopes](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/src/ai-nour/portfolio-presentation.js) · [Project fit](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/src/ai-nour/project-fit.js) · [Verified actions](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/src/ai-nour/portfolio-actions.js)
- [Voice watchdog](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/ai-nour/src/live/response-watch.js) · [Companion](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/src/ai-nour/companion.js) · [Production configuration](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/ai-nour/wrangler.production.toml)
- [Contact UI](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/src/ai-nour/receptionist-ui.js) · [Project data](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/src/data/projects.js) · [README](https://github.com/Nourchkair/myportfolio/blob/32969827ea197a4154bf7f207b4644d626d53fd7/README.md)

## P1 — Current-state verification
**Objective:** Establish the exact current branch, evidence baseline and remaining scope.
**Dependencies:** None
**Status:** COMPLETE
**Starting evidence / findings:** Feature branch `32969827ea197a4154bf7f207b4644d626d53fd7`, 8 commits ahead / 0 behind `origin/main` (`fab70007...`), 40 changed paths. Full evidence reconciliation is in [`docs/implementation/phase-01-current-state.md`](implementation/phase-01-current-state.md).
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P1.01 | Fetch and inspect latest feature branch, main, working tree and subsequent commits; preserve unrelated work. | COMPLETE | Fetched `origin`; feature HEAD = supplied reviewed SHA; clean at start; 0 commits since review; feature is 8 ahead / 0 behind `origin/main` (`fab70007...`). |
| P1.02 | Compare current implementation with the findings in this master; map existing, missing and superseded functionality. | COMPLETE | Nine-phase evidence reconciliation in `docs/implementation/phase-01-current-state.md`; existing code is not conflated with phase acceptance. |
| P1.03 | Run existing portfolio, Worker, legal, build and relevant browser checks; record exact commands and results. | COMPLETE | Root 310/310; Worker 263/263; CRM 32/32; lifecycle 54/54; sequential legal 72/72 after a parallel `dist/` rebuild race; build/retrieval, consent 12/12, browser mocks and scoped axe scan recorded. `test:api` blocked by absent local `.dev.vars`; no secrets copied. |
| P1.04 | Trace voice, navigation, presentation, contact and content architecture; identify dependencies and risk. | COMPLETE | See phase report and `docs/nupa-interactive-agent.md`; current scope discrepancy, recap boundary, evidence gaps, stale docs and external acceptance dependencies recorded. |
| P1.05 | Verify current feature flags, authorized test environments and known external release gates without changing production. | COMPLETE | 2026-12-09 public/admin GET checks; effective Live/gateway off; Contact/booking and retention/email states distinguished. No app-level data write or synthetic test; health GET performed Google status reads and may have exchanged an access token. |
| P1.06 | Create baseline checkpoint; update all nine phase statuses only where current evidence supports it. | COMPLETE | Checkpoint `ac0df8f22c0a4d86a82abf6451c16bd3729dfbfc` contains the Phase 1 report, tracker, and consent artifact; P2–P9 remain not started, with task-level implementation/validation evidence only. |

### Completion gates
- [x] G1.1: Record exact branch and commit, scope delta, baseline test outcomes and unresolved issues.
- [x] G1.2: Distinguish historical documentation, inspected source, mocked results and live evidence.
- [x] G1.3: Resolve baseline failures where feasible; identify affected dependent work and safe independent tasks. Local suites passed; credential-file and provider/device limitations are documented without unsafe workarounds.

**Required evidence:** Commit baseline; test logs; scope reconciliation; environment/flag matrix.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `32969827ea197a4154bf7f207b4644d626d53fd7`
- Completed date / candidate SHA / commits: 2026-12-09 / `ac0df8f22c0a4d86a82abf6451c16bd3729dfbfc` / `ac0df8f22c0a4d86a82abf6451c16bd3729dfbfc` (`Complete Phase 1 current-state verification`; docs/evidence only).
- Test commands, outcomes and artifact links: [`docs/implementation/phase-01-current-state.md`](implementation/phase-01-current-state.md); consent summary `ai-nour/results/phase1-current-state/consent-tests.json`; browser artifacts are ignored under `dist/audit/phase1-current-state/`.
- Gate results and limitations: G1.1–G1.3 complete. `npm --prefix ai-nour run test:api` is blocked by missing local `.dev.vars`; physical-device and real-provider evidence is unavailable and separately gated.
- Open issues / owner actions (IDs from registers): I-001–I-009; see cross-phase issue register.
- Decision: COMPLETE (P1 only).
- Next phase readiness: P2–P9 not started. Future prompt required; real-provider/device acceptance needs separate authorization.

## P2 — Conversational reliability
**Objective:** Make every normal spoken turn complete naturally; preserve safe recovery, playback and turn ownership.
**Dependencies:** P1
**Status:** IN PROGRESS — real-provider/device acceptance deferred to owner-run local testing
**Start date / baseline SHA:** 2026-12-09 / `17ac0c1c80f92eec309710b81273abda00b85f9d`
**Starting evidence / findings:** Phase 1 is complete. Endpoint evidence, watchdogs, turn fencing/receipts and limited `NEED_MORE_INPUT` recovery have local unit/mock coverage. Effective public Live/gateway remains off. The owner authorized a maximum aggregate real-provider spend of US$2.00, including outstanding reservations and uncertain usage, for 2026-12-09 11:35 a.m.–2:35 p.m. America/Toronto. This authorization does not remove the requirement for a non-production credential and independently verified provider-side hard stop/headroom before any call.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P2.01 | Reproduce the question-then-silence symptom; correlate browser capture, endpoint, gateway, provider, tools and playback. | BLOCKED | Original production symptom remains unreproduced. The historical `1011` close is a Gemini quota event, not evidence of the missed-response cause. Effective production Live/gateway is off; real-provider access is still blocked on the non-production key and verifiable spend boundary. |
| P2.02 | Compare automatic endpointing and legacy behavior; investigate PCM after end signals, generationComplete vs turnComplete and missing boundaries. | SOURCE / MOCK VALIDATED; provider comparison pending | Wire tests cover automatic vs legacy ordering, PCM resuming after `audioStreamEnd`, legacy local endpoint evidence, and `generationComplete` without `turnComplete`. Official docs describe `audioStreamEnd` as a cache flush, not turn completion. No controlled real-provider comparison; production endpoint settings unchanged. |
| P2.03 | Verify deadlines, ordered turn ownership, fences, tool completion, persistence, cancellation and reconnection; resolve confirmed stalls. | LOCAL REGRESSION VALIDATED; provider/device matrix pending | Worker tests, targeted voice tests and isolated mock API pass; new deterministic matrix covers 120 automatic and 120 legacy simulated turns, timeout classification and one bounded recovery. Duplicate unowned completion/usage is guarded. Provider/device timing and the real-provider 120-turn suite remain open. |
| P2.04 | Implement bounded recovery only where original input and non-duplication are established; otherwise show an accurate failure/text path. | MOCK VALIDATED | Legacy `audioStreamEnd` now supplies local endpoint evidence to the existing bounded recovery path. Tests require finalized input and explicit `NEED_MORE_INPUT`; ambiguous timeout/disconnect still does not replay. This does not establish the historical incident's cause. |
| P2.05 | Measure speech-end to audible onset, interruption to silence, completion and failures; test EN/FR, quiet speech, pauses, noise and multi-turn sessions. | DEFERRED — owner-run local test | Browser diagnostics retain `speechEndedMs` and `firstAudibleMs`; the owner will run the localized checklist later. No provider audio or physical microphone/audible-latency measurement exists yet. |
| P2.06 | Validate candidate configuration in authorized isolated real-provider/device tests; document production flag recommendation without enabling it. | DEFERRED — owner-run local test | No provider request was made. The owner will test locally after deployment with a fresh verified key/project/spend boundary; production Live/gateway remains unchanged. |

### Completion gates
- [ ] G2.1: No missed/nudged normal turns, duplicate recovery or stale audio in controlled suite. Local fault/browser mocks pass; provider/device controlled acceptance is outstanding.
- [ ] G2.2: Target p50 ≤1.5 s and p95 ≤2.5 s for healthy simple turns, subject to measured feasibility; report failures and sample size.
- [ ] G2.3: Run 120 controlled real-provider normal turns plus separate fault/interruption and extended unscripted cases; physical-device gaps remain explicit release gates.
- [x] G2.4: Existing cost, session, privacy and security safeguards pass in local/unit and isolated mock checks (Worker 267/267, API 23/23, proxy 6/6, CRM 32/32, lifecycle 54/54, consent 12/12). This is not provider or production acceptance.

**Required evidence:** Correlated traces; endpoint comparison; latency/failure table; regression and real-provider logs.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `17ac0c1c80f92eec309710b81273abda00b85f9d`
- Completed date / candidate SHA / commits: Not complete; committed checkpoints `fa57ef2`, `8e92151`, `456f203`, `43914dc`, and `4deb5c6` (local 240-turn matrix and timing diagnostics). Phase 2 remains open.
- Test commands, outcomes and artifact links: See `docs/implementation/phase-02-conversational-reliability.md`; current-window artifacts are under ignored `dist/audit/phase2-window-20261209/`.
- Gate results and limitations: G2.1 partial local/mock evidence only; G2.2 and G2.3 open; G2.4 passed at local/mock scope. No real-provider calls, audible latency, 120-turn result, or physical-device audio evidence. Authorized cap includes all outstanding reservations and uncertain usage; Worker estimates alone do not enforce it.
- Open issues / owner actions (IDs from registers): I-001 remains owner-run; use [`phase-02-owner-test-checklist.md`](implementation/phase-02-owner-test-checklist.md) locally with a verified key/project/spend boundary. I-009 resolved for mock API testing.
- Decision: Continue IN PROGRESS; real-provider/device acceptance is deferred to owner-run local testing and the incident cause remains unconfirmed. No merge or deployment.
- Next phase readiness: P3 remains not started; no Phase 3 work is authorized by this checkpoint.

## P3 — Presentation and contextual intelligence
**Objective:** Deliver accurate, adaptive guidance across text, voice and presentation modes.
**Dependencies:** P1; P2 for voice-dependent acceptance
**Status:** IN PROGRESS
**Start date / baseline SHA:** 2026-12-09 / `43914dce19820c71e418b179358de2f61749bd5c`
**Starting evidence / findings:** Existing source builds a 31-segment bilingual plan and has a shared route/view/semantic-target executor, model-native visual tools, deterministic intent fallback, project-fit ranking, audio-clock narration cues, and in-session presentation state. At the baseline, the advertised Complete portfolio chooser path selects only seven segments (five profile/career stops and one project overview plus one workflow overview); the Projects path selects only three of five projects. `personalizePresentation` refuses to pivot once a project is in completed presentation steps. Root `npm test` passed 310/310 and `npm --prefix ai-nour test` passed 267/267 on this exact baseline. P2 remains IN PROGRESS: real-provider, acoustic and physical-device gates are unresolved; those gates remain prerequisites for voice-dependent acceptance, not for safe local implementation.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P3.01 | Verify all route/view/target outcomes and cancellation; prevent false success claims and stale actions. Retain shared verified executor. | IMPLEMENTED / Validation pending | Candidate adds a 73-case shared-executor matrix for registered routes/views/targets, plus wrong-view, missing-target and visitor-cancellation failures. Mock fixtures do not establish every rendered-device transition or provider outcome. |
| P3.02 | Correct Quick introduction, About & Journey, This project, Personalized and Complete portfolio scopes; distinguish highlights from comprehensive coverage. | IMPLEMENTED / Validation pending | Explicit bilingual scope matrix now distinguishes 4-step Quick introduction, 7-step About & Journey, project overview (5 steps; walkthrough includes all registered nodes), Personalized, 7-step Portfolio highlights, 26-step Projects and 36-step Complete portfolio (all five projects and six Journey chapters). Full coverage is deterministic-test verified; actual spoken duration remains estimated. |
| P3.03 | Extend semantic + deterministic intent and dynamic project-fit ranking; support pivots after a project is covered, exclusions and multi-section explanations. | IMPLEMENTED / Validation pending | Candidate preserves completed stops, reorders upcoming full project groups, handles explicit project exclusions and identifies excluded work in recap; ranking and 200-input bilingual intent regressions pass. The existing matrix is not a held-out evaluation and does not close G3.2. |
| P3.04 | Improve evidence-based hiring/business/technical fit; acknowledge unsupported qualifications; preserve business-oriented positioning. | IMPLEMENTED / Validation pending | Grounded contribution/business prompts and source content exist; no new owner fact audit or held-out fit evaluation was performed. |
| P3.05 | Unify presentation entry/controller, narration cues and controls; synchronize visuals, interruptions, manual navigation and resume. | IMPLEMENTED / Validation pending | Shared presentation plans/renderer and browser mock controls exist; real speech/audio synchronization is not established. |
| P3.06 | Show remaining voice allowance and duration estimates; preserve cursor, interests, coverage and context when continuing in text. | IMPLEMENTED / Validation pending | Chooser now gives a pace-based duration range and refreshes the reported voice allowance from read-only metadata; the voice-end resume path retains in-memory tour state for text continuation. Integrated interruption/resume, provider allowance timing and durable cross-reload progress remain unverified. |

### Completion gates
- [ ] G3.1: All explicit valid destinations verified in controlled tests; zero false success, stale overrides or movement on explicit opt-outs.
- [ ] G3.2: Use held-out bilingual intent cases: ≥90% appropriate implicit initiative and ≥95% no unnecessary movement as provisional gates; 100% explicit no-move.
- [ ] G3.3: Each scope delivers its advertised coverage; adaptive pivots, skip/resume and voice-to-text continuity verified.
- [ ] G3.4: Native speech limitations and actual real-provider progression documented; no unsupported claims.

**Required evidence:** Scope coverage matrix; held-out intent results; route/visibility tests; real conversation and transition evidence.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `43914dce19820c71e418b179358de2f61749bd5c`
- Local implementation checkpoint: `02df05d` on `feature/nupa-interactive-agent`; not pushed. Phase 3 remains in progress pending acceptance gates.
- Test commands and outcomes: `npm test` — 310/310 root validation checks; `npm --prefix ai-nour test` — 267 top-level tests / 270 total including nested tests; focused action, presentation, visual-intent and narration-segment tests — 21/21. Evidence details: `docs/implementation/phase-03-presentation-contextual-intelligence.md`.
- Gate results and limitations: G3.1–G3.4 remain open. Local route fixtures, scope tests and bilingual intent regressions pass; integrated browser/visitor interruption and resume, held-out intent evaluation, authorized native speech and actual device evidence remain outstanding. Phase 2 G2.1–G2.3 remain open.
- Open issues / owner actions: I-005 remains IN PROGRESS pending end-to-end scope/skip/resume acceptance; Nour to provide current Phase 2 provider authorization and device participation before any real voice acceptance, and approve a held-out bilingual evaluation set for G3.2.
- Decision: IN PROGRESS; implementation candidate recorded, acceptance gates open.
- Next phase readiness: P4 is complete; P3’s voice-dependent acceptance remains deferred with P2, while non-voice P3 acceptance work can proceed.

## P4 — Professional content and evidence
**Objective:** Make the portfolio credible, accurate and grounded in demonstrable individual contributions.
**Dependencies:** P1; coordinate interfaces with P3
**Status:** COMPLETE — owner-approved facts, contribution boundaries, case study and illustrative covers; source/local validation passed
**Start date / baseline SHA:** 2026-12-09 / `941cf17568820e919a74e1af3b3d598dda821468`
**Starting evidence / findings:** Five projects have overview, contribution and workflow source fields but no unified evidence labels or owner-approved artifact inventory. The existing Nupa route was a narrow visitor page, not a reviewed case study. Phase 4 adds source-bound evidence notes, a public-safe case study, centralized career facts and validation; it does not invent missing evidence.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P4.01 | Evaluate a Nour OS/Nupa case study as a sixth project or separate section; preserve deliberate five-project structure unless justified. | COMPLETE — decision recorded | Keep five projects and the separate `/case-study/nour-os-nupa` section. Nupa is a system/site case study, not a client project; adding it as a sixth project would blur the selected-work taxonomy. |
| P4.02 | Write public-safe case study of purpose, architecture, context, presentation, contact, spending and authorization safeguards; expose only approved facts. | COMPLETE — owner approved | `src/data/case-study.js` has six bilingual sections covering independent browsing, architecture/boundaries, navigation/presentation, Contact/first-party confirmation, spending/authorization and evidence limits. The owner approved the copy, including the “developed and deployed” restricted-beta statement; current availability and measured outcomes are not claimed. |
| P4.03 | Audit all five projects: business problem, solution, value, personal contribution, maturity, demonstrated functionality, outcomes and limitations. | COMPLETE — owner confirmed | `src/data/project-evidence.js` records source status, contribution scope, measured-outcome status and the approved illustrative-artifact decision. Public overviews label “Intended business value” and render a source/evidence note. The owner confirmed the five contribution/scope statements. |
| P4.04 | Integrate actual sanitized screenshots, demos, outputs or links where authorized; retain aesthetic covers and interactive workflows. | COMPLETE — owner approved illustrative covers | No new sanitized capture or demo file was supplied. The owner approved keeping the existing illustrative covers and conceptual workflows. No archived or invented artifact was substituted. |
| P4.05 | Centralize stable professional facts, project/evidence IDs and EN/FR content; derive grounding, presentation summaries and project-fit metadata where practical. | COMPLETE | `src/data/professional-facts.js` centralizes four displayed career metrics; profile/Journey consume them. `project-evidence.js` supplies evidence labels; `case-study.js` supplies the case study. Knowledge build emits 119 chunks, including five evidence and six case-study chunks. |
| P4.06 | Add validation for conflicts, translations, broken links, stale corpus, unsupported claims and target references; verify résumé consistency; flag facts needing owner confirmation. | COMPLETE — owner-confirmed discrepancies resolved | Root validation is **387/387**, including evidence records, bilingual notes, source-file existence, intended-value labeling, no project outcome metrics, case-study topic/source coverage, owner-confirmed deployment wording, no measured-outcome claims, corpus chunk presence and hash agreement. Retrieval tests cover evidence/case-study chunks. |

### Completion gates
- [x] G4.1: All public evidence is authentic, authorized and accurately labeled; no fabricated metrics, screenshots, testimonials or deployment claims. **PASS** — owner confirmed metrics/contribution statements, approved the case study and approved illustrative covers; the deployment statement is explicitly limited to a restricted private beta.
- [x] G4.2: Each project distinguishes Nour’s work from team/system scope and intended from measured value. **PASS** — owner-confirmed contribution/scope blocks and “Intended business value” labels.
- [x] G4.3: Nupa retrieves and displays relevant approved evidence and explains its own public architecture. **PASS — local retrieval** — evidence and case-study chunks rank first in deterministic probes; owner-approved facts.
- [x] G4.4: EN/FR sources and derived content agree; unresolved fact/evidence requests are tracked, not guessed. **PASS** — bilingual parity/source checks pass; owner confirmed the résumé/deployment wording, metrics and release boundary.

**Required evidence:** [`docs/implementation/phase-04-professional-content-evidence.md`](implementation/phase-04-professional-content-evidence.md); evidence inventory; content source map; public-safe case study; fact/translation validation; owner evidence requests.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `941cf17568820e919a74e1af3b3d598dda821468`
- Completed date / candidate SHA / commits: 2026-12-09 / implementation `4deb5c6706883f8ebabc5498569f20a78c55eb82`; owner approval/evidence `89d70f2e97e2158d51f7484aa7d564eb4a1b0d73`.
- Test commands, outcomes and artifact links: `npm run validate` **387/387**; knowledge build **119 chunks**; retrieval **55 queries, top-3 1.0000, MRR 0.9152, 0 misses**; evidence/case-study retrieval probes pass; browser smoke, extended desktop/mobile workflows and axe scan pass at the documented scope. See the Phase 4 report.
- Gate results and limitations: G4.1–G4.4 pass. G4.3 is local deterministic retrieval evidence; live model quality is not evaluated. No artifact or measured outcome was invented; no provider, external write, push, merge or deployment occurred in this phase.
- Open issues / owner actions (IDs from registers): I-003 resolved by owner confirmation of the metrics/contribution boundaries and approval of illustrative covers; no further P4 owner action required.
- Decision: **COMPLETE**.
- Next phase readiness: P5 final content acceptance can use the owner-approved facts; P5 acceptance and earlier P2/P3 gates remain open. No automatic Phase 5 sign-off.

## P5 — Complete visitor experience
**Objective:** Make independent browsing, conversation and presentations feel cohesive, fast and useful.
**Dependencies:** P3, P4 (independent design work can start earlier)
**Status:** IN PROGRESS
**Start date / baseline SHA:** 2026-12-09 / `e02e07ccbdba4a9e326eabfcda7f5ed3ac554436`
**Starting evidence / findings:** Optional Nupa entry, immersive navigation, and active tour recap exist. `appendPortfolioRecap()` pushes to in-memory `state.messages`; reload persistence is not demonstrated. P2/P3 open acceptance gates do not block this safe local visitor-experience work. P4 is complete with owner-approved facts and case study; P5 final content can use those approved labels.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P5.01 | Audit first-time arrival, discoverability, onboarding and professional value within 20–30 seconds; preserve immersive identity and optional AI. | IMPLEMENTED / Validation pending | First visit now offers independent browsing, Professional Quick View and optional Nupa. Aside/browser QA exposed the choices after the intro animation; source positioning and proof are visible without AI or consent. No participant study or formal timed-value study was run. |
| P5.02 | Implement accessible Professional Quick View with verified positioning, achievements, capabilities, projects, résumé and contact. | IMPLEMENTED / Validation pending | Added `/professional-overview` with bilingual source-derived positioning, milestones, roles, capabilities, selected projects, contextual links, résumé and contact. Cache-busted local desktop and 390×844 browser checks verified heading focus, dialog semantics, Escape/return focus, and no horizontal overflow; no physical-device or screen-reader conformance claim. |
| P5.03 | Refine transitions among browsing, text, voice, presentation, contextual questions, workflows and contact without losing relevant context. | IMPLEMENTED / Validation pending | Added first-visit choices and Quick View navigation; the case-study/Quick View routes return to the immersive portfolio. Existing text/voice/presentation transitions are preserved. Browser acceptance did not use a private-beta key, real provider, voice, or Contact mutation. |
| P5.04 | Expand personalized recap using actual interests, confirmed coverage, contributions, evidence and links; include copy/local download and résumé access. | IMPLEMENTED / Validation pending | Recap distinguishes explicitly stated interests and presented coverage from recommendations, includes first-party links and résumé, and exposes visitor-triggered copy/download controls. Unit fixtures verify covered/recommended boundaries; end-to-end recap UI and clipboard/download acceptance remain open. |
| P5.05 | Validate recap and progress continuity after reload, session recovery, interruption and voice exhaustion within retention boundaries. | IMPLEMENTED / Validation pending | Added bounded `sessionStorage` continuity with a four-hour TTL, allowlisted tags/routes, text-only resume, and no transcript/profile persistence. Unit tests cover expiry, malformed records, unsafe links, storage failures, and clearing. A live interrupted tour/reload browser journey was not run. |
| P5.06 | Improve direct links and sharing for overview, experience, projects, workflows and case study; preserve legacy deep links. | IMPLEMENTED / Validation pending | Added canonical `/professional-overview` and `/case-study/nour-os-nupa`; browser-opened the Quick View and Nupa case-study routes. EN→FR reload preserved and reopened the Quick View route. Route validation preserves `/professional` as its existing Journey alias and checks existing project/workflow links. Full desktop/mobile deep-link matrix remains open. |

### Completion gates
- [x] G5.1: Visitor can access core professional value quickly without AI, consent or a mandatory tour. First-visit source positioning/proof and the independent/Quick View choices were browser-observed; no timed participant study is implied.
- [x] G5.2: Quick View is responsive, accessible and consistent with canonical facts at local browser scope. EN/FR content and route-preserving locale reload, dialog semantics, initial heading focus, Escape/return focus, source facts, and 390×844 overflow were checked; physical-device and assistive-technology acceptance remain outside this gate evidence.
- [ ] G5.3: Recaps reflect confirmed content, not invented interests or outcomes; copy/download remains user-controlled. Pure-function and continuity tests pass, but the in-product completed-tour recap, copy, and local-download journey was not exercised.
- [ ] G5.4: Transitions and shared links work across desktop/mobile; no accidental external writes or new profiling. Desktop case-study and Quick View, mobile Quick View, and route fixtures passed; the full cross-device deep-link/transition matrix and active-session continuity journey remain incomplete. No external mutation was initiated.

**Required evidence:** Visitor journey tests; before/after captures; Quick View and recap acceptance; deep-link matrix.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `e02e07ccbdba4a9e326eabfcda7f5ed3ac554436`
- Completed date / candidate SHA / commits: Not complete. Local implementation checkpoint `dea547012dc5d76df84493d0ae3102dbf0815fff` (`feat: implement Phase 5 visitor experience`) is committed on `feature/nupa-interactive-agent`; G5.3–G5.4 remain open.
- Test commands, outcomes and artifact links: `npm test` — 325/325 root checks; `npm --prefix ai-nour test` — 274/274 Worker tests; `node --check` on changed JavaScript modules and `git diff --check` pass. Detailed matrix and captures: [`docs/implementation/phase-05-visitor-experience.md`](implementation/phase-05-visitor-experience.md); local ignored captures are under `dist/audit/phase5/`.
- Gate results and limitations: G5.1–G5.2 passed at local browser scope; G5.3–G5.4 remain open. Aside verified first visit, desktop/mobile Quick View heading focus and close, French rendering with the Quick View route preserved/reopened, 390×844 no-overflow, and desktop case-study heading focus/deep link. No visitor study, physical device, screen-reader audit, real-provider/voice interaction, active-tour reload, or recap copy/download browser action was performed.
- Open issues / owner actions (IDs from registers): I-006 remains IN PROGRESS until recap actions/continuity and the full cross-device deep-link matrix receive end-to-end acceptance. P2 provider/device testing is deferred; P3 voice-dependent gates remain deferred with it; P4 is complete.
- Decision: IN PROGRESS; P5 implementation is recorded, not all gates are met.
- Next phase readiness: P6 has a separate in-progress implementation checkpoint; P5 acceptance remains open and does not authorize merge or deployment.

## P6 — Contact and operational workflows
**Objective:** Complete the trustworthy inquiry and appointment experience, independently of AI availability.
**Dependencies:** P1; coordinate with P5
**Status:** IN PROGRESS
**Start date / baseline SHA:** 2026-12-09 / `1cb752f8a0c49047de2308ae1f19f813225e4e5f`
**Starting evidence / findings:** Phase 1's authenticated 2026-12-09 snapshot reports inquiry/availability/booking/changes and Google writes enabled; visitor transaction email/reminders/recovery/per-event owner notifications disabled; aggregate owner summaries and database-only retention enabled. Its OAuth/Calendar health was operational at that point, but the probe could refresh OAuth; Phase 6 did not repeat it. OAuth remains External/Testing and may require owner reauthorization after seven days; v2.1 counsel review remains open. Checked-in `wrangler.production.toml` independently enables global Resend/CRM/Calendar-write capabilities while invitations, synthetic writes, and OAuth handoff remain off; the production activation list does not include appointment recovery, reminders, or per-event owner notifications. These deployment vars do not override distinct live D1 flags. Local `wrangler.toml` keeps CRM writes and email sending disabled. No production mutation is authorized.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P6.01 | Verify current booking, email, reminders, recovery, invitations and OAuth capability state; reconcile all UI copy with actual flags. | IMPLEMENTED / isolated validation passed | Phase record contains the source/runtime matrix. Recovery entry points and assistant tools now use effective eligibility; Meet is conditional; no send/invitation promise was added. |
| P6.02 | Improve verified booking confirmations: date/time/timezone, duration, status, reference, Meet link and applicable change/cancel options; consider local ICS. | IMPLEMENTED / isolated validation passed | Confirmed outcomes show available booking details and a user-triggered local ICS export; no event invitation or external calendar action is created by the download. |
| P6.03 | Complete authorized email/recovery/reminder readiness: consent, deduplication, webhooks, delivery failure, retention and tests; keep restricted live flags off. | IMPLEMENTED / isolated lifecycle validation passed | Resend configuration is part of recovery eligibility; existing consent, dedupe, webhook and ambiguous-delivery tests pass. Production email, reminders, recovery, and per-event owner notifications remain disabled. |
| P6.04 | Investigate OAuth Testing/refresh lifecycle, scopes, calendar and Sheets readiness; implement safe failure detection and reauthorization guidance. | IMPLEMENTED / owner action remains | Admin receptionist health now reads a cached-only snapshot; it does not force OAuth refresh or query Calendar/Sheets/Drive. External/Testing durability and v2.1 counsel approval remain owner-dependent. |
| P6.05 | Ensure independent Contact, LinkedIn and résumé access despite AI outages or exhausted budgets; preserve first-party confirmation for mutations. | IMPLEMENTED / local service validation passed | Contact uses its standalone controller/API; Worker Contact authorization/route tests and root validation pass. No production outage or physical-device journey was performed. |
| P6.06 | Improve actionable operator failure awareness for AI, bookings, OAuth, CRM, email, retention and reservations without visitor PII. | IMPLEMENTED / isolated validation passed | Admin overview adds aggregate queue, uncertain operation, recovery and reservation signals with fixed next steps; tests assert visitor PII/message content is absent. AI budget and retention detail remain in the existing admin status/privacy endpoints. |

### Completion gates
- [x] G6.1: Interface does not promise unavailable email, invitation or recovery features; pending is not confirmed. (Source/isolated validation only; no production flags re-read.)
- [x] G6.2: All mutation paths require verified authority and explicit first-party confirmation. (Existing authorization/idempotency suites passed.)
- [x] G6.3: Mock/isolated tests cover failure and duplicate operations; live authorization and legal dependencies are explicitly recorded.
- [x] G6.4: Independent contact fallback works; alerts do not leak personal data. (Local route and PII-boundary validation; no deployed outage or device exercise.)

**Required evidence:** [`docs/implementation/phase-06-contact-operations.md`](implementation/phase-06-contact-operations.md); isolated Worker/root validation; OAuth and owner-action assessment. No live provider, deployment, or production authorization is inferred.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `1cb752f8a0c49047de2308ae1f19f813225e4e5f`
- Completed date / phase-completion candidate: TBD; P6 remains IN PROGRESS. Local implementation checkpoint `b437e28` (not pushed).
- Test commands and outcomes: Worker `npm run build` passed; Worker `npm test` passed (278 tests); root `npm run validate` passed (325 checks); changed JavaScript syntax checks passed. Details and boundaries are in the Phase 6 record.
- Gate results and limitations: G6.1–G6.4 pass at source/mock/local-service scope only. No production provider, email, OAuth, Calendar/CRM/Sheets, database mutation, browser journey, or physical-device acceptance was performed.
- Open issues / owner actions: I-002; OAuth External/Testing durability, v2.1 counsel review, and separate activation approval remain open.
- Decision: Implementation checkpoint only; phase completion and release are not approved.
- Next phase readiness: P7 not started or authorized. P5 G5.3–G5.4 and earlier P2/P3 acceptance remain open; no merge or deployment.

## P7 — Technical refinement
**Objective:** Improve maintainability, accessibility, security, discoverability and engineering discipline without a rewrite.
**Dependencies:** P1; integrate after affected P2–P6 interfaces stabilize
**Status:** IN PROGRESS
**Start date / baseline SHA:** 2026-12-09 / `22a121dbb2f0cfda3742c12ea0c00258ddaaff80`
**Starting evidence / findings:** `companion.js` remains a large single module. README still states “no runtime AI and no external integration”; `docs/architecture.md` describes a future AI backend. No `.github/workflows/` files were found. Current Pages/API response checks found no CSP or HSTS.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P7.01 | Targeted modularization of oversized companion.js; clarify responsibilities for voice, context, presentation, recap, state and diagnostics. | IMPLEMENTED / unit validated | Added state factories, PCM codec and Live usage modules with tests; existing context/presentation/continuity seams are documented. `companion.js` is still 5,557 lines, down from 5,731; this is not a rewrite. |
| P7.02 | Introduce or update CI for builds, validation, Worker/integration, knowledge, legal and browser smoke tests without paid calls or production secrets. | IMPLEMENTED / hosted validation pending | `.github/workflows/ci.yml` runs root/legal/Worker/retrieval and bounded mocked browser/axe checks with read-only contents permission, no secrets and no deploy. Local commands pass; no hosted Actions result is available. |
| P7.03 | Audit live/preview security headers, CSP, frame/referrer/MIME protections and session exposure; implement compatible hardening. | IMPLEMENTED / source-local validated | Pages `_headers`, Worker response protections and header/CSP browser assertions cover local API/HTML/UI plus mocked audio/WebSocket paths. No live/preview edge probe was performed; browser storage remains same-origin bearer/session material. |
| P7.04 | Review public operational artifacts and archive organization; sanitize or relocate safely; no irreversible Git-history rewrite. | IMPLEMENTED / privacy review pending | Existing inventory recorded 541 tracked `results/`, 140 `archive/`, 39 `tools/` and 7 review artifacts. Deployment is explicit-allowlist-only; new root `results/` is ignored. Historical content was preserved, not comprehensively privacy-reviewed or rewritten. |
| P7.05 | Improve crawlable content, canonical URLs, social previews, metadata, sitemap and structured data while preserving existing routes. | IMPLEMENTED / local validation passed | Homepage/legal canonical and social metadata, Person/WebSite JSON-LD, slash-canonical sitemap and validators pass; hash-router pages are not falsely represented as standalone crawlable URLs. |
| P7.06 | Audit keyboard/focus, screen readers, contrast, touch, reduced motion, orientation and zoom; update README and consolidate current architecture/runbooks. | IMPLEMENTED / partial validation | Updated README, architecture and historical validation note. Responsive mocks cover five profiles/30 pages with 44px minimum navigation targets; six-state axe scan has 0 violations. 112 color-contrast checks remain `incomplete`; screen-reader, physical-device and 200% zoom checks were not run. |

### Completion gates
- [ ] G7.1: Relevant CI runs green without production secrets or auto-deployment. Workflow and test commands are present; hosted result is pending.
- [ ] G7.2: Security hardening verified against audio/WebSocket/UI paths; no new exposure. Source/local/mock checks pass; live/preview header propagation remains unverified.
- [x] G7.3: Accessibility issues remediated or explicitly tracked; SEO links and metadata tested. Scoped axe has zero violations; contrast-incomplete and manual/device limitations are tracked in the phase report and I-007.
- [x] G7.4: Current documentation accurately distinguishes deployed, disabled, experimental and historical behavior. Historical validation and operational records remain dated records, not claims about this candidate.

**Required evidence:** [`docs/implementation/phase-07-technical-refinement.md`](implementation/phase-07-technical-refinement.md); module map; CI workflow (hosted run pending); local security-header/CSP tests; responsive/axe output; SEO checks; repository and documentation boundaries.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `22a121dbb2f0cfda3742c12ea0c00258ddaaff80`
- Completed date / candidate SHA / commits: Not complete; implementation checkpoint `ec8c6e7` and evidence/tracker checkpoint `b5f9abf` (both local, not pushed).
- Test commands, outcomes and artifact links: See [`docs/implementation/phase-07-technical-refinement.md`](implementation/phase-07-technical-refinement.md); local ignored output under `dist/audit/mobile-portfolio/`, `dist/audit/nupa-desktop/` and `dist/audit/accessibility/`.
- Gate results and limitations: G7.1 pending hosted Actions; G7.2 partial at source/local/mock scope; G7.3 and G7.4 pass at documented scoped evidence. Live/preview headers, historical artifact privacy review, color-contrast/manual/device checks remain open. Extended Nupa desktop mock tour-to-project route wait timed out; do not treat the bounded smoke as full journey acceptance.
- Open issues / owner actions (IDs from registers): I-001–I-007 remain open as applicable; I-008 resolved by the current documentation update. P2/P3/P5/P6 acceptance remains open.
- Decision: Keep P7 IN PROGRESS / validation pending. No Phase 8, merge, push or deployment.
- Next phase readiness: P8 not started. Obtain any separate phase authorization and resolve/explicitly preserve the current acceptance boundaries first.

## P8 — Comprehensive validation
**Objective:** Verify the integrated candidate, including all cross-phase behavior and release-critical regressions.
**Dependencies:** P2–P7
**Status:** BLOCKED — local/mock validation complete; external release evidence and earlier-phase acceptance remain open
**Starting evidence / findings:** Phase 8 ran against the committed source candidate below. This report records the integrated local/mock evidence; it does not establish hosted CI, live-provider acceptance, or physical-device coverage.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P8.01 | Run complete portfolio, Worker, build, legal, content and security/privacy/booking/CRM/budget/lease suites on exact candidate. | VALIDATED — local/mock | Root 339/339; legal 72/72; Worker 288/288; local mock-provider/D1 API 23/23; retrieval 55/55 in top-3. Credential-file bespoke server scripts and all external-provider integrations were not run. |
| P8.02 | Run isolated Worker/D1 and browser fault injection: endpoint, tools, playback, transition, retry, cancellation, stale context and failure states. | VALIDATED — local/mock/headless | Worker/API and unit fault suites plus extended Nupa desktop mocks passed; no real provider or physical audio evidence. |
| P8.03 | Evaluate held-out EN/FR visual and professional-fit intents; cover all routes, five projects, workflows, six Journey chapters and case study/Quick View. | PARTIAL — deterministic/headless | New held-out rule evaluation: 18/18 (9 EN, 9 FR); browser action harness verified all 67 registered actions across six sections, six chapters and five projects; dedicated Quick View/case-study routes passed. This is not LLM evaluation or a single uninterrupted 36-step tour. |
| P8.04 | Complete controlled real-provider normal/fault turns and extended unscripted conversations; compare endpoint configurations and measure latency/cost. | BLOCKED | Prior provider window expired; project/key provenance and provider-enforced hard spend boundary/headroom were not independently verified. No provider request was made; real-provider latency/cost remain unavailable. |
| P8.05 | Run desktop Chrome/Safari/Aside, iPhone Safari, Android Chrome and audio-device tests where available; verify text fallback, accessibility and responsive layout. | PARTIAL — headless only; physical/device gates blocked | Headless Chromium mock coverage passed across responsive, workflow, mobile-fix and six axe states; 113 contrast findings remain axe-incomplete. No Safari/Aside, physical phone, audio device, screen reader, 200% zoom or manual contrast test. |
| P8.06 | Validate end-to-end visitor journey, scope accuracy, evidence, recaps, deep links and Contact; resolve regressions and rerun affected suites. | PARTIAL — local/mock/headless | Extended mock tour, selected-interest project flow, recap persistence across reload, Contact mocks, 67 routes/actions and Quick View/case-study routes passed. Full-session/provider acceptance and cross-device deep-link matrix remain open. |

### Completion gates
- [ ] G8.1: PARTIAL — local suites pass; earlier-phase owner/external gates remain explicitly open or blocked, without waiver.
- [x] G8.2: PASS — sample sizes, measured local latencies, failures, zero provider spend, and estimated/mock-versus-real boundaries are reported.
- [x] G8.3: PASS — mock, headless, provider, physical-device and production evidence are distinguished.
- [x] G8.4: PASS — scoped local/mock idempotency, security, consent, lease and budget checks pass; no external writes were performed.

**Required evidence:** [`docs/implementation/phase-08-comprehensive-validation.md`](implementation/phase-08-comprehensive-validation.md); exact source-candidate SHA; local ignored artifacts under `dist/audit/phase8/`; defects and retests; release-gate report. Follow-up sequence: [`docs/implementation/phase-completion-roadmap.md`](implementation/phase-completion-roadmap.md).
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `fa6a55dca668e57ea8e756931e9ab602bdaa0f0c`
- Completed date / source candidate SHA / code checkpoint: 2026-12-09 / `941cf17568820e919a74e1af3b3d598dda821468` (`fix: adapt complete tours to visitor interests`, local).
- Test commands, outcomes and artifact links: See the Phase 8 report; all final local/mock suites passed after fixes. No hosted CI result is available.
- Gate results and limitations: G8.1 partial; G8.2–G8.4 pass at reported scope. G8.4 does not establish live-provider, external-write, physical-device or production behavior.
- Open issues / owner actions (IDs from registers): I-001–I-007 remain open as applicable; see updated I-005/I-006 findings below. Provider, hosted CI/live headers, owner/legal/content evidence and physical/manual accessibility remain unresolved.
- Decision: **Local/mock validation complete; Phase 8 blocked for release readiness.** No silent waiver; no Phase 9, push, merge or deployment.
- Next phase readiness: Do not start P9 until earlier-phase acceptance and owner-dependent provider/device/security evidence are resolved, and P9 is separately authorized.

## P9 — Release preparation
**Objective:** Prepare a compatible, controlled release and obtain separate production authorization.
**Dependencies:** P8; required owner approvals
**Status:** TBD / Not started
**Starting evidence / findings:** Production release is not authorized by this document. Phase 1 read-only metadata identifies deployed Pages on `main` and a separate Worker version; neither proves this feature branch is deployed or establishes a tested pair.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P9.01 | Review final branch, changes, commit checkpoints, documentation and known limitations; ensure clean candidate and no unrelated modifications. | TBD / Not started | P1 verified the starting branch/worktree and records limitations; no final release candidate review was performed. |
| P9.02 | Verify Pages/Worker protocol compatibility, flags, migrations, secrets and environment isolation; record prior deployment IDs privately. | IMPLEMENTED / Validation pending | Public/admin flags and read-only deployment metadata were checked; no compatible-pair/migration/secret audit or release pairing was performed. |
| P9.03 | Prepare rollout sequence, approved cohort/preview, monitoring, rollback thresholds and compatible-pair rollback procedure. | IMPLEMENTED / Validation pending | Historical engineering docs contain rollout/rollback guidance; no current approved cohort or final runbook was prepared. |
| P9.04 | Verify release gates: provider/device acceptance, security/privacy/financial controls, integration permissions and relevant legal review. | BLOCKED | Provider/device acceptance remains absent; current live/effective gateway is off and external acceptance/approval is required. |
| P9.05 | Prepare exact deployment instructions and post-deploy smoke matrix for voice, navigation, presentation, consent, budgets and Contact. | IMPLEMENTED / Validation pending | Prior docs include instructions, but they are not a current tested feature-branch deployment matrix. |
| P9.06 | Report readiness and remaining owner-dependent actions; deploy/merge to production only after separate explicit authorization and perform authorized verification. | BLOCKED | No production authorization for this feature branch; no merge/deployment was performed. |

### Completion gates
- [ ] G9.1: Candidate SHA, tested pair and release evidence are recorded; all mandatory promotion gates are met.
- [ ] G9.2: Production authorization is explicit, separate and recorded before deployment.
- [ ] G9.3: Rollback and monitoring are ready; no database/consent/CRM record rollback as a shortcut.
- [ ] G9.4: Distinguish READY FOR APPROVAL from DEPLOYED/VERIFIED; no completion claim for unmet release work.

**Required evidence:** Release checklist; approvals; deployment/rollback runbook; final status and post-deploy evidence if authorized.
### Phase completion record
- Start date / baseline SHA: TBD
- Completed date / candidate SHA / commits: TBD
- Test commands, outcomes and artifact links: TBD
- Gate results and limitations: TBD
- Open issues / owner actions (IDs from registers): TBD
- Decision: TBD (complete / blocked / validation pending)
- Next phase readiness: TBD

## Cross-phase issue register
| ID | Phase / task | Issue, impact and dependency | Status | Next action / owner | Evidence |
|---|---|---|---|---|---|
| I-001 | P2 / P8 | Original production missed-response incident not reproduced; historical `1011` close is quota evidence only; current public effective Live and gateway are off; no real-provider/device acceptance | BLOCKED | Authorization recorded: US$2.00 maximum aggregate spend inclusive of outstanding reservations and uncertain usage, 2026-12-09 11:35 a.m.–2:35 p.m. America/Toronto. Owner reports approved non-production key provenance and a hard-stop confirmation; the read-only Console check showed the selected `ai-nour` project has no linked billing account and did not identify the test key's project or verify headroom/hard stop. No provider request was made. Before a future window, identify the key's approved project and independently verify remaining headroom and a provider-enforced total-spend bound; if either is uncertain, do not call. Owner offered one consolidated physical-device session after provider automation if still needed. | `docs/implementation/phase-02-conversational-reliability.md`; `docs/phase-2.9.8-owner-configuration.md` |
| I-002 | P6 / P9 | Historical production notes are superseded in places; Phase 1's 2026-12-09 snapshot shows booking/change/Google writes and retention on, visitor transactional email/reminders/recovery/per-event notifications off; OAuth External/Testing. v2.1 counsel review is unresolved. | Open / owner-dependent | Preserve restricted flags; use the safe cached health snapshot; owner approval is required for reauthorization, legal activation, OAuth publishing, or any capability change. | Phase 1 report; `docs/implementation/phase-06-contact-operations.md`; OAuth readiness record |
| I-003 | P4 | Authentic project evidence, maturity, outcomes and professional fact verification are not established by source copy alone | RESOLVED for P4 public-content scope | Owner confirmed the four career metrics and five contribution/scope statements, approved the case study and approved illustrative covers; no new product-capture artifacts were supplied. Future artifact additions require separate authorization. | `docs/implementation/phase-04-professional-content-evidence.md`; Phase 4 report |
| I-004 | P9 | Production release requires separate authorization; feature is not the deployed Pages source | Gated | Nour after all required acceptance and separate approval | Phase 1 report |
| I-005 | P3 / P8 | Baseline “Complete portfolio” selected a 7-step highlights itinerary and Projects omitted two of five projects | IN PROGRESS — defect repaired; broader acceptance open | P8 reproduced that a new project interest did not become the next stop in a complete tour. The client now prioritizes the requested complete project group without shortening the full itinerary; French postposed interest is recorded. Regression and extended mock browser journey pass. Keep open for uninterrupted full-tour, voice/provider and owner acceptance. | `src/ai-nour/portfolio-presentation.js`; `src/ai-nour/companion.js`; `scripts/test-nupa-desktop.mjs`; Phase 8 report |
| I-006 | P5 / P8 | Baseline lacked a dedicated Professional Quick View and recap copy/download; reload continuity was unverified | IN PROGRESS — scoped recap reload now passes | P8 verifies recap persistence across a browser reload plus Quick View/case-study routes in headless mocks. Active-presentation reload/resume and cross-device deep-link matrix remain unverified; preserve the earlier-phase acceptance gate. | `src/app/visitor-experience.js`; `src/ai-nour/presentation-continuity.js`; `scripts/test-nupa-desktop.mjs`; Phase 8 report |
| I-007 | P7 / P8 | Baseline Pages/API lacked CSP/HSTS; live/preview propagation is unverified. Phase 8 scoped axe has 0 violations but 113 color-contrast node findings are `incomplete` across six states (P7's 112-node count is its historical run); no physical-device, screen-reader, 200% zoom or manual contrast evidence exists. | IN PROGRESS | Keep current source headers and local tests; later verify an authorized preview/edge without production probing and complete manual/device accessibility review. | Phase 1 report; `docs/implementation/phase-07-technical-refinement.md`; Phase 8 report; ignored `dist/audit/accessibility/report.json` |
| I-008 | P7 | README and architecture docs previously claimed no runtime AI / a future AI backend | RESOLVED — current docs updated | Preserve older time-bounded records as history; current README/architecture and validation docs describe the Worker, integrations, CI and deployment boundaries. | `README.md`; `docs/architecture.md`; `docs/validation.md`; Phase 7 report |
| I-009 | P1 / P8 | Earlier `test:api` depended on absent `ai-nour/.dev.vars`, although the suite uses mock providers. | RESOLVED for local/mock testing | Harness now creates ephemeral mock-only prototype/admin credentials, requires a new isolated D1 path (refuses existing state), verifies the loopback port is free and its random admin token before use, explicitly supplies `/dev/null` to Wrangler, and disables default dotenv/process-environment import; `test:api` passed 23/23 without loading developer/production secrets. This does not provide a Gemini credential. | `ai-nour/scripts/test-api.mjs`; `dist/audit/phase2-window-20261209/api-tests.json` |

## Decision and change log
| Date | Decision ID | Phase / scope | Decision and rationale | Approved by / evidence |
|---|---|---|---|---|
| 2026-12-09 | D-001 | All | Establish nine-phase master; one implementation prompt per phase. No new phase signed off at initialization. | Owner workflow request |
| 2026-12-09 | D-002 | P9 | Implementation and preparation are distinct from production deployment authorization. | Prior approved boundary |
| 2026-12-09 | D-003 | P1 | Complete current-state verification only; reconcile later phases to existing evidence without starting them. Preserve live safeguards; application production requests were GET-only, with the Google health probe/token-exchange caveat disclosed. | Phase 1 report and checkpoint `ac0df8f22c0a4d86a82abf6451c16bd3729dfbfc`; feature baseline `32969827ea197a4154bf7f207b4644d626d53fd7` |
| 2026-12-09 | D-004 | P2 | Keep production endpointing/configuration unchanged. Treat `audioStreamEnd` as a flush boundary that may be followed by audio, not as turn completion; local fixes and mocks do not prove the historical incident's cause. | Phase 2 authorization; official Gemini Live references and evidence in `docs/implementation/phase-02-conversational-reliability.md` |
| 2026-12-09 | D-005 | P2 | Authorize up to US$2.00 total real-provider spend, including outstanding reservations and uncertain usage, during 2026-12-09 11:35 a.m.–2:35 p.m. America/Toronto. Authorization is conditional: make no provider call until an approved non-production key and independently verifiable provider-side hard spend boundary/headroom are available. | Owner authorization; acceptance record in `docs/implementation/phase-02-conversational-reliability.md` |
| 2026-12-09 | D-006 | P3 | Authorize Phase 3 implementation and validation only on `feature/nupa-interactive-agent`. Continue safe independent source/mock work while P2 real-provider/device gates remain open; do not begin P4 or deploy. | Owner Phase 3 authorization |
| 2026-12-09 | D-007 | P5 | Authorize local visitor-experience implementation and validation only. Keep P2/P3 acceptance gates open, P4 not started, and do not begin P6, merge, or deploy. | Owner Phase 5 prompt |
| 2026-12-09 | D-008 | P6 | Authorize Phase 6 implementation and isolated validation on `feature/nupa-interactive-agent`. Preserve restricted production flags; no real email, calendar/CRM writes, spending increase, merge, or deployment. | Owner Phase 6 prompt |
| 2026-12-09 | D-009 | P7 | Authorize Phase 7 technical refinement and local/mock validation only on `feature/nupa-interactive-agent`. No production probes or mutations, provider spend, secret use in CI, push, merge, Phase 8, or deployment. Preserve earlier-phase acceptance gates and historical artifacts. | Owner Phase 7 prompt; Phase 7 evidence record |
| 2026-12-09 | D-010 | P8 | Authorize comprehensive local/mock validation on `feature/nupa-interactive-agent` only. Preserve production flags; no provider spend, production/external writes, credential creation, push, merge, Phase 9 or deployment. Preserve earlier-phase gates and evidence boundaries. | Owner Phase 8 prompt; Phase 8 report |
| 2026-12-09 | D-011 | P4 | Owner confirmed the four career metrics and five project contribution/scope statements, approved the Nupa case study, approved the illustrative covers, and confirmed Nupa should remain described as “developed and deployed” (restricted private beta; no current-availability claim). | Owner Phase 4 approval; Phase 4 report |
| 2026-12-09 | D-012 | P2 | Defer real-provider/device acceptance to owner-run local testing using the published checklist. No provider call or production change is authorized by the deferral; P2 remains open until the evidence is recorded. | Owner instruction; [`owner test checklist`](implementation/phase-02-owner-test-checklist.md) |

## Handoff checklist (every phase)
- [ ] Update dashboard, task statuses and phase completion record.
- [ ] Attach exact commit references, test commands, results and sanitized evidence paths.
- [ ] Record failed tests, limitations, unresolved dependencies and owner actions in registers.
- [ ] Note changes to requirements with rationale; do not silently delete scope.
- [ ] Commit tracker alongside phase work; use that version for the next phase prompt.

## Phase prompt contract
Use one prompt per phase: "Read `docs/nour-os-master-implementation.md` at the current branch. Execute P[n] only, including its task register and acceptance gates. Reconcile newer code, solve blockers independently, validate, update this master and commit the phase checkpoint. Report completion or unavoidable owner action with evidence. Do not start P[n+1] or deploy production without separate authorization."
Actual phase-specific prompts will be supplied separately; this contract does not initiate any work.
