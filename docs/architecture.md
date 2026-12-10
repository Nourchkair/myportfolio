# Nour OS architecture

## 1. Runtime shape

Nour OS is a static Cloudflare Pages site with one immersive portfolio runtime. The optional Nupa browser companion is a separate native-ES-module client that calls the Cloudflare Worker API; it does not replace the portfolio or its route authority.

```text
src/data/*.js
   │
   └── src/app/immersive.js
          │
          ├── src/app/routes.js      canonical paths and aliases
          ├── src/app/store.js       frozen app state
          └── src/app/commands.js    window.NourOS (v1.0.0)
```

`index.html` loads `src/main.js`, which imports `src/app/immersive.js`. The portfolio has no frontend framework or bundler. `spatial2.html` is a hash-preserving redirect to `index.html`.

## 2. Content model

| Module | Responsibility |
| --- | --- |
| `src/data/projects.js` | Exactly five public projects, their overviews and process flows. |
| `src/data/journey.js` | Six career chapters, roles, milestones and direction. |
| `src/data/profile.js` | About copy used by Me; re-exports the canonical profile proof facts. |
| `src/data/professional-facts.js` | Canonical career metrics shared by the profile, Journey and résumé references. |
| `src/data/project-evidence.js` | Per-project source/evidence labels and contribution/outcome boundaries. |
| `src/data/case-study.js` | Bilingual public-safe Nupa case-study copy and source references. |
| `src/data/environments.js` | Four scenes used by the immersive background. |
| `src/data/site.js` | Site title, description, links and contact copy. |
| `src/i18n/content.js`, `src/i18n/site-locale.js` | Bilingual portfolio content and shared document-locale behavior. |

The public project shape is intentionally narrow: identity, cover, capabilities, `overview` and `flow`. The former `brief`, `system`, `demonstrations`, `visual`, `technology` and `impact` fields are not part of the production data model. Retired records are archived in `archive/data/retired-projects.json`.

## 3. Nupa client and Worker

`src/ai-nour/companion.js` is the browser-side orchestrator. Targeted modules separate mutable state setup, PCM conversion, Live usage accounting, context deltas, voice lifecycle/speech gating, presentation planning, recap generation and continuity. The orchestrator still coordinates UI, network, session and presentation transitions; Phase 7 is a seam-focused refactor, not a full rewrite.

| Area | Modules |
| --- | --- |
| State | `src/ai-nour/companion-state.js` |
| Voice PCM and usage | `src/ai-nour/live-audio-codec.js`, `src/ai-nour/live-usage.js`, `voice-lifecycle.js`, `speech-gate.js` |
| Context | `context-delta.js`, `visual-evidence.js`, `token-monitor.js` |
| Presentation and recap | `portfolio-presentation.js`, `presentation-continuity.js`, `presentation-copy.js`, `presentation-estimates.js` |
| API and visitor workflows | `api-destination.js`, `chat-stream.js`, `receptionist-ui.js`, `contact-receptionist.js` |
| Diagnostics | browser request/socket correlation in `companion.js`; bounded relay diagnostics in `ai-nour/src/live/gateway-diagnostic.js` |

The Worker in `ai-nour/src/` owns session authorization, D1 persistence, cost reservations, provider calls, policy gates and integrations. Gemini text/Live, Google Workspace, CRM and Resend paths have independent runtime and authorization controls. `ai-nour/public/` is an isolated prototype UI; it is not the production portfolio entry point. Do not treat checked-in configuration or historical smoke artifacts as current provider or production status.

## 4. Routing

`src/app/routes.js` is the only route authority.

Canonical routes:

- `/home`
- `/me`
- `/me/brain`
- `/journey` and `/journey/:chapterId`
- `/projects`, `/projects/:projectId`, `/projects/:projectId/flow` and `/projects/:projectId/flow/:nodeId`
- `/contact`
- `/professional-overview`
- `/case-study/nour-os-nupa`

Legacy paths (`/about`, `/about-me`, `/professional`, `/about/professional`) are normalized and the URL is replaced with the canonical path. Unknown routes, project, chapter or node IDs fail parsing and fall back to `/home` with a non-blocking message; the fallback uses `replaceState` so the browser Back button is not polluted.

Navigation uses `history.pushState` for intentional moves and `history.replaceState` for canonicalization, route repairs and transient process-step clearing. `popstate` and `hashchange` are both wired to a debounced route application so browser Back/Forward reconstructs the correct view.

Hover, focus and hover-triggered tooltips do not write to history. A process step creates a history entry only when clicked (or selected through the command API).

## 5. State and rendering

`src/app/store.js` is a small frozen store. Subscribers receive new snapshots and cannot mutate them.

