# Phase 8 remediation manifest

**Candidate:** `349371e` (`fix: harden voice recovery, tour pacing and guided booking`)
**Date:** 2026-12-10
**Scope:** Stabilization work from the product/engineering audit. No provider, production, physical-device or deployment acceptance is claimed.

## Completed in this candidate

| Audit item | Change | Evidence |
|---|---|---|
| F02 capacity retry race | Capacity retries are cancellable and generation-bound. `End` cancels the pending retry without opening a socket or requesting another ticket. | `src/ai-nour/companion.js`; `scripts/test-nupa-desktop.mjs` cancellation test |
| F03 watchdog mismatch | The 9-second client stage is now informational (“Still working…”); only the 32-second hard stage fences the stale turn and invites a repeat. | `src/ai-nour/reply-watchdog.js`; `ai-nour/tests/reply-watchdog.test.mjs`; `src/ai-nour/companion.js` |
| F01 tour duration | Duration estimation now uses the actual six section-boundary check-ins instead of a nine-check-in approximation. | `src/ai-nour/presentation-estimates.js`; `src/ai-nour/portfolio-presentation.js`; `ai-nour/tests/portfolio-presentation.test.mjs` |
| F05 stale tour prompts | Removed the hardcoded “few highlights” / “about five minutes” claims. The frontend estimate and remaining voice time drive pacing. | `ai-nour/src/sessions/manager.js` |
| F04 booking field contract | Booking accepts only `fullName`, `email` and `organization`; the new `updateBookingField` tool applies only the visible field and never after a visitor correction. A spoken slot selection advances directly to the first contact field. | `ai-nour/src/tools/registry.js`; `src/ai-nour/receptionist-ui.js`; `ai-nour/tests/tools.test.mjs`; desktop booking test |
| F06 source attribution | Source links follow the retrieved evidence that overlaps the answer instead of the first retrieved result; unrelated answers get no link. | `ai-nour/src/services/conversation.js`; `ai-nour/tests/answer-source.test.mjs` |
| F08 language stability | Locale hysteresis is extracted and tested: conclusive sentences switch, short fragments need two turns, explicit requests pin, and foreign-script/Spanish/German fragments are ignored. | `src/ai-nour/conversation-locale.js`; `ai-nour/tests/conversation-locale.test.mjs` |
| F09 cost visibility | Added a read-only local voice-cost audit that reports measured, estimated and settled usage plus retained tokens. | `scripts/audit-voice-cost.mjs`; `npm run audit:voice-cost` |
| F07 first extraction step | Locale and reply-watchdog state moved into focused modules with unit tests. The remaining voice/tour controllers are intentionally deferred until acceptance. | `src/ai-nour/conversation-locale.js`; `src/ai-nour/reply-watchdog.js` |

## Validation run for this candidate

| Command | Result |
|---|---|
| `npm test` (root) | **388/388** |
| `npm --prefix ai-nour test` | **310/310** |
| `node scripts/test-nupa-desktop.mjs` | passed |
| `node scripts/test-mobile-portfolio.mjs` | passed across 5 profiles |
| `npm run test:a11y-smoke` | 0 axe violations |
| `git diff --check` | clean |

These are local, mocked checks. They do not include a real Gemini call, microphone, phone, Bluetooth, screen reader or production edge request.

## Deferred or owner-run

| Item | Status |
|---|---|
| Real English/French voice turns against Gemini | Deferred to owner-run Phase 2/8 checklist |
| Noisy-room and barge-in acceptance | Deferred; use the recorded French session fragments as fixtures |
| Physical iPhone/Android layout, microphone and audio playback | Deferred |
| VoiceOver, keyboard, 200% zoom and manual contrast | Deferred |
| Production Cloudflare header/edge verification | Deferred |
| Provider billing vs application ledger reconciliation | Audit script exists; owner evidence required |
| Adaptive narration depth by remaining voice time | Follow-up after acceptance; coverage must not be dropped |
| Full voice/turn/tour controller extraction | Deferred until the acceptance baseline is stable |

## Recommended next acceptance steps

1. Run the owner checklist with a controlled provider credential and spending limit.
2. Repeat the French noisy-room scenario with the real session fragments; record language, barge-in and first-audio latency.
3. Complete one voice tour through the allowance boundary and verify continuation at the correct text step.
4. Run the cost audit against the resulting local or staging ledger and reconcile reported vs settled usage.
5. Record physical accessibility and device results against this candidate or its successor.

No release approval is implied by this manifest.
