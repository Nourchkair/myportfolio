# Nupa — production deployment validation

**Status:** deployed on 30 November 2026. Source `1ac55c0` is live on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`. The bounded immediate-restart mechanism, API destination allowlist, refined desktop UI and concurrency protections are preserved and live.

## 1. Deployment

| Item | Value |
|---|---|
| Source commit | `1ac55c0` |
| Worker | `ai-nour-production`, version `0df1509a-451a-44a0-b85a-5dbc8b431e8b` |
| Worker domain | `https://api.nourchkair.com` |
| Pages | `nourchkair`, deployment `c42bef2f-4883-4760-ab83-7740b74e5278` |
| Public site | `https://nourchkair.com` |
| Static asset version | `main.js?v=164` |
| D1 migration | none; code/config only |

## 2. Pre-deployment checks

- Google Gemini text endpoint returned **HTTP 200** with `OK`.
- Internal ledger immediately after the daily reset: **$0.000000 today / $9.214763 cumulative**; remaining **$5.000000 daily / $2.785237 cumulative**.
- Active Live leases **0**, held Live tokens **0**, held text reservations **0**, daily Live mints **0**.
- No credits were purchased, no billing settings changed and no caps increased.

## 3. Preserved configuration

| Setting | Production value |
|---|---:|
| Global usable Live capacity | **2** |
| Active sessions per owner | **1** |
| Per-session soft / hard TPM | **64,800 / 72,000** |
| Two-session hard ceiling | **144,000 TPM** |
| Daily Live token mints | **20** |
| Live attempts per client / global | **8 / 16 per 10 minutes** |
| Daily / cumulative caps | **$5.00 / $12.00** |
| Reservation | **$0.30 / 600 seconds** |
| Model | **gemini-3.8-live** |
| Voice | **Sadachbia** |

The token payload confirmed `model: gemini-3.8-live`, voice `Sadachbia`, `softLimit: 64800`, `hardLimit: 72000`, `maxConcurrent: 2`.

## 4. Validation results

| Check | Result | Evidence |
|---|---|---:|
| Full production smoke | **15/16** | `results/nupa-production-final-smoke.json` |
| Fresh-session production text check | **1/1** | `results/nupa-production-text-check.json` |
| Targeted production continuity run | **10/10** | `results/nupa-production-continuity.json` |
| Voice connection | passed | full smoke |
| Text before voice | passed | continuity run |
| Immediate restart after ending voice | passed | full smoke + continuity |
| Explicit follow-up continuity | passed | continuity run |
| Text after voice | passed | full smoke |
| Third immediate restart capacity-limited | passed | full smoke `LIVE_SESSION_LIMIT` |
| Gemini 3.8 Live + Sadachbia | passed | token payload |
| Fixed TPM budget | passed | token payload |
| Conversation brief in replacement token | passed | token payload |
| Panels stationary | passed | **0px** geometry change |
| Native glow, no outline | passed | `outline: none`, box-shadow glow |
| Borderless text emphasis | passed | `0px` border, no shadow |
| Microphone activation independent | passed | gate shown, chat stayed hidden |
| Chat activation independent | passed | chat opened without voice |
| Diagnostic delivery | passed | D1 `live.client.*` events |
| Clean termination | passed | socket close **1000**, clean |
| Recovery-loop absence | passed | **0** recovery events |

### Harness note

The full smoke reported one failure, `production text chat works before voice`, because that browser profile restored a prior voice session and the check ran before the panel hydrated. The product text endpoint was not at fault: the isolated fresh-session check returned the Nupa identity answer, and the targeted continuity run passed text-before-voice **1/1**.

The full smoke's continuity assertion was also invalid because the synthetic microphone stream's tracks were stopped when the first voice session ended. The targeted run rebuilt the microphone stream for the replacement session and proved continuity **10/10**.

### Explicit continuity evidence

First voice question: **“What does the SMS workflow do?”**

First answer: “The AI SMS agent lets customers interact with the business through text at their own pace. It uses conversational AI to understand incoming messages, provide accurate responses, and keep the conversation going smoothly without manual intervention.”

After ending and immediately restarting, the follow-up was **“before I restarted, what were we talking about?”**

Replacement answer: “We were discussing the AI SMS agent for H2Ops, focusing on how it lets customers communicate at their own pace while maintaining a consistent response process.”

The persisted D1 session contains the first text turn, first voice turn and follow-up. The replacement token's system instruction contained `CONVERSATION SO FAR`.

## 5. Capacity and financial evidence