`src/app/immersive.js` remains the single rendering and interaction layer. Key state includes:

- readiness and transition status;
- current route, section and home deck position;
- Me overlay open/view/chapter;
- project overlay open/id/view/node;
- contact visibility and active environment.

`publishState()` derives a snapshot from the live UI and publishes it after navigation, mode changes, chapter changes, flow-step changes and transition completion. The store is a reporting/command boundary, not a second source of truth for rendering.

## 6. Build pipeline

`scripts/build.mjs`:

1. writes the compatibility redirect, favicon, robots file and 404 page;
2. writes `sitemap.xml` for the canonical site URL (`SITE_URL`, default `https://nourchkair.com`) using slash-canonical policy URLs;
3. copies an explicit allowlist, including Cloudflare Pages `_headers`, into `dist/`.

`archive/`, `results/`, `artifacts/`, `tools/`, Worker source, tests, docs, scripts and `node_modules/` are never copied into `dist/`.

## 7. Security and privacy boundaries

The Pages `_headers` file sets a same-origin script CSP, explicit API/Live-WebSocket origins, frame denial, MIME and referrer protections, one-year host-only HSTS, and a Permissions Policy that permits same-origin microphone use while denying camera/geolocation. Inline styles remain allowed for the existing presentation; inline scripts and `eval` are not allowed.

Worker responses add HSTS, MIME, referrer, frame and Permissions Policy headers; HTML asset responses receive a compatible CSP unless a more restrictive route-specific policy is already present. API JSON remains `no-store`. The admin local server has a separate self-only CSP.

The owner credential and session ID are browser storage bearer/session material. CSP and HTTPS headers reduce exposure but do not make browser storage safe from same-origin script compromise. No production or preview header probe was performed for this phase; local tests validate checked-in policy and Worker response behavior, not Cloudflare edge propagation.

## 8. Archive and operational artifact boundary

`archive/` and operational evidence directories are outside the production site:

- `archive/workshop.html` and `archive/experiments/` preserve retired immersive experiments;
- `archive/data/` preserves retired project records;
- `archive/assets/` preserves legacy assets and project illustrations for future evidence.
- `results/`, `artifacts/` and `tools/` retain historical browser, integration and review evidence. Their contents are still tracked in Git and are not automatically made private by the site build.

Active `assets/` contains only four scenes, five covers, two portraits and five foreground masks (four landscape and one portrait).

New root `results/` output is ignored. Preserve historical records; do not bulk-delete or rewrite history as a hygiene shortcut. Review the content and privacy classification of dated production evidence before making a repository public.

## 9. SEO and validation

The homepage uses a root canonical URL, absolute social preview URLs and Person/WebSite JSON-LD limited to the public identity and social links. Privacy and Terms pages have their own canonical, Open Graph and Twitter metadata. The sitemap lists only the homepage and those canonical policy pages. Hash-router destinations are not distinct crawlable HTML pages.

`npm run validate` runs `scripts/build.mjs` and checks covering:

- data invariants, unique IDs and valid flow graphs;
- five projects and six chapters;
- route parsing, canonical paths, alias handling and removal of the retired Read route;
- canonical, social and structured metadata; sitemap, headers and favicon;
- removal of legacy renderers and legacy CSS selectors;
- archive/dist separation and active-asset size;
- command API version, action discovery, context and rejection codes.

The GitHub Actions workflow runs root/Worker builds, legal and knowledge checks, Worker tests, a deterministic retrieval benchmark, mocked responsive and Nupa browser tests, and a six-state axe scan. It has read-only repository permissions, receives no production secrets, and does not deploy. Browser output and scratch files are written below ignored `dist/`.

## 10. Deployment and remaining limitations

- Hosting is Cloudflare Pages. Production is live at https://nourchkair.com and https://www.nourchkair.com; deployments are direct uploads from this repo with `npm run deploy`.
- The Cloudflare Pages project is `nourchkair`; the production branch is `main`.
- `window.NourOS` remains the whitelist-only command boundary; Nupa actions are validated against it rather than manipulating portfolio DOM directly.
- `goBack()` delegates to browser history; direct-entry sessions with no prior entry fall back to Home.
- The social preview uses the existing About portrait. A dedicated branded social image can be added later without changing the architecture.
- `SITE_URL` changes the generated sitemap for preview builds; the homepage canonical remains the production root.
- The compatibility redirect uses JavaScript plus a visible link fallback; it is not intended as the primary entry point.
- Automated axe and headless browser results are scoped evidence, not a WCAG conformance claim. Screen-reader, 200% zoom, physical-device, Safari and production-edge header verification remain separate checks.
- Not every retired CSS declaration could be attributed to one removed component, but all selectors whose class names no longer exist in production sources were removed and visually regression-tested.
