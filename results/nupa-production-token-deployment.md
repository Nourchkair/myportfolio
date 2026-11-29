# Nupa token-optimization production deployment

**Status: deployed and smoke-tested.** Source `37445d2` includes `0f2aa5c`, `1d36080` and `ab1924d`, plus the concurrent-session TPM budget patch. No credits were purchased, billing was not changed, caps were not raised, and no additional features were added.

## Deployment

| Surface | New | Previous |
|---|---|---|
| Worker | `c3960ca4-4b33-4ddd-9b07-e3158adab882` | `21140bf7-c2f0-48a6-84eb-cda1969a5c6f` |
| Pages | `c65f2041-b1d8-4759-86dc-bc32247f1019` | `bb65d9dd-53a4-4c1c-b6bc-4935b8b87456` |
| Source | `37445d2` | `53382a3` / `95500bd` |

`https://api.nourchkair.com/api/health` returned `ok: true`, D1 connected. `https://nourchkair.com/` serves `src/main.js?v=158`.

## Concurrency and financial protections

- Existing concurrency limits remain unchanged: `MAX_CONCURRENT_LIVE_SESSIONS=20`, `MAX_LIVE_SESSIONS_PER_OWNER=20`.
- At token minting, the client TPM soft/hard thresholds are divided by the number of active Live leases. One session keeps `100k/125k`; two share `50k/62.5k` each; four share `25k/31.25k` each.
- The production smoke minted with `activeLiveSessions=1`, compression `32k` trigger / `16k` target.
- Caps remain `$5.00` daily / `$12.00` cumulative; reservation remains `$0.30` for 600 seconds.
- No held Live or text reservations after the smoke. One concurrency lease remains until the provider token expires, by existing policy.
- External writes and Resend remain disabled.

## Production smoke — 6/6

Session `d93437a7-9b36-4cb1-a8c6-db76c5fb494d`, reservation `0c61b082-4506-4dc5-842d-657960d1ce89`, 27.5 seconds.

| Check | Result |
|---|---|
| Voice connection | listening/live |
| Diagnostic delivery | `live.client.context_update_sent` stored |
| Compact context updates | **197** and **189** chars |
| Voice Agent recognition | correct receptionist/phone description |
| SMS Agent recognition | correct text/SMS description |
| Dynamic panel transition | spotlight switched Voice → SMS |
| AI pointer movement | `translate3d(871px, 292px, 0px)` → `translate3d(871px, 550px, 0px)` |
| Clean termination | close `1000`, clean, `idle`, live false |

Token windows: `6,738` and `13,909` input TPM, both `normal` pressure. No quota close and no recovery.

Evidence: `results/nupa-production-token-smoke.json`, `results/nupa-production-token-smoke-1440.png`.

## Balances after smoke

| Measure | Value |
|---|---:|
| Internal ledger today | **$3.900000** |
| Internal ledger cumulative | **$8.314763** |
| Daily remaining | **$1.100000** |
| Cumulative remaining | **$3.685237** |
| Smoke reported token usage | **$0.009757** |
| Smoke settled reservation | **$0.300000** |

Breakdown: **$5.766668** conservative unreported Live settlement, **$1.564865** measured Live usage, **$0.931422** carryover, **$0.051719** text/other, **$0.000089** summaries.

Google AI Studio remains authoritative: user-provided balance before the smoke was **CA$4.66 prepaid credit / CA$17.01 monthly project spend**. The smoke adds about **$0.009757** internal provider estimate. No credits were purchased and no billing settings changed.

## Rollback

Worker:

```bash
cd ai-nour
npx wrangler rollback 21140bf7-c2f0-48a6-84eb-cda1969a5c6f \
  --config wrangler.production.toml \
  --name ai-nour-production \
  -m "Rollback token optimization" -y
```

Pages: Cloudflare dashboard → Pages → `nourchkair` → Deployments → `bb65d9dd-53a4-4c1c-b6bc-4935b8b87456` → **Rollback to this deployment**, or redeploy source `95500bd`.

No D1 migration or schema change was made. Do not delete production records during rollback.
