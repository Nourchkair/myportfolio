# Nupa — reliability, spending reconciliation and desktop acceptance

**Status:** local implementation and validation complete. **Nothing deployed.**  
Panel-focus fixes from `9a72392` are preserved. No spending cap, ledger, voice, personality, explanation depth, session duration or D1 control was changed.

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

### New settlement rules

`estimateLiveSettlement()` now distinguishes four cases:

| Case | Treatment |
|---|---|
| Measured usage reported | `max(reported, elapsed pro-rata)`, capped by the reservation |
| Observed activity but no usage report | Server time-based estimate, not the full reservation |
| No usage and no activity | Conservative full reservation fallback |
| Failed/aborted start with no activity and ≤30s | Settle `$0`, release the hold |

The server records:

- `live_voice` for measured token usage;
- `live_estimated` for the time-based difference;
- `live_unreported` only when there is no usage and no activity;
- a `live.settlement` operational event with reason, mode, reserved, reported, estimated, unreported and settled amounts.

**The client is not authoritative on amounts.** Usage is clamped against the session duration, the server performs the settlement calculation, and a client cannot request a lower settlement merely by sending a reason. `start_aborted` is accepted only when there is no reported usage or activity and the elapsed time is short.

### Prevent duplicate reservations and settlements

- A second `POST /api/live/token` for a session with a held token now returns `429 LIVE_SESSION_LIMIT` and a `live.token.duplicate` event. It does not create another reservation.
- Live generation/start guards prevent stale callbacks or double starts from replacing a new session.
- `/api/live/end` is idempotent: once the reservation is released, a repeat returns `released:false` without another charge.
- Turn reports remain idempotent by `turnId`.
- A failed start sends `reason:'start_aborted'`; the local microphone-denial test settled **$0**.

### Local reconciliation evidence

| Case | Reserved | Measured | Estimated / unreported | Settled |
|---|---:|---:|---:|---:|
| Completed spoken turn | $0.300000 | $0.009870 | $0.000389 estimated | **$0.010259** |
| Ended mid-answer, audio observed, no usage metadata | $0.300000 | $0.000000 | $0.005773 estimated | **$0.005773** |
| Microphone denied / failed start | $0.300000 | $0.000000 | $0.000000 | **$0.000000** |
| 60-second expiry with measured usage | $0.080000 local control | $0.011698 | $0.000000 | **$0.011698** |
| API duplicate token | — | — | — | **429, no second hold** |
| API measured + estimate | $0.300000 | $0.000160 | $0.000340 estimated | **$0.000500** |

The completed-turn case proves usage is now persisted before settlement (the final rerun measured $0.009870 and settled $0.010259, not $0.30). The mid-answer case proves a session is not forced to the full reservation simply because usage metadata was not received. The failed-start case proves a denied microphone does not consume the allowance.

### Production spending at 2026-11-29T08:39:08Z

| Item | Value |
|---|---:|
| Daily cap | $3.000000 |
| Cumulative cap | $7.000000 |
| Today, conservative ledger | **$2.400000** |
| Cumulative, conservative ledger | **$6.814763** |
| Daily remaining | **$0.600000** |
| Cumulative remaining | **$0.185237** |
| Measured Live usage | **$1.489813** |
| Conservative `live_unreported` | **$4.341720** |
| Text/other | **$0.983230** |
| Held Live tokens | **0** |
| Held text reservations | **0** |
| Active Live leases | **0** |

A read-only recheck at 2026-11-29T17:47:47Z returned the same figures, with no held reservations or active leases. The raw cumulative ledger is below `$7.00`, but the remaining `$0.185237` is below the `$0.30` Live reservation. **New Live sessions are still blocked by availability, not by an outstanding hold.** The message was accurate.

Production session `57a23ca0-04b2-495d-9d02-da934ea43933` had three token mints, `$0.900000` reserved, `$0.032524` measured and `$0.867476` conservatively settled as unreported under the old rule. No historical ledger row was changed.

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
live.settlement reason=user_end mode=estimated_activity settled=5773
```

The explicit-End test produced `socket_close(1000)` and no false replacement event. The microphone-denial test produced `init_failed` at the microphone phase and a `$0` settlement. A diagnostic with a token in its close reason logged `Bearer [redacted] and [redacted]`, confirming server-side redaction.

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
| Measured internal usage | **$2.473043** |
| — Live token estimate | $1.489813 |
| — Text/other | $0.983230 |
| Conservative `live_unreported` | **$4.341720** |
| Internal cumulative ledger | **$6.814763** |
| Internal remaining | **$0.185237** |
| Actual Google charges | **Not verifiable** |

### Recommended accounting corrections

1. Keep the new measured + server-time-estimate policy for **future** sessions.
2. Keep the conservative full-reservation fallback where there is no measured usage and no activity.
3. Keep `live_estimated` separate from `live_unreported`.
4. Do **not** retroactively adjust the existing ledger without a one-time owner-approved reconciliation against actual Google billing data.
5. For exact future comparisons, use Google Cloud Billing export or an authenticated billing account. That is not configured.

### Recommended testing allowance — approval required

The current cumulative shortage for one `$0.30` Live reservation is **$0.114763**. That is enough to explain the voice block but not enough for meaningful acceptance testing.

Recommendation only, **not applied**:

- temporary cumulative headroom: **+$1.50**;
- temporary daily headroom: **+$0.60** if repeated/concurrent sessions are tested;
- alternatively, a one-time owner-approved ledger reconciliation after comparing against Google billing, rather than a cap increase.

No cap, allowance or ledger value was changed.

## 6. Unresolved limitations

- Production remains on the previous deployed build; these fixes are local only.
- Production Live cannot start under the current cumulative availability unless the owner approves a budget/ledger decision.
- Actual Google invoice data is unavailable.
- Historical close reasons before diagnostics existed cannot be recovered.
- The complete ten-minute wall-clock session and real-device microphone/human acceptance were not run.
- Mobile remains out of scope.

Evidence: `results/nupa-reliability-reconciliation.json`  
Context evidence: `results/nupa-context-real-selection.json`, `results/nupa-context-rapid.json`  
Node evidence: `results/nupa-node-selection.json`  
Presentation evidence: `results/nupa-immersive-presentation.json`
