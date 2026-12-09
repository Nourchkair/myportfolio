# Phase 1 — current-state verification

**Recorded:** 2026-12-09
**Branch:** `feature/nupa-interactive-agent`
**Reviewed candidate at phase start:** `32969827ea197a4154bf7f207b4644d626d53fd7`
**Phase 1 checkpoint commit:** `ac0df8f22c0a4d86a82abf6451c16bd3729dfbfc` (documentation/evidence only)
**Scope:** verification and planning only. No later phase was started; no source/runtime, production setting, database record, provider account, external integration, deployment, merge, or main-branch write was changed.

## 1. Branch and scope baseline

- `HEAD` matched `origin/feature/nupa-interactive-agent` at the reviewed SHA. `origin/main` was `fab70007be0ab9f1c65fdf0917006c332df149fa`.
- The feature branch was **8 commits ahead and 0 behind** `origin/main`. Its branch-to-main delta was **40 files, 2,689 insertions, 697 deletions**.
- The working tree was clean before the Phase 1 tracker and evidence work. The phase introduced documentation/evidence only; build-generated knowledge timestamps are restored before checkpointing.
- The 8-commit feature delta is reviewed but not treated as production evidence or as acceptance of Phases 2–9.

## 2. Evidence classes and boundaries

| Class | Evidence in this review | What it does not prove |
|---|---|---|
| Inspected implementation | Feature-branch source, tests, configuration, content, and dated engineering/release records cited below. | Runtime behavior on production or physical hardware. |
| Newly run local tests | Root, Worker, CRM/lifecycle, retrieval, consent, and browser suites listed in §3. Browser tests intercept provider/API traffic. | Real Gemini behavior, actual speech audibility, production integrations, or device/browser certification. |
| Historical evidence | `docs/nupa-interactive-agent.md`, `docs/phase-2.10-nupa-experience.md`, and dated release notes. | Current completion unless independently rerun or checked in this phase. |
| Current public production reads | HTTPS GETs to the portfolio, `/api/meta`, and `/api/health`; all returned HTTP 200. Read-only response headers and current metadata are in §4. | Private settings not exposed by those endpoints. |
| Current authenticated production reads | Authenticated GETs only: `/api/admin/status`, `/api/admin/receptionist/health`, `/api/admin/receptionist/privacy`, and `/api/admin/receptionist/notifications`. Values were summarized without secrets or visitor-level records. | The health GET forces Google token-info, Sheets metadata, Calendar free/busy, and Drive status probes. `tokenInfo()` can exchange a refresh token via an OAuth POST if the access-token cache is cold/expired; whether that occurred is not observable from the response. No app POST/PATCH, synthetic Calendar/Sheets write, or provider data mutation was issued. |
| AI-provider / physical-device acceptance | No Gemini text/Live or Resend delivery test and no physical-device test was run. | Provider latency/content, acoustic onset/cutoff, microphone permissions, and physical iOS/Android/Safari behavior remain separate gates. Google health reads are disclosed above and in §4. |

## 3. Current baseline validation

