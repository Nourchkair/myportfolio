export function estimatePresentationDuration(steps, { checkIns = 0 } = {}) {
  const count = Array.isArray(steps) ? steps.length : 0;
  if (!count) return { minSeconds: 0, maxSeconds: 0 };

  // Estimates allow for a brief 40-word opening, 24–40 spoken words per
  // segment, check-ins, and short navigation pauses. Generated speech varies.
  // Callers pass the actual section-boundary check-in count so the estimate
  // does not drift from presentationCheckInFor().
  const transitions = count - 1;
  const minWords = 40 + (count - 1) * 24;
  const maxWords = 40 + (count - 1) * 40;
  const minSeconds = Math.ceil(minWords * 60 / 155 + transitions * 3 + checkIns * 8);
  const maxSeconds = Math.ceil(maxWords * 60 / 130 + transitions * 5 + checkIns * 14);
  return { minSeconds, maxSeconds };
}
