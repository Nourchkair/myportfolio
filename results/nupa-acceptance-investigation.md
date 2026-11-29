# Nupa — production acceptance investigation and local fixes

**Status:** fixes implemented and validated locally. **Not deployed.** No spending limit was changed or reset, no credits were purchased, and no production data was modified.

> **Superseded detail:** the later `results/nupa-reliability-reconciliation.md` addresses the remaining spending reconciliation, diagnostics and contextual tests. A security-hardened successor (`95500bd`) was deployed on 29 November 2026 as Worker `59f9b91a-26fe-42bd-9107-a8ca49c162a6` / Pages `bb65d9dd-53a4-4c1c-b6bc-4935b8b87456`. The earlier 4/5 contextual result came from selecting a hidden flow node that was not open (empty selection); the corrected visible-selection test is 8/8.

## 1. Issue 1 — broken immersive panel focus

### Root cause

The previous implementation applied the focus transform to the **resolved target element**, not to its owning panel.

For the project contribution target, the resolved element is:

`#projectGallery .pw-overview-contribution`

That is a content block inside the right-hand `.pw-window`. The old code wrote `--ai-focus-x`, `--ai-focus-y` and `--ai-focus-scale` onto that block. The enclosing panel stayed at its original position, while the block was moved out of it.

Measured on the old build at 1280×800:

| Element | Old result |
|---|---|
| Right panel | x=828, y=80, 431×698 — stayed in place |
| Contribution block | x=476, y=−3.6, 346×421 — moved outside the panel and above the viewport |
| Stacking | Panel z-index `auto`; other columns remained present |
| Text highlight | Mark rectangles were computed against a moving/hidden fragment |

The resulting screenshot showed the contribution text over unrelated panels, a clipped top edge, incorrect layering and stray highlight rectangles.

Two secondary causes made it worse:

1. The project stage uses `perspective: 1800px`, `translateZ` columns and `rotateY` side columns. Transforming a child inside those stacking contexts composed the focus transform with the 3D transforms instead of producing a clean 2D focus layer.
2. Text marks are rendered in the fixed `.ai-pres-layer`. They were refreshed only once, after a 420 ms timeout, while the panel used a 0.4 s transform transition and `scrollIntoView` also moved the page. The marks could therefore be stale throughout the transition.

### Fix

- Focus now resolves the **owning semantic panel** (`.pw-window`, `.pw-project-card`, `.pw-project-frame`, `#projectHero`, `.contact-panel`, `.panel`).
- A text paragraph or contribution block is never transformed on its own.
- While focused, ancestor perspective/3D transforms are flattened; the focused panel receives a simple 2D translate/scale, an explicit stacking layer and elevated shadow.
- Unrelated panels are dimmed, blurred and excluded from pointer interaction. The focused panel’s ancestor chain is promoted above them.
- The spotlight rect follows the focused panel, not the target fragment.
- Text highlights are re-rendered every animation frame during the focus transition, then on scroll, resize, transitionend and animationend.
- Clearing removes every focus class, CSS variable, dim state and text mark, restoring the original panel rectangle and transforms.

### Measured results

| Viewport | Focused panel center | Viewport center | Delta | Target inside panel | 3D stage |
|---|---|---|---|---|---|
| 1280×800 | 639.99, 400.00 | 640, 400 | 0.01, 0.00 | Yes | perspective none; transform none |
| 1440×900 | 720.42, 450.00 | 720, 450 | 0.42, 0.00 | Yes | perspective none; transform none |
| 1180×720 | 595.74, 357.50 | 590, 360 | 5.74, 2.50 | Yes | perspective none; transform none |
| 1024×768 (overview) | 511.57, 383.77 | 512, 384 | 0.43, 0.23 | Yes | perspective none; transform none |
| 1024×768 (hero) | 511.57, 383.99 | 512, 384 | 0.43, 0.01 | Yes | perspective none; transform none |

At 1280×800 the focused panel was `423.49×679.01`, centered at `639.99, 400`. The contribution target was fully contained, and both text marks overlapped the intended quote range.

Transition sampling at 1280×800 (0, 80, 100, 140, 200, 300 ms after focus) reported `aligned: true` at every sample. Every sample kept the target inside the focused panel.

Restoration at 1280×800:

- panel returned to x=828.43, y=79.97, 431.21×698.29 (exactly the pre-focus rectangle);
- computed transform `none`;
- focused-panel count `0`;
- dimmed-panel count `0`;
- focus-active class `false`;
- text highlights `0`;
- spotlight hidden.

### Visual evidence

![Focused contribution panel at 1280×800](nupa-focus-focus-1280.png)

![Panel after the focus is cleared](nupa-focus-restore-1280.png)

![Focused panel at 1180×720, a non-fullscreen desktop window](nupa-focus-1180x720.png)

![Focused project hero at 1024×768](nupa-focus-hero-1024.png)

![Focus transition screenshot at 1280×800](nupa-focus-transition-1280.png)

The screenshots were captured from the local browser at the stated viewport sizes.

## 2. Issue 2 — voice session termination and the budget message

### What the production records show

Read at **2026-11-29T08:39:08Z** from production D1:

| Item | Value |
|---|---|
| Daily cap | $3.000000 |
| Cumulative cap | $7.000000 |
| Today, conservative ledger | **$2.400000** |
| Cumulative, conservative ledger | **$6.814763** |
| Daily remaining | **$0.600000** |
| Cumulative remaining | **$0.185237** |
| New Live reservation required | **$0.300000** |
| Live start possible | **No** — cumulative remaining is below the reservation |
| Held Live tokens | **0** |
| Held text reservations | **0** |
| Active Live leases | **0** |

