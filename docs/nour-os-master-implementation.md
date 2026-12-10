# Nour OS & Nupa — Master implementation tracker
**Version:** 1.1 | **Initialized:** 2026-12-09 | **Last updated:** 2026-12-09 | **Owner:** Nour Chkair
**Canonical file:** `docs/nour-os-master-implementation.md`.
**Branch baseline:** `origin/feature/nupa-interactive-agent` — `32969827ea197a4154bf7f207b4644d626d53fd7` (verified 2026-12-09; P1 findings in `docs/implementation/phase-01-current-state.md`).
**Current program status:** P1, P4, P5, P6 and P7 are COMPLETE; P2 and P3 remain IN PROGRESS with owner-run voice testing deferred. P8 local/mock validation is complete but release acceptance is BLOCKED; P9 is not started. P7’s actual edge/header propagation and physical device/screen-reader execution are carried into P8/P9 release checks. Existing implementations are distinguished from phase acceptance.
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
| P3 | Presentation and contextual intelligence | P1; P2 for voice-dependent acceptance | IN PROGRESS — local gates pass; voice deferred | Implementation `02df05d`; acceptance `66d8205`; one-tour revision `967482d`; check-in/attention refinement `b3e670a`; UI refinement `c4ed612`; intake/voice-cue refinement `2328f60`; answer-only source-link refinement `6a30075`; home/tour panel unification `a3bc4a5`; two-question intake, six boundary check-ins, ready chime, single glowing pointer glide, in-place text fade and element spotlight/caption pass locally; held-out **63 cases**, G3.1/G3.2 pass; G3.3/G3.4 deferred with owner-run P2 testing; [`Phase 3 report`](implementation/phase-03-presentation-contextual-intelligence.md) |
| P4 | Professional content and evidence | P1; coordinate interfaces with P3 | COMPLETE — owner-approved facts, case study and illustrative covers | [`Phase 4 report`](implementation/phase-04-professional-content-evidence.md); implementation `4deb5c6`; owner approval `89d70f2`; validation 387/387 |
| P5 | Complete visitor experience | P3, P4 (independent design work can start earlier) | COMPLETE — local browser scope | Local implementation `dea5470`; completion `66d8205`; one-tour revision `967482d`; check-in/attention refinement `b3e670a`; UI refinement `c4ed612`; intake/voice-cue refinement `2328f60`; answer-only source-link refinement `6a30075`; home/tour panel unification `a3bc4a5`; two-question intake, ready chime, six boundary check-ins, single glowing pointer glide, in-place text fade, element spotlight/caption, recap copy/download and reviewed summary handover pass locally; [`Phase 5 report`](implementation/phase-05-visitor-experience.md); voice-exhaustion presentation subcase deferred with P2 |
| P6 | Contact and operational workflows | P1; coordinate with P5 | COMPLETE — owner-accepted source/isolated scope | Baseline `1cb752f8a0c49047de2308ae1f19f813225e4e5f`; implementation `b437e28`; owner acceptance 2026-12-09; [`Phase 6 report`](implementation/phase-06-contact-operations.md); activation-boundary decisions remain |
| P7 | Technical refinement | P1; integrate after affected P2–P6 interfaces stabilize | COMPLETE — source/local/Pages-emulation + manual-equivalent audit | Implementation `ec8c6e7`; evidence `b5f9abf`; completion `6a45b9c`; privacy/header/accessibility audits; hosted CI N/A by owner; [`Phase 7 report`](implementation/phase-07-technical-refinement.md) |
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
**Status:** IN PROGRESS — local deterministic/browser gates pass; real-provider/device voice acceptance deferred with P2 owner testing
**Start date / baseline SHA:** 2026-12-09 / `43914dce19820c71e418b179358de2f61749bd5c`
**Starting evidence / findings:** Existing source builds a 31-segment bilingual plan and has a shared route/view/semantic-target executor, model-native visual tools, deterministic intent fallback, project-fit ranking, audio-clock narration cues, and in-session presentation state. At the baseline, the advertised Complete portfolio chooser path selects only seven segments (five profile/career stops and one project overview plus one workflow overview); the Projects path selects only three of five projects. `personalizePresentation` refuses to pivot once a project is in completed presentation steps. Root `npm test` passed 310/310 and `npm --prefix ai-nour test` passed 267/267 on this exact baseline. P2 remains IN PROGRESS: real-provider, acoustic and physical-device gates are unresolved; those gates remain prerequisites for voice-dependent acceptance, not for safe local implementation.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P3.01 | Verify all route/view/target outcomes and cancellation; prevent false success claims and stale actions. Retain shared verified executor. | COMPLETE — local controlled tests | 73-case shared-executor matrix plus wrong-view, missing-target and visitor-cancellation failures pass; browser harness verifies all 67 registered actions. Mock/headless scope only. |
| P3.02 | Replace multiple presentation scopes with one full, personalized portfolio tour; include profile, every Journey chapter, all five projects/workflows and Contact. | COMPLETE — owner revision 2026-12-10 | The chooser has one full tour with an optional emphasis select. Standalone intro/About/Journey/Personalized/Highlights modes are removed from the UI. The full itinerary is 37 expanded steps including Contact; focus changes order/emphasis only, never coverage. |
| P3.03 | Extend semantic + deterministic intent and dynamic project-fit ranking; support pivots after a project is covered, exclusions and multi-section explanations. | COMPLETE — local full-tour adaptation | Completed stops are preserved; projects and journey chapters reorder around focus/interest; all sections remain. Two opening questions and six boundary check-ins ask about the visitor's own context, clarity and desired depth, offer short replies and never ask the visitor to pick unseen portfolio sections. Exclusions and recap boundaries pass. The held-out evaluation covers implicit initiative, restraint, explicit no-move, full-tour presentation starts and professional fit. |
| P3.04 | Improve evidence-based hiring/business/technical fit; acknowledge unsupported qualifications; preserve business-oriented positioning. | IMPLEMENTED / model acceptance deferred | P4-approved contribution/business facts are available. Held-out fit cases pass 13/14 (92.86%); model-level acknowledgment of unsupported qualifications remains a provider evaluation. |
| P3.05 | Unify presentation entry/controller, narration cues and controls; synchronize visuals, interruptions, manual navigation and resume. | COMPLETE — local browser | Shared presentation plans/renderer, one full-tour entry, optional focus, pause/resume/end, manual navigation and resume pass in headless/mock browser tests. Starting the chooser shows a preparing state and a quiet three-note ready chime before the two intake questions. The dock shows a one-line speaking/listening status and four-stage rail with no step count, Skip-section control or duplicate Pause chip. Text narration fades in place without a cursor, dim, contour or caption; section/panel/button cues keep the spotlight, contour, caption and a single glowing pointer that glides over ~850 ms. Real speech/audio synchronization remains deferred with P2. |
| P3.06 | Show remaining voice allowance and duration estimates; preserve cursor, interests, coverage and context when continuing in text. | IMPLEMENTED / voice timing deferred | The full-tour chooser shows a duration estimate and optional emphasis; the dock shows the section rail without a step count. Active text-tour reload/resume preserves cursor/route/coverage. Provider allowance timing and voice-to-text transition remain deferred with P2. |

