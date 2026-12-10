# Phase 5 — Complete visitor experience

**Date:** 2026-12-09

**Branch:** `feature/nupa-interactive-agent`

**Baseline:** `e02e07ccbdba4a9e326eabfcda7f5ed3ac554436`
**Implementation checkpoint:** `dea547012dc5d76df84493d0ae3102dbf0815fff` (local; not pushed)
**Completion checkpoint:** `66d8205dfc232da4dba5da1a8ee6890daa1180ef`; one-tour revision `967482d163d370b46c2ab4c2d23e0f86a58bc6a1`; check-in/attention refinement `b3e670afc59f3046796bb080af06b37822f931e3`; UI refinement `c4ed612948fef8cf25ec7f860b84cad8200c6ed7`; intake/voice-cue refinement `2328f601c1000748b2ad56f60bc7263bdb8b54d0`; answer-only source-link refinement `6a30075`; home/tour panel unification `a3bc4a5` (local; not pushed)

**Status:** COMPLETE — local visitor experience; voice-exhaustion presentation subcase deferred with owner-run Phase 2 testing
**Scope:** P5.01–P5.06 only. No Phase 6 work, merge, or deployment.

## Outcome

Implemented the first-visit choices, bilingual Professional Quick View, source-fact-only Nour OS/Nupa visitor page, recap improvements, visitor-controlled recap copy/download, bounded session continuity, and direct routes. Existing immersive browsing remains available without Nupa, consent, or a required presentation.

The case-study route is now backed by the Phase 4 owner-approved content. It labels Nupa as developed and deployed in a restricted private beta, without claiming current availability, live-session behavior or measured visitor outcomes. The five-project structure and current spending/integration safeguards are unchanged.

## Implementation record

- `index.html`, `src/main.js`, `src/app/immersive.js`: first-visit choices; Quick View entry points; modal focus/keyboard handling; the dismissed welcome shell becomes inert; closing returns focus to a visible home target. Bumped versioned module/style URLs so deployed browsers do not keep stale bundles.
- `src/app/visitor-experience.js`, `src/styles/visitor-experience.css`, `src/styles/mobile-portfolio.css`: responsive Quick View and separate Nupa explainer/case-study renderers.
- `src/app/routes.js`: `/professional-overview` and `/case-study/nour-os-nupa`; `/professional` remains the existing Journey alias.
- `src/data/profile.js`, `src/i18n/site-locale.js`, `src/data/site.js`: canonical public facts/URLs and EN/FR copy.
- `src/ai-nour/portfolio-presentation.js`, `src/ai-nour/companion.js`: recaps distinguish explicitly stated interests and presented content from recommendations, with first-party context links and visitor-triggered copy/download controls.
- `src/ai-nour/presentation-continuity.js`: four-hour, tab-scoped, bounded text-only recovery; allowlisted interest tags and links; no transcript or visitor profile storage.
- `scripts/validate.mjs`, `ai-nour/tests/portfolio-presentation.test.mjs`, `ai-nour/tests/presentation-continuity.test.mjs`: route, bilingual content, recap boundary, retention, and accessibility-source regression checks.

## Validation

