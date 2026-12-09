import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { loadConfig } from '../src/config.js';
import { createGatewayLedger, voicePeriodEnd } from '../src/live/gateway-ledger.js';
import { browserFrame, gatewayUsage } from '../src/live/gateway-protocol.js';
import { gatewayOwnerAllowed, gatewayUpgradeAllowed } from '../src/live/gateway-access.js';

const epoch = Date.UTC(2026, 10, 30, 12);
const hold = 50_000;

test('private comparison allowance is bounded and remains reserved through settlement', async (t) => {
  const owner = 'a'.repeat(64);
  const { admit, ledger, sqlite } = fixture(t, {
    VOICE_GATEWAY_PILOT_OWNER_HASH: owner, VOICE_GATEWAY_PILOT_UNTIL_MS: String(epoch + 60_000),
    VOICE_GATEWAY_PILOT_BUDGET_USD_MICROS: '600000'
  });
  await assert.rejects(admit(owner, epoch, 500_001), { code: 'BUDGET_EXCEEDED' });
  const activation = await admit(owner, epoch, 500_000);
  assert.equal(activation.pilot, true);
  assert.equal(await ledger.cover({ id: activation.id, now: epoch, startedAt: epoch, coveredUntil: epoch + 1000, amount: 500_001, pilot: true }), false);
  assert.equal(await ledger.cover({ id: activation.id, now: epoch, startedAt: epoch, coveredUntil: epoch + 1000, amount: 500_000, pilot: true }), true);
  await ledger.stop(activation.id, epoch + 1000);
  await ledger.settle(activation.id, epoch + 1000);
  assert.equal(sqlite.prepare("SELECT usd_micros FROM cost_events WHERE request_id LIKE 'gateway-pilot:%'").get().usd_micros, 500_000);
  await assert.rejects(admit(owner, epoch + 1001, 100_001), { code: 'BUDGET_EXCEEDED' });
});

test('monthly gateway budget includes current-month history and excludes prior-month spend', async (t) => {
  const priorMonth = fixture(t);
  priorMonth.sqlite.prepare('DELETE FROM cost_events').run();
  priorMonth.sqlite.prepare('INSERT INTO cost_events(request_id,provider,capability,usd_micros,created_at) VALUES(?,?,?,?,?)')
    .run('prior-month', 'gemini', 'text_chat', 15_000_000, Date.UTC(2026, 9, 31, 23, 59));
  assert.equal((await priorMonth.admit('prior-month-owner')).remainingMs, 600_000);

  const currentMonth = fixture(t);
  currentMonth.sqlite.prepare('DELETE FROM cost_events').run();
  currentMonth.sqlite.prepare('INSERT INTO cost_events(request_id,provider,capability,usd_micros,created_at) VALUES(?,?,?,?,?)')
    .run('current-month', 'gemini', 'text_chat', 14_950_001, Date.UTC(2026, 10, 1));
  await assert.rejects(currentMonth.admit('current-month-owner'), { code: 'BUDGET_EXCEEDED' });
});

test('direct comparison lease requires its private flag and outlasts the token', async (t) => {
  const owner = 'a'.repeat(64);
  const disabled = fixture(t, { VOICE_GATEWAY_PILOT_OWNER_HASH: owner, VOICE_GATEWAY_PILOT_BUDGET_USD_MICROS: '500000',
    VOICE_GATEWAY_PILOT_UNTIL_MS: String(epoch + 120_000) });
  const admission = { owner, sessionId: 'test', now: epoch, amount: 100_000, comparison: true, periodEnd: voicePeriodEnd(epoch) };
  await assert.rejects(disabled.ledger.admit(admission), { code: 'FORBIDDEN' });
  const enabled = fixture(t, { VOICE_GATEWAY_PILOT_OWNER_HASH: owner, VOICE_GATEWAY_PILOT_BUDGET_USD_MICROS: '500000',
    VOICE_GATEWAY_PILOT_UNTIL_MS: String(epoch + 120_000), VOICE_GATEWAY_PILOT_COMPARISON: 'true' });
  const token = await enabled.ledger.admit(admission);
  assert.equal(token.leaseUntil - epoch, 70_000);
  await assert.rejects(enabled.admit(owner, epoch + 45_000), { code: 'LIVE_SESSION_LIMIT' });
  await enabled.ledger.cleanup(token.leaseUntil);
  assert.equal((await enabled.admit(owner, token.leaseUntil + 1)).remainingMs, 600_000);
  assert.equal(enabled.sqlite.prepare("SELECT usd_micros FROM cost_events WHERE request_id LIKE 'gateway-pilot:%'").get().usd_micros, 100_000);
});

