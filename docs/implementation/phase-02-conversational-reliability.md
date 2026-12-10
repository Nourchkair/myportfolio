# Phase 2 — conversational reliability

**Recorded:** 2026-12-09
**Branch:** `feature/nupa-interactive-agent`
**Starting baseline:** `17ac0c1c80f92eec309710b81273abda00b85f9d`
**Implementation/evidence checkpoints:** `fa57ef2eed4bc4d7ea4a8cf56dd434685b5e2434`, `8e92151`, `456f203`, `43914dc`, `4deb5c6706883f8ebabc5498569f20a78c55eb82`
**Status:** IN PROGRESS — local source/mock validation recorded; real-provider/device acceptance deferred to owner-run local testing.

## Scope and disposition

This checkpoint covers bounded source fixes, regression tests, and safe local/mock validation. It does not close Phase 2. The original question-then-silence symptom was not reproduced. The historical production `1011` disconnect is documented as a Gemini quota close; it is not evidence that quota caused the missed-response symptom.

No Gemini/provider request, production setting change, production data mutation, deployment, merge, or Phase 3 work was performed. Phase 1's current-state report says public effective Live and the voice gateway are off. Production endpointing remains unchanged.

## Authorization, environment and browser evidence

On 2026-12-09 the owner authorized a maximum **US$2.00 total real-provider spend**, including outstanding reservations and uncertain usage, during **11:35 a.m.–2:35 p.m. America/Toronto**. This is a hard aggregate ceiling, not an allowance to spend $2 per test or per provider. No extension is implied.

Authorization is recorded, but provider execution remains blocked:

- The owner reports that the ignored `ai-nour/.dev.vars.device-test` file contains an approved non-production key and passes the non-empty `GEMINI_API_KEY` shape check with mode `0600`. The key value was not shared or read. This provenance/validity has not been independently established; the production vars file is not an authorized test source.
- At 12:58 p.m. EST, a read-only Google Cloud Console check showed the currently selected `ai-nour` project has no linked billing account. It did not establish that this is the project associated with the test key, identify a separate approved non-production project, or expose verifiable spend/headroom or a provider-enforced hard stop. Thus the owner's confirmation of those safeguards remains unverified; this is not a finding that the test key itself is invalid or belongs to `ai-nour`.
- No Gemini/provider request was made. The provider-side headroom, usage/reservations, and hard-stop state remain unknown. Worker-side budgets are reservations/estimates, not a provider-enforced ceiling. **Do not make a provider call unless the test key's project, remaining headroom, and enforceable hard stop are all verified first.** Include all previous test usage, active holds, and uncertain usage when calculating remaining allowance; stop if any amount cannot be bounded.
- The authorized window does not authorize production access, a production credential, or changing production settings. If the prerequisites are not met by 2:35 p.m. EST, make no provider calls; obtain a new explicit window before rescheduling.
- Independent provider automation must precede any physical-device session. The owner offered one consolidated manual microphone/audio session if automation leaves a device-only gap.

### Owner-run acceptance deferred

On 2026-12-09 the owner chose to run the real-provider/device acceptance personally when the project is deployed locally later. This defers P2.05/P2.06 and the provider/device portions of G2.1–G2.3; it does not close them. No provider call was made, and the existing local/mock evidence remains source-scoped.

The owner-facing procedure and pass criteria are in [`phase-02-owner-test-checklist.md`](phase-02-owner-test-checklist.md). Record the observed results there or in a new evidence section; do not paste keys or full transcripts.

### Plain-language prerequisites for the remaining acceptance

- **Provider authorization window:** a short, explicit period (for example, one hour) during which the owner authorizes real Gemini API calls and names a maximum total dollar amount. Outside that period, the test does not call the provider.
- **Key and project:** a non-production Gemini API key that belongs to a known Google Cloud project. The key can stay in the ignored local file `ai-nour/.dev.vars.device-test`; it must not be pasted into chat or committed.
- **Spend boundary:** confirmation that the Google project has a provider-enforced budget/hard stop and enough remaining headroom to cover the authorized amount, including earlier holds or uncertain usage. Nupa’s Worker-side budget is only an internal estimate, so it cannot replace this provider-side check.
- **Physical-device session:** a real phone or computer with a working microphone and speaker, with the owner available to speak a few short English/French prompts. This is needed to measure actual speech-end-to-audio delay, interruption, pauses, noise and quiet speech. Headless browser mocks cannot produce that evidence.

If these are unavailable, keep P2’s real-provider/device gates blocked; the local implementation and simulator evidence remain valid but do not close them.

### Host and browser matrix

