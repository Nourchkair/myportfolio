// Read-only privacy audit of tracked historical artifacts. It reports file and
// line locations and pattern categories, never the matched secret value.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(process.env.PHASE7_PRIVACY_RESULTS || 'dist/audit/phase7/artifact-privacy.json');
const binaryExt = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf', '.zip', '.woff', '.woff2', '.ttf', '.ico', '.mp3', '.wav']);
const patterns = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ['google-api-key', /AIza[0-9A-Za-z_-]{20,}/g],
  ['google-oauth-token', /ya29\.[0-9A-Za-z_-]{20,}/g],
  ['google-oauth-secret', /GOCSPX-[0-9A-Za-z_-]{10,}/g],
  ['openai-key', /sk-(?:proj-|live-)?[0-9A-Za-z_-]{20,}/g],
  ['resend-key', /re_[0-9A-Za-z]{16,}/g],
  ['slack-token', /xox[baprs]-[0-9A-Za-z-]{10,}/g],
  ['github-token', /gh[pousr]_[0-9A-Za-z]{20,}/g],
  ['bearer-token', /Bearer\s+[A-Za-z0-9._~+/=-]{24,}/g],
  ['password-assignment', /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{16,}/gi],
  ['email', /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi],
  ['phone', /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g],
  ['private-ip', /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/g]
];

const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean);
const findings = [];
const scanned = [];
let skippedBinary = 0;
for (const file of files) {
  const ext = path.extname(file).toLowerCase();
  if (binaryExt.has(ext)) { skippedBinary++; continue; }
  const full = path.join(root, file);
  let content;
  try { content = fs.readFileSync(full, 'utf8'); } catch { continue; }
  scanned.push(file);
  const lines = content.split(/\r?\n/);
  for (const [category, pattern] of patterns) {
    pattern.lastIndex = 0;
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      pattern.lastIndex = 0;
      if (!pattern.test(line)) continue;
      findings.push({ file, line: index + 1, category });
    }
  }
}

const byCategory = Object.fromEntries([...new Set(findings.map(({ category }) => category))]
  .sort().map((category) => [category, findings.filter((finding) => finding.category === category).length]));
const byFile = Object.fromEntries([...new Set(findings.map(({ file }) => file))]
  .sort().map((file) => [file, findings.filter((finding) => finding.file === file).length]));
const report = {
  generatedAt: new Date().toISOString(),
  mode: 'read-only tracked-text scan; matched values are not recorded',
  scope: {
    trackedFiles: files.length,
    textFilesScanned: scanned.length,
    binaryFilesSkipped: skippedBinary,
    note: 'Images, PDFs and archives require separate manual review. Git history is not rewritten.'
  },
  counts: { findings: findings.length, byCategory, byFile },
  findings
};
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ scope: report.scope, counts: report.counts }, null, 2));
if (process.env.PHASE7_PRIVACY_FAIL === '1' && findings.length) process.exitCode = 1;
