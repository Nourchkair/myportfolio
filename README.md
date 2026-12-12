# Nour OS

**Nour OS** is Nour Chkair's bilingual immersive portfolio: floating glass cards over four generated landscapes, a profile workspace, a six-chapter career journey, five project case studies and process views.

The portfolio is a static, data-driven site built with native ES modules—no frontend framework or bundler. Nupa is an optional visitor-controlled assistant backed by a separate Cloudflare Worker and Gemini. Google Workspace and Resend operations are independently gated; source configuration is not proof that a production capability is currently enabled.

## Entry points

- **`index.html`** — the production immersive experience (hash-router).
- **`spatial2.html`** — a compatibility redirect that preserves the query string and hash.
- **`404.html`** — static fallback for hosts that support custom 404 pages.
- **`privacy/` and `terms/`** — bilingual policy pages.
- **`_headers`** — Cloudflare Pages transport, content-security and browser-policy headers copied into `dist/`.

## Run locally

```bash
npm run build
python3 -m http.server 8768
```

Open `http://localhost:8768/index.html#/home`. `npm run build` needs only Node; the browser and accessibility suites use the pinned root development dependencies.

To preview the standalone Contact form locally, add `PUBLIC_CONTACT_ENABLED=true` to `ai-nour/.dev.vars` and restart the local Worker. Booking availability still requires the configured CRM.

The public content is generated from `src/data/`, so run `npm run build` after changing project, journey, profile or site metadata.

## Routes

| Route | View |
| --- | --- |
| `#/home` | Main card deck |
| `#/me` | About Nour — profile introduction |
| `#/me/brain` | About Nour — Brain workspace |
| `#/journey` | My Journey, default chapter |
| `#/journey/:chapterId` | My Journey, selected chapter |
| `#/professional-overview` | Bilingual Professional Quick View |
| `#/projects/nupa` | Nour OS & Nupa project overview |
| `#/projects` | Project deck |
| `#/projects/:projectId` | Project overview |
| `#/projects/:projectId/flow` | Process view |
| `#/projects/:projectId/flow/:nodeId` | Process view with a selected step |
| `#/contact` | Contact panel |
Legacy aliases are canonicalized with `history.replaceState`: `#/about`, `#/about-me`, `#/professional` and `#/about/professional`. Unknown routes, projects, chapters or flow nodes fall back to `#/home` without creating a new history entry.

`Home` and `Me` are deliberately separate destinations. The Nour OS brand returns home; the About button opens Me. Hover and focus interactions never create browser-history entries. Clicking a process step does.

## Structure

```text
index.html                 production immersive entry
spatial2.html              hash-preserving compatibility redirect
assets/                    21 active scene, cover, portrait and mask assets
src/
  main.js                  module entry
  app/immersive.js          UI, rendering and manual interactions
  app/routes.js             canonical route parsing and aliases
  app/store.js              frozen centralized state store
  app/commands.js           versioned NourOS command API
  data/                     projects, journey, profile, environments, site
  ai-nour/                  optional assistant client and focused voice/context modules
  styles/                   base, app and responsive portfolio styles
ai-nour/
  src/                      Cloudflare Worker, Gemini, Google, CRM and email services
  public/                   isolated prototype UI and local bundles
scripts/
  build.mjs                 static page generation, headers and dist allowlist
  validate.mjs              data, route, security, SEO, API and separation checks
  test-mobile-portfolio.mjs responsive mocked browser regression
  test-nupa-desktop.mjs     mocked assistant, audio and WebSocket regression
  audit-mobile-accessibility.mjs scoped axe-core scan
tests/baseline/             pre-refactor visual baseline
archive/                    legacy experiments, retired data and unused assets
docs/                       architecture, phase evidence, API and runbooks
```

## Build and deployment

`npm run build` writes:

- `_headers`, `spatial2.html`, `favicon.svg`, `robots.txt`, `sitemap.xml` and `404.html`;
- an allowlisted `dist/` containing only runtime files, `assets/` and `src/`.

The build uses `https://nourchkair.com` as the canonical URL by default. Override it with `SITE_URL` for previews.

`archive/`, `results/`, `artifacts/`, `tools/`, `ai-nour/`, `tests/`, `docs/`, `scripts/` and `node_modules/` never enter `dist/`. The checked-in GitHub Actions workflow runs local/mocked validation only; it has no production secrets and does not deploy.

Production is hosted on Cloudflare Pages:

- https://nourchkair.com
- https://www.nourchkair.com
- https://nourchkair.pages.dev

Deploy the built site from this repo:

```bash
npm run deploy
```

This builds the site and uploads `dist/` to the `nourchkair` Pages project on the `main` branch. Wrangler authentication is required.

For a preview build against another origin:

```bash
SITE_URL="https://preview.example.com" npm run build
```

## NourOS command API

The immersive page exposes `window.NourOS` version `1.0.0`. It is whitelist-only and rejects unknown sections, projects, chapters and flow nodes.

