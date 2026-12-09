# Phase 2 — conversational reliability

**Recorded:** 2026-12-09
**Branch:** `feature/nupa-interactive-agent`
**Starting baseline:** `17ac0c1c80f92eec309710b81273abda00b85f9d`
**Implementation/evidence checkpoint:** `fa57ef2eed4bc4d7ea4a8cf56dd434685b5e2434`
**Status:** IN PROGRESS — local source/mock validation recorded; real-provider and physical-device gates remain open.

## Scope and disposition

This checkpoint covers bounded source fixes, regression tests, and safe local/mock validation. It does not close Phase 2. The original question-then-silence symptom was not reproduced. The historical production `1011` disconnect is documented as a Gemini quota close; it is not evidence that quota caused the missed-response symptom.

No Gemini/provider request, production setting change, production data mutation, deployment, merge, or Phase 3 work was performed. Phase 1's current-state report says public effective Live and the voice gateway are off. Production endpointing remains unchanged.

## Findings and changes

- The existing browser wire permits PCM after `audioStreamEnd`. The official Gemini Live API references describe that signal as flushing cached audio, permit subsequent audio, and do not define it as a turn-completion signal. Automatic VAD is the inspected default; manual VAD is not configured. Therefore no endpointing or VAD setting was changed.
- For legacy clients, the gateway now records `audioStreamEnd` as local speech-end evidence and makes it available to the already bounded recovery path. This changes evidence handling only; recovery still requires a finalized question, a provider `NEED_MORE_INPUT` boundary, reported usage, and the existing one-attempt/non-duplication safeguards.
- An unowned repeated provider completion no longer settles usage or advances turn sequence again. Other lifecycle events in the same frame remain processable.
- Gateway diagnostics now record `generationComplete` and provider interruption. Browser diagnostics label `audioReceived` only when a model part actually contains audio, not for text-only model content.
- Wire/fault tests cover automatic versus legacy endpoint signaling, PCM resuming after `audioStreamEnd`, legacy recovery evidence, `generationComplete` without `turnComplete`, repeated completion/usage, and audio-specific diagnostics.
- `ai-nour/scripts/test-consent.mjs` accepts an optional isolated persistence path. This allowed the P2 consent run to avoid the pre-existing `.wrangler/consent-test-state`; that existing state was preserved.

These changes address local evidence handling and diagnostics. They do not identify or establish the cause of the historical production symptom.

## Validation evidence

| Check | Result | Evidence boundary |
|---|---|---|
| `npm test` (repository root) | **310/310** checks passed; static build succeeded. | Local build/validation only. |
| `npm --prefix ai-nour run build` | Passed; **108** knowledge chunks, hash `be94058c3f3fa1c0`; Worker UI bundle built. | Build only. Timestamp-only generated corpus metadata was restored and is not part of this checkpoint. |
| `npm --prefix ai-nour test` | **267/267** Worker tests passed. | Unit/regression tests; no real provider. |
| `node --test tests/voice-turn-evidence.test.mjs tests/voice-lifecycle.test.mjs tests/voice-wire.test.mjs` from `ai-nour/` | **15/15** passed. | Local gateway/wire/lifecycle fixtures. |
| `npm run validate:legal` | **72/72**; 2,994 legal words against the 3,000-word limit. | Local validation, not legal advice. |
| `npm --prefix ai-nour run test:crm` | **32/32** passed. | In-memory SQLite and mocked Calendar; no provider or production writes. |
| `npm --prefix ai-nour run test:lifecycle` | **54/54** passed. | Isolated CRM/consent/privacy/email lifecycle tests; providers mocked. |
| `npm --prefix ai-nour run retrieval` | 55 queries; top-1 **0.8364**, top-3 **1.0000**, MRR **0.9182**, **0 misses**. | Deterministic local benchmark, not a held-out model evaluation. |
| Isolated consent run | **12/12** passed. | Local Worker/workerd, isolated state, mocked providers; result JSON: `dist/audit/phase2-current-state/consent-tests.json`. Existing consent test state was not used or overwritten. |
| Desktop browser mock, `scripts/test-nupa-desktop.mjs` | Passed; **67** verified destinations. | Mock browser/provider fixture; no provider audio or physical-device claim. |
| Mobile responsive mock, `scripts/test-nupa-mobile-fixes.mjs` | Passed across **12** viewports. | Mock Chromium only. |
| Mobile workflow mock, `scripts/test-mobile-workflows.mjs` | **30** project/profile cases across **6** profiles; **0** page errors and **0** unexpected requests. | Mock browser only. |
| Mobile portfolio mock, `scripts/test-mobile-portfolio.mjs` | Passed across **5** viewport profiles and **30** page checks; **0** page errors and unexpected requests. | Mock browser only. |
| `npm run test:device-test-proxy` | Passed **6** checks: loopback-pinned HTTP/WS, explicit test CA, blocked production redirect/protected routes, and no production fallback. | Loopback-only HTTP/WS mocks; no external destination. |
| `npm --prefix ai-nour run test:api` | **Blocked before startup:** `ai-nour/.dev.vars` is absent (`ENOENT`). | No credentials were fabricated/copied; no provider call was made. See I-009. |