| Journey/check | Evidence | Result / boundary |
|---|---|---|
| First visit, desktop | Aside/browser at desktop viewport; [first visit capture](../../dist/audit/phase5/first-visit-desktop.jpg) | Positioning, proof, independent browsing and optional **Explore with Nupa** are visible after the intro animation. Quick View remains available from the top navigation and direct route. |
| Professional Quick View, desktop | [Quick View capture](../../dist/audit/phase5/professional-quick-view-desktop.jpg); accessible snapshot | Positioning, source milestones, roles, capabilities, selected projects, Contact, résumé, contextual links, modal semantics, and no browser console errors. |
| Quick View, mobile viewport | Aside at 390×844; interactive snapshot and DOM metrics | Dialog heading receives focus; document/body width equal the viewport; no horizontal overflow. This is emulation, not a physical phone. |
| Keyboard close and focus | Aside keyboard run | Escape closes the modal, returns to `#/home`, and restores focus to `mainContent`; hidden intro is inert. |
| French Quick View and route continuity | Aside language-toggle run on the cache-busted bundle | EN→FR reload preserves `#/professional-overview`, reopens the Quick View in French, and focuses its heading. |
| Nupa case-study deep link | Aside and browser at `#/case-study/nour-os-nupa`; [case-study capture](../../dist/audit/phase5/nupa-case-study-desktop.jpg) | Deep link opens the separate visitor page after choosing independent browsing and focuses its heading; current copy labels the owner-confirmed restricted-beta deployment and avoids current-live-session or measured-outcome claims. |
| Legacy and canonical routes | Root route matrix; extended desktop browser; mobile portfolio browser | `/professional` remains Journey; `/professional-overview`, the case-study path and legacy aliases resolve; desktop and mobile Quick View/case-study routes pass. Physical-device coverage remains outside this evidence. |
| Recap content and session boundaries | `npm --prefix ai-nour test`; focused presentation/continuity test files; extended desktop browser | Verifies explicit-interest-only personalization, covered versus recommended content, first-party links, résumé access, bounded handover summary, four-hour TTL, safe-link allowlist, no transcript/profile persistence, malformed/expired record handling, and storage failure behavior. |
| Build and regression suites | `npm test`; `npm --prefix ai-nour test`; focused presentation/continuity tests; extended desktop and mobile browser suites; `git diff --check` | Root: **388/388** checks. Worker: **302/302** tests. Focused Phase 3/P5 tests pass. Desktop and mobile browser checks pass. |

The screenshot captures are local, ignored artifacts under `dist/audit/phase5/`; they are not committed. Browser checks used local static assets only. No provider request, voice session, private-beta key, contact submission, calendar/CRM/email write, or other external mutation was performed.

## 2026-12-09 completion addendum

- The completed French tour recap now has a browser-verified **copy** action and a **download** action. The copied/downloaded text includes the personalized heading, covered-project links and Contact link; the download filename is date-stamped and the file is user-triggered.
- A live text tour was advanced, reloaded, and restored through the saved continuity prompt. The route and presentation step matched the pre-reload cursor; audio/microphone state was not restored (by design).
- Desktop browser checks cover legacy aliases (`/about`, `/about-me`, `/professional`, `/about/professional`, `/overview`, `/case-study/nupa`) plus the canonical Quick View and case-study routes. Mobile browser checks cover Quick View and case-study deep links without page overflow.
- The presentation chooser now exposes **one full 37-step portfolio tour**, an optional emphasis select, a duration estimate, and no standalone scopes. The home landing offers only **Explore independently** and **Explore with Nupa**; Explore with Nupa opens the same full-tour panel as Presentation. Starting it shows a brief preparing state, plays a quiet ready chime, and asks two context questions before the tour. The dock shows the speaking/listening status on the same line as a **four-stage section rail**; there is no step count, Pause chip or Skip-section control. Page cues are split: text fades in place with no cursor/dim/caption, while section/panel/button cues use the spotlight, contour, caption and a single glowing pointer that glides between targets. Six section-boundary check-ins cover clarity, depth and pace; text mode offers short reply chips and auto-advances after the answer is acknowledged. Conversational text answers carry an **Open in portfolio** button to the best safe retrieved route when no action already ran. The recap offers a reviewed **Send Nour a summary** handover. Voice-exhaustion presentation continuation remains part of the owner-run Phase 2 voice test.
- Evidence: extended `test-nupa-desktop` passed; mobile portfolio passed across 5 profiles; mobile workflows passed 30 project/profile cases; root validation **388/388**; Worker **302/302**; axe **0 violations**, with 112 contrast checks `incomplete`.

## 2026-12-10 voice and booking refinement