The final message was therefore **not a false or stale cap message**. The cumulative ledger has $0.185237 left; the application cannot cover another $0.30 Live reservation. Text chat still has enough room for its $0.02 reservation.

The ledger is not the same as measured Gemini token usage:

| Component | Amount |
|---|---:|
| Measured Live voice turns (`live_voice`) | **$1.489813** |
| Conservative unreported Live settlement (`live_unreported`) | **$4.341720** |
| Text and other | **$0.983230** |
| **Total** | **$6.814763** |

There are **no outstanding reservations**. The $4.341720 is already-settled conservative accounting, not a current hold.

### The user session

Production session `57a23ca0-04b2-495d-9d02-da934ea43933` contains three new Live token mints between 03:11:21 and 03:13:15 local time:

| Minted | Reserved | Reported usage | Settled | Total |
|---|---:|---:|---:|---:|
| 03:11:21 | $0.300000 | $0.027050 | $0.300000 | $0.300000 |
| 03:13:00 | $0.300000 | $0.005474 | $0.300000 | $0.300000 |
| 03:13:15 | $0.300000 | $0.000000 | $0.300000 | $0.300000 |
| **Total** | **$0.900000** | **$0.032524** | **$0.900000** | **$0.900000** |

Each new token created a fresh $0.30 reservation. Because the sessions ended without full provider usage being reported, each settled to the full reservation. The three short sessions added $0.90 to the ledger, of which only $0.032524 was measured usage.

### Did navigation, selection or interruption close the voice session?

No code path does that, and the local real-provider test did not reproduce it.

- Manual navigation ends/cancels the **presentation only**.
- Selection, hover and click update the silent context and can pause/redirect the presentation.
- Barge-in stops playback and pauses the presentation.
- None of those handlers calls `stopVoice`, `voice.session.close()` or `/api/live/end`.
- Only explicit End, token expiry, provider close/error, inactivity or microphone failure ends the Live session.

A local real Gemini 3.8 Live run:

1. stayed on one WebSocket through project navigation, flow navigation, text selection and a synthetic barge-in;
2. kept `voice.active=true` and `live=true`;
3. paused/cancelled the presentation rather than the session;
4. closed the WebSocket only when End was explicitly pressed;
5. immediately started a second session successfully, which also stayed open until End.

The WebSocket log was `open → close(1000)` only at explicit End. The local D1 recorded two tokens for the two explicit sessions.

A separate local stress run sent 21 `contextUpdate` payloads (about 17.5–18.2 KB each) across project, flow and journey navigation and selections. The socket stayed open with one token.

### Remaining historical uncertainty

The client does not record the reason for a provider-side close, and the production Worker did not log client close reasons. D1 therefore proves the three separate starts, the reservations and the final budget block, but cannot prove why the first two sessions ended. The evidence does **not** support navigation or selection as the cause.

A real latent lifecycle race was found and fixed:

- An old session’s `onclose`, `onerror` or expiry callback could run after a replacement session had started and call `stopVoice()` on the new session.
- `startVoice` also had no generation/start guard around the asynchronous token/microphone setup.

Both are now covered by a session generation token and a starting guard. Stale callbacks cannot tear down a new session; an aborted start releases its token reservation.

### Code changes for the voice issue

- `voice.starting` and `voice.generation` added.
- All Live callbacks and the expiry timer reject stale generations.
- A replacement session is never closed by an old callback.
- Start/stop/restart is protected; aborted starts release their reservation.
- The cumulative voice message now states that the **remaining** allowance is below the minimum needed for another session, rather than implying the entire cumulative allowance has already been spent.

No cap, reservation, voice, personality or session-duration setting was changed.

## 3. Validation

| Check | Result |
|---|---|
| Portfolio validator | **282/282** |
| Legal validator | **79/79** |
| Nupa unit tests | **80/80** |
| Presentation browser regression | **24/24** (includes 3 new focus checks) |
| Public-mode voice/spending controls | **23/23** |
| Strict contextual scenarios | **4/5** |
| Focus/restore/alignment checks | **Pass** at 1280×800, 1440×900, 1180×720 and 1024×768 |
| Local voice navigation/selection/barge-in | **Pass** — one socket, no close until explicit End |
| Local voice explicit End → immediate restart | **Pass** — second socket open, no stale callback teardown |

The three new presentation regression checks cover:

1. owning-panel centering without 3D interference;
2. text highlights staying inside the focused panel;
3. complete restoration of layout and effects.

## 4. Remaining limitations and approval point

- **Not deployed.** These changes remain local.
- **Production voice is currently unavailable** for a new session because cumulative remaining ($0.185237) is below the $0.30 Live reservation. No cap was reset or increased.
- Further production voice testing needs an explicit owner decision on the conservative ledger/cap; it cannot proceed under the current caps.
- The historical production close reason is not recorded, so the exact trigger of the first two session endings remains unproven.
- The earlier 4/5 contextual result came from selecting a hidden, non-visible flow node; the corrected visible-selection and rapid-selection tests are now 8/8. See `results/nupa-reliability-reconciliation.md`.
- Real-device microphone barge-in, the full 10-minute wall-clock session, saved video and mobile remain manual/out of scope.

Evidence JSON: `results/nupa-acceptance-investigation.json`.
