import test from 'node:test';
import assert from 'node:assert/strict';
import { textCostMicros, liveCostMicros, boundLiveUsage, estimateLiveSettlement, createCostService } from '../src/cost/service.js';

const rates = {
  textInputPerMillion: 0.10,
  textOutputPerMillion: 0.40,
  liveTextInputPerMillion: 0.75,
  liveAudioInputPerMillion: 3.00,
  liveAudioOutputPerMillion: 12.00
};

test('text cost uses published per-million rates', () => {
  assert.equal(textCostMicros({ prompt: 1_000_000, output: 1_000_000 }, rates), 500_000);
  assert.equal(textCostMicros({ prompt: 1_000, output: 500 }, rates), 300);
});

test('live cost separates text input, audio input and audio output', () => {
  assert.equal(liveCostMicros({ textInput: 1_000_000, audioInput: 0, audioOutput: 0 }, rates), 750_000);
  assert.equal(liveCostMicros({ textInput: 0, audioInput: 1_000_000, audioOutput: 1_000_000 }, rates), 15_000_000);
});

test('Live usage is bounded by the session duration, not by the monetary reservation', () => {
  const normal = boundLiveUsage({ textInput: 1000, audioInput: 500, audioOutput: 1500, thoughtsTokenCount: 100 }, 60);
  assert.equal(normal.clamped, false);
  assert.equal(normal.usage.audioOutput, 1500);
  const absurd = boundLiveUsage({ textInput: 10_000_000, audioInput: 1_000_000, audioOutput: 1_000_000, thoughtsTokenCount: 1_000_000 }, 60);
  assert.equal(absurd.clamped, true);
  assert.equal(absurd.usage.audioInput, 40 * 60 + 1000);
  assert.equal(absurd.usage.audioOutput, 60 * 60 + 1000);
  assert.equal(absurd.usage.textInput, 60 * 60 + 20_000);
  assert.equal(absurd.usage.thoughtsTokenCount, 60 * 60 + 1000);
});

test('Live cost includes thinking/text output at the text output rate', () => {
  const ratesWithTextOutput = { ...rates, liveTextOutputPerMillion: 4.50 };
  assert.equal(liveCostMicros({ audioOutput: 56, thoughtsTokenCount: 62 }, ratesWithTextOutput), 672 + 279);
  assert.equal(liveCostMicros({ textInput: 100, thoughtsTokenCount: 10 }, ratesWithTextOutput), 75 + 45);
});

test('budget blocks when daily or calendar-month caps are reached', async () => {
  const db = {
    getCostSince: async () => 1_000_000,
    getCostTotal: async () => 1_000_000,
    recordCost: async () => {},
    listCostEvents: async () => [],
    sumHeldLiveTokens: async () => 0
  };
  const config = { caps: { dailyUsdMicros: 1_000_000, monthlyUsdMicros: 7_000_000 }, rates };
  const cost = createCostService({ db, config });
  await assert.rejects(() => cost.assertBudget(1000), (error) => error.code === 'BUDGET_EXCEEDED');
  const budget = await cost.budget(1000);
  assert.equal(budget.allowed, false);
  assert.equal(budget.dailyRemainingUsdMicros, 0);
});

test('monthly budget uses only the current UTC calendar month and resets at its boundary', async () => {
  const events = [
    { createdAt: Date.UTC(2026, 10, 30, 23, 59), usdMicros: 14_000_000 },
    { createdAt: Date.UTC(2026, 11, 1, 0, 0), usdMicros: 1_500_000 }
  ];
  const db = {
    getCostBetween: async (start, end) => events
      .filter((event) => event.createdAt >= start && event.createdAt < end)
      .reduce((total, event) => total + event.usdMicros, 0),
    getCostSince: async () => 0,
    getCostTotal: async () => events.reduce((total, event) => total + event.usdMicros, 0),
    sumHeldLiveTokens: async () => 0,
    sumHeldSpendReservations: async () => 0
  };
  const cost = createCostService({
    db,
    config: { caps: { dailyUsdMicros: 2_000_000, monthlyUsdMicros: 15_000_000 }, rates }
  });
  const budget = await cost.budget(Date.UTC(2026, 11, 1, 0, 0, 1));
  assert.equal(budget.dailyUsdMicros, 1_500_000);
  assert.equal(budget.monthlyUsdMicros, 1_500_000);
  assert.equal(budget.monthlyRemainingUsdMicros, 13_500_000);
  assert.equal(budget.dailyResetsAt, Date.UTC(2026, 11, 2));
  assert.equal(budget.monthlyResetsAt, Date.UTC(2027, 0, 1));
  assert.equal(budget.allowed, true);
});

