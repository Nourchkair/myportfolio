import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = readFileSync(fileURLToPath(new URL('../_headers', import.meta.url)), 'utf8');
const rule = source.match(/^\/\*\r?\n((?:[ \t]+[^\r\n]*(?:\r?\n|$))+)/m)?.[1];
assert.ok(rule, 'Cloudflare Pages global header rule is missing');

export const PAGES_HEADERS = Object.freeze(Object.fromEntries(
  rule.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const separator = line.indexOf(':');
    assert.ok(separator > 0, `Invalid Cloudflare Pages header line: ${line}`);
    return [line.slice(0, separator).trim().toLowerCase(), line.slice(separator + 1).trim()];
  })
));

assert.ok(PAGES_HEADERS['content-security-policy'], 'Cloudflare Pages CSP is missing');
