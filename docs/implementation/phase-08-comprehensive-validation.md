# Phase 8 — Comprehensive validation

- **Date:** 2026-12-09
- **Branch:** `feature/nupa-interactive-agent`
- **Baseline:** `fa6a55dca668e57ea8e756931e9ab602bdaa0f0c`
- **Source candidate:** `941cf17568820e919a74e1af3b3d598dda821468` (`fix: adapt complete tours to visitor interests`)
- **Status:** Local/mock validation complete; **blocked for release readiness**
- **Scope:** P8.01–P8.06 and G8.1–G8.4. No provider calls, production probes or writes, push, merge, deployment, or Phase 9.

## Outcome

The local, synthetic-data and headless validation runs passed after fixes. The candidate repairs a complete-tour interest adaptation defect: an explicitly requested project becomes the next complete stop without shortening the remaining itinerary. French interest wording is also captured. Regression tests cover the adaptation, and the extended mock browser journey verifies the Knowledge/Safiy segment, interest recap, recap restoration after reload, and project deep link.

The candidate is **not release-ready**. Hosted CI, current provider acceptance, physical-device/audio acceptance, live/preview header propagation, and manual accessibility checks remain unverified. Earlier-phase acceptance gates remain open; this report does not waive them or authorize Phase 9.

## Current revision addendum — 2026-12-10

The results below predate the owner's one-tour presentation revision and the later check-in/attention refinements. The current local contract is one **37-step full portfolio tour** with a preparing state and ready chime, two opening context questions, six boundary check-ins, reply chips, a one-line four-stage rail/status, in-place text fade, element-only spotlight/caption, a single glowing pointer that glides between targets, and an answer-only **Open in portfolio** source link (refinement `b3e670afc59f3046796bb080af06b37822f931e3`; UI refinement `c4ed612`; intake/voice-cue refinement `2328f60`; answer-only source-link refinement `6a30075`; unified home/tour panel `a3bc4a5`). Current local evidence: root validation **388/388**; Worker tests **302/302**; held-out Phase 3 rules **63 cases** with all thresholds passing; extended desktop one-tour/intake/text-fade/rail/source-link/summary journey passed; mobile portfolio passed across five profiles; axe **0 violations** with 112 contrast checks `incomplete`.

This addendum does **not** close P8. Final P8 release acceptance still depends on the owner-run P2/P3 voice/device evidence, actual Cloudflare edge/header propagation, and physical screen-reader/phone checks carried into P9. No provider call or production action was made.

## Evidence boundary

The source candidate SHA above is the exact code checkpoint tested. Browser and API runs used local fixtures, mock providers and isolated local D1 state. Ignored raw artifacts are under `dist/audit/phase8/`; root browser/a11y artifacts are under `dist/audit/mobile-portfolio/` and `dist/audit/accessibility/`. These local files are not part of the repository checkpoint and may not accompany a clone.

No real provider request or billable provider operation was made. No hosted Actions result, production/preview edge request, external Calendar/CRM/email write, physical phone/browser, or audio-device run was performed. Local elapsed times below are not estimates of network, provider, hosted, or production latency.

## P8 task results