test('monthly exhaustion reports the next UTC month boundary', async () => {
  const now = Date.UTC(2026, 10, 30, 23, 59);
  const monthStart = Date.UTC(2026, 10, 1);
  const monthEnd = Date.UTC(2026, 11, 1);
  const db = {
    getCostBetween: async (start, end) => start === monthStart && end === monthEnd ? 14_990_000 : 500_000,
    sumHeldLiveTokens: async () => 0,
    sumHeldSpendReservations: async () => 0
  };
  const cost = createCostService({
    db,
    config: { caps: { dailyUsdMicros: 2_000_000, monthlyUsdMicros: 15_000_000 }, rates }
  });
  await assert.rejects(
    () => cost.assertBudget(now, 20_000),
    (error) => error.code === 'BUDGET_EXCEEDED'
      && error.details.scope === 'monthly'
      && error.details.resetsAt === monthEnd
  );
});

test('cost service records text usage with a stable request id', async () => {
  const rows = [];
  const db = {
    getCostSince: async () => 0,
    getCostTotal: async () => 0,
    recordCost: async (row) => rows.push(row),
    listCostEvents: async () => [],
    sumHeldLiveTokens: async () => 0
  };
  const config = { caps: { dailyUsdMicros: 1_000_000, monthlyUsdMicros: 7_000_000 }, rates };
  const cost = createCostService({ db, config });
  const micros = await cost.recordText({ requestId: 'req-1', model: 'mock', usage: { prompt: 1000, output: 500 } });
  assert.equal(micros, 300);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].requestId, 'req-1');
  assert.equal(rows[0].usdMicros, 300);
});


test('held Live reservations count toward the budget', async () => {
  const db = {
    getCostSince: async () => 0,
    getCostTotal: async () => 0,
    recordCost: async () => {},
    listCostEvents: async () => [],
    sumHeldLiveTokens: async ({ since }) => since > 0 ? 600_000 : 600_000
  };
  const config = { caps: { dailyUsdMicros: 1_000_000, monthlyUsdMicros: 7_000_000 }, rates };
  const cost = createCostService({ db, config });
  const budget = await cost.budget(1000);
  assert.equal(budget.heldLiveReservationsUsdMicros, 600_000);
  assert.equal(budget.dailyUsdMicros, 600_000);
  assert.equal(budget.allowed, true);
});

test('expired Live reservations are charged as unreported usage and settled once', async () => {
  const events = [];
  const settled = new Set();
  const db = {
    getCostSince: async () => 0,
    getCostTotal: async () => 0,
    recordCost: async (row) => events.push(row),
    listCostEvents: async () => [],
    sumHeldLiveTokens: async () => 0,
    listExpiredLiveTokens: async () => [{ id: 'live-1', reserved_usd_micros: 80_000 }],
    markLiveTokenExpired: async ({ id }) => {
      if (settled.has(id)) return false;
      settled.add(id);
      return true;
    }
  };
  const config = {
    caps: { dailyUsdMicros: 1_000_000, monthlyUsdMicros: 7_000_000 },
    rates,
    liveModel: 'gemini-3.8-live'
  };
  const cost = createCostService({ db, config });
  const first = await cost.settleExpiredLiveTokens({ now: 5000 });
  assert.equal(first.settled, 1);
  assert.equal(first.usdMicros, 80_000);
  assert.equal(events[0].capability, 'live_unreported');
  assert.equal(events[0].usdMicros, 80_000);
  const second = await cost.settleExpiredLiveTokens({ now: 6000 });
  assert.equal(second.settled, 0);
});

test('Live settlement uses measured usage plus a time-based estimate for missing reports', () => {
  const estimate = estimateLiveSettlement({
    reservedUsdMicros: 300_000,
    reportedUsdMicros: 27_050,
    createdAt: 0,
    now: 90_000,
    sessionSeconds: 600,
    reason: 'user_end'
  });
  assert.equal(estimate.mode, 'measured_after_expiry');
  assert.equal(estimate.settledUsdMicros, 27_050);
  assert.equal(estimate.estimatedUsdMicros, 0);
  assert.equal(estimate.unreportedUsdMicros, 0);
});

test('A Live end while the provider token is still usable keeps the full reservation', () => {
  const estimate = estimateLiveSettlement({
    reservedUsdMicros: 300_000,
    reportedUsdMicros: 27_050,
    createdAt: 0,
    now: 90_000,
    sessionSeconds: 600,
    reason: 'user_end',
    tokenUsable: true
  });
  assert.equal(estimate.mode, 'conservative_early_end');
  assert.equal(estimate.settledUsdMicros, 300_000);
  assert.equal(estimate.unreportedUsdMicros, 272_950);
});

