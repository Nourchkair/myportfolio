# Nupa — Gemini Live token optimization

**Status:** deployed 29 November 2026 as source `37445d2` on Worker `c3960ca4-4b33-4ddd-9b07-e3158adab882` and Pages `c65f2041-b1d8-4759-86dc-bc32247f1019`, with the existing `$5.00` daily / `$12.00` cumulative caps. Redeployed 30 November 2026 with bounded immediate restarts as source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`. Model (`gemini-3.8-live`), voice (Sadachbia), session duration and billing settings are unchanged.

## 1. Root cause

The Live token is minted with a large stable preamble: system instruction, portfolio grounding and tool declarations. A context-update branch re-sent that preamble during the session.

`sendLiveContextUpdate` used `session.sendContextUpdate({ systemInstruction: fullSystemInstruction + context })` for non-selection updates. Gemini documents that `systemInstruction` in a context update **overrides** the setup preamble and invalidates the prefix cache. Every hover, scroll and route change therefore re-processed the full preamble.

Measured on `1d36080` with a representative Communications/Voice view:

| Component | Chars | Approx. tokens |
|---|---:|---:|
| System instruction | 20,202 | 5,051 |
| Live tool declarations | 10,960 | 2,740 |
| Initial preamble | 31,162 | **7,791** |
| Old full context update | 21,909 | **5,478** |
| Old path at 30 updates/min | — | **164,340 TPM** |

Google AI Studio reported a peak of **165,500 input TPM** against the Tier 1 limit of **150,000**. The full-preamble update path accounts for essentially the whole peak.

## 2. Implementation

### Compact context deltas

- The full system instruction is never re-sent after token minting.
- Every Live context update is now a small `sendClientContent` message with `turnComplete: false`.
- Each delta contains only the latest selection, latest click/focus/hover target, route/project/node/chapter, active presentation step and assistant-navigation flag.
- Passive hover carries the target id and label; descriptions are included only for click/focus.
- Scroll and resize no longer send Live context updates.
- A stable semantic signature prevents duplicate sends.
- Selection and click/focus updates are immediate; hover updates are debounced.
- Pending updates flush when visitor speech starts and at turn completion.
- Observed context updates in the provider runs: **124–253 characters**, median **189–197**.

### Context-window compression

The Live setup and the browser `LiveConnectConfig` both send:

```js
contextWindowCompression: {
  triggerTokens: '32000',
  slidingWindow: { targetTokens: '16000' }
}
```

The provider accepted this configuration in the real sessions. In the ten-minute run the context stayed below the trigger (maximum ~14,976 tokens), so the full conversation was preserved; compression remains available for longer or heavier sessions.

Environment overrides: `LIVE_CONTEXT_TRIGGER_TOKENS` (default `32000`), `LIVE_CONTEXT_TARGET_TOKENS` (default `16000`).

### Smaller preamble and responses

- Live system prompt tightened while retaining identity, policy, personality, delivery, interruption, presentation and pronunciation requirements.
- Live tool declarations use compact descriptions and omit the model-driven `presentProjectStep`.
- Initial preamble: **7,791 → 7,384** approximate tokens (**-5.2%**).
- Live tool declarations: **2,740 → 2,476** approximate tokens (**-9.6%**).
- `presentProject` / `getProjectDossier` compact content: **7,883 → 2,537 chars (-68%)**.
- `searchPortfolio` compact model response: **5,564 → 1,832 chars (-67%)**; duplicate result array removed.
- `getVisibleElements` compact model response for 40 targets: **20,915 → 2,917 chars (-86%)**; duplicate target objects removed.
- `getCurrentView` and `getElementDetails` compact responses remove duplicate payloads.
- Visual confirmations use short messages.

### Fewer continuation turns

- Step prompts keep the verified explanation but drop repeated framing.
- A silent step is nudged at most twice, and retries no longer repeat the full explanation.
- Generic presentation continuations and managed-presentation tool responses are shorter.
- Under token pressure, continuation delays increase rather than creating more turns.

### Rolling input-TPM monitor

Each Live `usageMetadata` report carries the prompt tokens processed for that turn. The client sums those reports over a rolling 60-second window.

| Threshold | Value |
|---|---:|
| Tier 1 limit | 150,000 TPM |
| Global Live concurrency | 2 sessions |
| Per-session soft | 64,800 TPM |
| Per-session hard | 72,000 TPM |

- **Soft:** passive hover updates are throttled and continuation delays increase.
- **Hard:** passive hover updates are skipped and autonomous turns slow down.
- Selection, route and explicit interaction updates remain available.
- The client never disconnects the visitor because of the monitor.
- Sanitized diagnostics: `live.client.token_window` and `live.client.token_pressure`. They contain token counts and stable target IDs only, no audio, transcripts or prompts.
- **Concurrent sessions:** each session receives the same fixed ceiling derived from the global concurrency cap. With a cap of two, every session gets **64,800 soft / 72,000 hard**, so two sessions total at most **144,000 TPM** (6,000 below Tier 1). This prevents an earlier session from retaining a larger threshold when another visitor joins. Existing spending caps and reservations are unchanged.

### Quota handling preserved

- Quota/billing/plan/exceeded closes are **not retried**; the visitor gets a clear text-chat message.
- Transient non-quota closes still get at most one bounded recovery.
- Sends after close remain gated by socket state.
- Early-end settlement remains conservative at the full reservation while the token is usable.

## 3. Ten-minute and nine-node validation

Multiple controlled provider sessions were run locally, one at a time, with no production session active.

| Check | Result |
|---|---|
| Real provider connection with compression | passed |
| Autonomous workflow steps | **9/9** |
| Step sequence | target → find → improve → prioritize → demo → outreach → nurture → replies → crm |
| Presentation completion | **9/9 in ~190 s** in the complete run; the later clean rerun paused at step 5 after a transient provider close |
| Session duration | **598 s** (complete run); later clean rerun ended at **361 s** after a transient provider close |
| Context updates | 13–16 in the observed runs |
| Context update size | 124–253 chars; median 189–197 |
| Maximum reported context | **14,976 tokens** |
| Soft/hard pressure events | **0** |
| Provider quota closes | **0** |
| Explicit end | clean (`idle`, live false) |
| Questions after presentation | stayed on the current workflow node; correct CRM/replies answers |

The first 598-second run used synthetic microphone input and a recorded walkthrough question. It completed the nine-node presentation and three follow-up questions, then ended explicitly. A separate 287-second clean run also completed 9/9 and produced the measured cost figure below. A later clean rerun hit a transient provider **1011** (“The service is currently unavailable.”) at 96.5 s. One bounded recovery started a replacement session, but the test harness did not resume the paused presentation, so that run ended at step 5 after 361 s. This was provider availability, not quota/TPM pressure.

Conservative rolling input TPM from per-turn prompt reports:

| Metric | Value |
|---|---:|
| Measured conservative peak | **62,775 TPM** |
| Tier 1 limit | 150,000 TPM |
| Headroom below limit | **87,225 TPM (58.2%)** |
| Baseline full-update path at 30/min | 164,340 TPM |

## 4. Cost

| Measure | Before | After |
|---|---:|---:|
| Reported Live usage, provider incident (145.9 s) | $0.044838 | — |
| Reported Live usage, clean 287 s run | — | $0.029761 |
| Duration-equivalent 10-minute internal estimate | ~$0.184 | ~$0.062 |
| Early-end settled reservation | $0.300000 | $0.300000 |
| Tier 1 peak input TPM | 165,500 | **62,775** |

The internal ledger still settles an early end at the full `$0.30` reservation while the provider token is usable. The measured usage figure is the internal token estimate, not a provider invoice. The provider remains authoritative; the internal Live usage path uses the pre-existing per-turn delta calculation, so it can understate output audio. The conservative reservation and daily/cumulative caps remain in force.

## 5. Validation suite

| Check | Result |
|---|---|
| Unit tests | **101/101** |
| Portfolio validator | **285/285** |
| Legal validator | **79/79** |
| Context scenarios | **8/8** |
| Presentation/focus regression | **24/24** |
| Real node selection | **5/5** |
| Public controls | **23/23** |
| Production token smoke | **6/6** |
| CORS preview/diagnostic delivery | passed locally (unchanged from `ab1924d`) |
| Transient recovery / quota no-retry | passed locally (unchanged from `ab1924d`) |

## 6. Remaining limitations

- Production deployment completed 29 November 2026; see `results/nupa-production-token-deployment.md`.
- The provider exposes no direct TPM meter; the monitor uses per-turn prompt-token reports as a conservative proxy.
- Compression was configured and accepted, but did not trigger in the ten-minute run because context peaked at ~14,976 tokens, below the 32k trigger.
- Internal Live cost reporting still uses the pre-existing delta path; early-end settlement is conservative at the full reservation. Provider invoices remain authoritative.
- Testing used synthetic microphone input, not a physical microphone/device. Mobile remains out of scope.
- One long provider session and two clean short/medium sessions were run; variability across networks and visitors remains. The 361 s rerun confirmed one bounded transient recovery but did not resume the paused presentation.
- Internal cost for the transient run was **$0.60** because recovery created a second `$0.30` reservation; early-end settlement remains conservative. This is not a representative ten-minute cost.

Evidence: `results/nupa-live-token-optimization.json`, `results/nupa-live-token-audit.json`, `results/nupa-context-real-selection.json`, `results/nupa-immersive-presentation.json`, `results/nupa-node-selection.json`, `results/nupa-dynamic-context-reliability.json`.
