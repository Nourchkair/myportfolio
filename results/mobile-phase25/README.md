# Phase 2.5 — touch-first workflow evidence

## Results

- `report.json`: full mocked-provider run for all five projects at five profiles
  (25 project/profile cases), including graph-node and declared-edge coverage,
  viewport measurements, selection persistence, map zoom, and emulated pan/pinch.
- Static validation: `npm run validate` — 299 checks passed.
- Nupa mobile regression: passed across 12 viewports; geometry/interactions
  recorded in `nupa-mobile-regression/measurements.json`.
- Nupa desktop regression: passed with mocked providers; screenshots are in
  `nupa-desktop-regression/`.
- Desktop Map check: 1440×900; all nine Communications nodes remained in the
  map and the rightmost node could be panned into view.

All browser checks used mocked API/provider responses. Touch was emulated by
Chromium; this is not a physical-device test.

## Representative screenshots

- `phone-320x640-acquisition-steps.png`
- `phone-320x640-acquisition-map.png`
- `phone-390x844-acquisition-steps.png`
- `short-landscape-844x390-h2ops-steps.png`
- `short-landscape-844x390-h2ops-map.png`
- `tablet-820x1180-communications-steps.png`
- `tablet-landscape-1180x820-communications-steps.png`
- `tablet-landscape-1180x820-communications-map.png`
- `desktop-1440x900-communications-map.png`
- `desktop-1440x900-communications-map-panned.png`

The full workflow run is reproducible with `scripts/test-mobile-workflows.mjs`
after `npm run build`. Supply `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE` when
Playwright and Chromium are installed outside the project.