### Completion gates
- [x] G3.1: All explicit valid destinations verified in controlled tests; zero false success, stale overrides or movement on explicit opt-outs. **PASS — local controlled/browser tests.**
- [x] G3.2: Use held-out bilingual intent cases: ≥90% appropriate implicit initiative and ≥95% no unnecessary movement as provisional gates; 100% explicit no-move. **PASS — local held-out rules:** 63 cases; initiative 21/21, restraint 15/15, explicit no-move 7/7, presentation 6/6, fit 13/14 (92.86%).
- [ ] G3.3: One full portfolio tour delivers every section; adaptive pivots, skip/resume and voice-to-text continuity verified. **PARTIAL — local text/browser full coverage and section controls pass; real voice-to-text transition deferred with P2.**
- [ ] G3.4: Native speech limitations and actual real-provider progression documented; no unsupported claims. **DEFERRED — requires owner-run P2 provider/device test.**

**Required evidence:** Scope coverage matrix; held-out intent results; route/visibility tests; real conversation and transition evidence.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `43914dce19820c71e418b179358de2f61749bd5c`
- Local implementation checkpoint: `02df05d` on `feature/nupa-interactive-agent`; later P3/P5 evidence is recorded locally. Not pushed.
- Test commands and outcomes: `npm run validate` — **388/388**; `npm --prefix ai-nour test` — **302/302**; focused action/presentation/intent/continuity/retrieval tests pass; `npm run evaluate:phase3-intents` — **63 cases, thresholds pass**; extended desktop and mobile route/browser checks pass. Evidence details: `docs/implementation/phase-03-presentation-contextual-intelligence.md`.
- Gate results and limitations: G3.1/G3.2 pass at local controlled/held-out scope; G3.3 is partial with real voice-to-text deferred; G3.4 is deferred with P2. No voice-dependent gate is claimed from mocks.
- Open issues / owner actions: I-005 remains IN PROGRESS for the owner-run provider/device voice acceptance; the deferred P2 checklist is the next action. No further P3 owner fact approval is needed because P4 is complete.
- Decision: IN PROGRESS — local implementation and local gates complete; voice acceptance deferred with P2.
- Next phase readiness: P5 is complete locally; P3’s remaining gates close with the owner-run P2 test. No merge or deployment is authorized.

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
**Status:** COMPLETE — local browser scope; voice-exhaustion presentation subcase deferred with P2
**Start date / baseline SHA:** 2026-12-09 / `e02e07ccbdba4a9e326eabfcda7f5ed3ac554436`
**Starting evidence / findings:** Optional Nupa entry, immersive navigation, and active tour recap exist. `appendPortfolioRecap()` pushes to in-memory `state.messages`; reload persistence is not demonstrated. P2/P3 open acceptance gates do not block this safe local visitor-experience work. P4 is complete with owner-approved facts and case study; P5 final content can use those approved labels.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P5.01 | Audit first-time arrival, discoverability, onboarding and professional value within 20–30 seconds; preserve immersive identity and optional AI. | COMPLETE — local browser | First visit offers independent browsing and optional **Explore with Nupa**; Quick View remains in the top navigation and direct route. Source positioning/proof are visible without AI or consent. No timed participant study is claimed. |
| P5.02 | Implement accessible Professional Quick View with verified positioning, achievements, capabilities, projects, résumé and contact. | COMPLETE — local browser | `/professional-overview` has bilingual source-derived positioning, milestones, roles, capabilities, projects, links, résumé and contact; heading focus, dialog semantics, Escape/return focus and no-overflow checks pass. |
| P5.03 | Refine transitions among browsing, text, voice, presentation, contextual questions, workflows and contact without losing relevant context. | COMPLETE — local browser | First-visit/Quick View routes, case-study return, active text-tour reload/resume, manual navigation and presentation transitions pass in mock browser tests. The chooser prepares and chimes before two context questions; six check-in answer chips acknowledge and advance without an extra click; the in-place text fade and element-only spotlight/caption keep the transcript and page connected. Real voice transitions remain deferred with P2. |
| P5.04 | Expand personalized recap using actual interests, confirmed coverage, contributions, evidence and links; include copy/local download and résumé access. | COMPLETE — local browser | Completed-tour recap copy and download pass; content includes covered project/Contact links; reload restores the recap. Conversational text answers include an **Open in portfolio** source link when no action ran. **Send Nour a summary** opens the first-party inquiry form with a bounded recap for review and submits nothing without the visitor. Voice-exhaustion continuation is deferred with P2. |
| P5.05 | Validate recap and progress continuity after reload, session recovery, interruption and voice exhaustion within retention boundaries. | COMPLETE — local browser; voice-exhaustion subcase deferred | Bounded `sessionStorage` TTL, allowlist, reload/resume of an active text tour and recap restoration pass. An actual voice-exhaustion presentation continuation remains part of owner-run P2 testing. |
| P5.06 | Improve direct links and sharing for overview, experience, projects, workflows and case study; preserve legacy deep links. | COMPLETE — local browser | Canonical/legacy desktop aliases, mobile Quick View/case-study routes, no-overflow checks and 67 destination actions pass. No external mutation or new profiling was initiated. |

