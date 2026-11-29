# Nupa — dynamic presentation and contextual precision

**Status:** local implementation and validation complete. **Not deployed.** Production remains Worker `21140bf7-c2f0-48a6-84eb-cda1969a5c6f` and Pages `bb65d9dd-53a4-4c1c-b6bc-4935b8b87456` with the existing `$5.00` daily / `$12.00` cumulative limits.

## 1. Voice reliability

### Actual production close

Production D1 records the termination precisely:

```text
closeCode: 1011
closeReason: You exceeded your current quota, please check your plan and billing details.
session: fc8415b4-3dc8-4b70-ab56-22a0ded5db9f
elapsed: 145.9 seconds
```

This was a **Gemini provider quota/billing close**. It was not caused by CORS and not caused by the internal spending caps. No Google credits were purchased, no auto-reload was enabled and no Google billing settings were changed.

### CORS

The missing CORS header reproduced for deployment-specific Pages preview origins such as `https://bb65d9dd.nourchkair.pages.dev`. The custom domain already returned the header.

Fix:

- exact configured origins remain allowed;
- HTTPS project subdomains matching `*.nourchkair.pages.dev` are allowed;
- preflight, success and error responses all receive CORS headers;
- unknown origins receive none.

Local validation:

| Origin | Preflight | Error response |
|---|---|---|
| `https://preview.nourchkair.pages.dev` | 204 + allow | 401 + allow |
| `https://bb65d9dd.nourchkair.pages.dev` | 204 + allow | allowed |
| `https://evil.example` | no allow | no allow |

A real diagnostic POST from the preview origin returned `200` and was stored.

### Socket lifecycle and diagnostics

- Every audio, context, presentation and tool send is now gated by `canSendLive()` / `sendLive()`.
- `voice.socketOpen` is set false on close/error; sends are skipped or caught instead of writing through a CLOSING/CLOSED socket.
- Diagnostics retry once; high-frequency context/selection diagnostics are throttled.
- All close/error/settlement events are allowlisted and sanitized.

### Recovery

- Transient abnormal close (`1006` or non-quota `1011`) schedules **one** recovery session after 1.2s.
- The previous session is stopped and settled first; one new token/reservation is created.
- Recovery is cancelled by explicit End, pagehide or manual start, and blocked for 60s after an attempt.
- Quota close is **not retried**; it shows a clear quota/billing message and leaves text chat available.
- Recovery does not resume a cancelled presentation.

Local evidence:

| Scenario | Result |
|---|---|
| Transient close `1006` | 1 → 2 sockets; listening/live; 2 tokens; no loop |
| Quota close `1011` | 1 socket; no retry; one token; clear message |
| Send after close | no attempted WebSocket send |
| Explicit End | idle |

## 2. Dynamic narration-driven presentation

The panel-centering architecture is preserved. The presentation now receives **sentence/concept cues from actual output transcription** rather than applying one static visual state per step.

- The pointer and highlight cues are queued from completed sentences.
- They wait for audio playback to start before applying, then run with the current presentation epoch guard.
- Cues are cancelled on pause, interruption, manual navigation and end.
- The base panel focus, real node selection, comparison, tracing and fit-to-flow actions remain.

Observed local progression:

1. opening problem/solution panel focus;
2. business-challenges panel;
3. contribution panel;
4. target node with pointer and text/detail highlight;
5. find node with connection trace;
6. subsequent nodes and final overview in the existing managed sequence.

The earlier run reached the find node before the test window ended; a full nine-node run is blocked by the provider quota (see limitations).

### AI pointer

- Added a distinct animated arrow/pointer inside the AI presentation layer.
- It is `pointer-events:none`, Has no effect on the visitor cursor, and is hidden outside active visual actions.
- It can point at workflow nodes, detail sentences and related components.
- Sentence highlights and pointer placement share the same viewport coordinates; the pointer moves with CSS transitions.
- Existing yellow outline is no longer the only emphasis mechanism; cues use pointer movement, text highlights, spotlight, comparison and connection traces selectively.

Visual evidence: `results/nupa-pointer-context-1440.png`.

## 3. Contextual precision

Root causes addressed:

- hover capture was delayed by 220ms, allowing an earlier node to remain the latest interaction;
- manual navigation did not clear stale hover/click/focus context;
- interaction context did not include the element description;
- pointer targets needed unique flow node IDs.

Fixes:

- hover capture now resolves after **80ms**;
- manual navigation clears hover, focus, click and recent interaction context;
- interaction items include stable target ID, label and description;
- selected text remains the highest-priority referent;
- the latest meaningful interaction outranks older presentation context;
- clarification remains preferable to guessing when no meaningful referent exists.

Local Voice Agent/SMS test:

| Action | Resolved target | Answer |
|---|---|---|
| Hover Voice Agent | `flow-node:communications:voice` | automated receptionist / phone calls |
| Hover SMS Agent | `flow-node:communications:sms` | text conversations / asynchronous messaging |

Both were correct and distinct. Passive hovering did not produce speech.

## 4. Validation

| Check | Result |
|---|---|
| Context scenarios | **8/8** |
| Presentation/focus regression | **24/24** |
| Real node selection | **5/5** |
| Unit tests | **88/88** |
| Portfolio validator | **282/282** |
| Legal validator | **79/79** |
| Public controls | **23/23** |
| CORS preview delivery | passed locally |
| Transient recovery | passed locally |
| Quota no-retry | passed locally |
| Complete ten-minute session | **Not run — provider quota exhausted** |
| Production diagnostics after fix | **Not run — not deployed** |

## 5. Remaining limitations

- **Gemini quota/billing is exhausted.** Production voice cannot reconnect until the provider quota is restored by the account owner. No billing or credit change was made.
- CORS, send-gating, recovery, dynamic narration cues and pointer changes are local only and require deployment approval.
- The complete nine-node/ten-minute presentation and real-device microphone acceptance remain blocked by the provider quota.
- Dynamic cue synchronization is sentence/playback-boundary based, not word-level.
- Recovery restarts voice but does not resume a cancelled presentation.

Evidence: `results/nupa-dynamic-context-reliability.json`, `results/nupa-voice-reliability-diagnostics.json`, `results/nupa-context-real-selection.json`, `results/nupa-pointer-context-1440.png`.