| Task | Result | Evidence and boundary |
|---|---|---|
| **P8.01 — integrated suites** | **Validated — local/mock** | Root validation 339/339; legal validation 72/72 (2,994 words); Worker build passed; Worker tests 288/288; local mock-provider/D1 API 23/23; deterministic retrieval 55 queries with top-3 1.0000. The Worker tests cover isolated auth, consent/privacy, CRM, booking, leases, budgets, idempotency and failure handling. Credential-file standalone server scripts and external-provider suites were not run. |
| **P8.02 — resilience/fault injection** | **Validated — local/mock/headless** | Worker/API and browser mocks passed for selected auth/ownership, duplicate/replay, cancellation, stale context, endpointing, transition, retry/failure, and budget/lease scenarios. This is not real-provider, production, or physical-audio fault evidence. |
| **P8.03 — held-out intents and destinations** | **Partial — deterministic/headless** | Held-out local rules: 18/18 (10 visual, 8 professional-fit; 9 English, 9 French). Browser action harness returned verified for all 67 catalogued actions (six sections, six Journey chapters and five projects/flows). Quick View and case-study routes rendered and linked in browser mocks. These are not LLM-quality results or one uninterrupted 37-step visitor tour. |
| **P8.04 — live provider** | **Blocked** | No provider call was made. The prior authorization window expired, and the selected project/key provenance plus independently verifiable provider-enforced spend headroom/hard boundary were not established. Real-provider quality, latency, endpoint comparison and cost therefore remain unknown. |
| **P8.05 — browser/device/accessibility** | **Partial — headless only** | Headless Chromium responsive/workflow and six-state axe runs passed with zero axe violations. No Safari/Aside, physical iPhone/Android, audio device, screen reader, manual contrast or 200% zoom evidence. |
| **P8.06 — visitor journey** | **Partial — local/mock/headless** | Extended mock text-tour journey, two-question intake, interest adaptation, recap/reload and selected deep links passed; Contact paths were mock-only. A route/action harness verified the 67 registered destinations. The current 37-step tour, six check-ins, rail, text fade, element spotlight/caption and summary handover pass in the extended mock, but this is not one continuous provider/device session; full provider/device acceptance and the cross-device link matrix remain open. |

## Validation results

| Command / check | Result | Measurement and boundary |
|---|---|---|
| `npm run validate` | **339 passed, 0 failed** | Root build/content/static validation; five projects and six chapters. |
| `npm run validate:legal` | **72 passed, 0 failed** | 2,994 total words (privacy EN 914, privacy FR 1,101, terms EN 449, terms FR 530; 3,000-word limit). |
| `npm --prefix ai-nour run build` | **Passed** | 108 knowledge chunks; content hash `be94058c3f3fa1c0`. |
| `npm --prefix ai-nour test` | **288 passed, 0 failed** | Node test runner: 285 top-level entries, with nested cases included in the total; synthetic/local mocks. |
| `npm --prefix ai-nour run retrieval` | **55/55 top-3; 0 misses** | Top-1 0.8364, top-3 1.0000, MRR 0.9182; deterministic corpus only. |
| Local API: `PHASE1_TEST_PORT=18895 PHASE1_TEST_RESULTS=../dist/audit/phase8/api-tests.json npm run test:api` (from `ai-nour/`) | **23 passed, 0 failed** | Isolated local Worker/D1 with mock providers; 35 measured loopback HTTP requests: p50 **7.017 ms**, p95 **38.894 ms**, worst **61.295 ms** (fetch plus response-body read). Real-provider requests **0**; provider spend **$0**. |
| `PHASE8_INTENT_RESULTS=dist/audit/phase8/heldout-intents.json node scripts/evaluate-phase8-intents.mjs` | **18 passed, 0 failed** | Local synchronous rule time: p50 **0.102 ms**, p95 **1.328 ms**, worst **1.328 ms**. No browser/network/provider calls; provider spend **$0**. Not end-to-end or model latency. |
| `npm run test:browser-smoke` | **Passed** | Headless Chromium; five viewport profiles, 30 responsive page measurements and 25 project cases. Navigation targets at least 44×44 px; zero page errors, unexpected requests or CSP violations. Bounded desktop mock smoke is not the extended journey. |
| `MOBILE_WORKFLOW_RESULTS=dist/audit/phase8/mobile-workflows node scripts/test-mobile-workflows.mjs` | **Passed** | Six responsive profiles × five projects = 30 project/profile cases; zero page errors or unexpected requests. |
| `NUPA_CONTEXT_RESULTS=dist/audit/phase8/contextual-mobile node scripts/test-contextual-mobile.mjs` | **Passed** | Four headless layouts; zero page errors or unexpected requests. |
| `TMPDIR=dist/tmp NUPA_PHASE23_RESULTS=dist/audit/phase8/nupa-mobile-fixes node scripts/test-nupa-mobile-fixes.mjs` | **Passed** | 12 viewport/interaction cases; zero page errors or unexpected requests. |
| `TMPDIR=dist/tmp NUPA_DESKTOP_RESULTS=dist/audit/phase8/nupa-desktop-extended node scripts/test-nupa-desktop.mjs` | **Passed** | Extended headless mock journey, selected-interest adaptation, recap persistence after reload, route/action verification, Quick View/case-study and Contact mocks. No real provider. |
| `npm run test:a11y-smoke` | **0 axe violations across 6 states** | 113 `color-contrast` node findings were `incomplete`, not passes or confirmed violations. Axe could not calculate layered/image/pseudo-element backgrounds or empty inputs. Zero page errors/unexpected requests. |
| Local device-proxy check (`npm run test:device-test-proxy`) | **Passed** | Loopback/TLS-path checks only; not a physical-device test. |