### Completion gates
- [x] G5.1: Visitor can access core professional value quickly without AI, consent or a mandatory tour. First-visit source positioning/proof and the independent/Quick View choices were browser-observed; no timed participant study is implied.
- [x] G5.2: Quick View is responsive, accessible and consistent with canonical facts at local browser scope. EN/FR content and route-preserving locale reload, dialog semantics, initial heading focus, Escape/return focus, source facts, and 390×844 overflow were checked; physical-device and assistive-technology acceptance remain outside this gate evidence.
- [x] G5.3: Recaps reflect confirmed content, not invented interests or outcomes; copy/download remains user-controlled. **PASS — local browser:** completed-tour copy/download and recap reload pass.
- [x] G5.4: Transitions and shared links work across desktop/mobile; no accidental external writes or new profiling. **PASS — local browser:** desktop canonical/legacy aliases, mobile Quick View/case study, active text-tour reload/resume and 67 destinations pass; no external mutation.

**Required evidence:** Visitor journey tests; before/after captures; Quick View and recap acceptance; deep-link matrix.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `e02e07ccbdba4a9e326eabfcda7f5ed3ac554436`
- Completed date / candidate SHA / commits: 2026-12-09 / local implementation `dea547012dc5d76df84493d0ae3102dbf0815fff`; completion `66d8205dfc232da4dba5da1a8ee6890daa1180ef`; one-tour revision `967482d163d370b46c2ab4c2d23e0f86a58bc6a1`; check-in/attention refinement `b3e670afc59f3046796bb080af06b37822f931e3`; UI refinement `c4ed612`; intake/voice-cue refinement `2328f60`; answer-only source-link refinement `6a30075`; home/tour panel unification `a3bc4a5`.
- Test commands, outcomes and artifact links: `npm run validate` — **388/388**; `npm --prefix ai-nour test` — **302/302**; focused presentation/continuity tests pass; extended desktop recap copy/download, active-tour reload/resume, legacy aliases and mobile Quick View/case-study checks pass. See [`docs/implementation/phase-05-visitor-experience.md`](implementation/phase-05-visitor-experience.md).
- Gate results and limitations: G5.1–G5.4 pass at local browser scope. Voice-exhaustion presentation continuation remains deferred with owner-run P2 testing; no physical-device, screen-reader conformance, provider, or production claim.
- Open issues / owner actions (IDs from registers): I-006 resolved for the documented local browser scope. P2 provider/device testing and P3 voice-dependent gates remain deferred.
- Decision: **COMPLETE at documented local browser scope.**
- Next phase readiness: P6/P7 remain separately in progress; no merge or deployment is authorized.

