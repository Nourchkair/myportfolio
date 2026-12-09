import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createApp } from '../src/app.js';

test('production hides voice and blocks the legacy direct-token route without spending', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const migrationDir = new URL('../migrations/', import.meta.url);
  for (const name of readdirSync(migrationDir).filter((file) => file.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(name, migrationDir), 'utf8'));
  }

  const d1 = {
    prepare(sql) {
      const bind = (...values) => {
        const numbered = /\?\d+/.test(sql);
        const parameters = numbered ? [Object.fromEntries(values.map((value, i) => [String(i + 1), value]))] : values;
        const query = sqlite.prepare(sql);
        return {
          run: () => ({ meta: { changes: Number(query.run(...parameters).changes) } }),
          first: () => query.get(...parameters),
          all: () => ({ results: query.all(...parameters) })
        };
      };
      return { ...bind(), bind };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((statement) => statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  const app = createApp({
    DB: d1,
    APP_ENV: 'production',
    PUBLIC_ACCESS: 'true',
    ADMIN_ENABLED: 'false',
    VOICE_GATEWAY_ENABLED: 'false',
    TEXT_PROVIDER: 'mock',
    LIVE_PROVIDER: 'mock',
    GEMINI_API_KEY: 'test-key',
    ASSETS: {
      async fetch() {
        return new Response('<!doctype html><html></html>', {
          headers: { 'content-type': 'text/html; charset=utf-8' }
        });
      }
    }
  });
  const costEventCount = sqlite.prepare('SELECT COUNT(*) AS count FROM cost_events').get().count;

  const meta = await app.fetch(new Request('https://api.example.test/api/meta'));
  assert.equal(meta.status, 200);
  assert.equal(meta.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(meta.headers.get('x-frame-options'), 'DENY');
  assert.equal(meta.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(meta.headers.get('strict-transport-security'), 'max-age=31536000');
  assert.equal(meta.headers.get('permissions-policy'), 'camera=(), microphone=(self), geolocation=()');
  const metadata = await meta.json();
  assert.equal(metadata.flags.live_enabled, false);
  assert.equal(metadata.receptionist.appointmentRecoveryAvailable, false);
  assert.equal(metadata.tools.includes('offerAppointmentRecoveryWorkflow'), false);

  const token = await app.fetch(new Request('https://api.example.test/api/live/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'no-session', locale: 'en' })
  }));
  assert.equal(token.status, 503);
  assert.equal((await token.json()).error.code, 'UNAVAILABLE');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM live_tokens').get().count, 0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM cost_events').get().count, costEventCount);

  const asset = await app.fetch(new Request('https://api.example.test/'));
  assert.match(asset.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(asset.headers.get('content-security-policy'), /wss:\/\/generativelanguage\.googleapis\.com/);
  assert.equal(asset.headers.get('x-frame-options'), 'DENY');
});
