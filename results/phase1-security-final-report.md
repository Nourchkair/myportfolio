# Phase 1 — final desktop security and deployment preparation

> **Superseded on 30 November 2026** by the bounded restart architecture: daily mints **20**, Live rate limits **8 client / 16 global per 10 minutes**, same-session replacement allowed, and all unexpired held/reconciled tokens counted globally. The provider credits were replenished; the local restart smoke passed and the bounded restart was deployed as source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`. This document remains the security baseline for API destination, TPM and lease controls.

**Status:** deployed on 30 November 2026 as source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`. All `dbd8a1f` UI refinements are preserved. No credits were purchased, no billing settings changed and no spending caps were increased.

## 1. API destination security

`ainour-api` is now resolved through an allowlist in `src/ai-nour/api-destination.js`.

- Local development: only `http://localhost:<port>`, `http://127.0.0.1:<port>` or `http://[::1]:<port>`.
- Production: only `https://api.nourchkair.com`.
- Credentialed URLs, `javascript:`/`data:` URLs, HTTP production URLs, suffix-spoofed hosts, malformed values and arbitrary external origins fall back to the built-in API origin.
- Paths, queries and fragments are reduced to an origin, so session credentials can only be sent to an allowed API host.

Validation: **8/8** local cases plus unit coverage in `ai-nour/tests/api-destination.test.mjs`; browser initialization with an untrusted `ainour-api` override fell back to the local API.

## 2. Concurrency, TPM and abuse controls

Proposed production configuration (local change only):

| Setting | Value |
|---|---:|
| Global concurrent Live sessions | **2** |
| Per-owner concurrent Live sessions | **1** |
| Per-session soft TPM | **64,800** |
| Per-session hard TPM | **72,000** |
| Two-session hard total | **144,000 TPM** |
| Tier 1 limit | 150,000 TPM |
| Live rate per client | **3 / 10 minutes** |
| Global Live rate | **6 / 10 minutes** |
| Daily minted Live tokens | **12** |
| Daily / cumulative spend caps | **$5.00 / $12.00** |
| Live reservation | **$0.30 / 600 seconds** |

The per-session ceiling is fixed from the global concurrency cap, not divided by the number of sessions present at that moment. This addresses the join-order gap: an earlier session cannot keep a larger threshold when another visitor joins. At two sessions, each gets 64,800/72,000 and the total hard ceiling is 144,000, leaving 6,000 TPM headroom. The measured local provider peak was 62,775 TPM, below the new soft ceiling.

Lease validation against local D1:

| Scenario | Result |
|---|---:|
| First owner lease | inserted |
| Same owner, second session | **blocked** |
| Second owner | inserted |
| Third owner at global limit 2 | **blocked** |
| Same session refresh while lease active | **blocked** |
| Remaining test rows | owner A + owner B only |

The lease expires at the provider token expiry. Explicit end and provider close retain the lease because an ephemeral Gemini token cannot be revoked. A new token is therefore blocked until that expiry; this is the one-usable-token-per-owner rule. Automatic transient recovery cannot mint a second token during the retained window; it will fail closed rather than create two usable tokens.

Cloudflare’s existing edge rule remains: 30 requests / 10 seconds per IP, block for 10 seconds.

## 3. Deployment preparation validation

| Check | Result |
|---|---|
| API destination security | **8/8** |
| Live lease predicate | **5/5** |
| Unit tests | **110/110** |
| Portfolio validator | **295/295** |
| Legal validator | **79/79** |
| UI refinement browser checks | **11/11** |
| Presentation/focus regression | **24/24** |
| Real node selection | **5/5** |
| Public controls | **23/23** |
| Portfolio with Gemini credits depleted | **9/9** |
| Text/voice independence | **5 passed, 1 skipped** |

**Current (post-deployment) suite:** Public controls **24/24**; text/voice independence **6/6** after the credits were replenished. The table above records the pre-deployment run.

The depleted-credit portfolio suite verifies projects, project overview, workflow, journey, journey chapter, contact, home, Nupa shell and reading while `/api/chat` is forced to the provider 402 response. No AI dependency blocks portfolio navigation.

Specific provider-error messages are preserved: 402 explains depleted Google Gemini prepayment credits; 429 identifies text-model quota/rate limiting; 5xx identifies a text-provider problem; timeouts identify a timed-out text response. Prepayment depletion is non-retryable and no recovery events were observed in local tests.

## 4. Production state and blockers

- Production remains source `37445d2` on Worker `c3960ca4-4b33-4ddd-9b07-e3158adab882` and Pages `c65f2041-b1d8-4759-86dc-bc32247f1019`.
- No deployment has been made.
- Google Gemini prepayment credits are depleted. Production text returns provider HTTP **402**; Live closes with **1011** “Your prepayment credits are depleted.”
- Internal ledger: **$4.800000 today / $9.214763 cumulative**; remaining **$0.200000 daily / $2.785237 cumulative**. No active leases or held reservations.
- Restoring production text and voice requires funding the Google Gemini project. This is outside the allowed changes; no credits were purchased and no billing settings were changed.
- Text chat during an active Live call was skipped because depleted credits prevented maintaining the call.
- Real-device microphone acceptance and mobile remain out of scope.
- The one-token-per-owner lease rule intentionally blocks immediate restart/recovery until the old provider token expires.

Evidence: `results/nupa-api-destination-security.json`, `results/nupa-live-concurrency-security.json`, `results/nupa-portfolio-no-credits.json`, `results/nupa-ui-refinement-local.json`, `results/nupa-text-chat-diagnosis.md`.