Four Live tokens were minted across the two production runs. All four were settled at the full **$0.30** reservation because the provider token remains usable until expiry.

| Token | Created (UTC) | Status | Reserved | Reported usage |
|---|---|---:|---:|---:|
| `1bfc1f50…` | 05:41:59 | reconciled | $0.300000 | $0.009869 |
| `60a571f8…` | 05:42:20 | reconciled | $0.300000 | $0.000000 |
| `0e928181…` | 05:52:44 | reconciled | $0.300000 | $0.009872 |
| `80b5ff66…` | 05:53:05 | reconciled | $0.300000 | $0.008504 |

- The third immediate restart in the full smoke returned **429 `LIVE_SESSION_LIMIT`** with clear capacity feedback; no third token was created in that run.
- The continuity run began after the first run's tokens expired and successfully minted again, confirming production capacity release.
- Daily Live mints: **4 / 20**.
- Held Live tokens: **0**. Held text reservations: **0**.
- One replacement lease remains until **06:03:05 UTC**; the two continuity tokens count toward usable capacity until **06:02:44** and **06:03:05 UTC** respectively. New Live starts are capacity-limited until then, by design.

### Internal ledger

| Item | USD |
|---|---:|
| Today | **$1.207472** |
| Cumulative | **$10.422235** |
| Daily remaining | **$3.792528** |
| Cumulative remaining | **$1.577765** |
| Live unreported conservative settlement | **$1.171755** |
| Live reported usage | **$0.028245** |
| Text/other | **$0.007472** |

The ledger charges the full reservation on early end while the token remains usable, so the live charge is intentionally conservative. The reported token usage is lower.

No credits were purchased. The Google API key cannot read the prepayment balance or invoices; the owner reported the project replenished, and production text plus four Live sessions succeeded. No billing settings were changed.

## 6. Diagnostics and termination

Production D1 received:

- `live.token.issued` ×4, model `gemini-3.8-live`, reservation `$0.300000`;
- `live.client.token_window` ×4, pressure `normal`, peak input TPM 6,636–20,089;
- `live.client.context_update_sent` ×3, compact **189-character** SMS hover updates;
- `live.settlement` ×4, `conservative_early_end`, full `$0.300000` settled;
- `live.client.socket_close` ×4, close code **1000**, clean;
- `live.client.init_failed` ×1, the expected third-restart `LIVE_SESSION_LIMIT`;
- **0** recovery events after explicit ends.

## 7. Visual and interaction validation

- Three project panels retained identical left/top/width/height before and after spotlight, with **0px** movement.
- Panel outline was `none`; glow was a native box-shadow on the existing panel surface.
- Text emphasis had a **0px** border, no shadow and a translucent background.
- Microphone activation showed the consent gate while the chat panel remained hidden.
- Chat activation opened the panel independently of voice.
- Screenshot: `results/nupa-production-final-smoke-1440.png`.

## 8. Remaining limitations

- One immediate replacement is allowed at global capacity 2. Further rapid restarts wait for the oldest provider token to expire.
- The old ephemeral Gemini token cannot be revoked. It remains counted globally and its reservation remains settled until the provider token lifetime ends.
- A transient recovery during full capacity fails closed with the capacity message.
- Conversation continuity is carried by the persisted D1 brief, not the provider's in-memory session state.
- The production smoke used synthetic microphone input; real-device microphone acceptance and mobile remain out of scope.
- The internal ledger is not a Google invoice. Exact Google credit balance remains owner-provided.
- Cumulative remaining headroom is **$1.577765**; no further paid validation was run.

## 9. Rollback

- Previous Worker: `c3960ca4-4b33-4ddd-9b07-e3158adab882` (source `37445d2`).
- Previous Pages: `c65f2041-b1d8-4759-86dc-bc32247f1019` (source `37445d2`).
- No D1 migration or schema change was applied. Roll back Worker and Pages together so the bounded-restart client does not call the older Worker.

```bash
cd ai-nour
npx wrangler rollback c3960ca4-4b33-4ddd-9b07-e3158adab882 \
  --config wrangler.production.toml \
  --name ai-nour-production \
  -m "Rollback bounded restart deployment" -y
```

Pages: Cloudflare dashboard → Pages → `nourchkair` → Deployments → `c65f2041-b1d8-4759-86dc-bc32247f1019` → **Rollback to this deployment**; or redeploy commit `37445d2`.

## 10. Constraints observed

- No credits purchased.
- No billing settings changed.
- No spending caps increased.
- No new product features introduced during deployment.
- No mobile optimization started.