| Command / check | Result | Evidence boundary |
|---|---|---|
| `npm test` | **310/310** site checks passed; build reports 5 projects and 6 Journey chapters. | Local build and deterministic validation. |
| `npm run validate:legal` | First run overlapped `npm test`'s `dist/` rebuild and failed 3 of 70 generated-output checks; the sequential rerun passed **72/72**. Legal content was 2,994 words of the 3,000-word limit. | The initial failure was a build/validation race, not a legal-content failure. Repository checks are not legal advice or counsel approval. |
| `npm --prefix ai-nour test` | **263/263** Worker tests passed, 0 failed. | Unit/regression suite. |
| `npm --prefix ai-nour run test:crm` | **32/32** CRM tests passed. | Isolated/mocked tests; no live CRM, Calendar, or email write. |
| `npm --prefix ai-nour run test:lifecycle` | **54/54** receptionist, consent, privacy-erasure, and email lifecycle tests passed. | Provider-mocked tests. |
| `npm --prefix ai-nour run build` | Passed; **108** knowledge chunks, content hash `be94058c3f3fa1c0`; Worker UI bundle built. | Build only; generated timestamp-only diffs are not retained. |
| `npm --prefix ai-nour run retrieval` | **55** queries; top-1 **0.8364**, top-3 **1.0**, MRR **0.9182**, **0 misses**. | Deterministic local benchmark, not a held-out model evaluation. |
| `CONSENT_TEST_RESULTS="$PWD/ai-nour/results/phase1-current-state/consent-tests.json" npm --prefix ai-nour run test:consent` | **12/12** checks passed. | Local Worker/workerd with mocked providers and isolated local D1. |
| `scripts/test-nupa-desktop.mjs` | Passed; **67** verified destinations. | Mock browser fixture, not a production or provider test. |
| `scripts/test-nupa-mobile-fixes.mjs` | Passed across **12** viewports. | Mock Chromium; no physical-device or OS-permission testing. |
| `scripts/test-mobile-workflows.mjs` | Passed **30** project/profile cases across **6** profiles; **0** page errors and **0** unexpected requests. | Mock browser fixture. |
| `scripts/test-mobile-portfolio.mjs` | Passed across **5** viewport profiles; 30 page checks and 25 project checks. | Mock browser fixture. |
| `scripts/test-contextual-mobile.mjs` | Passed across **4** layouts; 12 mocked chat requests, no page errors or unexpected requests. | Mock browser fixture. |
| `scripts/audit-mobile-accessibility.mjs` with axe-core **4.14.1** | **0 violations** in 6 states at 390×844; no page errors or unexpected requests. | Scoped automated scan only. Color-contrast checks were incomplete and require manual review; not a WCAG conformance claim. |
| `npm --prefix ai-nour run test:api` | **Attempted; exits before startup** because `ai-nour/.dev.vars` is absent (`ENOENT`). | No production configuration or credentials were copied into the local test environment. Other credential-file suites remain unrun for the same reason. |

Browser checks used Playwright 1.63.0 from `/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs` with Chromium 1255 from the local Playwright cache; axe-core 4.14.1 was loaded from `/Users/nourchkair/Projects/nour/nupa-experience-reliability/node_modules/axe-core/axe.min.js`. Outputs are under ignored `dist/audit/phase1-current-state/`; consent test summary is `ai-nour/results/phase1-current-state/consent-tests.json`. No Gemini text/Live or Resend delivery call was made. The authenticated Google status route did perform provider health reads and may have exchanged an access token as described in §2 and §4.

Exact browser entry points:

```sh
TMPDIR="$PWD/dist/tmp/phase1-current-state" PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" NUPA_DESKTOP_RESULTS='dist/audit/phase1-current-state/desktop' node scripts/test-nupa-desktop.mjs
TMPDIR="$PWD/dist/tmp/phase1-current-state" PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" NUPA_PHASE23_RESULTS='dist/audit/phase1-current-state/mobile-fixes' node scripts/test-nupa-mobile-fixes.mjs
PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" MOBILE_WORKFLOW_RESULTS='dist/audit/phase1-current-state/mobile-workflows' node scripts/test-mobile-workflows.mjs
PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" MOBILE_PORTFOLIO_RESULTS='dist/audit/phase1-current-state/mobile-portfolio' node scripts/test-mobile-portfolio.mjs
PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" NUPA_CONTEXT_RESULTS='dist/audit/phase1-current-state/contextual-mobile' node scripts/test-contextual-mobile.mjs
MOBILE_A11Y_REVISION=32969827ea197a4154bf7f207b4644d626d53fd7 MOBILE_A11Y_OUTPUT='dist/audit/phase1-current-state/accessibility' AXE_SOURCE='/Users/nourchkair/Projects/nour/nupa-experience-reliability/node_modules/axe-core/axe.min.js' PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" node scripts/audit-mobile-accessibility.mjs
```

## 4. Production snapshot — read-only, 2026-12-09

### Public surface and effective capabilities

