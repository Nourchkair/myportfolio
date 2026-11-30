# Live voice spending and exposure analysis — Phase 4

Status: **Historical production observations below describe earlier direct-token deployments.** Current source sets a $2/day and $15/UTC-calendar-month budget, counts held reservations, limits voice to 600 cumulative active seconds per anonymous browser credential per UTC day, and permits two simultaneous global connections. The production gateway is disabled in source and the legacy direct-token route fails closed. Production deployment of these current source controls has not been independently verified; this document is not authorization to enable voice.

## Current source controls (not production-verified)

| Control | Default | Effect |
| --- | --- | --- |
| Production voice | **Disabled** | `VOICE_GATEWAY_ENABLED=false`; direct-token issuance fails closed. |
| Live model / duration | `gemini-3.8-live` / **600 seconds maximum** | Source configuration; any public gateway enablement requires separate approval. |
| Gateway reservation | **$0.30** at 600s | Held atomically against both spend windows and reconciled once. |
| Reservation hold | 15 minutes | Covers the configured session plus reconciliation grace period. |
| Daily minted-token cap | 20 in production source config | Additional defense-in-depth; does not replace spend or active-time limits. |
| Rate limits | 8 per client / 16 global per 10 minutes in source config | Additional admission limits. |
| Daily cap | **$2.00 USD per UTC day** | Shared text/voice budget; held reservations count. |
| Calendar-month cap | **$15.00 USD per UTC month** | Shared text/voice budget; prior-month spend is excluded, and held reservations count. |
| Voice allowance | **600 cumulative active seconds per anonymous browser credential per UTC day** | Repeat activations are allowed while time remains; inactive gaps do not consume active seconds. |
| Concurrent voice | **2 global connections** | Enforced across visitors. |

## Historical production validation (prior deployment)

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

The **$0.30 reservation is larger than the modeled 10-minute maximum**. Under the current source policy, both spend windows count reservations, while the 600-active-second visitor allowance and two-connection ceiling further bound voice use. This cost model is not a provider-side spending limit.

## Abandoned and unreported connections

1. Minting creates a held reservation for 15 minutes.
2. A reported turn records measured token usage under `live_voice`.
3. **Early end while the Gemini token is still usable retains/charges the full reservation.** The ephemeral token cannot be revoked and remains usable through expiry, so refunding an early end would permit free provider use.
4. After token expiry, measured usage settles at the measured amount. If there is no measured usage, the conservative full reservation is recorded under `live_unreported`.
5. Microphone permission is acquired before token minting; a denied microphone creates no token or reservation. Duplicate held tokens for the same session are rejected.
6. The daily minted-token count is additional defense-in-depth; it does not replace the active-time or monetary limits.

Residual risk: a reservation is an **internal accounting control**, not a provider-side billing cap. If voice is separately approved and enabled, provider charges and server reconciliation must still be monitored. Do not increase the session duration or lower the reservation without recalculating.

## Admin configuration

The admin **Controls** tab exposes:

- Live session duration (60–600 seconds; default 300).
- Daily spending cap (at or below the $2 source maximum).
- UTC calendar-month spending cap (at or below the $15 source maximum).

Changing the session duration affects the next token: the server reads `live_session_seconds`, calculates the reservation from the configured per-minute rate and minimum, and mints the token with that `expireTime`. Existing tokens keep their issued expiry.

The source maxima are environment-configured (`DAILY_SPEND_CAP_USD_MICROS`, `MONTHLY_SPEND_CAP_USD_MICROS`) and cannot be exceeded from the dashboard. Monthly spend is measured by UTC calendar month, with held reservations included. Production verification is pending; do not infer that these source settings are deployed.

## Gateway implementation and production status

The controlled server-side WebSocket gateway is implemented in source but remains disabled in the production config. The legacy direct-token production path fails closed.

| Dimension | Legacy direct ephemeral token (development only) | Controlled voice gateway (implemented; disabled in production source) |
| --- | --- | --- |
| Permanent key exposure | Never in browser; one-use token | Never in browser |
| Usage / allowance accounting | Browser-reported usage; provider expiry + reservation | Server-reconciled usage and active-time allowance |
| Connection control | Provider-enforced expiry | Server-controlled relay and global connection leases |
| Abandoned connections | 15-minute hold + settlement | Relay cleanup plus reservation reconciliation |
| Reliability | Fewer hops | Additional relay hop; tested offline and in controlled acceptance |
| Cost | Gemini usage | Gemini plus Cloudflare Free-plan resource usage; headroom must be verified |
| Production status | Disabled by the production legacy-route guard | Disabled by `VOICE_GATEWAY_ENABLED=false` |

Do not enable either public voice path until provider configuration, budget headroom, acceptance evidence and security checks are all verified read-only and separately approved.
