# Live voice spending and exposure analysis — Phase 4

Status: **10-minute sessions (600 seconds) are the current public deployment setting. No WebSocket proxy.** The provider-issued ephemeral token expiry and the prepaid reservation are the enforcement points, not a frontend timer. Reconciliation now uses measured usage after token expiry and a conservative full-reservation hold for early termination while the token is still usable; see `results/nupa-reliability-reconciliation.md`.

## Current controls

| Control | Default | Effect |
| --- | --- | --- |
| Live model | `gemini-3.8-live` | Retained. |
| Live session duration | **600 seconds** | Configurable 60–600s; current production control is 600s. |
| Ephemeral token expiry (`expireTime`) | **600 seconds** | Gemini rejects messages after this time; provider-enforced. |
| New-session window | 60 seconds | Token must be used promptly to start one session. |
| Uses per token | 1 | One token cannot start multiple sessions. |
| Reservation | **$0.30** at 600s | `max($0.08 floor, ceil(minutes × $0.03))`; current 600s reservation is $0.30. |
| Reservation hold | 15 minutes | Covers the 10-minute token plus a 5-minute reconciliation grace period. |
| Daily minted-token cap | 0 = unlimited in the temporary acceptance configuration | The $3 daily budget and concurrent limits remain binding. |
| Rate limits | 0 = unlimited in the temporary acceptance configuration | The Cloudflare edge rule and spending caps remain in force. |
| Daily cap | $3.00 USD for acceptance testing (admin-lowerable; originally $1.00) | Blocks token issuance and text usage when reached. |
| Cumulative cap | $7.00 USD (~$9.95 CAD; admin-lowerable) | Evaluation budget under the $10 CAD approval. |

## Production validation

- Production `/api/live/token` is configured for `sessionSeconds=600` and an `expiresAt` 600 seconds ahead.
- A real production Live session connected, produced audio and a transcript, executed portfolio navigation, and persisted the turn (12/12).
- The reservation at 600 seconds is **$0.30**.
- Emergency shutdown blocked new sessions and restored cleanly (10/10).
- Production budget after V2 validation: **$1.687531 USD / ~$2.3994 CAD** cumulative, **$0.790668 USD** daily, no held reservations.
- Voice: **Sadachbia** (deployed 28 November 2026).

## Provider-side vs application-side duration

- Gemini Live audio-only sessions have a provider limit of about **15 minutes**; the WebSocket connection is limited to about **10 minutes**.
- An ephemeral token’s `expireTime` limits how long messages can be sent on that connection. The server sets it to the selected session duration (default 300s; 600s maximum), so the cap is enforced by Gemini, not by a browser timer.
- The browser does have no countdown that ends the session; it only cleans up when the provider closes or the user stops voice.
- `newSessionExpireTime` remains 60s, so a token cannot be minted and held indefinitely before connecting.
- The server does not use a frontend timer as the duration enforcement mechanism.

## Per-session maximum cost at 10 minutes (admin maximum)

Using the configured rates and 25 input-audio tokens/second:

| Component | Maximum tokens | Rate per million | Maximum cost |
| --- | ---: | ---: | ---: |
| Audio input | 25 × 600 = 15,000 | $3.00 | $0.0450 |
| Audio output | 25 × 600 = 15,000 | $12.00 | $0.1800 |
| Text/system/input overhead | ~2,000 | $0.75 | ~$0.0015 |
| **Total per 10-minute session** | | | **~$0.2265** |

The **$0.30 reservation is larger than the modeled 10-minute maximum**. Under the approved $3.00 daily cap, reservations limit concurrent or sequential sessions; the 12-token/day limit and concurrent voice caps also govern exposure. The reservation remains conservative if the session is shorter or the model uses less output.

## Abandoned and unreported connections

1. Minting creates a held reservation for 15 minutes.
2. A reported turn records measured token usage under `live_voice`.
3. **Early end while the Gemini token is still usable retains/charges the full reservation.** The ephemeral token cannot be revoked and remains usable through expiry, so refunding an early end would permit free provider use.
4. After token expiry, measured usage settles at the measured amount. If there is no measured usage, the conservative full reservation is recorded under `live_unreported`.
5. Microphone permission is acquired before token minting; a denied microphone creates no token or reservation. Duplicate held tokens for the same session are rejected.
6. The global daily minted-token count remains a secondary cap when configured.

Residual risk: the reservation is an **internal accounting control**, not a provider-side billing cap. A party holding a valid token can consume up to the token lifetime of Gemini usage before the server sees a report. At 600s, the reservation is $0.30; the modeled maximum ($0.2265) remains below the $0.30 reservation. Do not increase the session duration or lower the per-minute reservation without recalculating.

## Admin configuration

The admin **Controls** tab exposes:

- Live session duration (60–600 seconds; default 300).
- Daily spending cap (at or below the approved deployment maximum).
- Cumulative spending cap (at or below the approved deployment maximum).

Changing the session duration affects the next token: the server reads `live_session_seconds`, calculates the reservation from the configured per-minute rate and minimum, and mints the token with that `expireTime`. Existing tokens keep their issued expiry.

The deployed maxima remain environment-configured (`DAILY_SPEND_CAP_USD_MICROS`, `CUMULATIVE_SPEND_CAP_USD_MICROS`) and cannot be exceeded from the dashboard.

## WebSocket proxy decision

A server-side WebSocket proxy is **not implemented**.

| Dimension | Direct ephemeral token (current) | Worker WebSocket proxy |
| --- | --- | --- |
| Permanent key exposure | Never in browser; one-use token | Never in browser |
| Exact metering | Browser-reported usage; provider expiry + reservation | Full server-side metering possible |
| Hard cutoff | Provider-enforced `expireTime` | Server can terminate immediately |
| Abandoned connections | 15-minute hold + settlement | Stronger immediate close |
| Reliability | Fewer hops; lowest latency | Extra hop, reconnect/tool-call complexity |
| Cost | $0 fixed; Gemini usage only | Worker/WebSocket runtime can add CPU/duration or Durable Object cost |
| Bilingual/interruption/recovery | Already working | Must be reimplemented and retested |

With a 10-minute token expiry and a reservation above the modeled maximum, the direct architecture is adequate for the current deployment. Revisit a proxy if sessions need to exceed 10 minutes, abuse appears, exact per-second metering is required, or a zero-fixed-cost WebSocket path can preserve tool calls, interruptions, bilingual transcription, and recovery.
