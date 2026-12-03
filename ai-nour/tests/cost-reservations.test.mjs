import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createDb } from '../src/db/index.js';
import { handleChat } from '../src/services/conversation.js';

test('text reservations enforce UTC day and month windows atomically', async (t) => {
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
  const db = createDb(d1);
  await t.test('chat retry replays one atomic turn without another model call', async () => {
    const now = Date.now();
    await db.createSession({ id: 'chat-session', ownerHash: 'owner', locale: 'en', state: {}, now, expiresAt: now + 60000 });
    let generated = 0;
    let reservations = 0;
    const args = {
      db, ownerHash: 'owner', clientHash: 'client', now,
      config: { limits: { maxMessageChars: 2000, maxHistoryMessages: 16, sessionTtlMs: 60000, chatRateLimit: 20,
        globalChatRateLimit: 20, rateLimitWindowMs: 60000, summaryTriggerMessages: 20 } },
      flags: {}, body: { sessionId: 'chat-session', clientMessageId: 'retry-1', message: 'Tell me about Safiy-Agent.' },
      provider: { generate: async () => { generated++; return { text: 'A grounded answer.', usage: { prompt: 10, output: 5 } }; } },
      cost: { reserveText: async () => ({ id: `text-${++reservations}` }), recordText: async () => 1,
        reconcileText: async () => {}, budget: async () => ({ allowed: true }) }, requestId: 'test-chat'
    };
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    const first = handleChat({ ...args, provider: { generate: async () => {
      started.resolve();
      await release.promise;
      return args.provider.generate();
    } } });
    await started.promise;
    try {
      await assert.rejects(handleChat({ ...args, body: { ...args.body, clientMessageId: 'second-tab' } }), { code: 'CONVERSATION_BUSY' });
      assert.equal(await db.acquireConversation('chat-session', 'voice-tab', Date.now(), 900000), false);
    } finally { release.resolve(); }
    const initial = await first;
    const replay = await handleChat(args);
    assert.equal(replay.replayed, true);
    assert.equal(replay.reply, initial.reply);
    assert.equal(replay.turnId, initial.turnId);
    assert.equal(generated, 1);
    assert.equal(reservations, 1);
    assert.equal((await db.listMessages('chat-session')).length, 2);
    await assert.rejects(handleChat({ ...args, body: { ...args.body, message: 'A different message.' } }), { status: 409 });

    const deltas = [];
    const streamed = await handleChat({ ...args, requestId: 'test-stream', onDelta: (value) => deltas.push(value),
      body: { ...args.body, clientMessageId: 'stream-1', message: 'How does Dispatch work?' },
      provider: { generate: async ({ tools, onDelta, systemInstruction }) => {
        assert.deepEqual(tools, []);
        assert.match(systemInstruction, /Dispatch/);
        onDelta('Dispatch coordinates ');
        onDelta('service operations.');
        return { text: 'Dispatch coordinates service operations.', usage: { prompt: 12, output: 5 } };
      } } });
    assert.deepEqual(deltas, ['Dispatch coordinates ', 'service operations.']);
    assert.equal(streamed.reply, deltas.join(''));
  });
  const now = Date.UTC(2026, 11, 20, 12, 0, 1);
  const dayStart = Date.UTC(2026, 11, 20);
  const monthStart = Date.UTC(2026, 11, 1);
  const reservation = (id, amount) => db.createSpendReservation({
    id,
    kind: 'text',
    reservedUsdMicros: amount,
    now,
    expiresAt: now + 120_000,
    dayStart,
    dayEnd: dayStart + 86_400_000,
    monthStart,
    monthEnd: Date.UTC(2027, 0, 1),
    dailyCapUsdMicros: 2_000_000,
    monthlyCapUsdMicros: 15_000_000
  });

  sqlite.prepare('INSERT INTO cost_events(request_id,provider,capability,usd_micros,created_at) VALUES(?,?,?,?,?)')
    .run('october-history', 'gemini', 'text_chat', 15_000_000, Date.UTC(2026, 9, 31, 23, 59));
  assert.equal(await reservation('december-reservation', 20_000), true);

  sqlite.prepare('INSERT INTO cost_events(request_id,provider,capability,usd_micros,created_at) VALUES(?,?,?,?,?)')
    .run('december-daily-history', 'gemini', 'text_chat', 1_990_001, now);
  assert.equal(await reservation('too-large-for-day', 1), false);

  sqlite.prepare("DELETE FROM cost_events WHERE request_id='december-daily-history'").run();
  sqlite.prepare('INSERT INTO cost_events(request_id,provider,capability,usd_micros,created_at) VALUES(?,?,?,?,?)')
    .run('december-history', 'gemini', 'text_chat', 14_979_999, Date.UTC(2026, 11, 15));
  assert.equal(await reservation('too-large-for-month', 2), false);
});
