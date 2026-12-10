# Phase 4 — professional content and evidence

- **Date:** 2026-12-09
- **Branch:** `feature/nupa-interactive-agent`
- **Starting baseline:** `941cf17568820e919a74e1af3b3d598dda821468`
- **Implementation checkpoint:** `4deb5c6706883f8ebabc5498569f20a78c55eb82` (local, not pushed)
- **Owner-approval checkpoint:** `89d70f2e97e2158d51f7484aa7d564eb4a1b0d73` (local, not pushed)
- **Status:** COMPLETE — owner-approved facts, contribution boundaries and case study; source and local validation passed
- **Scope:** P4.01–P4.06. No invented facts or outcomes. The owner approved the existing illustrative covers, confirmed the career metrics and project contribution statements, and confirmed that Nupa was developed and deployed as a restricted private beta. No provider, external write, push, merge or deployment was performed by this phase.

## Outcome

The portfolio now labels the boundary between source-described work and measured outcomes, applies that label to all five project overviews and the Professional Quick View, and exposes a public-safe Nupa case study with explicit architecture, presentation, contact, spending and evidence limits. Stable career facts and project evidence records are centralized so the site, résumé references, presentation copy and knowledge corpus can be checked for drift.

The owner has now confirmed the four career metrics and the five project contribution/scope statements, approved the Nupa case study, approved the existing illustrative covers, and confirmed the “developed and deployed” Nupa wording. No new screenshot or demo files were supplied, so no product capture is presented as evidence. P4 is complete at the documented public-content scope.

## Task record

| ID | Requirement | Status | Evidence and remaining work |
|---|---|---|---|
| P4.01 | Evaluate a Nour OS/Nupa case study as a sixth project or separate section; preserve the five-project structure unless justified. | **COMPLETE — decision recorded** | Keep five projects and the separate `/case-study/nour-os-nupa` visitor section. Nupa is a system/site case study, not a client project; adding it as a sixth project would blur the selected-work taxonomy. |
| P4.02 | Write a public-safe case study of purpose, architecture, context, presentation, contact, spending and authorization safeguards. | **COMPLETE — owner approved** | `src/data/case-study.js` contains six bilingual sections: independent website, architecture/boundaries, navigation/presentation, Contact/first-party confirmation, spending/authorization controls, and evidence limits. It uses repository-verifiable implementation facts and the owner-confirmed “developed and deployed” statement, while avoiding current-live-session, adoption and measured-outcome claims. |
| P4.03 | Audit all five projects: problem, solution, value, personal contribution, maturity, demonstrated functionality, outcomes and limitations. | **COMPLETE — owner confirmed** | `src/data/project-evidence.js` records source status, contribution scope, measured-outcome status and the approved illustrative-artifact decision. The public overview labels “Intended business value” and shows a source/evidence note. The owner confirmed the five contribution/scope statements. |
| P4.04 | Integrate actual sanitized screenshots, demos, outputs or links where authorized; retain aesthetic covers and interactive workflows. | **COMPLETE — owner approved illustrative covers** | No new sanitized capture or demo file was supplied. The owner approved keeping the existing illustrative covers and conceptual workflows. They remain labeled as illustrative; no archived or invented artifact was substituted. |
| P4.05 | Centralize stable professional facts, project/evidence IDs and EN/FR content; derive grounding, presentation summaries and project-fit metadata where practical. | **COMPLETE** | `src/data/professional-facts.js` centralizes the four displayed career metrics; `profile.js` and `journey.js` consume them. `src/data/project-evidence.js` supplies evidence labels and source references. `src/data/case-study.js` supplies the case study. The knowledge build emits 119 chunks, including five evidence chunks and six Nupa case-study chunks. |
| P4.06 | Add validation for conflicts, translations, broken links, stale corpus, unsupported claims and target references; verify résumé consistency; flag facts needing owner confirmation. | **COMPLETE — owner-confirmed discrepancies resolved** | Root validation has **387 checks**, including evidence records, bilingual notes, source-file existence, intended-value labeling, no project outcome metrics, case-study topic/source coverage, owner-confirmed deployment wording, no measured outcome claims, corpus evidence/case-study chunk presence, and corpus/entities hash agreement. Retrieval tests assert evidence and case-study chunks are retrievable. The résumé’s Nupa “developed and deployed” wording and the four career metrics were confirmed by the owner; the AI Customer Communications page was aligned to “release preparation.” |

## Project audit

| Project | Public contribution basis | Maturity / outcome boundary | Authorized artifact | Owner confirmation needed |
|---|---|---|---|---|
| **Customer Acquisition** | Nour worked across target/qualification/follow-up logic and parts of the demo follow-up engine within a wider H2Ops acquisition workflow. | Process description; value statements are intended operating benefits. No measured client result is claimed. | None; cover is illustrative. | Confirm contribution wording, whether any sanitized demo/output may be shown, and whether any outcome should be published. |
| **Dispatch** | Nour built/refined public intake, validation and confirmation-reference flow; coverage, contractor activation and offer/confirmation were wider-system work. | Process description; “not a verified live integration” is stated. No measured dispatch result is claimed. | None; cover is illustrative. | Confirm intake-to-queue scope and whether live or sanitized screenshots are authorized. |
| **AI Customer Communications** | Nour led planning, rules, implementation/testing of voice and SMS workflows through **release preparation** (corrected from “shipping” to match the résumé). | Separate workflows within one communication system; no call recording, live-system or measured-response claim. | None; cover is illustrative. | Confirm release status, project ownership wording and any authorized artifacts. |
| **B.R.A.I.N.** | Nour worked across the operating-library structure and assistant experience; the library and retrieval prototype remained separate systems. | Complementary systems; no automatic synchronization or measured adoption is claimed. | None; cover is illustrative. | Confirm system boundaries and whether any sanitized knowledge/assistant output may be shown. |
| **Safiy-Agent** | Local-first assistant work; provenance is the open-source Meeting Transcriber project. | Description does not claim current production deployment, customer adoption or measured productivity. | None; cover is illustrative. | Confirm beta/release status and whether any sanitized output may be shown. |