test('pilot admits only the nominated anonymous owner and expires with public gateway disabled', () => {
  const owner = 'a'.repeat(64);
  const config = loadConfig({
    VOICE_GATEWAY_PILOT_OWNER_HASH: owner, VOICE_GATEWAY_PILOT_UNTIL_MS: String(epoch + 1000),
    PUBLIC_ACCESS: 'true', ADMIN_ENABLED: 'false', TEXT_PROVIDER: 'mock', LIVE_PROVIDER: 'mock'
  });
  assert.equal(config.voiceGateway.enabled, false);
  assert.equal(gatewayUpgradeAllowed(config, epoch), true);
  assert.equal(gatewayOwnerAllowed(config, owner, epoch), true);
  assert.equal(gatewayOwnerAllowed(config, 'b'.repeat(64), epoch), false);
  assert.equal(gatewayOwnerAllowed(config, null, epoch), false);
  assert.equal(gatewayOwnerAllowed(config, owner, epoch + 1000), false);
  assert.equal(gatewayUpgradeAllowed(config, epoch + 1000), false);
});

function fixture(t, overrides) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const name of ['0001_init', '0002_phase2', '0007_public_beta_controls', '0008_live_session_leases', '0010_voice_gateway']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
  }
  const d1 = {
    prepare(sql) {
      function bind(...values) {
        // Node SQLite binds ?1-style parameters by name.
        const numbered = /\?\d+/.test(sql);
        const parameters = numbered ? [Object.fromEntries(values.map((value, i) => [String(i + 1), value]))] : values;
        const query = sqlite.prepare(sql);
        return {
          run: () => ({ meta: { changes: Number(query.run(...parameters).changes) } }),
          first: () => query.get(...parameters),
          all: () => ({ results: query.all(...parameters) })
        };
      }
      return { ...bind(), bind };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const result = statements.map((statement) => statement.run());
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  const config = loadConfig({
    PUBLIC_ACCESS: 'true', ADMIN_ENABLED: 'false', TEXT_PROVIDER: 'mock', LIVE_PROVIDER: 'mock',
    DAILY_SPEND_CAP_USD_MICROS: '2000000', MONTHLY_SPEND_CAP_USD_MICROS: '15000000', ...overrides
  });
  const ledger = createGatewayLedger(d1, config);
  const admit = (owner, now = epoch, amount = hold) => ledger.admit({
    owner, sessionId: `session-${owner}`, now, amount, periodEnd: voicePeriodEnd(now)
  });
  return { ledger, admit, sqlite, config };
}

test('exactly 600 active seconds across 2+3+5 minutes and inactive gaps; a fresh period restores balance', async (t) => {
  const { ledger, admit } = fixture(t);
  const owner = 'repeat-owner';
  const reset = voicePeriodEnd(epoch);
  let now = epoch;
  let remaining = 600_000;
  for (const seconds of [120, 180, 300]) {
    const start = await admit(owner, now);
    assert.equal(start.remainingMs, remaining);
    const startedAt = now + 1000;
    for (let covered = 15; covered <= seconds; covered += 15) {
      const coveredUntil = startedAt + covered * 1000;
      assert.equal(await ledger.cover({ id: start.id, now: coveredUntil - 15_000, startedAt, coveredUntil, amount: hold + covered * 500 }), true);
    }
    const stopped = startedAt + seconds * 1000;
    await ledger.stop(start.id, stopped);
    await ledger.settle(start.id, stopped, { usdMicros: 500 });
    remaining -= seconds * 1000;
    assert.equal(await ledger.remaining(owner, reset), remaining);
    now = stopped + 10 * 60_000;
  }
  await assert.rejects(admit(owner, now), { code: 'VOICE_ALLOWANCE_EXHAUSTED' });
  assert.equal((await admit(owner, reset)).remainingMs, 600_000);
  assert.equal(voicePeriodEnd(Date.UTC(2026, 10, 30, 2, 59), 180), Date.UTC(2026, 10, 30, 3));
  assert.equal(voicePeriodEnd(Date.UTC(2026, 10, 30, 3), 180), Date.UTC(2026, 11, 1, 3));
});

test('private local testing can bypass the ten-minute allowance without enabling it in production', async (t) => {
  const settings = {
    PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_ENABLED: 'false', TEXT_PROVIDER: 'mock', LIVE_PROVIDER: 'mock',
    VOICE_UNLIMITED_LOCAL_TESTING: 'true'
  };
  const { ledger, admit } = fixture(t, { ...settings, PUBLIC_ACCESS: 'false' });
  const reset = voicePeriodEnd(epoch);
  assert.equal(await ledger.remaining('local-tester', reset, epoch), reset - epoch);
  assert.equal((await admit('local-tester')).remainingMs, reset - epoch);
  assert.equal(loadConfig({ ...settings, APP_ENV: 'production' }).voiceGateway.unlimitedLocalTesting, false);
  assert.equal(loadConfig({ ...settings, PUBLIC_ACCESS: 'true' }).voiceGateway.unlimitedLocalTesting, false);
});

test('D1 admission serializes tabs and visitors and honors retained direct-token leases', async (t) => {
  const { admit, ledger, sqlite } = fixture(t);
  sqlite.prepare('INSERT INTO live_session_leases VALUES(?,?,?,?,?)').run('legacy-session', 'legacy-owner', 'legacy-token', epoch, epoch + 5000);
  await assert.rejects(admit('legacy-owner'), { code: 'LIVE_SESSION_LIMIT' });
  const first = await admit('a');
  await assert.rejects(admit('a'), { code: 'LIVE_SESSION_LIMIT' });
  await assert.rejects(admit('b'), { code: 'LIVE_SESSION_LIMIT' });
  await ledger.stop(first.id, epoch + 1);
  await ledger.settle(first.id, epoch + 1, { usdMicros: 0 });
  await admit('b', epoch + 1);
  await admit('c', epoch + 5001);
  await assert.rejects(admit('d', epoch + 5001), { code: 'LIVE_SESSION_LIMIT' });
});

test('incremental holds include historic spend, settle measured usage once, and retain unverified coverage after a crash', async (t) => {
  const { admit, ledger, sqlite } = fixture(t);
  const cost = (name) => sqlite.prepare('SELECT usd_micros, capability FROM cost_events WHERE request_id=?').get(name);
  sqlite.prepare('DELETE FROM cost_events').run();
  sqlite.prepare('INSERT INTO cost_events(request_id,provider,capability,usd_micros,created_at) VALUES(?,?,?,?,?)')
    .run('historical', 'gemini', 'text_chat', 14_940_000, epoch - 86_400_000);
  const first = await admit('a');
  assert.equal(await ledger.cover({ id: first.id, now: epoch, startedAt: epoch, coveredUntil: epoch + 15_000, amount: 61_000 }), false);
  assert.equal(await ledger.cover({ id: first.id, now: epoch, startedAt: epoch, coveredUntil: epoch + 15_000, amount: 59_000 }), true);
  await ledger.stop(first.id, epoch + 1000);
  await ledger.settle(first.id, epoch + 1000, { usdMicros: 1500, inputTokens: 700 });
  await ledger.settle(first.id, epoch + 1000, { usdMicros: 0 });
  assert.equal(cost(`gateway:${first.id}`).usd_micros, 1500);
  assert.equal(cost('historical').usd_micros, 14_940_000);
  const second = await admit('a', epoch + 2000);
  const coveredUntil = epoch + 17_000;
  assert.ok(await ledger.cover({ id: second.id, now: epoch + 2000, startedAt: epoch + 2000, coveredUntil, amount: 57_000 }));
  const reapedAt = Math.max(second.leaseUntil, coveredUntil + 10_000);
  await ledger.cleanup(reapedAt);
  assert.equal(cost(`gateway:${second.id}`).usd_micros, 57_000);
  assert.equal(cost(`gateway:${second.id}`).capability, 'live_gateway_unreported');
  assert.equal(await ledger.remaining('a', first.periodEnd), 584_000);
  await assert.rejects(admit('b', reapedAt, 1501), { code: 'BUDGET_EXCEEDED' });
});

test('relay accepts only bounded conversation/audio and one matching tool reply; usage comes from Gemini', () => {
  const tools = new Map([['abc', 'getCurrentView']]);
  const parse = (value) => browserFrame(JSON.stringify(value), tools);
  assert.ok(parse({ realtimeInput: { audio: { data: 'AQD//wAA', mimeType: 'audio/pcm;rate=16000' } } }));
  assert.equal(parse({ realtimeInput: { audio: { data: 'AQD//wAA', mimeType: 'image/jpeg' } } }), null);
  assert.equal(parse({ realtimeInput: { audio: { data: 'AAAA', mimeType: 'audio/pcm;rate=16000' } } }), null);
  assert.equal(parse({ setup: { model: 'chosen-by-client' } }), null);
  assert.equal(parse({ ping: true, elapsedMs: 0 }), null);
  assert.equal(parse({ usageMetadata: { promptTokenCount: 0 } }), null);
  assert.ok(parse({ toolResponse: { functionResponses: [{ id: 'abc', name: 'getCurrentView', response: { ok: true } }] } }));
  assert.equal(parse({ toolResponse: { functionResponses: [{ id: 'fake', name: 'getCurrentView', response: {} }] } }), null);
  assert.ok(parse({ typedCancel: 'a'.repeat(24) }));
  assert.equal(parse({ typedCancel: 'not-a-turn' }), null);
  const rates = { liveAudioInputPerMillion: 3, liveAudioOutputPerMillion: 12, liveTextInputPerMillion: 0.75, liveTextOutputPerMillion: 4.5 };
  assert.equal(gatewayUsage({}, rates), null);
  assert.deepEqual(gatewayUsage({ promptTokenCount: 100, responseTokenCount: 25 }, rates), {
    inputTokens: 100, outputTokens: 25, usdMicros: 600
  });
});
