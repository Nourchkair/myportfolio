# Phase 2.6 — contextual mobile and presentation evidence

## Results

- `npm run validate`: build succeeded; 299 static checks passed.
- `context/report.json`: mocked contextual follow-ups passed at phone portrait
  (320×640), short landscape (844×390), tablet (820×1180), and desktop
  (1440×900). Covers semantic taps, route-bound context, settled Steps scroll,
  selected-text follow-ups, dismissal, navigation clearing, and retained
  conversation history. Pure server-context checks reject stale cross-route
  interactions. The desktop run preserves its Map-first presentation.
- `context/phone-step-context.png` and `context/phone-selected-text-context.png`:
  representative contextual UI screenshots.
- `workflow-regression/report.json`: all five projects across five emulated
  touch profiles plus desktop 1440×900 (30 project/profile cases). Includes
  semantic tap and workflow-link checks, Steps- and Map-preserving presentation
  cues, bounded touch-map zoom, and map pan/pinch context. No page errors or
  unexpected requests.
- `nupa-mobile-regression/measurements.json`: mocked Nupa interaction and layout
  checks passed across 12 phone, landscape, and tablet viewports, including
  safe-area cases and the short-landscape scroll runway.
- `nupa-desktop-regression/`: desktop mock regression passed; contains
  conversation and voice-state screenshots.

## Coverage limitations

All browser runs used Playwright Chromium with mocked API/provider responses.
Touch input, pan/pinch gestures, and safe-area insets were emulated; there was
no physical-device testing. The desktop viewport was also browser-emulated.
Nothing was deployed.

Re-run the browser suites after `npm run build` by supplying
`PLAYWRIGHT_MODULE` for the installed Playwright package.
