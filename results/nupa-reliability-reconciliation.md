# Nupa — reliability, spending reconciliation and desktop acceptance

**Status:** **deployed and smoke-tested 29 November 2026.** Worker `59f9b91a-26fe-42bd-9107-a8ca49c162a6`; Pages `bb65d9dd-53a4-4c1c-b6bc-4935b8b87456`; source `95500bd`. Panel-focus fixes from `9a72392` are preserved. Cumulative cap is **$8.50**; daily cap remains **$3.00**; historical ledger is unchanged.

## 1. Spending reconciliation

### Root cause: why reported sessions still settled at $0.30

The old Live settlement was intentionally conservative but applied the rule to every session:

```js
const unreported = Math.max(0, reserved - reported);
record({ capability: 'live_unreported', usdMicros: unreported });
```

So a session with a measured report of, for example, `$0.027050` was still charged the remaining `$0.272950` as `live_unreported`. **Every ended session settled to the full `$0.30` reservation by construction.**

Three client-side problems made the missing-usage case more common:

1. `usageMetadata` was assigned **after** the `turnComplete` branch, so a `turnComplete` message that also carried usage could persist the turn before the usage was available.
2. `stopVoice()` called `/api/live/end` without first flushing pending usage/transcript/audio observation.
3. Ending mid-turn produced no usage metadata and no activity record, so the old server fell back to the full reservation.

The production test session also showed a separate lifecycle problem:

- three `/api/live/token` calls in roughly two minutes;
- each created a fresh `$0.30` hold;
- no server guard prevented a second held token for the same session;
- a failed microphone start used the same settlement path and could charge the full reservation with no provider turn.

### Security-first settlement rules

`estimateLiveSettlement()` now distinguishes these cases:

| Case | Treatment |
|---|---|
| End while the Gemini token is still usable | **Full reservation**; no refund |
| Token has expired, measured usage reported | Measured usage |
| Token has expired, no measured usage | Conservative full reservation fallback |
| Failed microphone/device start before token mint | No token, no reservation, no charge |

The server records `live_voice` for measured usage and `live_unreported` for the conservative full-reservation fallback. It logs each `live.settlement` decision with `tokenUsable` and mode.

**The client is not authoritative on amounts.** Usage is clamped against the session duration, and the server calculates settlement. Early end cannot request a lower settlement: while the provider token remains usable, the full reservation is retained/charged. This closes the free-token bypass in `0edebf7`.

### Prevent duplicate reservations and settlements

- A second `POST /api/live/token` for a session with a held token now returns `429 LIVE_SESSION_LIMIT` and a `live.token.duplicate` event. It does not create another reservation.
- Live generation/start guards prevent stale callbacks or double starts from replacing a new session.
- `/api/live/end` is idempotent: once the reservation is released, a repeat returns `released:false` without another charge.
- Turn reports remain idempotent by `turnId`.
- Microphone permission is obtained **before** token minting, so a denied/failed microphone creates no reservation at all.
- An aborted start after token minting remains covered by the full reservation; it cannot be refunded while the token is usable.

### Local security/reconciliation evidence

| Case | Reserved | Measured | Settled | Mode |
|---|---:|---:|---:|---|
| Explicit End while token usable | $0.300000 | $0 | **$0.300000** | `conservative_early_end` |
| Engineered `start_aborted` while token usable | $0.300000 | $0 | **$0.300000** | `conservative_early_end` |
| Microphone denied before token mint | — | — | **$0 and no token row** | `init_failed` |
| Unit-simulated expired token with measured usage | $0.300000 | $0.027050 | **$0.027050** | `measured_after_expiry` |
| Duplicate token attempt | — | — | **429, no second hold** | `LIVE_SESSION_LIMIT` |

The original local proof showed the bypass: a token was minted, `/api/live/end` with `start_aborted` settled `$0`, and the provider token still had a future `expiresAt`. After the fix, the same request settles the full `$0.300000`; the token remains usable but is fully paid. A denied microphone now produces **zero token rows and zero cost** because the microphone is acquired first.

Measured usage is still valuable after the token expires: the unit simulation settles `$0.027050`, not the full `$0.30`. The full reservation is only a security fallback while the token can still be used.

### Production spending after deployment and smoke tests

