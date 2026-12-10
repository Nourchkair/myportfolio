# Phase 7 — historical-artifact privacy review

- **Date:** 2026-12-09
- **Status:** COMPLETE — read-only review; no deletion, relocation or Git-history rewrite
- **Checkpoint:** `6a45b9cd2a92585a1e45c3990bc4d79eb821a077` (local, not pushed)
- **Scope:** tracked historical `results/`, `archive/`, `tools/`, docs, review artifacts and screenshots
- **Boundary:** current working tree only; Git history was not rewritten and old commits are not erased

## Method

1. Enumerated all tracked files with `git ls-files`.
2. Scanned text files for private keys, Google/OpenAI/Resend/GitHub/Slack tokens, bearer values, password/key assignments, emails, phone numbers and private IPs.
3. OCR-reviewed 383 screenshots under `results/`, `docs/screenshots/`, `docs/evidence/`, `ai-nour/docs/screenshots/` and `artifacts/` for non-synthetic emails, phone numbers and secret patterns.
4. Reviewed match categories and files without reproducing secret values in the report.
5. Checked deployment separation: `dist/` remains an explicit allowlist and excludes `results/`, `archive/`, `tools/`, `docs/`, tests and review artifacts.

The repeatable scanner is `scripts/audit-repo-privacy.mjs`; raw output is local/ignored at `dist/audit/phase7/artifact-privacy.json`.

## Results

| Check | Result |
|---|---|
| Tracked files | **1,192** |
| Text files scanned | **676** |
| Binary images scanned with OCR | **383** |
| Secret-pattern hits requiring action | **0** |
| Text findings | **183**, all reviewed as false positives, test fixtures or intentional public/contact data |
| Screenshot findings | **0** non-synthetic email/phone/secret hits |

### Text findings disposition

- **130 email matches:** synthetic `example.invalid` / `example.test` / `example.com`, public owner/company contact addresses in legal/config/docs, or test fixtures. No unexpected private address was found.
- **7 phone matches:** false positives from SVG path coordinates in `archive/workshop.html`.
- **10 private-IP matches:** synthetic loopback/LAN examples in tests and device-test instructions.
- **34 password/key assignments:** references to `env.*`, `config.*`, test fixtures or generic header names; no embedded credential was found.
- **2 OpenAI-key matches:** the literal minified text `sk-with...` in an archived Unsplash HTML fixture; not a credential.
- **0** private-key, Google API key, Google OAuth token/secret, Resend key, GitHub token, Slack token or bearer-token findings.

The public résumé PDF is intentionally excluded from OCR because it contains Nour’s published contact information. Texture/model binaries are not textual artifacts and are not served from `dist/`.

## Review decision

No current tracked file requires urgent redaction based on this scan. Historical operational documents do contain owner/company contact addresses, dated deployment metadata and test artifacts. They are excluded from deployment but remain in repository history. If the repository is made public, those dated records should be treated as already-public context; future credentials must never be committed.

**Limitations:** this is a pattern/OCR review, not a cryptographic secret-history audit. Git history cannot be cleaned without a separate history-rewrite decision, which is prohibited by the current scope. Images with unusual fonts, embedded metadata or obscured text could evade OCR.

**Decision:** P7.04 is complete for the current working tree. No files were deleted or rewritten.