| Environment | Detection / result | Evidence boundary |
|---|---|---|
| Host | MacBook Air, Apple M2, 8 GB RAM; macOS 26.6.2 | OS/hardware detection only. |
| Aside | Aside 2.0.2649.138; REPL navigated Home → About → Projects and checked 390×844 with no overflow. Its `exec` path could not connect to the default daemon profile. | Local visual/navigation QA; no provider or microphone test. |
| Safari | Safari 26.6.2 opened the local `#/home` and `#/projects` routes. No Safari automation setting was changed. | Route/title smoke only; not audio acceptance. |
| Chromium / Chrome | Chromium 159.0.8154.6 was available. A separate Google Chrome.app was not installed. | Chromium mock/browser checks are recorded below; no claim of Google Chrome-specific acceptance. |
| Mobile | Browser emulation covered responsive viewports and workflow/profile cases listed in the validation table. | Emulation only; no physical iPhone/Android microphone or audio-device evidence. |

The mock/browser artifacts are local and ignored under `dist/audit/phase2-window-20261209/`. Browser or OS version detection does not turn a mock into real-provider or physical-device evidence.

### Secure non-production credential setup and verification

The owner reports that the local file shape and mode checks passed and separately confirms approved non-production provenance. The checks confirm only a non-empty assignment and mode `0600`; provenance/provider validity remain unverified in this record. The key value remains unread.

Do not send the key in chat, a command, shell history, a screenshot, or a report. Once an approved non-production key is available, it may be installed in the ignored local file `ai-nour/.dev.vars.device-test` even while billing verification is pending. The file must contain exactly one setting, `GEMINI_API_KEY=<approved non-production key>`, and have mode `0600`. Installing it does not authorize starting the Worker or making a provider request; those remain blocked until the hard spend boundary is verified. Do not use `.dev.vars.production` or copy any production secrets.

From the repository root, if the target file does not already exist:

```sh
cd /Users/nourchkair/Projects/nour/myportfolio
umask 077
if [ -e ai-nour/.dev.vars.device-test ] || [ -L ai-nour/.dev.vars.device-test ]; then
  printf '%s\n' 'File exists; do not overwrite it. Resolve its provenance first.' >&2
else
  ( umask 077; set -C; : > ai-nour/.dev.vars.device-test ) &&
    chmod 600 ai-nour/.dev.vars.device-test &&
    nano ai-nour/.dev.vars.device-test
fi
```

In the local editor, enter the single `GEMINI_API_KEY=` line and paste the approved key directly there; save and exit. Then reapply and verify permissions and file shape without displaying the value:

```sh
chmod 600 ai-nour/.dev.vars.device-test
test "$(stat -f '%Lp' ai-nour/.dev.vars.device-test)" = "600"
awk -F= '
  NF == 2 && $1 == "GEMINI_API_KEY" && length($2) > 0 { found++; next }
  NF == 0 { next }
  { invalid++ }
  END {
    if (found == 1 && invalid == 0) { print "Credential file shape OK"; exit 0 }
    print "Credential file shape invalid"; exit 1
  }
' ai-nour/.dev.vars.device-test
```

Do not run `cat`, `printenv`, or a command that echoes the value. If the file already exists, do not truncate it; inspect it locally in a secure editor or stop and resolve its provenance first. Creating this file alone is not permission to start the Worker or make a provider request.

## Findings and changes

- The existing browser wire permits PCM after `audioStreamEnd`. The official Gemini Live API references describe that signal as flushing cached audio, permit subsequent audio, and do not define it as a turn-completion signal. Automatic VAD is the inspected default; manual VAD is not configured. Therefore no endpointing or VAD setting was changed.
- For legacy clients, the gateway now records `audioStreamEnd` as local speech-end evidence and makes it available to the already bounded recovery path. This changes evidence handling only; recovery still requires a finalized question, a provider `NEED_MORE_INPUT` boundary, reported usage, and the existing one-attempt/non-duplication safeguards.
- An unowned repeated provider completion no longer settles usage or advances turn sequence again. Other lifecycle events in the same frame remain processable.
- Gateway diagnostics now record `generationComplete` and provider interruption. Browser diagnostics label `audioReceived` only when a model part actually contains audio, not for text-only model content.
- Wire/fault tests cover automatic versus legacy endpoint signaling, PCM resuming after `audioStreamEnd`, legacy recovery evidence, `generationComplete` without `turnComplete`, repeated completion/usage, and audio-specific diagnostics. The later addendum adds a 240-turn simulated matrix and `speechEndedMs`/`firstAudibleMs` timing fields; those remain local diagnostic evidence.
- `ai-nour/scripts/test-consent.mjs` accepts an optional isolated persistence path. This allowed the P2 consent run to avoid the pre-existing `.wrangler/consent-test-state`; that existing state was preserved.
- Current-window validation-harness fixes (checkpoint `43914dc`): `recovery-test.mjs` no longer has an always-true context assertion; `test-api.mjs` uses ephemeral mock-only auth values, isolated D1, a free-port preflight and random-admin-token startup handshake, and verifies duplicate chat replay behavior. Wrangler's default dotenv and process-environment imports are disabled. The isolated API run passed 23/23. Real-provider smoke scripts are loopback-only, require explicit local auth, refuse to overwrite evidence, and settle live reservations; they were not run against a provider.

