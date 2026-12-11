#!/usr/bin/env node
/*
 * Read-only local voice-cost audit. Reads a local D1 sqlite database and
 * reports the difference between measured provider usage, estimated usage and
 * the amount settled from a reservation. Never writes to the database.
 *
 * Usage:
 *   node scripts/audit-voice-cost.mjs
 *   node scripts/audit-voice-cost.mjs --db <path> --limit 20 --json
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

function localDatabase() {
  const root = resolve('ai-nour/.wrangler/state/v3/d1');
  let entries = [];
  try { entries = readdirSync(root, { recursive: true }); } catch { return null; }
  const candidates = entries
    .filter((entry) => String(entry).endsWith('.sqlite'))
    .map((entry) => join(root, String(entry)))
    .filter((path) => { try { return statSync(path).isFile(); } catch { return false; } })
    .sort((first, second) => statSync(second).mtimeMs - statSync(first).mtimeMs);
  return candidates[0] || null;
}

const database = resolve(arg('db', localDatabase() || ''));
const limit = Math.max(1, Math.min(200, Number(arg('limit', 50)) || 50));
const jsonOutput = process.argv.includes('--json');

if (!arg('db') && !localDatabase()) {
  console.error('No local D1 database found. Pass --db <path>.');
  process.exit(1);
}

function query(sql) {
  const output = execFileSync('sqlite3', ['-json', database, sql], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  return output.trim() ? JSON.parse(output) : [];
}

const sessions = query(`
  SELECT
    a.id,
    a.session_id AS sessionId,
    a.model,
    a.admitted_at AS admittedAt,
    a.started_at AS startedAt,
    a.stopped_at AS stoppedAt,
    a.covered_until AS coveredUntil,
    a.used_ms AS usedMs,
    a.settled_at AS settledAt,
    r.status AS reservationStatus,
    r.reserved_usd_micros AS reservedUsdMicros,
    r.reported_usd_micros AS reportedUsdMicros,
    c.capability,
    c.usd_micros AS settledUsdMicros,
    c.input_tokens AS inputTokens,
    c.output_tokens AS outputTokens
  FROM voice_gateway_activations a
  LEFT JOIN spend_reservations r ON r.id = a.id
  LEFT JOIN cost_events c ON c.request_id = 'gateway:' || a.id
  ORDER BY a.admitted_at DESC
  LIMIT ${limit};
`);

const retained = query(`
  SELECT id, session_id AS sessionId, status, reserved_usd_micros AS reservedUsdMicros,
    reported_usd_micros AS reportedUsdMicros, created_at AS createdAt, expires_at AS expiresAt
  FROM live_tokens
  WHERE status = 'held'
  ORDER BY created_at DESC
  LIMIT ${limit};
`);

const rows = sessions.map((row) => {
  const settled = Number(row.settledUsdMicros) || 0;
  const reported = Number(row.reportedUsdMicros) || 0;
  const reserved = Number(row.reservedUsdMicros) || 0;
  return {
    ...row,
    measuredDeltaUsdMicros: settled - reported,
    unreported: settled > reported
  };
});

const summary = {
  database,
  sessions: rows.length,
  settledUsdMicros: rows.reduce((total, row) => total + (Number(row.settledUsdMicros) || 0), 0),
  reportedUsdMicros: rows.reduce((total, row) => total + (Number(row.reportedUsdMicros) || 0), 0),
  reservedUsdMicros: rows.reduce((total, row) => total + (Number(row.reservedUsdMicros) || 0), 0),
  unreportedSessions: rows.filter((row) => row.unreported).length,
  retainedTokens: retained.length
};

if (jsonOutput) {
  console.log(JSON.stringify({ summary, sessions: rows, retained }, null, 2));
  process.exit(0);
}

console.log(`Voice cost audit: ${database}`);
console.log(`Sessions: ${summary.sessions} · settled $${(summary.settledUsdMicros / 1e6).toFixed(4)} · reported $${(summary.reportedUsdMicros / 1e6).toFixed(4)} · reserved $${(summary.reservedUsdMicros / 1e6).toFixed(4)}`);
console.log(`Unreported-settlement sessions: ${summary.unreportedSessions} · retained live tokens: ${summary.retainedTokens}`);
console.log('');
for (const row of rows) {
  const date = row.startedAt ? new Date(Number(row.startedAt)).toISOString() : '—';
  console.log(`${row.sessionId}  ${date}  ${(Number(row.usedMs) / 1000).toFixed(1)}s  ` +
    `settled $${((Number(row.settledUsdMicros) || 0) / 1e6).toFixed(4)}  ` +
    `reported $${((Number(row.reportedUsdMicros) || 0) / 1e6).toFixed(4)}  ` +
    `${row.capability || '—'}`);
}
if (retained.length) {
  console.log('\nRetained live tokens:');
  for (const token of retained) {
    console.log(`${token.sessionId}  ${new Date(Number(token.createdAt)).toISOString()}  $${((Number(token.reservedUsdMicros) || 0) / 1e6).toFixed(4)}  ${token.status}`);
  }
}