| Item | Value |
|---|---:|
| Daily cap | $3.000000 |
| Cumulative cap | **$8.500000** |
| Today, conservative ledger | **$3.000000** |
| Cumulative, conservative ledger | **$7.414763** |
| Daily remaining | **$0.000000** |
| Cumulative remaining | **$1.085237** |
| Measured Live usage | **$1.500042** |
| Conservative `live_unreported` | **$4.931491** |
| Text/other | **$0.983230** |
| Held Live tokens | **0** |
| Held text reservations | **0** |
| Active Live leases | **2** retained until token expiry |

The two smoke sessions both ended while their Gemini tokens were still usable, so each settled the full `$0.30` under the approved security policy. One was the successful voice smoke; the other was a failed first audio-route attempt whose pagehide ended the session. Neither was adjusted retroactively. **The daily allowance is now exhausted**; personal acceptance testing must resume after the daily reset. The cumulative allowance has **$1.085237** remaining, enough for three more early-end sessions.

The old production session `57a23ca0-04b2-495d-9d02-da934ea43933` remains historical evidence of the old three-mint/full-settlement behavior; no historical ledger row was changed.

### Google billing comparison

Actual Google invoice, credit balance and billing export are **not accessible** from this environment:

- the Gemini API key cannot read invoices or billing data;
- `gcloud` is installed but has no active account;
- no billing export/BigQuery dataset is configured.

The internal ledger remains a token-based estimate, not a confirmed provider charge. A future accuracy check should use Google Cloud Billing export or an authenticated billing account. That is an owner decision and was not implemented.

## 2. Voice lifecycle diagnostics

Added `POST /api/live/diagnostic`. The client sends only operational metadata:

- WebSocket open/close/error and close code/reason;
- provider error name/code;
- initialization phase and failure name/code;
- token expiration;
- microphone failure;
- explicit visitor termination;
- replacement-session races;
- reservation/settlement decisions;
- bounded usage/activity events.

The server:

- requires the existing prototype key, owner token and owned session;
- allowlists event names;
- truncates close reasons and error text;
- redacts token-like strings;
- never logs raw audio, transcripts, prompts, API keys or owner tokens.

Representative local events:

```text
live.client.socket_open
live.client.socket_close  closeCode=1000  closeWasClean=true
live.client.explicit_end
live.client.session_end_requested reason=user_end
live.client.init_failed phase=microphone errorName=NotAllowedError
live.client.token_expired
live.client.replacement_ignored (only for a real stale replacement)
live.activity observedOutput=true hasUsage=false
live.settlement reason=user_end mode=conservative_early_end settled=300000
```

The explicit-End test produced `socket_close(1000)` and no false replacement event. The microphone-denial test produced `init_failed` at the microphone phase with **no token and no cost**. A diagnostic with a token in its close reason logged `Bearer [redacted] and [redacted]`, confirming server-side redaction.

## 3. Contextual responsiveness

### Previous failure was a test-selection problem

The old strict scenario attempted to select `#projectFlow [data-flow-node="demo"]` while the project was still in overview mode. The node was not visible, the selected text was empty, and there was no latest meaningful selection. That run therefore did not test the claimed interruption scenario.

### Changes

- Selection capture remains immediate and now deduplicates identical selection events within 300ms.
- A selection is sent as a user content update with `turnComplete:false`, not only as a silent system-context replacement.
- The selection message explicitly says the latest selection is the primary referent for “this”, “that”, “these” and “what does that mean”.
- The silent system-context update remains the fallback.
- Context is flushed when visitor speech starts.
- A fallback context path exists if the provider rejects the primary context update.

### Results

`scripts/nupa-context-browser.js`: **8/8**

- selection captured while Nupa is speaking;
- “How about this?” resolves to the selected demo node;
- consecutive selection resolves to outreach;
- “What does that mean?” resolves to the latest target selection;
- journey selection overrides stale project context;
- passive selection produces no speech;
- explicit End returns the pill to idle.

Rapid run: demo → outreach → target selected in quick succession; final answer addressed the **target** node.

The strict contextual run is now **8/8**, not 4/5. The earlier 4/5 result is retained only as history of the invalid hidden-target test.

## 4. Desktop validation

