# Phase 4 — professional content and evidence

- **Date:** 2026-12-09
- **Branch:** `feature/nupa-interactive-agent`
- **Starting baseline:** `941cf17568820e919a74e1af3b3d598dda821468`
- **Implementation checkpoint:** `4deb5c6706883f8ebabc5498569f20a78c55eb82` (local, not pushed)
- **Status:** IMPLEMENTED / OWNER EVIDENCE PENDING — source and local validation complete; public authorization and fact confirmation remain open
- **Scope:** P4.01–P4.06. No invented facts, screenshots, outcomes or deployment claims. No provider, external write, push, merge or deployment.

## Outcome

The portfolio now labels the boundary between source-described work and measured outcomes, applies that label to all five project overviews and the Professional Quick View, and exposes a public-safe Nupa case study with explicit architecture, presentation, contact, spending and evidence limits. Stable career facts and project evidence records are centralized so the site, résumé references, presentation copy and knowledge corpus can be checked for drift.

The implementation does **not** close P4. Owner confirmation is still required for contribution boundaries, the professional metrics, the Nupa résumé wording and any authentic artifacts. The repository contains no owner-approved product screenshots or demos, so the active covers remain illustrative.

## Task record

| ID | Requirement | Status | Evidence and remaining work |
|---|---|---|---|
| P4.01 | Evaluate a Nour OS/Nupa case study as a sixth project or separate section; preserve the five-project structure unless justified. | **IMPLEMENTED** | Decision: keep five projects and use the existing separate `/case-study/nour-os-nupa` visitor section. Nupa is a system/site case study, not a client project; adding it as a sixth project would blur the selected-work taxonomy. |
| P4.02 | Write a public-safe case study of purpose, architecture, context, presentation, contact, spending and authorization safeguards. | **IMPLEMENTED — owner approval pending** | `src/data/case-study.js` contains six bilingual sections: independent website, architecture/boundaries, navigation/presentation, Contact/first-party confirmation, spending/authorization controls, and evidence limits. It uses repository-verifiable implementation facts and explicitly avoids live-session, deployment, adoption and measured-outcome claims. |
| P4.03 | Audit all five projects: problem, solution, value, personal contribution, maturity, demonstrated functionality, outcomes and limitations. | **IMPLEMENTED — owner confirmation pending** | `src/data/project-evidence.js` records source status, contribution scope, measured-outcome status and empty authorized-artifact lists for each project. The public overview now labels “Intended business value” and shows a source/evidence note. The audit table below lists the remaining owner confirmations. |
| P4.04 | Integrate actual sanitized screenshots, demos, outputs or links where authorized; retain aesthetic covers and interactive workflows. | **NOT APPLICABLE WITHOUT AUTHORIZATION** | No authentic product capture or artifact permission was supplied. Active covers and conceptual workflow graphics remain illustrative and are now labeled as such. Do not substitute archived or invented artifacts. |
| P4.05 | Centralize stable professional facts, project/evidence IDs and EN/FR content; derive grounding, presentation summaries and project-fit metadata where practical. | **IMPLEMENTED** | `src/data/professional-facts.js` centralizes the four displayed career metrics; `profile.js` and `journey.js` consume them. `src/data/project-evidence.js` supplies evidence labels and source references. `src/data/case-study.js` supplies the case study. The knowledge build now emits 119 chunks, including five evidence chunks and six Nupa case-study chunks. |
| P4.06 | Add validation for conflicts, translations, broken links, stale corpus, unsupported claims and target references; verify résumé consistency; flag facts needing owner confirmation. | **IMPLEMENTED — findings tracked** | Root validation now has **387 checks**: evidence records, bilingual notes, source-file existence, intended-value labeling, no project outcome metrics, case-study topic/source coverage, no measured/deployment claims, corpus evidence/case-study chunk presence, and corpus/entities hash agreement. Retrieval tests assert evidence and case-study chunks are retrievable. The résumé audit found one unresolved deployment wording conflict and owner-reported metrics; see below. |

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

Two items need owner confirmation:

1. **Nupa deployment wording.** The résumé says Nupa was “developed and deployed,” while the public case study deliberately does not claim a deployment state. Confirm whether a deployment occurred, and either provide the approved public wording or revise the résumé. Do not add a deployment claim to the site based only on the résumé.
2. **Project release wording.** The AI Customer Communications page previously said the project was owned “through shipping.” It now says “through release preparation,” matching the résumé. Confirm that this is the accurate boundary.

The résumé’s project bullets otherwise align with the five public project descriptions: Customer Acquisition (components), AI Customer Communications (planning through release preparation), Safiy-Agent (local-first imports/retrieval and beta preparation), Dispatch (intake/validation/references) and B.R.A.I.N. (separate knowledge-assistant prototype).

## Validation evidence

| Check | Result | Boundary |
|---|---|---|
| `npm run validate` | **387/387 passed** (was 339 before P4) | Source/content/build validation. Includes P4 evidence and case-study checks. |
| `npm --prefix ai-nour run build:knowledge` | **119 chunks**; content hash `dd72afa1fec9a22b` | Local generated corpus; timestamp metadata restored separately to avoid noise. |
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
| G4.1 — public evidence authentic, authorized and accurately labeled; no fabricated metrics, screenshots, testimonials or deployment claims | **PARTIAL — owner approval pending** | Public copy is now source-labeled; no artifact is presented as a live capture; no project outcome metric is claimed. Owner must confirm the metrics/contribution wording and approve the case study and any future artifacts. |
| G4.2 — each project distinguishes Nour’s work from team/system scope and intended from measured value | **PARTIAL — owner confirmation pending** | Contribution blocks include Problem/What I did/Scope in EN/FR; the value panel is labeled “Intended business value”; project evidence notes state the process/outcome boundary. Owner confirmation of the contribution boundaries is still required. |
| G4.3 — Nupa retrieves and displays relevant approved evidence and explains its own public architecture | **LOCAL PASS** | Evidence and case-study chunks are in the corpus and rank first in deterministic probes. Live model responses are not evaluated; “approved” remains owner-dependent for the facts. |
| G4.4 — EN/FR sources and derived content agree; unresolved fact/evidence requests are tracked, not guessed | **PARTIAL** | Validation checks bilingual evidence notes, case-study section parity and source references. The résumé/deployment wording conflict and metric confirmations are recorded as owner actions rather than guessed. |

## Owner actions required

1. Confirm or correct the four career metrics and the five project contribution/scope statements.
2. Confirm whether Nupa was deployed; approve consistent public and résumé wording.
3. Confirm the AI Customer Communications boundary: release preparation versus a shipped release.
4. Approve the Nupa case study as public copy, or mark specific sections for revision.
5. Authorize any authentic sanitized screenshots/demos/outputs, or confirm that covers remain illustrative.
6. Confirm the résumé itself is current and approve the corrections above before regenerating it.

Until these actions are completed, keep P4 **IMPLEMENTED / OWNER EVIDENCE PENDING**; do not mark G4.1, G4.2 or G4.4 complete, and do not add invented evidence.

## Decision

P4 implementation and local validation are complete. Public evidence remains owner-gated; no deployment, provider call, external write, merge or Phase 5 work is authorized by this record.
