# Phase 7 — Technical refinement

- **Date:** 2026-12-09
- **Branch:** `feature/nupa-interactive-agent`
- **Baseline:** `22a121dbb2f0cfda3742c12ea0c00258ddaaff80`
- **Implementation checkpoint:** `ec8c6e7` (`feat: implement Phase 7 technical refinement`; local, not pushed)
- **Evidence checkpoint:** `b5f9abf` (`docs: record Phase 7 evidence and open gates`; local, not pushed)
- **Status:** IN PROGRESS — hosted CI explicitly not required; authorized preview headers, archive privacy review and manual/device accessibility remain
- **Scope:** P7.01–P7.06. No Phase 8, production probe/mutation, spending change, push, merge, or deployment.

## Outcome

The browser companion now delegates state construction, Live PCM conversion, and Live usage arithmetic to focused modules with isolated unit tests. Cloudflare Pages and Worker responses have compatible security policy headers; browser mocks exercise the checked-in Pages CSP across responsive UI and mocked voice/WebSocket paths. Canonical, social, structured and sitemap metadata are validated. A read-only GitHub Actions workflow covers local and mocked validation without production credentials or deployment. README, architecture and the older validation snapshot now distinguish current source, hosted services, dated evidence and local tests.

This is not a full extraction of `companion.js`: it remains 5,557 lines (5,731 at the baseline). The change is a set of narrow seams that preserves the current architecture and runtime behavior.

## Implementation record

- `src/ai-nour/companion-state.js`, `live-audio-codec.js` and `live-usage.js` isolate state factories, PCM conversion and usage accounting. Companion state, audio and usage tests cover defaults, independent mutable instances, signed PCM, resampling, MIME bounds and usage deltas. Existing lifecycle, speech-gate, context, presentation and continuity modules remain in place.
- `.github/workflows/ci.yml` exists as a read-only, no-secret, no-deploy workflow, but the owner explicitly decided hosted GitHub CI is **not required**. P7.02/G7.1 are therefore N/A for hosted CI; the local CI-equivalent commands remain the evidence source and still invoke no provider, Google, Resend, production secrets or production mutation.
- `_headers` supplies Cloudflare Pages CSP, HSTS, MIME, framing, referrer and Permissions Policy controls and is copied into `dist/`. Worker JSON/errors receive `no-store` and security headers; HTML assets get the compatible CSP. The 101 WebSocket upgrade response is preserved by the Worker rather than reconstructed; the browser page's `connect-src` policy constrains its socket destinations.
- `scripts/pages-headers.mjs` applies the checked-in policy to local browser fixtures. Tests assert response headers and observe CSP violations while exercising UI, mocked audio and WebSocket behavior.
- SEO validation covers the homepage canonical/social URLs, conservative Person/WebSite JSON-LD, bilingual legal-page social descriptions and slash-canonical sitemap URLs. Hash-router destinations are deliberately not presented as independent crawlable pages.
- The static deployment remains an explicit allowlist. Historical `results/`, `archive/`, `tools/` and review artifacts were preserved; future root `results/` output is ignored and local browser evidence stays under ignored `dist/audit/`. No deletion or history rewrite was performed.
- README and `docs/architecture.md` document the current portfolio/Worker split, CI boundary, deployment path, feature-control caveats and archive limits. `docs/validation.md` is labeled as a historical snapshot rather than current-candidate evidence.
- The responsive suite exposed stale expectations for the existing Quick View navigation and a 320px touch target. The expectation and narrow-viewport layout were updated; a post-navigation geometry wait removes an intermittent measurement race. Accessibility review also exposed unsupported labels on scroll containers; the containers now use named `group` and `log` roles.

## Validation evidence

All artifacts below are local and ignored under `dist/audit/`; they are mock/source evidence, not production or physical-device results.

