import { createDb } from '../db/index.js';
import { createCostService } from '../cost/service.js';
import { AppError } from '../http/errors.js';

export const VOICE_ALLOWANCE_MS = 600_000;
export const VOICE_SLICE_MS = 15_000;
const DAY_MS = 86_400_000;
const changed = (result) => result.meta?.changes === 1;

export function voicePeriodEnd(now, resetMinuteUtc = 0) {
  const offset = resetMinuteUtc * 60_000;
  return (Math.floor((now - offset) / DAY_MS) + 1) * DAY_MS + offset;
}

// These are the same shared ledger tables used by the legacy transport and text.
const dailyBudgetCondition = `
  (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE created_at>=?1 AND created_at<?6)
  + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM live_tokens WHERE status='held')
  + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM spend_reservations WHERE status='held' AND id<>?2)
  + ?3 <= ?4
`;
const monthlyBudgetCondition = `
  (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE created_at>=?7 AND created_at<?8)
  + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM live_tokens WHERE status='held')
  + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM spend_reservations WHERE status='held' AND id<>?2)
  + ?3 <= ?5 AND ?9>=0
`;
const pilotBudgetCondition = `
  (SELECT COALESCE(SUM(usd_micros),0) FROM cost_events WHERE request_id LIKE 'gateway-pilot:%')
  + (SELECT COALESCE(SUM(reserved_usd_micros),0) FROM spend_reservations WHERE kind='live_gateway_pilot' AND status='held' AND id<>?2)
  + ?3 <= ?9
`;