## P6 — Contact and operational workflows
**Objective:** Complete the trustworthy inquiry and appointment experience, independently of AI availability.
**Dependencies:** P1; coordinate with P5
**Status:** COMPLETE — owner-accepted source/isolated scope; production activation remains separately gated
**Start date / baseline SHA:** 2026-12-09 / `1cb752f8a0c49047de2308ae1f19f813225e4e5f`
**Starting evidence / findings:** Phase 1's authenticated 2026-12-09 snapshot reports inquiry/availability/booking/changes and Google writes enabled; visitor transaction email/reminders/recovery/per-event owner notifications disabled; aggregate owner summaries and database-only retention enabled. Its OAuth/Calendar health was operational at that point, but the probe could refresh OAuth; Phase 6 did not repeat it. OAuth remains External/Testing and may require owner reauthorization after seven days; v2.1 counsel review remains open. Checked-in `wrangler.production.toml` independently enables global Resend/CRM/Calendar-write capabilities while invitations, synthetic writes, and OAuth handoff remain off; the production activation list does not include appointment recovery, reminders, or per-event owner notifications. These deployment vars do not override distinct live D1 flags. Local `wrangler.toml` keeps CRM writes and email sending disabled. No production mutation is authorized.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P6.01 | Verify current booking, email, reminders, recovery, invitations and OAuth capability state; reconcile all UI copy with actual flags. | COMPLETE — owner-accepted isolated scope | Phase record contains the source/runtime matrix; recovery entry points/tools use effective eligibility; Meet is conditional; no send/invitation promise was added. Production flags not re-read. |
| P6.02 | Improve verified booking confirmations: date/time/timezone, duration, status, reference, Meet link and applicable change/cancel options; consider local ICS. | COMPLETE — owner-accepted isolated scope | Confirmed outcomes show available booking details and a user-triggered local ICS export; no event invitation or external calendar action is created by download. |
| P6.03 | Complete authorized email/recovery/reminder readiness: consent, deduplication, webhooks, delivery failure, retention and tests; keep restricted live flags off. | COMPLETE — owner-accepted isolated scope | Resend configuration is part of recovery eligibility; consent, dedupe, webhook and ambiguous-delivery tests pass. Production email/reminders/recovery/owner notifications remain disabled. |
| P6.04 | Investigate OAuth Testing/refresh lifecycle, scopes, calendar and Sheets readiness; implement safe failure detection and reauthorization guidance. | COMPLETE — owner-accepted; activation decision separate | Admin receptionist health reads cached-only and does not force OAuth refresh or query providers. External/Testing durability and v2.1 counsel review remain activation boundaries, not P6 completion blockers. |
| P6.05 | Ensure independent Contact, LinkedIn and résumé access despite AI outages or exhausted budgets; preserve first-party confirmation for mutations. | COMPLETE — local service validation | Contact uses its standalone controller/API; Worker Contact authorization/route tests and root validation pass. No production outage/device journey was run. |
| P6.06 | Improve actionable operator failure awareness for AI, bookings, OAuth, CRM, email, retention and reservations without visitor PII. | COMPLETE — isolated validation | Admin overview adds aggregate queue/uncertain operation/recovery/reservation signals with fixed next steps; tests assert visitor PII/message content is absent. |

