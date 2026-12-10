# Nour OS & Nupa — Phase completion roadmap

- **Updated:** 2026-12-09
- **Repository:** `feature/nupa-interactive-agent`
- **Planning baseline:** source candidate `941cf17568820e919a74e1af3b3d598dda821468`; documentation checkpoint `35f2fbfbc711b942c0d263e2027596846fe46da0`
- **Purpose:** Sequence the remaining work needed to satisfy the nine-phase master. This is a plan only; it does not authorize implementation phases, provider calls, external writes, push, merge, or deployment.

## Current position

| Phase | Current evidence-based status | What remains before phase sign-off |
|---|---|---|
| **P1 — Current state** | **COMPLETE** | No remaining P1 gate recorded. Preserve its dated evidence as a baseline, not a claim about later production state. |
| **P2 — Conversation reliability** | **IN PROGRESS; real-provider/device acceptance blocked** | Reproduce/assess the original issue where feasible; complete controlled provider comparison, required normal/fault sample, latency and failure reporting, and physical audio acceptance. |
| **P3 — Presentation/context** | **IN PROGRESS; source/local coverage present** | Close the held-out intent thresholds, full-scope/skip/resume and continuity acceptance; real speech progression remains dependent on P2 authorization and device evidence. |
| **P4 — Professional content/evidence** | **NOT STARTED** | Audit and approve claims, contribution boundaries, maturity, outcomes, genuine artifacts, EN/FR consistency, résumé and case-study content. |
| **P5 — Visitor experience** | **IN PROGRESS; implementation present** | Finish end-to-end recap actions and continuity, cross-device deep links, and applicable accessibility acceptance. P4's approved content should feed final visitor copy. |
| **P6 — Contact/operations** | **IN PROGRESS; isolated gates pass** | Close owner/legal/OAuth readiness decisions. No live service activation is implied by local tests. |
| **P7 — Technical refinement** | **IN PROGRESS; source/local work present** | Obtain a hosted CI result, verify headers in an authorized preview, complete historical-artifact review and manual/device accessibility checks. |
| **P8 — Comprehensive validation** | **BLOCKED; local/mock validation complete** | Re-run the complete matrix on the final integrated candidate after P2–P7 acceptance; close G8.1 and any other release-critical limitations. |
| **P9 — Release preparation** | **NOT STARTED** | Prepare a candidate-specific compatibility, rollout, monitoring and rollback plan; obtain separate production authorization before any deployment. |

Implementation status is not phase completion. A task can have code and passing local tests while its mandatory provider, owner, hosted, device or production gate remains open.

## Recommended sequence

### 0. Keep the records synchronized

The canonical Markdown tracker and this roadmap are the working status records. The supplied Word tracker preserves its initial scope pages and now has a dated status addendum; the supplied Markdown tracker is synced to the current canonical tracker. Keep the Phase 8 report linked and preserve the exact tested SHA. Reconcile the dashboard whenever a phase status changes.

### 1. Resolve owner-dependent prerequisites without making external calls

Before scheduling gated tests, collect decisions and evidence:

- **P2 provider authorization:** obtain a fresh, time-limited test authorization. Independently verify the approved non-production key's project, remaining spend headroom and provider-enforced aggregate hard stop, including outstanding reservations and uncertain usage. The previous authorization window expired and the prior checks did not establish these controls. **If any control is uncertain, make no provider call.**
- **P4 evidence:** request only the specific missing owner confirmations or authorized artifacts needed to distinguish individual contribution from team/system scope, validate outcomes, maturity, dates and public-safe claims. Do not invent facts or screenshots.
- **P6 legal/integration:** obtain the required counsel decision on the current policy version and owner decisions for OAuth Testing/External durability or any capability activation. Preserve all production flags until separately approved.
- **P5/P7 accessibility and devices:** identify available desktop/mobile browsers, physical devices, assistive technology and a participant for any manual session.
- **P7 hosted/preview:** decide whether/when an authorized hosted workflow or preview can be run. Do not push solely to manufacture CI evidence; do not probe production for header evidence.

These are prerequisites, not approval to use credentials or mutate external systems.

### 2. Recommended next implementation: start P4, if separately authorized

P4 is the unstarted content-implementation phase (P9 is also unstarted but is downstream release preparation), and its approved content is a dependency for final P5 acceptance. It can begin with a source/evidence inventory without provider access. Before changing public content:

1. Inventory each of the five projects against P4.03: problem, solution, Nour's contribution, team scope, maturity, intended versus measured value, outcomes and limitations.
2. Trace each public claim to a source or mark it for owner confirmation; inventory authentic, sanitized screenshots/demos/outputs and their permissions.
3. Decide and document the Nupa case-study placement and approval. The existing route is not, by itself, a P4 owner-approved case study.
4. Reconcile English/French sources, résumé facts, links and the knowledge corpus; add validation for any demonstrated conflicts or stale derived content.
5. Record owner requests and evidence boundaries. Do not fabricate missing proof.

**Exit:** G4.1–G4.4 have evidence and owner approvals where required; every public claim and artifact is traceable and accurately labeled. If evidence is unavailable, record a specific blocker rather than marking the task complete.