These changes address local evidence handling and diagnostics. They do not identify or establish the cause of the historical production symptom.

## 2026-12-09 local matrix and timing-diagnostic addendum

This addendum adds local deterministic coverage and measurement plumbing. It does not change the provider/device boundary above.

- The browser gateway now records `speechEndedMs` for the additive `speechEnded` wire and derives `firstAudibleMs` from the latest local speech-end boundary to the first scheduled playback chunk. A `speechEnded` diagnostic stage is retained in the bounded timeline. These are diagnostic timings, not an acoustic or audible-latency measurement.
- `ai-nour/tests/voice-turn-matrix.test.mjs` runs **120 normal turns with automatic endpointing**, **120 compatibility turns with legacy `audioStreamEnd`**, a question-then-silence timeout case, and one explicit `NEED_MORE_INPUT` recovery followed by 20 normal turns. Each normal turn completes once, leaves no response watch pending, and does not trigger recovery. This is a deterministic gateway simulation; it is not a real-provider run.
- `ai-nour/tests/voice-wire.test.mjs` asserts the new timing fields and stage are retained within the bounded numeric diagnostic allowlist.
- `ai-nour/tests/retrieval.test.mjs` was expanded separately for Phase 4 evidence/case-study retrieval.

| Check | Result | Boundary |
|---|---|---|
| `npm --prefix ai-nour test` | **293/293 passed** | Full isolated Worker suite after the matrix and diagnostic additions. Mocks/fixtures only. |
| `node --test tests/voice-turn-matrix.test.mjs` | **4/4 passed** | 120 automatic + 120 legacy simulated turns, timeout and one-recovery cases. No provider socket, microphone or audible audio. |
| Focused voice tests (`voice-wire`, `voice-turn-evidence`, matrix) | **15/15 passed** | Local gateway/wire fixtures. |
| Root validation after Phase 4 additions | **387/387 passed** | Includes P4 content/evidence checks; not a P2 provider result. |

The matrix strengthens local regression evidence for P2.01/P2.03 and makes P2.05 measurable during an authorized provider/device session. It does not satisfy G2.1, G2.2, G2.3 or P2.06 without those external results.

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
| Isolated consent run | **12/12** passed. | Local Worker/workerd, isolated state, mocked providers; result JSON: `dist/audit/phase2-window-20261209/consent-tests.json`. Existing consent test state was not used or overwritten. |
| Isolated mock API run, `npm --prefix ai-nour run test:api` | **23/23** passed. | The harness generates ephemeral mock-only auth values, requires a new D1 path inside `.wrangler/`, refuses to reuse existing state, verifies its loopback port is free, and requires its random admin token before accepting the server. It explicitly uses `/dev/null` as Wrangler's env file and disables default dotenv/process-env import; no developer/production secrets are loaded and no provider is contacted. Result JSON: `dist/audit/phase2-window-20261209/api-tests.json`. |
| Desktop browser mock, `scripts/test-nupa-desktop.mjs` | Passed; **67** verified destinations. | Mock browser/provider fixture; no provider audio or physical-device claim. |
| Mobile responsive mock, `scripts/test-nupa-mobile-fixes.mjs` | Passed across **12** viewports. | Mock Chromium only. |
| Mobile workflow mock, `scripts/test-mobile-workflows.mjs` | **30** project/profile cases across **6** profiles; **0** page errors and **0** unexpected requests. | Mock browser only. |
| Mobile portfolio mock, `scripts/test-mobile-portfolio.mjs` | Passed across **5** viewport profiles and **30** page checks; **0** page errors and unexpected requests. | Mock browser only. |
| `npm run test:device-test-proxy` | Passed **6** checks: loopback-pinned HTTP/WS, explicit test CA, blocked production redirect/protected routes, and no production fallback. | Loopback-only HTTP/WS mocks; no external destination. |
| Aside / Safari local checks | Aside REPL route flow and 390×844 viewport passed; Safari 26.6.2 opened local `#/home` and `#/projects`. | Browser navigation/layout only. Safari automation was not enabled; Aside `exec` was unavailable. |

