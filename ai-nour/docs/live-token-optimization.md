# Live voice token optimization

Status: **deployed 29 November 2026** as source `37445d2` on Worker `c3960ca4-4b33-4ddd-9b07-e3158adab882` and Pages `c65f2041-b1d8-4759-86dc-bc32247f1019`. **Redeployed 30 November 2026** with bounded immediate restarts as source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`. Model, voice, session duration and spending caps are unchanged.

## Root cause of the input-TPM spike

The Live session is configured with a large, stable preamble: system instruction, portfolio grounding and tool declarations. That preamble is sent once when the ephemeral token is minted.

A context-update bug re-sent it during the session. The non-selection path in `sendLiveContextUpdate` called `session.sendContextUpdate({ systemInstruction: fullSystem + context })` for every hover, scroll or route change. The Gemini Live documentation states that updating `systemInstruction` overrides the preamble and invalidates the prefix cache. Each update therefore re-processed the full preamble.

Measured on the `1d36080` baseline with a representative communications-flow view:

| Component | Chars | Approx. tokens |
|---|---:|---:|
| System instruction | 20,202 | 5,051 |
| Tool declarations | 10,960 | 2,740 |
| Full context update (system + view text) | 21,909 | 5,478 |
| 30 updates/minute | — | **164,340 TPM** |

Google AI Studio reported a peak of **165,500 input TPM** against the Tier 1 limit of **150,000**. The full-preamble update path accounts for essentially the whole spike.

## What changed

### 1. Compact, deduplicated context deltas

- Every Live context update now uses a small `sendClientContent` message with `turnComplete: false`.
- The full system instruction is never re-sent during a session.
- The delta contains only: latest selection, latest click/focus/hover target, route/project/node/chapter, active presentation step and assistant-navigation flag.
- Passive hover carries the target id and label; descriptions are included only for click/focus.
- Scroll and resize no longer generate Live context updates.
- The delta has a stable semantic signature, so unchanged state is not sent.
- Selection and click/focus updates are immediate; hover updates are debounced.
- A pending update is flushed when visitor speech starts or when a turn completes.
- The local selector now produces deltas around **120–260 characters** instead of ~22,000.

### 2. Supported context-window compression

The Live setup and the browser `LiveConnectConfig` both carry:

```js
contextWindowCompression: {
  triggerTokens: '32000',
  slidingWindow: { targetTokens: '16000' }
}
```

The target is always below the trigger. In the ten-minute validation the reported context stayed below the trigger (maximum ~14,976 tokens), so compression preserved the full conversation. It will cap longer or heavier sessions before the context grows without bound. The provider accepted the configuration; it was not triggered during the measured run.

Environment overrides:

- `LIVE_CONTEXT_TRIGGER_TOKENS` (default `32000`)
- `LIVE_CONTEXT_TARGET_TOKENS` (default `16000`)

### 3. Smaller initial preamble

- Live system prompt tightened while preserving identity, policy, personality, delivery, interruption, presentation and pronunciation requirements.
- Live tool declarations use compact descriptions and omit the model-driven `presentProjectStep` tool.
- Initial prompt measured **7,791 → 7,369** approximate tokens on the representative view.

### 4. Smaller tool responses

In Live mode (`mode: 'live'`), tool responses are compact:

- `presentProject` / `getProjectDossier`: step titles instead of every step explanation; ~68% smaller.
- `searchPortfolio`: one content block and ids, not a duplicate result array; model response ~67% smaller.
- `getVisibleElements`: one tabular content block, no duplicate target objects; model response ~86% smaller for 40 targets.
- `getCurrentView`, `getElementDetails`: compact view/detail content without duplicate payloads.
- Visual confirmations use short messages.

### 5. Fewer unnecessary continuation turns

- Step prompts retain the verified explanation but drop repeated framing.
- A silent step is nudged at most twice, and retries no longer repeat the full explanation.
- Generic presentation continuations are shorter.
- Managed-presentation tool responses are shorter.
- Continuation delays lengthen under token pressure instead of creating more turns.

### 6. Rolling input-token monitor and headroom

Each Live `usageMetadata` report contains the prompt tokens processed for that turn. The client now sums those reports over a rolling 60-second window; this is a conservative input-TPM proxy. At token minting every session receives the same fixed ceiling derived from the global concurrency cap. With two sessions allowed, each gets `64,800` soft / `72,000` hard, so two sessions total at most `144,000` TPM. This avoids a join-order advantage for the earlier session.

Defaults:

- Tier 1 limit: **150,000 TPM**
- Global concurrency: **2 sessions**
- Per-session soft threshold: **64,800 TPM**
- Per-session hard threshold: **72,000 TPM**

At soft pressure, non-essential hover updates are throttled and continuation delays increase. At hard pressure, passive hover updates are skipped and autonomous turns slow down. Selection, route and explicit interaction updates remain available. The client never forcibly disconnects the visitor because of the monitor. Existing concurrency limits and spending reservations remain the authoritative controls.

Token telemetry is sent through the existing sanitized diagnostic route:

- `live.client.token_window`: rolling input TPM, context tokens, peak, pressure, sample count, raw per-turn prompt/response counts.
- `live.client.token_pressure`: transition into soft/hard pressure.

Diagnostics contain numbers and stable target ids only; no audio, transcripts or prompts.

### 7. Quota behavior

The existing quota handling is preserved:

- A provider close whose reason matches quota/billing/plan/exceeded is **not retried**.
- The visitor sees a clear quota/billing message; text chat remains available.
- Transient non-quota closes still get at most one bounded recovery.
- Sends after close are gated by `canSendLive()`.
- Early-end settlement remains conservative at the full reservation while the provider token is usable.

## Measured results

- Initial preamble: `7,791 -> 7,384` approximate tokens (`-5.2%`).
- Live tool declarations: `2,740 -> 2,476` approximate tokens (`-9.6%`).
- Context update: `21,909 -> 222` chars (`-99.0%`); `5,478 -> 56` tokens.
- Context-update TPM at 30 updates/minute: `164,340 -> 1,680`.
- Conservative provider-session peak: `62,775` input TPM; `87,225` (58.2%) below the Tier 1 limit.
- Maximum reported context: `14,976` tokens; no soft/hard pressure.
- Nine-node presentation: `9/9` in a 598-second provider session.

## Testing guidance

Use one provider session at a time. Do not run a development session while a production session is active.

1. Run unit tests: `cd ai-nour && npm test`.
2. Run portfolio/legal validators: `npm run validate`, `npm run validate:legal`.
3. Run browser regressions: context, presentation and node-selection scripts.
4. Use the mock/static audit for token accounting:
   `node scripts/nupa-live-token-audit.mjs`.
5. For a real provider session, start below the soft threshold and watch `token_window` diagnostics in D1:
   `SELECT event, detail FROM ops_events WHERE event LIKE 'live.client.token%';`
6. Stop after one session. Do not loop retries on a quota close.

## Remaining limitations

- The provider does not expose a direct TPM meter; rolling TPM is computed from per-turn `promptTokenCount` reports.
- Internal Live cost accounting still uses the pre-existing per-turn delta path. Early-end settlement charges the full reservation, so spending controls remain conservative. Provider invoices remain authoritative.
- A later provider rerun hit a transient `1011` “service currently unavailable” at 96.5 seconds. One bounded recovery worked; the paused presentation was not automatically resumed. This is provider availability, not quota/TPM pressure.
- Compression was configured and accepted by the provider, but did not trigger in the ten-minute validation because context stayed below 32k.
- Deployed 29 November 2026; production smoke 6/6.
