# Nupa — final desktop UI refinements

**Status:** local implementation and validation complete. **Not deployed.** Production remains source `37445d2` on Worker `c3960ca4-4b33-4ddd-9b07-e3158adab882` and Pages `c65f2041-b1d8-4759-86dc-bc32247f1019`.

## 1. Panel centering removed

- Removed `applyFocusPanel`, focus state, focus sync, `ai-focus-*` classes and the dim/blur/pointer-events rules.
- Panels retain their original position, perspective, opacity and interactivity.
- `scrollIntoView` now uses `block: 'nearest'` and `inline: 'nearest'` only when required.
- Workflow zoom, panning and connection tracing remain.

Measured panel geometry before/after spotlight:

```text
What it is:      left/top/width/height unchanged
Challenges:      left/top/width/height unchanged
Business value:  left/top/width/height unchanged
All opacities:   1
Panel outline:   none
Panel glow:      direct box-shadow on the existing panel surface
```

## 2. Highlight refinement

- Removed the external rectangular spotlight overlay (`.ai-pres-spotlight`).
- Removed outline-based panel/node highlights.
- Panel glow is applied directly to the closest existing panel surface (`.pw-window`, card, hero, journey panel), preserving border radius and geometry.
- Workflow nodes glow on the node itself; border emphasis, detail tooltips, connection tracing and pointer remain.
- Text emphasis is a borderless translucent background (`rgba(255,210,161,.17)`), no border or box-shadow, rendered on the exact quoted client rects.
- The independent pointer and its label remain.

Evidence:

- `results/nupa-panel-glow-1440.png` — stationary panel, surface glow, borderless text highlight, pointer, surrounding panels visible.
- `results/nupa-node-pointer-1440.png` — actual workflow node glow, pointer, no detail panel, surrounding nodes visible.

## 3. Voice and text activation separated

- Microphone click starts voice with `openPanel: false`.
- A standalone microphone-consent modal (`#ainourMicGate` / `#ainourMicConsent`) appears without opening the chat panel.
- Cancelling microphone consent leaves the chat panel closed.
- The text button still opens the chat panel.
- Voice can run while the chat panel stays closed; opening/closing chat does not stop voice.
- Existing legal microphone consent copy and permission flow are preserved.

## 4. Text chat failure

The production failure was Google Gemini **prepayment credit depletion**:

- `/api/chat` provider response: HTTP **402 Payment Required**, `GEMINI_TEXT_HTTP_ERROR`.
- Controlled provider close: `1011`, “Your prepayment credits are depleted.”
- Internal caps, session, auth, tools, navigation, CORS and voice expiry were not the cause.
- The daily cap had **$0.20** remaining; the `$0.02` text reservation would have fit.
- The specific provider message is now shown instead of the generic fallback.
- Prepayment depletion is now non-retryable; local evidence shows no recovery events.
- Local mock-text testing confirmed text chat works before voice and after a voice provider close.

Full diagnosis: `results/nupa-text-chat-diagnosis.md`.

## 5. Validation

| Check | Result |
|---|---|
| UI refinement browser checks | **11/11** |
| Presentation/focus regression | **24/24** |
| Real node selection | **5/5** |
| Text/voice independence | **5 passed, 1 skipped** |
| Unit tests | **110/110** |
| Portfolio validator | **295/295** |
| Legal validator | **79/79** |
| Public controls | **23/23** |

Skipped: text chat during an **active** voice call. Google prepayment credits are depleted, so no active Live call could be maintained. The code path is independent of voice; text before and after the voice provider close passed.

## 6. Remaining limitations and balances

- **No deployment.** Production is unchanged.
- Production text and Live voice are unavailable until the Google Gemini project is funded; no credits were purchased and no billing settings were changed.
- Internal ledger: **$4.800000 today / $9.214763 cumulative**; remaining **$0.200000 daily / $2.785237 cumulative**. No active leases or held reservations.
- Real-device microphone acceptance remains manual; mobile remains out of scope.
- Contextual-accuracy Live regression was not rerun because Live credits are depleted; the context extraction and prioritization code is unchanged, and the previous context suite remains 8/8.