- `https://nourchkair.com/`, `https://api.nourchkair.com/api/meta`, and `https://api.nourchkair.com/api/health` returned HTTP 200.
- Public metadata reported Worker version `phase4-0.4.0`, public access, assistant/text enabled, **`live_enabled:false`**, and **`voiceGateway:false`**. Thus the public production API did not advertise Live voice or the gateway during this check. Do not infer production voice availability from source configuration or a stored admin D1 flag.
- The latest read-only deployment listings identify Pages on `main` (source prefix `14fd5c5`, deployment prefix `c038e122`) and Worker version prefix `e87879d2` at 100%. Full deployment identifiers are intentionally not copied into this tracked report. The feature candidate is not the deployed Pages source.

### Authenticated runtime configuration

The admin status endpoint reported environment `production`, public access on, and the following current database flags:

| Capability | Current read-only state |
|---|---|
| Assistant / text | Enabled |
| Stored `live_enabled` flag | Enabled, but public `/api/meta` effective Live is disabled because the production gateway path is unavailable/disabled (`voiceGateway:false`). |
| Inquiry / availability / booking / appointment changes | Enabled |
| Google writes / Sheets sync capability | Enabled; synthetic Google writes are disabled. |
| Owner aggregate activity summaries | Enabled daily at 09:00 `America/Toronto`. This is distinct from per-event owner notifications. |
| Visitor transactional email / reminders / appointment recovery / per-event owner notifications | Disabled by current database flags. Global Resend sending is configured and enabled, but receptionist delivery health reports **unverified**; no delivery probe was made. |
| Google OAuth / Calendar / Sheets health | Runtime health reported operational; OAuth mode remains `external-testing`. The status handler queried token info, Sheets metadata, Calendar free/busy, and Drive status; an OAuth token exchange may have occurred if needed. Google Meet creation is **unverified**. These results do not establish OAuth publishing or future refresh-token validity. |
| Privacy retention | D1-only retention schedule is approved and environment-enabled: contacts/inquiries 365 days; appointments 365 days after end; consent evidence 730 days; local email metadata 30 days. No cleanup run was recorded at check time. This is current runtime evidence and supersedes earlier dated notes that described retention as unconfigured. |
| Financial controls | Daily estimate cap $2; monthly estimate cap $15; Live duration limit 600 seconds; max concurrency 2, one Live session per owner. The endpoint explicitly identifies cost as an internal estimate, not provider billing data. |

The stored admin `live_enabled:true` and public effective `live_enabled:false` are deliberately recorded separately. Current production settings differ from some historical snapshots; consult the dated entries in `docs/phase-2.9-v1.9-release-readiness.md` as history, not live truth.

### Response headers

| Surface | Observed protections | Not present in observed response |
|---|---|---|
| Pages `/` | `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin` | CSP, HSTS, and `X-Frame-Options` |
| Worker `/api/meta` and `/api/health` | `X-Content-Type-Options: nosniff`; `X-Frame-Options: DENY`; `Referrer-Policy: no-referrer` | CSP and HSTS |

These are point-in-time response observations; no headers were changed.

## 5. Nine-phase evidence reconciliation

The canonical tracker contains task-level dispositions. This is a baseline map, **not** authorization to execute any later phase and not phase acceptance.