| Check | Result |
|---|---|
| Presentation/focus regression | **24/24** |
| Real workflow-node selection | **5/5** |
| Panel centering at 1280×800 | center `639.99, 400` vs `640, 400` |
| Panel centering at 1440×900 | center `720.42, 450` vs `720, 450` |
| Panel centering at 1180×720 | center `595.74, 357.5` vs `590, 360` |
| Panel centering at 1024×768 | center `511.57, 383.8` vs `512, 384` |
| Target inside focused panel | Yes at all tested sizes |
| Text highlight alignment | True at every transition sample |
| Panel restoration | Exact rectangle, transform `none`, no focus/dim marks |
| Navigation during narration | Voice remains live; presentation cancels/pauses |
| Consecutive voice sessions | Second session starts cleanly after explicit End; no stale callback teardown |
| Session expiry | Passed with 60-second local control; `token_expired` and measured settlement |
| Complete ten-minute session | **Not run**; production allowance is insufficient and no cap change was authorized |

Visual evidence remains in:

- `results/nupa-focus-focus-1280.png`
- `results/nupa-focus-1180x720.png`
- `results/nupa-focus-hero-1024.png`
- `results/nupa-focus-transition-1280.png`
- `results/nupa-focus-restore-1280.png`

All voice validation used synthetic MediaStream audio. Real-device microphone and human acceptance testing remain manual.

## 5. Budget assessment

| Item | Amount |
|---|---:|
| Measured internal usage | **$2.483272** |
| — Live token estimate | $1.500042 |
| — Text/other | $0.983230 |
| Conservative `live_unreported` | **$4.931491** |
| Internal cumulative ledger | **$7.414763** |
| Internal remaining | **$1.085237** |
| Actual Google charges | **Not verifiable** |

### Recommended accounting corrections

1. Keep measured-after-expiry reconciliation for future sessions.
2. Keep the full-reservation early-end policy while the provider token remains usable.
3. Do **not** retroactively adjust the existing ledger without a one-time owner-approved reconciliation against actual Google billing data.
4. For exact future comparisons, use Google Cloud Billing export or an authenticated billing account. That is not configured.

### Recommended testing allowance — approval required

The daily allowance is exhausted; do not increase it without approval. After the daily reset, the **$1.085237** cumulative remainder can cover three more `$0.30` early-end reservations. No further cap change is required for the immediate desktop acceptance round.

Recommended approach:

- resume personal acceptance after the daily reset;
- keep the cumulative cap at **$8.50** and daily at **$3.00** unless a further testing round needs approval;
- if a fourth session is needed, request approval rather than silently changing the ledger;
- compare future charges with Google Cloud Billing export or an invoice before any retroactive ledger correction.

No historical ledger, daily cap or Google billing setting was changed.

## 6. Deployment and rollback

- Deployed source: `95500bd` (contains `0edebf7` plus the security hard-stop).
- Worker: `59f9b91a-26fe-42bd-9107-a8ca49c162a6`.
- Pages: `bb65d9dd-53a4-4c1c-b6bc-4935b8b87456` / `https://bb65d9dd.nourchkair.pages.dev`.
- Production smoke: real Sadachbia voice answer; unified pill active; no bottom bar; explicit End returned to idle; early-end settlement full `$0.300000` with measured `$0.010229` and unreported `$0.289771`.
- Rollback Worker: `75007f5d-28da-4061-927b-84b9c8222372`.
- Rollback Pages: `a955e64d-9d94-4df4-8fd4-f9e080040f75` (source `3da19a6`).
- Roll back Worker and Pages together. D1 was not migrated; historical ledger rows remain. Rolling back restores the `$7.00` cumulative configuration from the previous Worker.
- Runbook: `ai-nour/docs/production-deployment.md` §9.

## 6. Unresolved limitations

- Deployment is live; rollback targets are recorded above.
- Production Live is still blocked **for today** by the exhausted daily cap; cumulative room remains for tomorrow's acceptance work.
- Actual Google invoice data is unavailable.
- Historical close reasons before diagnostics existed cannot be recovered.
- The complete ten-minute wall-clock session and real-device microphone/human acceptance were not run.
- Mobile remains out of scope.

Evidence: `results/nupa-reliability-reconciliation.json`; production smoke: `results/nupa-reliability-production-validation.json`
Context evidence: `results/nupa-context-real-selection.json`, `results/nupa-context-rapid.json`  
Node evidence: `results/nupa-node-selection.json`  
Presentation evidence: `results/nupa-immersive-presentation.json`