### Completion gates
- [x] G6.1: Interface does not promise unavailable email, invitation or recovery features; pending is not confirmed. (Source/isolated validation only; no production flags re-read.)
- [x] G6.2: All mutation paths require verified authority and explicit first-party confirmation. (Existing authorization/idempotency suites passed.)
- [x] G6.3: Mock/isolated tests cover failure and duplicate operations; live authorization and legal dependencies are explicitly recorded.
- [x] G6.4: Independent contact fallback works; alerts do not leak personal data. (Local route and PII-boundary validation; no deployed outage or device exercise.)

**Required evidence:** [`docs/implementation/phase-06-contact-operations.md`](implementation/phase-06-contact-operations.md); isolated Worker/root validation; OAuth and owner-action assessment. No live provider, deployment, or production authorization is inferred.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `1cb752f8a0c49047de2308ae1f19f813225e4e5f`
- Completed date / candidate SHA / commits: 2026-12-09 / local implementation checkpoint `b437e28`; owner accepted P6 completion at the documented source/isolated scope.
- Test commands and outcomes: Worker build passed; Worker tests passed (278 at the P6 checkpoint; current suite 293/293); root validation passed (325 at the P6 checkpoint; current 388/388); changed JavaScript syntax checks passed. Details/boundaries: [`docs/implementation/phase-06-contact-operations.md`](implementation/phase-06-contact-operations.md).
- Gate results and limitations: G6.1–G6.4 pass at source/mock/local-service scope. No production provider, email, OAuth, Calendar/CRM/Sheets, database mutation, browser journey, or physical-device acceptance was performed.
- Open issues / owner actions: I-002 remains an activation boundary: keep restricted capabilities off until counsel and a separate activation approval. OAuth External/Testing durability is a future operational risk, not an unmet P6 task.
- Decision: **COMPLETE — owner-accepted source/isolated scope**; production activation is not approved.
- Next phase readiness: P7 remains in progress on preview headers, archive privacy review and manual/device accessibility. No merge or deployment is authorized.

