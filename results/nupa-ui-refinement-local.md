# Nupa — final desktop UI refinements

**Status:** deployed on 30 November 2026 as source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`. Production rendering checks passed for stationary panels, native glow, borderless text emphasis and independent microphone/chat activation.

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
| Text/voice independence | **6/6** |
| Unit tests | **110/110** |
| Portfolio validator | **295/295** |
| Legal validator | **79/79** |
| Public controls | **24/24** |

Text chat during an **active** voice call passed after the Google prepayment credits were replenished; the local text/voice suite is **6/6** and the production run confirmed text before and after voice.

## 6. Remaining limitations and balances

- **Deployed** on 30 November 2026 as source `1ac55c0` on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278`.
- Production text and Live voice are available again after the owner replenished the Google project; no credits were purchased by this implementation and no billing settings were changed.
- Internal ledger after deployment validation: see `results/nupa-bounded-restart-production-validation.md` for the current figure. No held reservations.
- Real-device microphone acceptance remains manual; mobile remains out of scope.
- Contextual-accuracy Live regression is covered by the production continuity run; the context extraction and prioritization code is unchanged, and the previous context suite remains 8/8.
