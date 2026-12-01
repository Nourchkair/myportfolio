# Phase 2.7 — mobile performance and accessibility

**Status:** complete; deployed to Pages preview only at
[`phase-2-7-preview.nourchkair.pages.dev`](https://phase-2-7-preview.nourchkair.pages.dev).
Production remains unchanged. Phase 2.6 is committed at `7a28fb2`; Phase 2.7
product and evidence commit: `e369727`. Verification used mocked
browser/API/provider behavior; no paid provider calls were made.

## What changed

- Added responsive WebP portrait sizes, a smaller Alpine Dawn scene, and
  deferred the Contact portrait until Contact opens.
- Corrected carousel/card semantics and visible-label/name mismatches; made the
  Nupa conversation thread keyboard-focusable; improved touch target sizes and
  landmark semantics.
- Kept the touch workflow toolbar on one row in short landscape, preserving
  44px controls while leaving more unobstructed room for Steps and Map.

## Cold-load comparison

Three cold runs at 390×844, 4× CPU slowdown, 200,000 B/s down, 93,750 B/s up,
150ms latency and disabled cache. The before/after rows use the same local
`dist` + Brotli harness; timings are medians.

| Metric | Phase 2.6 local | Phase 2.7 local | Change |
| --- | ---: | ---: | ---: |
| Welcome choice actionable | 1.730s | **1.595s** | −7.8% |
| First Contentful Paint | 784ms | **780ms** | −0.5% |
| Largest Contentful Paint | 1.664s | **1.536s** | −7.7% |
| Load event | 7.387s | **2.144s** | −71.0% |
| Requests | 22 | **21** | −4.5% |
| Transferred | 1.398MB | **0.340MB** | −75.7% |
| Decoded | 1.759MB | **0.703MB** | −60.1% |

The original live audit median was 3.955s to actionable, 1.980s FCP, 4.640s
LCP, 9.304s load, 30 requests and 1.446MB transferred. Treat that as context,
not an apples-to-apples delta: it measured production commit `1276642`, while
the comparison above uses the same local build harness on both revisions.
The new Contact portrait was absent from the cold-load request list and its
640px variant loaded after navigating to Contact.

Raw runs: [Phase 2.6 baseline](baseline/measurements.json) ·
[Phase 2.7 final](after/measurements.json) ·
[original live audit](../mobile-audit/measurements.json).

## Accessibility

Axe 4.14.1 scanned six representative states at 390×844 against WCAG 2.0/2.1/
2.2 A/AA and best-practice tags. Baseline: **47 violation-node occurrences**
across the six states, including critical required-child semantics and serious
label, nested-interactive, target-size and keyboard-scroll findings. Phase 2.7:
**0 violations in all six states**.

Reports and captures: [baseline](accessibility/baseline/report.json) ·
[final](accessibility/after/report.json) ·
[home](accessibility/after/home.png) ·
[Journey](accessibility/after/journey.png) ·
[project](accessibility/after/project.png) ·
[workflow](accessibility/after/flow.png) ·
[chat](accessibility/after/chat.png).

**Remaining limitations:** Axe marked 152 color-contrast checks inconclusive
because text sits over translucent/gradient scenery; this is not proof that
contrast passes everywhere. It also returned incomplete (not failing) checks
for carousel roles and ARIA attributes. Manually verify contrast over light and
dark scene regions, and test keyboard/screen-reader behavior with VoiceOver and
TalkBack. Emulated Chromium results do not establish WCAG conformance or native
Safari/Android behavior.

## Regression coverage and screenshots

- Portfolio routes across five viewport profiles, including Contact image
  deferral and all five projects:
  [390×844 home](portfolio-regression/phone-390x844-home.jpg) ·
  [Contact](portfolio-regression/phone-390x844-contact.jpg) ·
  [project overview](portfolio-regression/phone-390x844-project-overview.jpg).
- All five workflows, Steps and Map, across five touch layouts plus desktop
  (30 project/profile cases):
  [phone Steps](workflow-regression/phone-390x844-acquisition-steps.png) ·
  [phone Map](workflow-regression/phone-390x844-acquisition-map.png) ·
  [short-landscape Steps](workflow-regression/short-landscape-844x390-safiy-steps.png).
- Nupa contextual tap/selection, follow-up, route changes and history across
  phone, landscape, tablet and desktop:
  [step context](context/phone-step-context.png) ·
  [selected-text context](context/phone-selected-text-context.png).
- Mocked Nupa text/voice, composer, controls and presentations across 12 phone,
  landscape and tablet viewport profiles:
  [paused at 320×640](nupa-mobile-regression/after-voice-paused-320x640.jpg) ·
  [speaking](nupa-mobile-regression/after-voice-speaking-375x667.jpg) ·
  [expanded chat](nupa-mobile-regression/after-voice-expanded-chat-320x640.jpg).
- Desktop mock regression:
  [home](nupa-desktop-regression/01-home-idle.jpg) ·
  [moved conversation](nupa-desktop-regression/02b-moved-conversation.jpg) ·
  [voice speaking](nupa-desktop-regression/04-voice-speaking.jpg).

All final mocked suites passed with no page errors or unexpected network
requests. The full reports and additional screenshots are in the linked
directories. The 44px-landscape toolbar adjustment was specifically verified
by the contextual and all-project workflow runs.

## Phase 2.8 — physical-device acceptance checklist

- [ ] Test a current iPhone in Safari and a compact/older iPhone; test an
  Android phone in Chrome. Add iPad and Android tablet spot checks.
- [ ] Repeat portrait and both landscape orientations with browser chrome
  expanded/collapsed, notches/safe areas, and rotation while a draft is present.
- [ ] With the native keyboard open, focus, type, send, scroll the conversation
  and dismiss the keyboard. Confirm the composer, Send and last message remain
  visible and reachable without unwanted zoom or page jumps.
- [ ] With VoiceOver and TalkBack, verify landmarks, route names, focus order,
  carousel controls, disclosures, workflow Steps/Map controls, chat thread
  announcements and visible focus. Check consent focus containment and focus
  return after dismissal.
- [ ] Manually measure text/UI contrast and focus indicators over bright and
  dark Alpine Dawn regions. Check 200%/400% zoom, larger text, reduced motion
  and orientation changes.
- [ ] On all five projects, test every workflow branch, node link/deep link,
  Steps/Map switching, map pan/zoom, and the final node with Nupa dock visible.
- [ ] Exercise Nupa consent, text, microphone permission denial/grant, mute,
  pause/resume/end, Bluetooth/headset routing, interruption/background/
  foreground and reconnect. Use a mock gateway or explicitly approved
  non-billed sandbox; do not trigger unnecessary paid calls.
- [ ] Capture device/browser/version, screenshots, accessibility notes and
  cold-load measurements. Resolve blockers before any release decision.

No physical-device testing was performed. The preview was deployed from
`e369727` as Cloudflare Pages deployment `be46c2dc-336d-4613-bcf5-637c2263de00`;
production remains on its pre-existing `main` deployment. Deployment checks
requested only static page/assets. No Nupa API or provider endpoint was called.
The preview retains the site's production Nupa API origin: interacting with
Nupa there can incur production provider usage under the existing spend
controls. Keep Nupa interaction mocked or avoid it during preview review unless
real provider usage is explicitly approved.