| Check | Result | Boundary |
|---|---|---|
| `npm run validate` | **339/339 passed** | Static build, source and deployment-allowlist checks. |
| `npm run validate:legal` | **72/72 passed** | Run after the root build; legal copy total is 2,994 words. |
| `npm --prefix ai-nour run build` | **Passed** | Local Worker knowledge/UI build. |
| `npm --prefix ai-nour test` | **287 passed, 0 failed** (284 top-level, including nested cases) | Unit and isolated integration tests with mocks/fixtures. |
| `npm --prefix ai-nour run retrieval` | **55 queries; top-1 0.8364, top-3 1.0000, MRR 0.9182, 0 misses** | Deterministic corpus benchmark; no provider call. Generated timestamps were restored so the benchmark did not create unrelated tracked diffs. |
| `npm run test:browser-smoke` | **Passed**; five viewport profiles and 30 responsive page measurements; minimum navigation target 44×44px; zero page errors, unexpected requests or CSP violations. Bounded Nupa desktop mock smoke passed. | Headless Chromium, mocked API and WebSocket; not a complete visitor journey or device/provider test. |
| `npm run test:a11y-smoke` | **0 axe violations across six states**; zero page errors, unexpected requests or CSP violations. | 112 color-contrast checks remain axe `incomplete` because layered/image/pseudo-element backgrounds or empty inputs prevent a definitive automated calculation. Not evidence of zero contrast defects. |
| `git diff --check` | **Passed** | Whitespace/conflict-marker check. |

Two invocation/coverage notes are retained:

1. A parallel `npm run validate:legal` overlapped `npm run validate` rebuilding `dist/` and briefly failed two generated-file checks. Running the documented commands sequentially passed 72/72; CI runs them sequentially.
2. The extended default `node scripts/test-nupa-desktop.mjs` still times out waiting for the `/projects/knowledge` route after a typed interest during its complete-tour scenario. The bounded CI smoke deliberately stops before this extended tail. The failing route state was not captured, so this is an unresolved integration check—not proof of a product defect or of a successful full tour. Keep the earlier P3/P5 acceptance gates open.

## Gate outcomes

| Gate | Outcome | Evidence and remaining boundary |
|---|---|---|
| G7.1 — Relevant CI is green without production secrets or auto-deployment | **N/A — owner decision** | Owner explicitly decided hosted GitHub CI is not required. The local CI-equivalent commands pass with no production secrets or deployment. |
| G7.2 — Security hardening is verified across audio/WebSocket/UI paths without new exposure | **PARTIAL — source/local/mock** | Pages CSP, Worker response headers, API/HTML tests, mocked voice/WebSocket checks and zero browser CSP violations pass. No live/preview header propagation or session-exposure probe was performed. |
| G7.3 — Accessibility issues are remediated or tracked; SEO metadata is tested | **PASS — scoped local evidence** | Automated violations were corrected; final axe scan has zero violations, responsive targets meet 44px in tested viewports, and SEO/sitemap assertions pass. Color-contrast `incomplete` checks and manual/device accessibility limits remain explicitly tracked below. |
| G7.4 — Current documentation distinguishes deployed, disabled, experimental and historical behavior | **PASS — repository documentation scope** | README, architecture, phase evidence and the historical validation note distinguish current source/local checks from dated deployment evidence. Historical artifact contents have not been comprehensively privacy-reviewed. |

## Open limits and follow-up

- Hosted GitHub CI is not required by owner decision; do not push solely to manufacture an Actions result.
- **Preview header verification** remains: the checked-in `_headers` policy and local Worker/browser assertions pass, but an authorized Cloudflare preview/edge response has not been inspected.
- **Historical-artifact privacy review** remains: tracked `results/`, `archive/`, `tools/` and review artifacts were preserved, not comprehensively scanned/redacted.
- **Manual/device accessibility** remains: screen-reader, physical phone/audio, 200% zoom, manual contrast, reduced-motion and orientation checks were not performed by a person. Automated axe is 0 violations with 112 contrast checks `incomplete`.
- Earlier P2/P3 owner-run voice tests remain deferred; P6 is complete. Phase 7 does not close them.
- Preserve current production flags and credentials. Do not run provider, OAuth, Calendar/CRM, email, deployment, merge or history-rewrite operations as follow-up without their separate authorization.

**Decision:** Keep P7 **IN PROGRESS**. Hosted CI is N/A by owner decision; G7.2, P7.04 and manual/device P7.06 remain open. Do not start P8 or deploy.
