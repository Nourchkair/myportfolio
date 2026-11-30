# Nupa — bounded immediate voice restart

**Status:** deployed on 30 November 2026 as source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`. UI, personality, Sadachbia, Gemini 3.8 Live, token optimization and API destination security are preserved.

## 1. Provider availability

The owner replenished Google Gemini prepaid credits. A limited local provider smoke connected successfully, answered, ended, immediately restarted, answered again, and ended cleanly.

- Initial session: connected and answered.
- Immediate replacement: connected and answered.
- Third immediate replacement: **clear capacity rejection**, not a provider failure or reconnect loop.
- Replacement token prompt contained `CONVERSATION SO FAR` from the persisted D1 session.
- Both replacement budgets were `64,800 soft / 72,000 hard`, `maxConcurrent: 2`.
- No provider quota close occurred.

## 2. Chosen restart architecture

A bounded replacement-token mechanism, not unrestricted re-minting.

- The D1 conversation session remains stable, preserving transcript, visitor profile and brief.
- The same session may replace its active lease after explicit end or a provider close.
- Every unexpired `live_tokens` row with status `held` or `reconciled` counts toward global usable-token capacity for the full provider-token lifetime.
- The old ephemeral token is **not revoked and not financially released**. Its reservation is settled conservatively at the full `$0.30`; a replacement requires a new `$0.30` reservation.
- A different D1 session for the same owner is blocked while the retained lease exists.
- A second active token for the same session is rejected while the first is held.
- With global capacity 2, one immediate replacement is allowed (old retained token + new active token). A further immediate replacement is capacity-limited until the oldest token expires.
- The replacement token gets the same fixed TPM ceiling; old and new cannot each assume the full Tier 1 budget.

This satisfies:
- immediate restart after explicit end;
- recovery after unexpected disconnect;
- immediate replacement after accidental termination;
- continuity through the D1 session brief;
- no duplicate active token for the same session;
- all usable tokens counted globally;
- no financial release while the old token remains usable;
- no unlimited restart bypass.

## 3. Session resumption / revocation evaluation

Gemini Live exposes session-resumption handles (`sessionResumption` / `sessionResumptionUpdate`) for restoring model state. It does **not** revoke the previous ephemeral auth token. A replacement connection still requires a usable token, and the old token remains valid until expiry.

Reusing a single token across connections would require changing the token-use model or introducing a proxy; it would not remove the risk of the same credential being used twice. The bounded replacement design avoids major architecture changes and keeps the old token counted financially and globally.

**Trade-off:** at global concurrency 2, only one immediate replacement is possible before the oldest retained token expires. Additional rapid restarts receive a clear capacity message. This is the safe limit under the current direct-to-Gemini architecture. A truly unlimited restart would require a server-side WebSocket proxy or provider token revocation, neither of which is currently available/approved.

## 4. Configuration

| Setting | Value |
|---|---:|
| Global concurrent/usable Live capacity | **2** |
| Per-owner active sessions | **1** |
| Per-session soft / hard TPM | **64,800 / 72,000** |
| Two-session hard ceiling | **144,000 TPM** |
| Daily Live token mints | **20** |
| Live rate per client | **8 / 10 minutes** |
| Global Live rate | **16 / 10 minutes** |
| Daily / cumulative caps | **$5.00 / $12.00** |
| Reservation | **$0.30 / 600 seconds** |

The rate limits were raised from 3/6 to 8/16 because legitimate accidental restarts should not hit the abuse limit after two attempts. Capacity (2 usable tokens), the new reservation per replacement, the daily cap and the 20-mint daily limit remain the stricter controls. Cloudflare still applies 30 requests/10s/IP.

## 5. Validation

| Check | Result |
|---|---|
| Provider smoke: initial session | passed |
| Immediate restart | passed |
| Second voice turn after restart | passed |
| Third restart clear capacity rejection | passed |
| Replacement prompt contains conversation brief | passed |
| Replacement TPM budget | passed |
| Unexpected close recovery | **4/4** |
| Client-reported termination / replacement / capacity | **6/6** |
| Same-session lease replacement | allowed |
| Same owner, different session | blocked |
| Duplicate active token | rejected |
| Usable-token global capacity | 2, third blocked |
| Old-token expiry frees capacity | passed |
| Unit tests | **110/110** |
| Portfolio validator | **295/295** |
| Legal validator | **79/79** |
| UI refinement | **11/11** |
| Presentation/focus | **24/24** |
| Node selection | **5/5** |
| Public controls | **24/24** |
| Portfolio with no AI credits | **9/9** |

Financial evidence from the termination test: two `$0.30` reservations were settled, the lease retained the replacement token, no third token was created, and the duplicate active request was rejected.

## 5b. Production deployment and validation (30 November 2026)

Source `1ac55c0` is live on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`.

- Full production smoke: **15/16**; the one failure was a harness state-isolation issue on text-before-voice, revalidated in a fresh session.
- Targeted continuity run: **10/10**.
- Text before voice: passed, answer returned Nupa identity.
- First voice question: “What does the SMS workflow do?”; first answer described the AI SMS agent.
- Immediate restart: passed.
- Explicit follow-up: “before I restarted, what were we talking about?”; replacement answer: “We were discussing the AI SMS agent for H2Ops, focusing on how it lets customers communicate at their own pace while maintaining a consistent response process.”
- Token payload: `gemini-3.8-live`, `Sadachbia`, `64,800 / 72,000` TPM, `maxConcurrent: 2`, `CONVERSATION SO FAR` present.
- Third immediate restart in the full smoke: **429 `LIVE_SESSION_LIMIT`** with clear capacity feedback; no third token.
- Four tokens minted across both runs; all four settled at the full **$0.30** reservation (reported usage **$0.028245**, conservative unreported **$1.171755**).
- Production D1 diagnostics: token windows, **189-character** context updates, four settlements, four socket closes **1000**, **0** recovery events.
- Ledger after validation: **$1.207472 today / $10.422235 cumulative**; remaining **$3.792528 daily / $1.577765 cumulative**. Mints **4/20**; held reservations **0**.
- At validation time one replacement lease and two continuity tokens remained counted until **06:02:44–06:03:05 UTC**; new Live starts were capacity-limited until then, by design.

Full record: `results/nupa-bounded-restart-production-validation.md`, `results/nupa-bounded-restart-production-validation.json`, `results/nupa-production-final-smoke.json`, `results/nupa-production-continuity.json`.

## 6. Remaining limitations

- One immediate replacement at global capacity 2; further rapid replacements wait for the oldest token expiry. This is the bounded security trade-off.
- Old ephemeral tokens cannot be revoked; they continue to count toward capacity and their reservations remain settled.
- A transient recovery during full capacity fails closed with the specific capacity message.
- The provider smoke used synthetic microphone input.
- Text chat before, during and after the replenished-credit voice session passed **6/6**; production text before and after voice also passed.
- Google Gemini has no API-readable remaining-credit balance; the owner confirmed replenishment. No credits were purchased by this implementation.
- Cumulative headroom after validation is **$1.577765**; no further paid validation was run.
- Real-device microphone acceptance and mobile remain out of scope.

Evidence: `results/nupa-bounded-restart-production-validation.md`, `results/nupa-bounded-restart-production-validation.json`, `results/nupa-production-final-smoke.json`, `results/nupa-production-continuity.json`, `results/nupa-restart-smoke-local.json`, `results/nupa-recovery-smoke-local.json`, `results/nupa-termination-reports-local.json`, `results/nupa-live-concurrency-security.json`.
