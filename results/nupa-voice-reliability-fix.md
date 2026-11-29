# Nupa — voice reliability and CORS fix

**Status:** investigated and validated locally. **Not deployed.** Production remains on Worker `21140bf7-c2f0-48a6-84eb-cda1969a5c6f` with the existing `$5.00` daily / `$12.00` cumulative limits. No presentation or visual-design changes were made.

## 1. Actual production disconnection

The production D1 diagnostics identify the WebSocket close precisely:

```text
closeCode: 1011
closeReason: You exceeded your current quota, please check your plan and billing details.
```

The affected session was `fc8415b4-3dc8-4b70-ab56-22a0ded5db9f` (`145.9s`). The provider closed the WebSocket; this was **not** a CORS-triggered WebSocket failure and **not** an internal spending-cap block. The internal ledger was below both approved caps, and the close reason came from Google Gemini.

No Google credits were purchased, no auto-reload was enabled, and no Google billing settings were changed. Provider quota/billing restoration is outside this codebase.

The earlier session settlement was still conservative and secure:

```text
mode: conservative_early_end
reserved: 300000
reported: 44838
unreported: 255162
settled: 300000
reason: provider_close
```

## 2. CORS root cause and fix

### Root cause

`ALLOWED_ORIGINS` contained the custom domains and the Pages project root, but not deployment-specific preview origins such as:

`https://bb65d9dd.nourchkair.pages.dev`

The custom domain already returned:

```text
access-control-allow-origin: https://nourchkair.com
```

The preview origin did not. That explains the diagnostic CORS errors when testing a Pages preview URL. CORS is a separate HTTP issue and does not terminate the Gemini WebSocket.

### Fix

- Exact configured origins remain allowed.
- HTTPS project subdomains matching `*.nourchkair.pages.dev` are allowed.
- CORS headers are applied to preflight, success and error responses.
- Unknown origins receive no CORS header.

Local validation:

| Origin | Preflight | Error response |
|---|---|---|
| `https://preview.nourchkair.pages.dev` | 204 + allow header | 401 + allow header |
| `https://bb65d9dd.nourchkair.pages.dev` | 204 + allow header | allowed |
| `https://evil.example` | no allow header | no allow header |

A real diagnostic POST from the preview origin returned `200` and was stored in local D1.

## 3. WebSocket reliability corrections

### No sends through a closing socket

All Live traffic now passes through `canSendLive()` / `sendLive()`:

- microphone audio;
- end-of-speech;
- context updates and selection updates;
- presentation prompts and continuation nudges;
- tool responses;
- tour prompts.

`voice.socketOpen` is set false as soon as the socket closes or errors. Sends are skipped or caught, so the client no longer attempts audio/context writes through a CLOSING/CLOSED WebSocket.

### Diagnostics delivery

- Diagnostic HTTP requests now retry once on failure.
- Context-update diagnostics are throttled to at most one every 5 seconds; selection diagnostics to one per second.
- This reduces diagnostic traffic and avoids the edge/API rate-limit failure mode caused by rapid interactions.
- Socket/error/settlement diagnostics are not throttled.

### Recovery

- A transient abnormal close (`1006` or non-quota `1011`) schedules **one** recovery session after 1.2 seconds.
- The old session is fully stopped and settled before the replacement starts.
- The replacement creates one new token/reservation; the old lease remains protected until token expiry.
- Recovery is blocked for 60 seconds after an attempt and is cancelled by explicit End, pagehide or a manual restart.
- Quota/billing close (`1011` with quota/billing/plan/exceeded reason) is **not retried**, avoiding a second reservation and repeated quota failures.
- A quota close shows: “Voice is temporarily unavailable because the Gemini API quota or billing limit has been reached. Text chat remains available.”
- Recovery restarts voice but does not resume a cancelled presentation.

Local recovery results:

| Scenario | Result |
|---|---|
| Simulated transient `1006` | 1 → 2 sockets; second session listening/live; 2 tokens; no duplicate/endless loop |
| Simulated quota `1011` | 1 socket; no retry; one token; clear quota message; full early-end settlement |
| Explicit End after recovery | idle, live false |
| Send after socket close | no attempted WebSocket send; no CLOSING/CLOSED failure |

## 4. Validation

| Check | Result |
|---|---|
| Nupa unit tests | **88/88** |
| Portfolio validator | **282/282** |
| Legal validator | **79/79** |
| Presentation/focus regression | **24/24** |
| Visible/rapid context suite | **8/8** |
| Rapid node selections | demo → outreach → target; final answer addressed target |
| CORS preview preflight/error/delivery | passed locally |
| Transient recovery | passed locally |
| Quota no-retry | passed locally |
| Public controls | 23/23 |
| Complete ten-minute session | **Not run** — provider quota is exhausted |
| Production diagnostics after fix | **Not run** — fixes are not deployed |

## 5. Unresolved items

1. **Google Gemini quota/billing is exhausted.** The production WebSocket close was provider code `1011` with the quota message. Voice cannot be restored by code alone. Do not purchase credits or change Google billing without separate approval.
2. CORS, send-gating and recovery changes are local only and require deployment approval.
3. The complete ten-minute session and real-device microphone/human acceptance remain blocked by the provider quota.
4. Recovery limits itself to one attempt per 60 seconds; if the provider remains unavailable, the session stays in the error state and text chat remains available.

Evidence: `results/nupa-voice-reliability-diagnostics.json`.
