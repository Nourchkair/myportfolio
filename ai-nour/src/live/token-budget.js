export function concurrentTokenBudget({
  tierTpm = 150_000,
  softLimit = 100_000,
  hardLimit = 125_000,
  activeSessions = 1,
  maxConcurrent = 1
} = {}) {
  const tier = Number(tierTpm) || 150_000;
  const concurrency = Math.max(1, Math.min(50, Math.floor(Number(maxConcurrent) || 1)));
  const sessions = Math.max(1, Math.min(concurrency, Math.floor(Number(activeSessions) || 1)));
  // Every session receives the same ceiling derived from the global cap. This
  // avoids an earlier session keeping a larger threshold when a later visitor
  // joins. 96% of the tier gives 144k at two sessions, leaving 6k headroom.
  const hardCeiling = Math.max(1, Math.min(
    Number(hardLimit) || 125_000,
    Math.floor((tier * 0.96) / concurrency)
  ));
  const softCeiling = Math.max(1, Math.min(
    Number(softLimit) || 100_000,
    Math.floor(hardCeiling * 0.9)
  ));
  return {
    tierTpm: tier,
    softLimit: softCeiling,
    hardLimit: hardCeiling,
    activeSessions: sessions,
    maxConcurrent: concurrency
  };
}