test('Live settlement remains conservative when no usage was reported', () => {
  const estimate = estimateLiveSettlement({
    reservedUsdMicros: 300_000,
    reportedUsdMicros: 0,
    createdAt: 0,
    now: 90_000,
    sessionSeconds: 600,
    reason: 'user_end'
  });
  assert.equal(estimate.mode, 'conservative_no_report');
  assert.equal(estimate.settledUsdMicros, 300_000);
  assert.equal(estimate.unreportedUsdMicros, 300_000);
});

test('Activity without a usage report settles at the server time estimate, not the full reservation', () => {
  const estimate = estimateLiveSettlement({
    reservedUsdMicros: 300_000,
    reportedUsdMicros: 0,
    createdAt: 0,
    now: 11_500,
    sessionSeconds: 600,
    reason: 'user_end',
    hasActivity: true
  });
  assert.equal(estimate.mode, 'conservative_no_report');
  assert.equal(estimate.settledUsdMicros, 300_000);
  assert.equal(estimate.unreportedUsdMicros, 300_000);
});

test('An aborted unused Live start settles without charging the reservation', () => {
  const estimate = estimateLiveSettlement({
    reservedUsdMicros: 300_000,
    reportedUsdMicros: 0,
    createdAt: 0,
    now: 4_000,
    sessionSeconds: 600,
    reason: 'start_aborted'
  });
  assert.equal(estimate.mode, 'aborted_unused');
  assert.equal(estimate.settledUsdMicros, 0);
  assert.equal(estimate.unreportedUsdMicros, 0);
});

test('endLive records measured and estimated settlement, not the full reservation', async () => {
  const events = [];
  const logs = [];
  const db = {
    getLiveTokenReservation: async () => ({
      id: 'live-1', owner_hash: 'owner', session_id: 'session', status: 'held',
      reserved_usd_micros: 300_000, reported_usd_micros: 27_050, created_at: 0
    }),
    releaseLiveToken: async () => true,
    recordCost: async (row) => events.push(row),
    logEvent: async (row) => logs.push(row)
  };
  const config = { rates, liveModel: 'gemini-3.8-live', limits: { liveSessionSeconds: 600 } };
  const cost = createCostService({ db, config });
  const result = await cost.endLive({
    reservationId: 'live-1', ownerHash: 'owner', sessionId: 'session', now: 600_001, reason: 'user_end'
  });
  assert.equal(result.ended, true);
  assert.equal(result.settledUsdMicros, 27_050);
  assert.equal(result.estimatedUsdMicros, 0);
  assert.equal(events.length, 0);
  assert.equal(logs[0].event, 'live.settlement');
});

test('endLive uses server-observed activity when usage metadata is absent', async () => {
  const events = [];
  const db = {
    getLiveTokenReservation: async () => ({
      id: 'live-3', owner_hash: 'owner', session_id: 'session', status: 'held',
      reserved_usd_micros: 300_000, reported_usd_micros: null, created_at: 0
    }),
    hasLiveActivityForReservation: async () => true,
    releaseLiveToken: async () => true,
    recordCost: async (row) => events.push(row),
    logEvent: async () => {}
  };
  const config = { rates, liveModel: 'gemini-3.8-live', limits: { liveSessionSeconds: 600 } };
  const cost = createCostService({ db, config });
  const result = await cost.endLive({
    reservationId: 'live-3', ownerHash: 'owner', sessionId: 'session', now: 600_001, reason: 'user_end'
  });
  assert.equal(result.mode, 'conservative_no_report');
  assert.equal(result.settledUsdMicros, 300_000);
  assert.equal(events[0].capability, 'live_unreported');
  assert.equal(events[0].usdMicros, 300_000);
});

test('endLive settles an aborted unused token without a charge', async () => {
  const events = [];
  const db = {
    getLiveTokenReservation: async () => ({
      id: 'live-2', owner_hash: 'owner', session_id: 'session', status: 'held',
      reserved_usd_micros: 300_000, reported_usd_micros: 0, created_at: 0
    }),
    releaseLiveToken: async () => true,
    recordCost: async (row) => events.push(row),
    logEvent: async () => {}
  };
  const config = { rates, liveModel: 'gemini-3.8-live', limits: { liveSessionSeconds: 600 } };
  const cost = createCostService({ db, config });
  const result = await cost.endLive({
    reservationId: 'live-2', ownerHash: 'owner', sessionId: 'session', now: 4_000, reason: 'start_aborted'
  });
  assert.equal(result.mode, 'conservative_early_end');
  assert.equal(result.settledUsdMicros, 300_000);
  assert.equal(events[0].capability, 'live_unreported');
});
