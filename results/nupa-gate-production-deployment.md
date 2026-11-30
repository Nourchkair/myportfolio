# Nupa — confirmed-speech gate production deployment

**Deployed:** 30 November 2026, source `c263491`.

| Resource | Value |
|---|---|
| Worker | `ai-nour-production`, version `1138dc88-4b07-4866-8986-71f51b98f8d4` |
| Worker domain | `https://api.nourchkair.com` |
| Pages | `nourchkair`, deployment `5507861e-1bb3-4540-b211-eeb2192e230d` |
| Public site | `https://nourchkair.com` |
| Asset versions | `main.js?v=165`, `companion.js?v=126` |
| D1 migrations | none |

## Pre-deployment verification

- Unconfirmed provider interruption: the Gemini Live SDK contract is `interrupted > turn_complete`. The unconfirmed path leaves `autoPresentation` and presentation state intact; `turnComplete` still persists the turn and schedules `scheduleAutoPresentation` or `schedulePresentationContinuation`. A confirmed interruption is the only path that cancels playback and pauses the presentation.
- Internal ledger before the smoke: **$1.507472 today / $10.722235 cumulative**; remaining **$3.492528 daily / $1.277765 cumulative**.
- Active Live leases **0**, held Live tokens **0**, held text reservations **0**, daily mints **5/20**.

## Production smoke — 8/8

| Check | Result |
|---|---|
| Production voice starts | passed |
| Nupa begins narration | passed |
| 40 ms synthetic speaker/click spike does not confirm interruption | passed |
| 40 ms spike does not cancel playback | passed |
| Session remains connected after spike | passed |
| `gemini-3.8-live` and Sadachbia preserved | passed |
| Microphone-settings diagnostic delivered | passed |
| Clean end | passed |

The smoke used a synthetic microphone, so `echoCancellation`, `noiseSuppression` and `autoGainControl` were null in `microphone_settings`; actual MacBook values remain for physical acceptance. No false interruption was confirmed during playback.

Evidence: `results/nupa-gate-production-smoke.json`, screenshot `results/nupa-gate-production-smoke-1440.png`.

## Budget after smoke

| Item | Value |
|---|---:|
| Spent today | **$1.807472** |
| Daily remaining | **$3.192528** |
| Cumulative spent | **$11.022235** |
| Cumulative remaining | **$0.977765** |
| Daily Live mints | **6 / 20** |
| Held Live / text | **0 / 0** |
| Smoke reservation | **$0.300000** settled |
| Reported Live usage | **$0.005349** |
| Conservative unreported | **$0.294651** |

One retained lease remains until **07:37:37 UTC** by design. Physical acceptance on the same owner/browser should wait for that expiry or use a separate owner profile; global capacity is 2 but the owner lease is 1.

No credits were purchased, no caps increased and no mobile work started.

## Rollback

- Previous Worker: `0df1509a-451a-44a0-b85a-5dbc8b431e8b` (source `1ac55c0`).
- Previous Pages: `c42bef2f-4883-4760-ab83-7740b74e5278` (source `1ac55c0`).
- No D1 migration or schema change.

```bash
cd ai-nour
npx wrangler rollback 0df1509a-451a-44a0-b85a-5dbc8b431e8b \
  --config wrangler.production.toml \
  --name ai-nour-production \
  -m "Rollback confirmed-speech gate" -y
```

Pages: Cloudflare dashboard → Pages → `nourchkair` → Deployments → `c42bef2f-4883-4760-ab83-7740b74e5278` → **Rollback to this deployment**.

## Unresolved

- Physical MacBook speakers, built-in microphone and headphones acceptance is still required.
- Actual browser AEC/NS/AGC values and their effectiveness are not yet measured.
- Provider VAD sensitivity and end-to-end physical interruption latency are not yet measured.
- Background television/nearby conversation may still produce speech-like energy; physical testing will decide whether the current thresholds need adjustment.