## P7 — Technical refinement
**Objective:** Improve maintainability, accessibility, security, discoverability and engineering discipline without a rewrite.
**Dependencies:** P1; integrate after affected P2–P6 interfaces stabilize
**Status:** COMPLETE — source/local/Pages-emulation and manual-equivalent evidence; actual edge propagation and physical screen-reader/device execution are tracked P8/P9 release checks
**Start date / baseline SHA:** 2026-12-09 / `22a121dbb2f0cfda3742c12ea0c00258ddaaff80`
**Starting evidence / findings:** `companion.js` remains a large single module. README still states “no runtime AI and no external integration”; `docs/architecture.md` describes a future AI backend. No `.github/workflows/` files were found. Current Pages/API response checks found no CSP or HSTS.
### Task register
| ID | Requirement | Status | Evidence / notes |
|---|---|---|---|
| P7.01 | Targeted modularization of oversized companion.js; clarify responsibilities for voice, context, presentation, recap, state and diagnostics. | IMPLEMENTED / unit validated | Added state factories, PCM codec and Live usage modules with tests; existing context/presentation/continuity seams are documented. `companion.js` is still 5,557 lines, down from 5,731; this is not a rewrite. |
| P7.02 | Introduce or update CI for builds, validation, Worker/integration, knowledge, legal and browser smoke tests without paid calls or production secrets. | N/A — owner approved no hosted CI | The read-only workflow exists, but the owner decided no hosted GitHub Actions run is required. Local CI-equivalent commands remain the evidence source; no secrets, paid calls or deployment are involved. |
| P7.03 | Audit live/preview security headers, CSP, frame/referrer/MIME protections and session exposure; implement compatible hardening. | COMPLETE — source/local/Pages emulation | Pages `_headers`, Worker protections, API/HTML tests, mocked voice/WebSocket checks and local Pages-like response checks pass (13/13). Actual Cloudflare edge propagation is a P9 post-deploy check. |
| P7.04 | Review public operational artifacts and archive organization; sanitize or relocate safely; no irreversible Git-history rewrite. | COMPLETE — current tree reviewed | 1,192 tracked files, 676 text files and 383 screenshots scanned; no actionable credential found. 183 text matches reviewed as test/synthetic/intentional public data. No deletion or history rewrite. See [`artifact privacy review`](implementation/phase-07-artifact-privacy-review.md). |
| P7.05 | Improve crawlable content, canonical URLs, social previews, metadata, sitemap and structured data while preserving existing routes. | IMPLEMENTED / local validation passed | Homepage/legal canonical and social metadata, Person/WebSite JSON-LD, slash-canonical sitemap and validators pass; hash-router pages are not falsely represented as standalone crawlable URLs. |
| P7.06 | Audit keyboard/focus, screen readers, contrast, touch, reduced motion, orientation and zoom; update README and consolidate current architecture/runbooks. | COMPLETE — audit + tracked release checks | 16/16 manual-equivalent checks pass: keyboard focus, dialog trap/Escape, 200%/400% reflow, reduced motion and contrast sampling. Responsive mocks cover five profiles/30 pages with 44px targets; axe 0 violations. 112 layered-background contrast nodes and physical screen-reader/phone execution remain tracked P8/P9 checks. |

### Completion gates
- [x] G7.1: N/A — owner explicitly decided hosted GitHub CI is not required. The local CI-equivalent command set passes without production secrets or deployment.
- [x] G7.2: Security hardening verified against audio/WebSocket/UI paths; no new exposure. **PASS — source/local/Pages emulation:** source headers, Worker/browser checks and 13/13 local Pages-like header checks; actual edge propagation is a P9 post-deploy check.
- [x] G7.3: Accessibility issues remediated or explicitly tracked; SEO links and metadata tested. Scoped axe has zero violations; contrast-incomplete and manual/device limitations are tracked in the phase report and I-007.
- [x] G7.4: Current documentation accurately distinguishes deployed, disabled, experimental and historical behavior. Historical validation and operational records remain dated records, not claims about this candidate.