The mock browser outputs are local/ignored artifacts under `dist/audit/phase2-window-20261209/{desktop,mobile-fixes,mobile-workflows,mobile-portfolio}`. The consent/API summaries are under the same audit directory. The earlier `test:api` `ENOENT` was resolved by making the mock suite independent of developer secret files; the latest isolated run passed 23/23. These results remain mock/source evidence, not real-provider, acoustic, production, or physical-device audio acceptance.

Commands used for browser and isolated local checks:

```sh
TMPDIR="$PWD/dist/tmp/phase2-window-20261209" PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" NUPA_DESKTOP_RESULTS='dist/audit/phase2-window-20261209/desktop' node scripts/test-nupa-desktop.mjs
TMPDIR="$PWD/dist/tmp/phase2-window-20261209" PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" NUPA_PHASE23_RESULTS='dist/audit/phase2-window-20261209/mobile-fixes' node scripts/test-nupa-mobile-fixes.mjs
PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" MOBILE_WORKFLOW_RESULTS='dist/audit/phase2-window-20261209/mobile-workflows' node scripts/test-mobile-workflows.mjs
PLAYWRIGHT_MODULE='/Users/nourchkair/Projects/nour/Everskein Studio/node_modules/playwright/index.mjs' CHROMIUM_EXECUTABLE="$HOME/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" MOBILE_PORTFOLIO_RESULTS='dist/audit/phase2-window-20261209/mobile-portfolio' node scripts/test-mobile-portfolio.mjs
NUPA_DEVICE_TEST_TEST_TMPDIR="$PWD/dist/tmp/phase2-window-20261209" npm run test:device-test-proxy
CONSENT_TEST_STATE='.wrangler/phase2-window-20261209/consent-state' CONSENT_TEST_RESULTS='dist/audit/phase2-window-20261209/consent-tests.json' npm --prefix ai-nour run test:consent
PHASE1_TEST_PORT=8795 PHASE1_TEST_STATE='.wrangler/phase2-window-20261209/api-state-strict-env' PHASE1_TEST_RESULTS="$PWD/dist/audit/phase2-window-20261209/api-tests.json" npm --prefix ai-nour run test:api
```

## Gate status and limitations

| Gate | Status | Evidence / remaining work |
|---|---|---|
| G2.1 — no missed/nudged normal turns, duplicate recovery, or stale audio | **Open** | Relevant unit and browser mocks pass; no controlled real-provider/device suite has been run. |
| G2.2 — p50 ≤1.5 s and p95 ≤2.5 s for healthy simple turns | **Open** | No speech-end-to-audible-onset measurement or provider sample exists. Mock socket and scheduling times are not audible latency. |
| G2.3 — 120 real-provider turns plus distinct fault/interruption and unscripted cases | **Open** | Window and US$2 aggregate ceiling authorized; owner reports approved non-production provenance and hard-stop confirmation, but the read-only Console check did not identify the key's project or verify billing headroom/hard stop. Sample size: **0**. No provider request was made. Physical-device work follows provider automation if still needed. |
| G2.4 — existing cost, session, privacy, and security safeguards | **Passed at local/mock scope** | Worker 267/267, API 23/23, CRM 32/32, lifecycle 54/54, consent 12/12, proxy 6/6, plus root validation. This does not establish a provider-enforced spend cap or provider/production acceptance. |

P2.01 remains blocked because the original symptom is unreproduced. P2.05 and P2.06 remain blocked on key-project identification and provider hard-spend-boundary/headroom verification, as well as provider/device measurements. No latency, reliability, or savings estimate is inferred from mock runs.

## External references

- Gemini Live API: <https://ai.google.dev/api/live>
- Gemini Live API capabilities: <https://ai.google.dev/gemini-api/docs/live-api/capabilities>
- Historical incident and prior engineering evidence: `results/nupa-voice-reliability-fix.md` and `docs/nupa-interactive-agent.md`
- Baseline runtime/evidence limits: `docs/implementation/phase-01-current-state.md`

## Decision and next action

**Decision: keep P2 IN PROGRESS / owner testing deferred.** The owner supplied the US$2.00 aggregate cap and 2026-12-09 11:35 a.m.–2:35 p.m. America/Toronto window. The subsequent read-only Console check did not verify the test key's project or any provider-enforced spend boundary/headroom; no provider call was made. The owner will run the real-provider/device checklist locally later. Do not change production endpointing, enable production gateway access, merge, deploy, or start Phase 3. Keep real-provider, acoustic-latency, 120-turn, and physical-device audio gates open. Any later provider test requires a new explicit authorization window if the previous one has expired.
