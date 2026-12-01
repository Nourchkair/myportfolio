# Phase 2.4 mobile navigation and portfolio validation

Local mocked-browser evidence for the mobile portfolio and navigation pass.
These screenshots and measurements are audit artifacts, not release or
deployment output.

## Evidence

- `before/` — baseline screenshots and measurements.
- `after-final/` — final screenshots and measurements for five viewport
  profiles, six portfolio routes, all five project overviews, and Reading View.
- `nupa-mobile-regression-final/` — mocked Nupa/mobile interaction results
  across 12 viewport profiles.
- `desktop-regression-final/` — mocked desktop regression screenshots.

## Results

- `npm run build` completed.
- `node scripts/validate.mjs` passed all 299 checks.
- The portfolio mock run passed across phone portrait (390×844 and 320×640),
  short landscape (844×390), and tablet portrait/landscape profiles. It found
  no page errors, unexpected network requests, or horizontal overflow.
- The five persistent mobile navigation targets are labeled and measured at
  44–48 px tall. Route selection, browser back, the home About CTA, project
  workflow entry/back, French disclosures, and Reading View entry/exit passed.
- Workflow CTAs were present once for each project and followed the project
  summary. Both short-landscape and touch tablet-landscape layouts kept the CTA
  24 px clear of the Nupa dock without covering the overview panels; portrait
  and tablet measurements are recorded in `after-final/measurements.json`.
- The mocked Nupa mobile regression passed all 12 profiles, including live
  voice, presentation, typing, and project workflow hit tests. The desktop mock
  regression also passed.

All provider/API traffic and voice gateway responses in these runs were mocked;
no paid provider testing or deployment was performed.

## Device limitations

Viewport sizes, touch input, safe-area insets, and voice/audio responses were
emulated in Chromium. These are not physical-device tests. Native keyboard and
browser-chrome behavior, physical rotation, and VoiceOver/TalkBack still need
on-device validation.