### Cost, failures, and estimates

- **Measured external provider spend:** $0; provider requests: 0. No billable or external-write operation was attempted.
- **Local/mock API latency:** as reported above, 35 loopback request samples. It excludes direct fetch checks and is not provider/hosted latency.
- **Intent-rule latency:** 18 local synchronous evaluations. It is not browser, model, provider, or end-to-end latency.
- **Provider cost/latency estimates:** not produced because no live configuration or usage sample was authorized/verified. Budget and reservation logic was exercised with synthetic usage in tests; those fixture calculations are not invoices or measured provider charges.
- **Failures:** the final reported suites had zero test failures. The axe incomplete contrast findings are unresolved manual checks, not test passes. Earlier exploratory runs exposed the complete-tour adaptation defect and a mobile map test with an invalid overflow assumption; both were corrected and the affected regressions passed. Desktop itinerary/recap assertions were aligned with current behavior.

## Security, privacy, integrations, budgets, and accessibility

- **Security/privacy (local scope):** tests exercised key/admin auth boundaries, owner isolation, consent-version enforcement, prompt/tool allowlists, privacy-safe error surfaces, no duplicate/replayed turns, and consent-scoped Contact behavior. These do not establish live edge/header propagation or production configuration.
- **Integrations (mock scope):** CRM/Sheets, Calendar, email, OAuth and Worker integration behavior is covered by isolated tests and mock fixtures. No real Google, CRM, Calendar, Resend, email, OAuth, or provider operation was made during this phase.
- **Budgets/leases (synthetic scope):** daily/monthly caps, held reservations, time-based fallback estimates, leases, idempotent settlement and retry behavior are covered by unit/integration fixtures. No real usage was billed.
- **Accessibility (automated scope):** six axe states had zero reported violations; 113 contrast findings remained incomplete. Responsive browser checks found 44 px minimum navigation targets. Screen reader, physical-device, keyboard/zoom and manual contrast acceptance remain open.
- **Security headers/CI:** source/local mocks and the checked-in policy were exercised. No hosted GitHub Actions result or live/preview Pages/Worker header propagation was verified.

## Completion gates and readiness

| Gate | Result |
|---|---|
| **G8.1 — earlier-phase gates satisfied or explicitly open** | **Partial.** Local suites pass; earlier owner-dependent and hosted/live gates remain explicitly open. No waiver. |
| **G8.2 — samples, latency, failures and costs reported** | **Pass at local/mock scope.** Sample sizes and measured local timings are given above; provider spend was $0; live costs remain unavailable. |
| **G8.3 — evidence types distinguished** | **Pass.** Mock, headless, provider, physical-device, hosted and production boundaries are stated above. |
| **G8.4 — no scoped security/budget/idempotency regression** | **Pass at local/mock scope.** Tests pass and no external writes were performed; this does not prove live-provider or production behavior. |

**Open dependencies:** I-001 (fresh provider authorization and independently verified key project/spend boundary); I-002 (owner/legal/integration activation decisions); I-003 (authentic project and professional evidence); I-004 (separate release authorization); I-005 (full-tour, voice/provider and owner acceptance after the client defect repair); I-006 (active-tour reload/resume and cross-device deep links); I-007 (live/preview headers and manual/device accessibility). Hosted CI also remains pending under G7.1.

**Decision:** Local/mock validation is complete, but Phase 8 is **blocked for release readiness**. Do not start Phase 9, push, merge or deploy. Obtain the missing owner/provider/device/hosted evidence and separate authorization before any release phase.
