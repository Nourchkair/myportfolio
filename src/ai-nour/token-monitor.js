export const TOKEN_WINDOW_MS = 60_000;

export function pruneUsageSamples(samples = [], now = Date.now(), windowMs = TOKEN_WINDOW_MS) {
  const cutoff = now - windowMs;
  return samples.filter((sample) => Number(sample?.at) >= cutoff && Number(sample?.input) > 0);
}

export function rollingInputTokens(samples = [], now = Date.now(), windowMs = TOKEN_WINDOW_MS) {
  return pruneUsageSamples(samples, now, windowMs)
    .reduce((sum, sample) => sum + Number(sample.input || 0), 0);
}

/**
 * Convert consecutive cumulative prompt-token reports into a positive input
 * increment. A lower report means the provider compressed or reset the context;
 * in that case the new prompt is the work performed for that report.
 */
export function usageInputDelta(previous, current) {
  const before = Number(previous) || 0;
  const now = Number(current) || 0;
  if (now <= 0) return 0;
  if (before <= 0) return now;
  return now >= before ? now - before : now;
}

export function classifyTokenPressure(inputTpm, { softLimit = 100_000, hardLimit = 125_000 } = {}) {
  const value = Number(inputTpm) || 0;
  if (value >= Number(hardLimit)) return 'hard';
  if (value >= Number(softLimit)) return 'soft';
  return 'normal';
}

export function tokenLimitsFromResponse(response = {}) {
  const source = response.tokenBudget || response.tokenLimits || {};
  return {
    tierTpm: Number(source.tierTpm) > 0 ? Number(source.tierTpm) : 150_000,
    softLimit: Number(source.softLimit) > 0 ? Number(source.softLimit) : 100_000,
    hardLimit: Number(source.hardLimit) > 0 ? Number(source.hardLimit) : 125_000
  };
}