```js
NourOS.apiVersion;                 // "1.0.0"
NourOS.actions;                    // discoverable action names
NourOS.getStatus();                // readiness, route, context, actions
NourOS.getCurrentState();          // full frozen state snapshot
await NourOS.openProject('safiy');
await NourOS.openProjectFlow('safiy', 'context');
```

`getStatus()` reports readiness and transition state. Automated callers must wait until `ready` is true and `transitioning` is false. Manual visitor interactions always take priority; commands return `BUSY` while a close/open transition is in progress. See `docs/nouros-api.md` for the full contract.

## Content and archive

- Six projects are public: Customer Acquisition, H2Ops Dispatch, AI Customer Communications, B.R.A.I.N., Safiy-Agent and Nour OS & Nupa.
- The public project model contains only overview and process data. Legacy Brief/System/Demonstrations/Technology fields and renderers were removed after dependency checks.
- Retired projects (`WaterAir`, `Afuntime`, `Academia`, `ChefSkiss`, `TrackIt`) and legacy workshop/3D experiments live under `archive/`.
- Project illustrations that may be useful as future evidence are preserved under `archive/assets/projects/`.
- Active assets are limited to four scenes, five covers, two portraits and five foreground masks (16 files, about 2.1 MB). Archived assets are about 43 MB.

Project visuals are illustrations or conceptual process views, not live product captures, and no measured business results are claimed. Project overviews label intended business value and include source/evidence notes; the Nupa project separates repository-verifiable architecture from live deployment or measured-outcome claims. Stable career metrics are centralized in `src/data/professional-facts.js`, and project evidence records live in `src/data/project-evidence.js`.

## Validation

```bash
npm run validate
npm test
```

Both run the build first, then validate data invariants, route canonicalization, build artifacts, dist separation, dead-CSS removal and the command API contract. The older route/history/visual baseline is preserved in [`docs/validation.md`](docs/validation.md); current Phase 7 local browser and accessibility evidence is recorded in [`docs/implementation/phase-07-technical-refinement.md`](docs/implementation/phase-07-technical-refinement.md).

For the complete local CI-equivalent suite:

```bash
npm ci
npm --prefix ai-nour ci
npm run validate
npm run validate:legal
npm --prefix ai-nour run build
npm --prefix ai-nour test
npm --prefix ai-nour run retrieval
npx playwright install chromium
npm run test:browser-smoke
npm run test:a11y-smoke
```

The browser runs mock Worker/API and WebSocket traffic; no paid provider or production integration is called. The responsive smoke covers touch and compact viewports, orientation and reduced motion. The axe scan covers six representative states; neither run is a complete WCAG audit or a substitute for physical-device and screen-reader testing. CI results are produced by GitHub Actions when the workflow runs; a local pass is not a hosted CI result.

## Nupa (formerly AI Nour)

The browser companion remains in `src/ai-nour/` and calls the trusted Worker API at `https://api.nourchkair.com`. The Worker uses Gemini and Cloudflare D1 and contains separately gated Google Workspace, CRM and Resend paths. The microphone is requested only after a visitor chooses voice; current feature flags, authorization and operational status remain authoritative. Local development can use `?ainour=dev`; loopback requests no longer require the private-beta key, while non-loopback and device-test access still require the configured key.

Do not copy `.dev.vars*` files or production credentials into CI. The isolated Worker tests use fixtures and mocks; provider, Google OAuth, live CRM/Sheets and Resend scripts are not CI checks. See [`docs/implementation/phase-06-contact-operations.md`](docs/implementation/phase-06-contact-operations.md), [`ai-nour/docs/admin-security.md`](ai-nour/docs/admin-security.md) and [`ai-nour/docs/oauth-production-readiness.md`](ai-nour/docs/oauth-production-readiness.md) for dated evidence and operational boundaries.

## Deliberately out of scope for the default portfolio

- External CRM, messaging, booking or analytics integrations in the default experience.
- New appearance modes or speculative visual features.
- Automated GitHub-to-Cloudflare deployments; production is deployed directly from this repo with `npm run deploy`.

## Search and repository evidence

The public homepage has a canonical URL, Open Graph/Twitter metadata and conservative Person/WebSite JSON-LD. The sitemap lists the homepage and canonical policy URLs. Immersive portfolio destinations use a hash router, so they are not separate crawlable HTML pages; structured data does not claim individual project outcomes.

Historical review artifacts remain in Git for traceability and are excluded by the static deployment allowlist. At the Phase 7 baseline the repository contained 541 tracked `results/` files, 140 archived files, 39 tool/evidence files and 7 review artifacts. New root `results/` output is ignored by default; use ignored `dist/audit/` for local browser output. Historical result files may contain dated operational evidence and should receive a separate content/privacy review before any public repository publication. No history rewrite or bulk deletion is part of this project.
