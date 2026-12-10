# Nour OS & Nupa — Phase completion roadmap

- **Updated:** 2026-12-09
- **Repository:** `feature/nupa-interactive-agent`
- **Planning baseline:** source candidate `941cf17568820e919a74e1af3b3d598dda821468`; P4/P2 implementation checkpoint `4deb5c6706883f8ebabc5498569f20a78c55eb82`; P4 owner approval `89d70f2e97e2158d51f7484aa7d564eb4a1b0d73`; P5/P3 local acceptance `66d8205dfc232da4dba5da1a8ee6890daa1180ef`; earlier documentation checkpoint `35f2fbfbc711b942c0d263e2027596846fe46da0`
- **Purpose:** Sequence the remaining work needed to satisfy the nine-phase master. This is a plan only; it does not authorize implementation phases, provider calls, external writes, push, merge, or deployment.

## Current position

| Phase | Current evidence-based status | What remains before phase sign-off |
|---|---|---|
| **P1 — Current state** | **COMPLETE** | No remaining P1 gate recorded. Preserve its dated evidence as a baseline, not a claim about later production state. |
| **P2 — Conversation reliability** | **IN PROGRESS; owner-run testing deferred** | Owner runs the local provider/device checklist with verified spend controls; record latency, failures, interruption/recovery and safety evidence. |
| **P3 — Presentation/context** | **IN PROGRESS; local gates pass; voice deferred** | G3.1/G3.2 pass locally; G3.3/G3.4 close only after owner-run P2 voice/device acceptance. P3.04/P3.06 model/voice timing subcases remain deferred. |
| **P4 — Professional content/evidence** | **COMPLETE** | Owner confirmed the metrics and contribution boundaries, approved the case study and illustrative covers, and confirmed the “developed and deployed” Nupa wording. |
| **P5 — Visitor experience** | **COMPLETE — local browser scope** | Recap copy/download, active-tour reload/resume, desktop/mobile deep links and accessibility-source checks pass. Voice-exhaustion presentation continuation is deferred with P2. |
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

### 2. P4 is complete; use its approved facts in P5

P4 now has owner-approved metrics, contribution boundaries, a public-safe Nupa case study, illustrative-cover approval and source-labeled project evidence. The case study records the owner-confirmed “developed and deployed” restricted-beta wording without claiming current availability or measured outcomes. Keep those labels intact; any future screenshot/demo addition needs separate authorization and an evidence update.

**Next:** P5 final content and journey acceptance can use the approved P4 facts. If a safe P2 provider window becomes available, completing P2 before P3’s voice-dependent acceptance remains the other priority.

### 3. Close P2, then P3

**P2:** the owner has deferred this to a local test using [`phase-02-owner-test-checklist.md`](phase-02-owner-test-checklist.md). When run, use the verified provider window/controls, capture sample size, outcome/failure categories, endpoint configuration, speech-end-to-audible latency p50/p95/worst, and measured spend. Compare endpoint configurations without changing production flags. Do not treat local Worker latency as provider latency or Worker-side estimates as a provider-enforced spend cap. Until the results are recorded, P2 remains open.

**P3:** local G3.1/G3.2 acceptance is complete with a 63-case held-out evaluation and all thresholds passing. Reconfirm the remaining voice-dependent G3.3/G3.4 evidence during the owner-run P2 session; no further deterministic/local P3 implementation is outstanding.

**Exit:** all applicable G2 and G3 gates pass with correlated traces and an exact candidate SHA, or remain explicitly blocked with an owner action. Do not close voice-dependent gates based on headless mocks.

### 4. P5 is complete locally; retain its evidence

P5 now verifies recap copy/download, recap reload, active text-tour reload/resume, desktop legacy aliases and mobile Quick View/case-study routes. P4-approved content is in use. Voice-exhaustion presentation continuation is the only deferred subcase and is covered by the owner-run P2 checklist. Any future accessibility/device finding should be logged under P7 rather than reopening P5 without a defect.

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

**Immediate owner action:** run the P2 local checklist when ready and record the results; that also closes the deferred P3 voice gates and the P5 voice-exhaustion subcase. P4 and P5 are complete locally. Next implementation focus is P6/P7 evidence, then P8 on the integrated candidate; P9 remains gated.