The browser outputs are local/ignored artifacts under `dist/audit/phase2-current-state/{desktop,mobile-fixes,mobile-workflows,mobile-portfolio}`. The consent summary is at the path above. These results are mock/source evidence, not real-provider, acoustic, production, or device acceptance.

Commands used for browser and isolated local checks:

```sh
TMPDIR="$PWD/dist/tmp/phase2-current-state" PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" NUPA_DESKTOP_RESULTS='dist/audit/phase2-current-state/desktop' node scripts/test-nupa-desktop.mjs
TMPDIR="$PWD/dist/tmp/phase2-current-state" PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" NUPA_PHASE23_RESULTS='dist/audit/phase2-current-state/mobile-fixes' node scripts/test-nupa-mobile-fixes.mjs
PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" MOBILE_WORKFLOW_RESULTS='dist/audit/phase2-current-state/mobile-workflows' node scripts/test-mobile-workflows.mjs
PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" MOBILE_PORTFOLIO_RESULTS='dist/audit/phase2-current-state/mobile-portfolio' node scripts/test-mobile-portfolio.mjs
NUPA_DEVICE_TEST_TEST_TMPDIR="$PWD/dist/tmp/phase2-current-state" npm run test:device-test-proxy
CONSENT_TEST_STATE='.wrangler/phase2-current-state/consent-state' CONSENT_TEST_RESULTS='dist/audit/phase2-current-state/consent-tests.json' npm --prefix ai-nour run test:consent
```

## Gate status and limitations

| Gate | Status | Evidence / remaining work |
|---|---|---|
| G2.1 — no missed/nudged normal turns, duplicate recovery, or stale audio | **Open** | Relevant unit and browser mocks pass; no controlled real-provider/device suite has been run. |
| G2.2 — p50 ≤1.5 s and p95 ≤2.5 s for healthy simple turns | **Open** | No speech-end-to-audible-onset measurement or provider sample exists. Mock socket and scheduling times are not audible latency. |
| G2.3 — 120 real-provider turns plus distinct fault/interruption and unscripted cases | **Open** | No authorized non-production credentials/window or physical-device participation. Sample size: **0**. |
| G2.4 — existing cost, session, privacy, and security safeguards | **Passed at local/mock scope** | Worker 267/267, CRM 32/32, lifecycle 54/54, consent 12/12, plus root validation. This does not establish production/provider acceptance. |

P2.01 remains blocked because the original symptom is unreproduced. P2.05 and P2.06 remain blocked on provider/device measurements and authorized candidate validation. No latency, reliability, or savings estimate is inferred from mock runs.

## External references

- Gemini Live API: <https://ai.google.dev/api/live>
- Gemini Live API capabilities: <https://ai.google.dev/gemini-api/docs/live-api/capabilities>
- Historical incident and prior engineering evidence: `results/nupa-voice-reliability-fix.md` and `docs/nupa-interactive-agent.md`
- Baseline runtime/evidence limits: `docs/implementation/phase-01-current-state.md`

## Decision and next action

**Decision: keep P2 IN PROGRESS.** Do not change production endpointing, enable the gateway, merge, deploy, or start Phase 3. Nour selected the option to authorize a non-production provider window, but has not yet supplied the hard spend cap, dates/timezone, device/OS/browser matrix, owner availability, or confirmation that non-production credentials are installed locally through the approved secret mechanism. No provider call may begin until these prerequisites are recorded. Keep real-provider, acoustic-latency, 120-turn, and device gates open until their evidence is recorded.