**Required evidence:** [`docs/implementation/phase-07-technical-refinement.md`](implementation/phase-07-technical-refinement.md); module map; local CI-equivalent command results; local security-header/CSP tests; authorized preview header evidence when available; archive privacy review; responsive/axe output; manual/device accessibility; SEO checks; repository and documentation boundaries.
### Phase completion record
- Start date / baseline SHA: 2026-12-09 / `22a121dbb2f0cfda3742c12ea0c00258ddaaff80`
- Completed date / candidate SHA / commits: 2026-12-09 / implementation `ec8c6e7`; evidence `b5f9abf`; completion `6a45b9cd2a92585a1e45c3990bc4d79eb821a077`.
- Test commands, outcomes and artifact links: `npm run validate` **388/388**; Worker **293/293**; privacy scan **1,192 tracked / 676 text / 383 OCR screenshots / 0 actionable secrets**; Pages-like headers **13/13**; manual-equivalent accessibility **16/16**; axe **0 violations / 112 incomplete contrast nodes**. See the Phase 7 report and [`artifact privacy review`](implementation/phase-07-artifact-privacy-review.md).
- Gate results and limitations: G7.1 N/A by owner decision (no hosted CI required); G7.2 passes at source/local/Pages-emulation scope; G7.3/G7.4 pass. Actual Cloudflare edge header propagation and physical screen-reader/phone execution are explicitly carried into P8/P9 release checks.
- Open issues / owner actions (IDs from registers): I-007 remains for physical/manual release checks and edge propagation; I-008 resolved. P2/P3 owner-run voice testing remains deferred; P6 is complete.
- Decision: **COMPLETE** at the documented source/local/emulation/manual-equivalent scope.
- Next phase readiness: P8 can be prepared, but final P8 completion still needs the owner-run P2/P3 voice evidence and the tracked edge/device release checks. No merge or deployment is authorized.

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
| P8.03 | Evaluate held-out EN/FR visual and professional-fit intents; cover all routes, five projects, workflows, six Journey chapters and case study/Quick View. | PARTIAL — deterministic/headless | New held-out rule evaluation: 18/18 (9 EN, 9 FR); browser action harness verified all 67 registered actions; P3 now has a 63-case held-out ruleset and a 37-step full-tour contract. This is not LLM evaluation or a single uninterrupted provider tour. |
| P8.04 | Complete controlled real-provider normal/fault turns and extended unscripted conversations; compare endpoint configurations and measure latency/cost. | BLOCKED | Prior provider window expired; project/key provenance and provider-enforced hard spend boundary/headroom were not independently verified. No provider request was made; real-provider latency/cost remain unavailable. |
| P8.05 | Run desktop Chrome/Safari/Aside, iPhone Safari, Android Chrome and audio-device tests where available; verify text fallback, accessibility and responsive layout. | PARTIAL — headless only; physical/device gates blocked | Headless Chromium mock coverage passed across responsive, workflow, mobile-fix and six axe states; 113 contrast findings remain axe-incomplete. No Safari/Aside, physical phone, audio device, screen reader, 200% zoom or manual contrast test. |
| P8.06 | Validate end-to-end visitor journey, scope accuracy, evidence, recaps, deep links and Contact; resolve regressions and rerun affected suites. | PARTIAL — local/mock/headless | Extended mock 37-step full tour, focus/check-in flow, recap persistence across reload, Contact mocks, 67 routes/actions and Quick View/case-study routes passed. Full-session/provider acceptance and cross-device deep-link matrix remain open. |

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
| I-006 | P5 / P8 | Baseline lacked a dedicated Professional Quick View and recap copy/download; reload continuity was unverified | RESOLVED — local browser scope | P5 now verifies completed-recap copy/download, recap reload, active text-tour reload/resume, desktop legacy aliases and mobile Quick View/case-study routes. Voice-exhaustion presentation continuation remains deferred with owner-run P2 testing. | `src/app/visitor-experience.js`; `src/ai-nour/presentation-continuity.js`; `scripts/test-nupa-desktop.mjs`; `scripts/test-mobile-portfolio.mjs`; Phase 5 report |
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
| 2026-12-09 | D-013 | P6 | Owner accepts P6 as complete at its documented source/isolated scope. Restricted production capabilities remain disabled; OAuth/counsel/activation decisions stay separate operational boundaries. | Owner instruction; Phase 6 report |
| 2026-12-09 | D-014 | P7 | Owner explicitly does not require hosted GitHub CI. Mark G7.1/P7.02 N/A for hosted CI while retaining local CI-equivalent validation, no secrets, no paid calls and no auto-deployment. | Owner instruction; Phase 7 report |
| 2026-12-09 | D-015 | P7 | Owner directed P7 completion. Accept source/local/Pages-emulation and manual-equivalent evidence; carry actual Cloudflare edge propagation and physical screen-reader/phone execution into P8/P9 release verification. | Owner instruction; Phase 7 report; privacy/header/accessibility audits |
| 2026-12-10 | D-016 | P3 / P5 | Replace the five presentation scopes with one full, personalized portfolio tour. Introduction is the opening step, never a standalone mode; personalization changes order/emphasis but never coverage; add optional focus and skip-section/progress controls. Keep contextual project explanations separate. Reopens the P3/P5 scope contract and requires a P8 rerun. | Owner presentation-revision prompt; P3/P5 reports |
| 2026-12-10 | D-017 | P3 / P5 | Keep four section-boundary check-ins instead of the old every-fourth-step cadence, even when an emphasis is selected. Ask about the visitor's own role/project needs and desired depth, offer short answers, adapt silently between check-ins, and keep the persistent "tell Nupa anytime" hint. Add a soft spotlight dim, a page caption, a four-stage rail, a speaking/listening chip and a review-before-send recap handover inspired by Trapezium's strongest interaction cues; do not copy its sales funnel or data-collection model. | Owner refinement prompt; P3/P5 reports; extended desktop mock |
| 2026-12-10 | D-018 | P3 / P5 | Refine presentation chrome: remove the visible step count, Skip-section control and duplicate Pause chip; put the speaking/listening status and four-stage rail on one line; fade text highlights in place with no cursor, dim, contour or caption; keep dim/contour/cursor/caption only for section, panel and button emphasis. | Owner UI refinement prompt; P3/P5 reports; extended desktop mock |
| 2026-12-10 | D-019 | P3 / P5 | Add a brief preparing state and quiet ready chime before presentation/voice starts; ask two context questions before the tour even when an emphasis is selected; expand to six boundary check-ins covering clarity, depth and pace; allow occasional light humour in narration; reduce the pointer to a single glowing arrow with no label, ring or dot and make it glide smoothly instead of snapping. | Owner refinement prompt; P3/P5 reports; extended desktop mock |
| 2026-12-10 | D-020 | P5 / P3 | Remove Professional Quick View from the home landing choices; keep independent browsing and Explore with Nupa. Explore with Nupa opens the same unified full-tour panel as Presentation, with emphasis, estimate, one microphone disclosure and Start voice tour / Use text instead / Not now. Quick View remains available from the top navigation and direct route. | Owner home-entry prompt; P5 report; local panel check |

## Handoff checklist (every phase)
- [ ] Update dashboard, task statuses and phase completion record.
- [ ] Attach exact commit references, test commands, results and sanitized evidence paths.
- [ ] Record failed tests, limitations, unresolved dependencies and owner actions in registers.
- [ ] Note changes to requirements with rationale; do not silently delete scope.
- [ ] Commit tracker alongside phase work; use that version for the next phase prompt.

## Phase prompt contract
Use one prompt per phase: "Read `docs/nour-os-master-implementation.md` at the current branch. Execute P[n] only, including its task register and acceptance gates. Reconcile newer code, solve blockers independently, validate, update this master and commit the phase checkpoint. Report completion or unavoidable owner action with evidence. Do not start P[n+1] or deploy production without separate authorization."
Actual phase-specific prompts will be supplied separately; this contract does not initiate any work.
