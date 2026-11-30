# Nupa text-chat failure diagnosis

> **Resolved on 30 November 2026:** the owner replenished the Google Gemini prepayment credits. The specific provider-error messages and non-retryable quota handling remain in place. This document records the original failure. Source `1ac55c0` was deployed on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`; production text before and after voice passed.

**Status:** resolved and deployed. The root cause, message handling and non-retryable quota behavior are retained.

## Exact production evidence

Production D1 recorded one text-provider failure at **2026-11-29T23:48:24.646Z**:

```json
{
  "event": "provider.error",
  "detail": {
    "code": "GEMINI_TEXT_HTTP_ERROR",
    "status": 402,
    "requestId": "7d6152ca-3b90-416f-a9ba-9c05a18ad7c9"
  }
}
```

The browser received a non-OK `/api/chat` response and displayed its local generic fallback because the client had no mapping for this provider code/status.

A controlled provider check on the configured Gemini project then returned the explicit Live close reason:

```text
closeCode: 1011
closeReason: Your prepayment credits are depleted. Please go to AI Studio at https://ai.studio/projects to manage your project and billing.
```

This confirms the shared cause: **Google Gemini prepayment credits are depleted**. Text returns HTTP **402 Payment Required**; Live returns **1011** with the prepayment-depleted reason.

## What was ruled out

| Possible cause | Finding |
|---|---|
| Internal daily cap | At the failure, internal daily spend was **$4.80 of $5.00**; remaining **$0.20**. A `$0.02` text reservation would have fit. |
| Internal cumulative cap | Cumulative was **$9.214763 of $12.00**; remaining **$2.785237**. |
| Session expiry | The active session expired 2026-12-06; no `NOT_FOUND`/consent failure. |
| Authentication/ownership | No 401/403 or owner mismatch. |
| Text-model tool execution | Failure occurred before tool execution; no tool/navigation event. |
| Navigation/project retrieval | Never reached; the provider rejected the model request first. |
| Ten-minute voice expiry | Voice close does not set `state.aiPausedUntil`; the local mock-text test still chatted after the voice provider closed. |
| CORS | `/api/chat` reached the Worker and returned a provider error, not a CORS failure. |

## Fixes

- Added `GEMINI_TEXT_HTTP_ERROR` handling for status **402**, **429**, **5xx** and timeouts.
- 402 now says the Google Gemini prepayment credits are depleted; 429 says the text-model quota/rate limit is reached; 5xx says the text provider is unavailable.
- Added `prepayment|credits|depleted|payment required` to quota-close detection.
- A prepayment-depleted Live close is now treated as a **non-retryable quota close**, so it does not enter the transient recovery loop.
- Added the specific prepayment-depleted voice message.
- Text chat remains independent of voice state; voice close does not set the text pause.

## Local validation

| Check | Result |
|---|---|
| Text chat and navigation before voice | passed |
| Microphone does not open chat | passed |
| Prepayment close detected as non-retryable quota | passed |
| No recovery events after prepayment close | passed |
| Text chat after voice close | passed |
| Text chat during an active voice call | skipped — credits depleted prevented an active call |
| Specific 402 message in browser | passed |

Evidence: `results/nupa-text-voice-local.json`, `results/nupa-ui-refinement-local.json`.

## Remaining limitation

Production text and voice remain unavailable until the Google Gemini project is funded. No credits were purchased and no billing settings were changed. Internal caps remain `$5.00` daily / `$12.00` cumulative; current remaining is `$0.20` daily / `$2.785237` cumulative.