Because the master requires phase-specific authorization, this roadmap does not itself start P4. If a safe P2 provider window becomes available first, completing P2 before P3's voice-dependent acceptance is also a valid priority.

### 3. Close P2, then P3

**P2:** only after the step 1 controls are verified, run the authorized, isolated provider plan. The master calls for 120 controlled normal provider turns plus separate fault/interruption and extended unscripted cases. Capture sample size, outcome/failure categories, endpoint configuration, speech-end-to-audible latency p50/p95/worst, and measured spend. Compare endpoint configurations without changing production flags. Schedule physical audio-device acceptance separately. Do not treat local Worker latency as provider latency or Worker-side estimates as a provider-enforced spend cap.

**P3:** complete deterministic held-out bilingual evaluation against G3.2 (initiative, unnecessary movement and explicit no-move outcomes); retain the existing 18/18 Phase 8 result as a small local rules sample, not model acceptance. Reconfirm all advertised presentation scopes, exclusions, pivots, skip/cancel/resume, visual destinations and accurate recap coverage. Exercise voice progression only after P2's controls and device plan are in place.

**Exit:** all applicable G2 and G3 gates pass with correlated traces and an exact candidate SHA, or remain explicitly blocked with an owner action. Do not close voice-dependent gates based on headless mocks.

### 4. Finish P5 using P4-approved content

Build on the existing Quick View, recap, copy/download, continuity storage and deep-link implementation:

- Complete a browser journey for recap copy and local download; verify claims, interests and covered/recommended distinctions.
- Test completed-recap restoration and active-tour interruption/reload/resume separately; test voice exhaustion and text continuation where authorized.
- Exercise the overview, experience, project, workflow and case-study links on supported desktop and mobile layouts.
- Complete the keyboard/focus, manual contrast, zoom and assistive-technology checks that can be performed with the available environment.

**Exit:** all G5.1–G5.4 evidence is recorded; no invented recap claims, profiling, accidental writes or misleading unavailable capabilities.

### 5. Close P6 owner-dependent readiness

Retain the passing isolated mock/authorization tests. Reconcile the latest production capability matrix and interface copy with live flags only through authorized read-only evidence. Complete the counsel/OAuth owner decisions. If any synthetic external integration test is later authorized, use a dedicated test tenant/account, bounded data, explicit cleanup/reconciliation and a separate approval; do not use production visitors or infer permission from code.

**Exit:** G6.1–G6.4 remain supported by current isolated evidence, all required legal/owner decisions are documented, and no unapproved capability has been activated.

### 6. Close P7 technical and accessibility evidence

- Obtain a hosted run of the read-only CI workflow through an authorized branch/PR process; verify it invokes no provider, production secret or deployment step.
- Verify Pages/Worker headers and CSP on an authorized preview/edge environment; record the exact URL, response and candidate. Do not substitute local `_headers` checks for edge evidence.
- Complete the historical public-artifact privacy review without deleting or rewriting history as a shortcut.
- Resolve the 113 Phase 8 axe-incomplete contrast findings manually; complete keyboard/focus, screen-reader, 200% zoom, reduced-motion, orientation and physical-device checks that apply.

**Exit:** G7.1–G7.4 have current evidence or an explicitly approved non-applicable reason. Hosted CI, live headers and manual/device accessibility must not be described as locally validated.

### 7. Re-run P8 on the integrated candidate

After P2–P7 tasks and required earlier-phase gates are closed, run the complete P8 matrix on one exact SHA: root/content/legal, Worker build/unit/API, retrieval, security/privacy/booking/CRM/budget/lease, held-out bilingual cases, browser journeys/faults, accessibility, and all approved integration tests. Record sample sizes, p50/p95/worst, failures, spend, estimates versus measurements and raw/sanitized artifact paths. Update I-001–I-007 and the master before evaluating G8.1–G8.4.

**Exit:** every mandatory earlier-phase requirement is satisfied or has an explicitly approved disposition; no hidden blocker or silent waiver. A prior local/mock pass does not replace reruns on the final candidate.

### 8. Start P9 only after P8 and separate authorization

Prepare a candidate-specific Pages/Worker compatibility record, migration/secret/flag audit, staged rollout, monitoring thresholds, rollback plan and post-deploy smoke matrix. Obtain explicit, separate production authorization before any merge or deployment. If that authorization is not granted, keep deployment tasks blocked and report the exact readiness boundary rather than claiming a production release.

## Definition of “fully complete”

For each phase:

1. Every task has a truthful status (implemented, validated at a named scope, blocked, or not started) and evidence.
2. Every mandatory completion gate is checked only when its stated acceptance level is met.
3. The phase report records baseline and candidate SHAs, commands, outcomes, limitations, artifacts and owner actions.
4. Cross-phase issues are resolved or have an explicit approved disposition; there are no silent waivers.
5. Provider, hosted, device, live-edge and production evidence are distinguished from local/mock/headless tests.
6. The phase is committed locally; push, merge, external writes and deployment occur only with their separate authorization.

**Immediate decision:** authorize P4's evidence/content audit as the next safe implementation phase if no verified P2 provider window is available. Otherwise, complete the P2 provider/device acceptance first, then P3. In either case, P8 and P9 remain downstream gates; neither is complete today.
