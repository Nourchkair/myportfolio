export function concurrentTokenBudget({
  tierTpm = 150_000,
  softLimit = 100_000,
  hardLimit = 125_000,
  activeSessions = 1
} = {}) {
  const sessions = Math.max(1, Math.min(50, Math.floor(Number(activeSessions) || 1)));
  const share = (limit) => Math.max(1, Math.floor(Number(limit || 0) / sessions));
  return {
    tierTpm: Number(tierTpm) || 150_000,
    softLimit: share(softLimit),
    hardLimit: share(hardLimit),
    activeSessions: sessions
  };
}