- Booking now opens the first-party form as soon as the visitor chooses a time, then guides one field at a time: full name, email, optional organization. The panel shows step progress, completed values with a **Change** action, Back, Skip and a final **Confirm booking**. The model is instructed to ask only for the visible field and to prefill only that field; it no longer interviews the visitor for every detail in chat.
- Noisy-room voice handling is stricter. The local speech gate now requires 120 ms of modulated speech to start and 320 ms during playback, rejects steady noise for 300 ms, waits 500 ms of silence to end a turn, and ignores short duplicate interruptions for 1.2 s. Microphone audio passes through a 90 Hz high-pass filter. When gateway automatic endpointing is enabled, the upstream setup uses low start sensitivity, high end sensitivity, 120 ms prefix padding and 550 ms silence duration.
- Language drift is bounded. A single ambiguous or short fragment no longer flips the language; two consistent short turns, a conclusive sentence, or an explicit request are required. Inverted punctuation, Spanish/German diacritics and non-Latin scripts are ignored for locale scoring. Explicit language requests pin the conversation until reset or another explicit request.
- A 9-second reply watchdog clears a stuck "preparing a reply" state after confirmed speech and asks the visitor to repeat, instead of leaving the dock waiting indefinitely. Voice-capacity errors without a reset time retry for about 76 seconds with a **previous session is finishing** notice; the final error is now one short sentence.
- Managed narration now reveals the target before highlighting. The presentation cue calls `ensureVisible` for the step target, so Nupa no longer speaks about a passage while the page stays elsewhere. Free-form prompts now distinguish a project that serves the visitor’s stated goal from a passing mention: show the former, offer to open the latter.
- Evidence: root `npm test` **388/388**; Worker `npm --prefix ai-nour test` **302/302**; extended desktop mock pass with a guided-booking screenshot and French form check; mobile portfolio pass across 5 profiles; axe **0 violations**. Local only; no provider call, production write, push, merge or deployment. Commit `fe6dd5d`.

## Gate outcomes

| Gate | Outcome | Evidence / remaining work |
|---|---|---|
| G5.1 — Quick professional value without AI, consent, or mandatory tour | **PASS (local browser scope)** | First-visit positioning/proof and independent-browsing choice are present; Quick View remains available from the top navigation and direct route. No visitor study or formal 20–30 second timed-value study was run. |
| G5.2 — Responsive, accessible, canonical Quick View | **PASS (local browser scope)** | EN/FR renderer tests; desktop content inspection; EN→FR route-preserving reload/reopen; 390×844 no-overflow emulation; modal semantics, heading focus, Escape, return focus, and inert dismissed intro. No physical-device or screen-reader conformance claim. |
| G5.3 — Grounded recap and user-controlled copy/download | **PASS — local browser** | Completed-tour recap copy and download verified in French; content includes covered links/Contact; reload restores the recap; continuity restores an active text tour. The reviewed summary handover opens the first-party inquiry form with a bounded recap and sends nothing until the visitor submits. Voice-exhaustion presentation continuation is deferred with P2. |
| G5.4 — Cross-device transitions/deep links without external writes or profiling | **PASS — local browser** | Desktop canonical/legacy aliases, Quick View/case-study, 67 destination actions, mobile Quick View/case-study and no-overflow checks pass. No external mutation or new profiling was initiated. |

## Open constraints and next actions

- P5 is complete at the documented local browser scope; G5.3–G5.4 pass. I-006 is resolved for this scope, with voice-exhaustion presentation continuation explicitly deferred with P2.
- P4 is complete with owner-approved facts and case study; future P5 content must use those approved labels and not add unsupported artifacts.
- Phase 2 provider/device testing is deferred to the owner-run local checklist; Phase 3 voice-dependent acceptance remains deferred with it. No real-provider, voice, physical-device, held-out-evaluation, or production acceptance is implied.
- P6 has an in-progress isolated checkpoint; do not merge or deploy without separate authorization.