export function createGatewayLedger(d1, config) {
  const cost = createCostService({ db: createDb(d1), config });
  const statement = (sql, ...args) => d1.prepare(sql).bind(...args);
  async function budgetArgs(now, id, amount, pilot) {
    const budget = await cost.budget(now);
    const dayStart = Math.floor(now / DAY_MS) * DAY_MS;
    const date = new Date(now);
    return [
      dayStart, id, amount, budget.dailyCapUsdMicros, budget.monthlyCapUsdMicros,
      dayStart + DAY_MS, Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1),
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1),
      config.voiceGateway.pilotBudgetMicros
    ];
  }
  const pilotAuthorized = (owner, now) => !config.voiceGateway.enabled && config.voiceGateway.pilotBudgetMicros > 0
    && config.voiceGateway.pilotOwnerHash === owner && config.voiceGateway.pilotUntil > now;

  async function remaining(owner, periodEnd, now = Date.now()) {
    if (config.voiceGateway.unlimitedLocalTesting) return Math.max(0, periodEnd - now);
    const row = await statement(`
      SELECT COALESCE(SUM(CASE WHEN stopped_at IS NOT NULL OR settled_at IS NOT NULL THEN used_ms
        ELSE MAX(0, COALESCE(covered_until-started_at,0)) END),0) AS used
      FROM voice_gateway_activations WHERE owner_hash=? AND period_end=?
    `, owner, periodEnd).first();
    return Math.max(0, VOICE_ALLOWANCE_MS - Number(row.used));
  }

  async function admit({ owner, sessionId, now, amount, periodEnd, comparison = false }) {
    const remainingMs = await remaining(owner, periodEnd, now);
    if (!remainingMs || periodEnd <= now) throw new AppError(409, 'VOICE_ALLOWANCE_EXHAUSTED', 'Voice allowance exhausted', { resetsAt: periodEnd });
    const id = crypto.randomUUID();
    const pilot = pilotAuthorized(owner, now);
    if (comparison && (!pilot || !config.voiceGateway.pilotComparison)) throw new AppError(403, 'FORBIDDEN', 'Comparison not authorized');
    // The direct comparator's credential cannot be revoked when its client
    // closes. Cover the mint timeout, token lifetime and close grace.
    const leaseUntil = now + (comparison ? 70_000 : 22_000);
    const budget = await budgetArgs(now, id, amount, pilot);
    const [activation] = await d1.batch([
      statement(`
        WITH direct AS (
          SELECT session_id,owner_hash FROM live_session_leases WHERE expires_at>?14
          UNION
          SELECT session_id,owner_hash FROM live_tokens
          WHERE created_at>?14-?17 AND status IN ('held','reconciled')
        )
        INSERT INTO voice_gateway_activations(id,owner_hash,session_id,model,period_end,admitted_at,lease_until)
        SELECT ?2,?10,?11,?12,?13,?14,?15
        WHERE (${dailyBudgetCondition}) AND (${monthlyBudgetCondition})
        ${pilot ? `AND (${pilotBudgetCondition})` : ''}
        AND (SELECT COUNT(*) FROM voice_gateway_activations WHERE settled_at IS NULL AND lease_until>?14)
          + (SELECT COUNT(*) FROM direct) < ?16
        AND NOT EXISTS (SELECT 1 FROM voice_gateway_activations WHERE owner_hash=?10 AND settled_at IS NULL AND lease_until>?14)
        AND NOT EXISTS (SELECT 1 FROM direct WHERE owner_hash=?10)
      `, ...budget, owner, sessionId, config.liveModel, periodEnd, now, leaseUntil,
        config.limits.maxConcurrentLiveSessions, config.limits.maxLiveSessionSeconds * 1000 + 20_000),
      statement(`
        INSERT INTO spend_reservations(id,kind,owner_hash,session_id,reserved_usd_micros,status,created_at,expires_at)
        SELECT id,?3,owner_hash,session_id,?2,'held',admitted_at,lease_until
        FROM voice_gateway_activations WHERE id=?1
      `, id, amount, pilot ? 'live_gateway_pilot' : 'live_gateway')
    ]);
    if (!changed(activation)) {
      await cost.assertBudget(now, amount);
      if (pilot) {
        const row = await statement(`
          SELECT (${pilotBudgetCondition}) AND ?1>=0 AND ?4>=0 AND ?5>=0 AND ?6>=0 AND ?7>=0 AND ?8>=0 AS allowed
        `, ...budget).first();
        if (!row?.allowed) throw new AppError(402, 'BUDGET_EXCEEDED', 'Private comparison allowance exhausted', { scope: 'pilot' });
      }
      throw new AppError(409, 'LIVE_SESSION_LIMIT', 'Voice capacity is temporarily full');
    }
    return { id, remainingMs, leaseUntil, periodEnd, pilot };
  }

  async function cover({ id, startedAt, coveredUntil, now, amount, pilot = false }) {
    const [hold, activation] = await d1.batch([
      statement(`
        UPDATE spend_reservations SET reserved_usd_micros=MAX(reserved_usd_micros,?3), expires_at=MAX(expires_at,?11)
        WHERE id=?2 AND kind=?12 AND status='held' AND expires_at>?10
        AND (${dailyBudgetCondition}) AND (${monthlyBudgetCondition})
        ${pilot ? `AND (${pilotBudgetCondition}) AND owner_hash=?13 AND ?10<?14` : ''}
      `, ...await budgetArgs(now, id, amount, pilot), now, coveredUntil + 10_000, pilot ? 'live_gateway_pilot' : 'live_gateway',
        ...(pilot ? [config.voiceGateway.pilotOwnerHash, config.voiceGateway.pilotUntil] : [])),
      statement(`
        UPDATE voice_gateway_activations SET started_at=COALESCE(started_at,?2), covered_until=?3, lease_until=MAX(lease_until,?3+10000)
        WHERE id=?1 AND settled_at IS NULL AND stopped_at IS NULL AND lease_until>?4 AND period_end>=?3
        AND changes()=1
      `, id, startedAt, coveredUntil, now)
    ]);
    return changed(hold) && changed(activation);
  }

  async function stop(id, now) {
    await statement(`
      UPDATE voice_gateway_activations
      SET stopped_at=?2, used_ms=MAX(0,COALESCE(MIN(?2,covered_until)-started_at,0))
      WHERE id=?1 AND stopped_at IS NULL AND settled_at IS NULL
    `, id, now).run();
  }

  async function settle(id, now, usage = null) {
    // One transaction transfers the hold to the historical ledger or records
    // a zero-cost, never-opened connection. Replays cannot bill twice.
    await d1.batch([
      statement(`
        INSERT INTO cost_events(request_id,provider,model,capability,input_tokens,output_tokens,usd_micros,created_at)
        SELECT (CASE r.kind WHEN 'live_gateway_pilot' THEN 'gateway-pilot:' ELSE 'gateway:' END)||a.id,'gemini',a.model,
          r.kind || CASE WHEN ?3 IS NULL OR ?6 THEN '_unreported' ELSE '' END,
          ?4,?5,COALESCE(?3,r.reserved_usd_micros),?2
        FROM voice_gateway_activations a JOIN spend_reservations r ON a.id=r.id
        WHERE a.id=?1 AND a.settled_at IS NULL AND r.status='held'
      `, id, now, usage?.usdMicros ?? null, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0, Number(Boolean(usage?.incomplete))),
      statement(`
        UPDATE spend_reservations SET status='reconciled', reconciled_at=?2,
          reported_usd_micros=(SELECT usd_micros FROM cost_events WHERE request_id=(CASE spend_reservations.kind
            WHEN 'live_gateway_pilot' THEN 'gateway-pilot:' ELSE 'gateway:' END)||?1)
        WHERE id=?1 AND kind IN ('live_gateway', 'live_gateway_pilot') AND status='held'
      `, id, now),
      statement(`
        UPDATE voice_gateway_activations SET settled_at=?2,
          used_ms=CASE WHEN stopped_at IS NULL THEN MAX(0,COALESCE(covered_until-started_at,0)) ELSE used_ms END
        WHERE id=?1 AND settled_at IS NULL
      `, id, now)
    ]);
  }

  async function cleanup(now) {
    const rows = await statement('SELECT id FROM voice_gateway_activations WHERE settled_at IS NULL AND lease_until<=? LIMIT 100', now).all();
    for (const { id } of rows.results) await settle(id, now);
    await statement('DELETE FROM voice_gateway_activations WHERE settled_at IS NOT NULL AND period_end<?', now - 7 * DAY_MS).run();
  }
  return { remaining, admit, cover, stop, settle, cleanup };
}