| Phase | Existing implementation/evidence | Material gap or dependency |
|---|---|---|
| **P1 — Current state** | Branch, worktree, full branch delta, code/tests, public runtime, authenticated runtime flags, and dated evidence reconciled here. | `test:api` cannot start without a local `.dev.vars`; real-provider and device checks are intentionally not attempted. |
| **P2 — Conversational reliability** | Watchdogs, endpoint evidence, ordered turn fences, bounded one-time recovery, text fallback, and extensive unit/mock gateway tests are present. | Original missed-response incident is not reproduced; current public Live/gateway is off; 120 real-provider turns and physical-device acceptance require a separately authorized window. No speech-to-audible-onset latency is established. |
| **P3 — Presentation/context** | Shared presentation/navigation machinery, project fit, bilingual plans, and verified action results exist; current desktop mock verifies 67 destinations. | `scope=all` is reduced by `shortPortfolioPresentation()` to six core segments plus one workflow overview (7 total), not the 31-segment comprehensive plan. Held-out intent, actual model progression, and physical speech synchronization are unverified. |
| **P4 — Professional evidence** | Five deliberate projects, six Journey chapters, bilingual source content, contribution fields, workflows, retrieval grounding, and schema/translation validators exist. | No unified evidence inventory or public Nupa case study was found; authenticity, maturity, results, links, personal contribution, and résumé consistency have not been comprehensively owner-verified. Do not add or infer facts. |
| **P5 — Visitor experience** | Immersive navigation, optional Nupa entry, multilingual site, résumé/LinkedIn paths, active tour recap, and text/voice transitions exist. | No dedicated Professional Quick View. Recap is appended to in-memory frontend messages; reload persistence and user-controlled copy/download are unverified/not implemented in this path. No visitor study establishes the 20–30 second value gate. |
| **P6 — Contact/operations** | Independent Contact UI and receptionist services exist; CRM/lifecycle tests pass. Current admin GETs establish present flags and distinguish enabled capabilities from unverified provider health. | Visitor email, reminders, recovery, and per-event owner notifications are off. Google Meet and Resend delivery health are unverified; OAuth is External/Testing. Current confirmation UX, operator alerting, and exact UI-copy alignment still need acceptance. |
| **P7 — Technical refinement** | Deterministic validation, route/metadata checks, sitemap/robots, mock browser runs, and a scoped axe scan exist. | `companion.js` remains oversized; no GitHub Actions workflow was found; README and architecture docs contain stale “no runtime AI” / “future AI backend” statements; observed Pages/API headers lack CSP and HSTS; accessibility/color contrast and SEO/security audits are incomplete. |
| **P8 — Comprehensive validation** | Current root/Worker/legal/build/CRM/lifecycle/retrieval/consent suites and isolated browser checks pass as listed above. | This is not the full integrated acceptance matrix. Held-out bilingual evaluation, complete fault injection, real-provider runs, physical browser/device coverage, and end-to-end recap/deep-link acceptance remain outstanding. |
| **P9 — Release preparation** | Read-only deployment metadata, current public capability, private runtime flags, and current release boundaries were checked. Existing dated docs contain rollback guidance. | No tested integrated candidate pair, final rollout/monitor plan, provider/device acceptance, updated full smoke matrix, or production authorization exists for this feature branch. No merge/deployment is authorized or performed. |

## 6. Open cross-phase issues and owner actions

1. **P2/P8 — Provider and device gate:** original production voice failure remains unreproduced. Production currently reports effective Live/gateway off. A real-provider/device window needs separate authorization, hard spend limit, and owner participation.
2. **P3 — Scope contract:** “Complete portfolio” currently narrates 7 selected steps while the semantic plan contains 31 segments. Correct or relabel only under an authorized P3 prompt.
3. **P4 — Evidence/facts:** request authentic sanitized project evidence and confirm disputed/unsupported details with the owner before changing public claims.
4. **P5 — Quick View/recap:** dedicated Quick View is absent; tour recap persistence, copy, and download are not established.
5. **P6 — Operations:** preserve disabled visitor email/reminder/recovery/per-event notification flags. Current provider health has unverified states; no delivery, Meet, or external write smoke was run.
6. **P7 — Documentation/security:** README/architecture are stale; CSP/HSTS absent from observed responses; axe color contrast is incomplete. No source or header edits were made in Phase 1.
7. **P8 — Local API integration suite:** `test:api` requires missing `ai-nour/.dev.vars`; do not copy production credentials into development. Provide an approved mock-only fixture path when the relevant phase is authorized.
8. **P9 — Promotion:** production release, main merge, managed migration, capability activation, and deployment require separate explicit authorization.

## 7. Phase 1 decision

- **G1.1 — Complete:** exact branch/commit, branch delta, baseline commands/results, and open issues are recorded.
- **G1.2 — Complete:** source inspection, newly run local/mocked checks, historical records, authenticated/public live reads, and absent provider/device evidence are separated.
- **G1.3 — Complete:** actionable local checks passed; the credential-file test blocker and external acceptance gates are identified without weakening safeguards or copying secrets.
- **Decision:** **P1 COMPLETE.** This signs off only the current-state verification phase. One authenticated health GET triggered Google status reads; no Calendar/Sheets data writes or synthetic tests were issued.
- **Readiness:** P2–P9 remain **not started** under this tracker. A later phase requires its own prompt. Real-provider/device acceptance additionally requires separate authorization. No merge or deployment followed from this work.