## Résumé consistency findings

The one-page résumé was read locally for this audit; its content is not added to the public site. Four displayed career facts are consistent across the résumé, profile and Journey copy:

- `$400K+` individual sales at Browns.
- `10+` associates trained.
- `15%` team sales growth.
- Highest qualified leads in a two-week period.

**Owner confirmations recorded 2026-12-09:**

1. The four career metrics and five project contribution/scope statements are confirmed accurate. The AI Customer Communications boundary remains “release preparation,” matching the résumé.
2. Nupa is to remain described as **developed and deployed**. The public case study now records that owner-confirmed statement and limits it to a restricted private beta; it does not assert current availability or measured outcomes.
3. The Nupa case study is approved as public copy.
4. The existing illustrative covers and conceptual workflows are approved; no new sanitized screenshot/demo files were supplied, so none is presented.

The résumé’s project bullets align with the five public project descriptions: Customer Acquisition (components), AI Customer Communications (planning through release preparation), Safiy-Agent (local-first imports/retrieval and beta preparation), Dispatch (intake/validation/references) and B.R.A.I.N. (separate knowledge-assistant prototype).

## Validation evidence

| Check | Result | Boundary |
|---|---|---|
| `npm run validate` | **387/387 passed** (was 339 before P4) | Source/content/build validation. Includes P4 evidence and case-study checks. |
| `npm --prefix ai-nour run build:knowledge` | **119 chunks**; content hash `d05808ecef401eb4` | Local generated corpus; timestamp metadata restored separately to avoid noise. |
| `npm --prefix ai-nour test` | **293/293 passed** | Full isolated Worker suite, including the new evidence/case-study retrieval test and P2 matrix. Mocks/fixtures only. |
| `npm --prefix ai-nour run retrieval` | 55 queries; top-1 **0.8364**, top-3 **1.0000**, MRR **0.9152**, 0 misses | Deterministic corpus only. New evidence/case-study chunks are searchable. |
| Evidence retrieval probes | `acquisition:evidence` first for an evidence query; `case-study:nupa:4` first for spending/authorization; `case-study:nupa:1` first for architecture | Local deterministic retrieval; not model-quality evaluation. |
| `node --test tests/retrieval.test.mjs` | Passed (includes new evidence/case-study assertions) | No provider or network call. |
| `npm run test:browser-smoke` | Passed; 5 profiles, 30 page measurements, 25 project cases; 0 page errors/unexpected requests | Headless Chromium mocks; not device or provider acceptance. |
| Extended `test-nupa-desktop` + mobile workflows | Passed; the updated case-study boundary copy and evidence panel render without errors across the tested layouts | Mock/headless only. |
| `npm run test:a11y-smoke` | 0 axe violations in 6 states; 112 contrast findings remain `incomplete` | Automated scope only; manual contrast/device/screen-reader checks remain open. |

## Gate status

| Gate | Status | Evidence / remaining work |
|---|---|---|
| G4.1 — public evidence authentic, authorized and accurately labeled; no fabricated metrics, screenshots, testimonials or deployment claims | **PASS** | The owner confirmed the metrics and contribution statements, approved the case study and approved the illustrative covers. No product capture is presented as evidence. The owner-confirmed deployment statement is labeled as a restricted private beta, not a current-availability or measured-outcome claim. |
| G4.2 — each project distinguishes Nour’s work from team/system scope and intended from measured value | **PASS** | Contribution blocks include Problem/What I did/Scope in EN/FR; the value panel is labeled “Intended business value”; evidence notes state the process/outcome boundary. The owner confirmed the five contribution/scope statements. |
| G4.3 — Nupa retrieves and displays relevant approved evidence and explains its own public architecture | **PASS — local retrieval** | Evidence and case-study chunks are in the corpus and rank first in deterministic probes; the case-study facts are owner-approved. Live model responses are not evaluated. |
| G4.4 — EN/FR sources and derived content agree; unresolved fact/evidence requests are tracked, not guessed | **PASS** | Validation checks bilingual evidence notes, case-study section parity and source references. The résumé/deployment wording, metrics and AI Customer Communications boundary were confirmed rather than guessed. |

## Owner decisions recorded

1. Four career metrics and five project contribution/scope statements: **confirmed**.
2. Nupa deployment wording: **keep “developed and deployed”**; public copy limits it to a restricted private beta and does not claim current availability.
3. Nupa case study: **approved**.
4. Illustrative covers/conceptual workflows: **approved**; no new artifact files supplied.
5. AI Customer Communications: **release preparation** boundary confirmed.

No further P4 implementation or owner action is required for the documented public-content scope. A future artifact addition would need separate authorization and a new evidence update.

## Decision

**P4 is COMPLETE** at the documented public-content scope. The owner-approved facts and case study are recorded, local validation passes, and no provider, external write, merge or deployment was performed by this phase.
