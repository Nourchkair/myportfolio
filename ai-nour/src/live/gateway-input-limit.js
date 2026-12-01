export const GATEWAY_INPUT_LIMITS = {
  framesPerSecond: 100,
  frameBurst: 200,
  audioBytesPerSecond: 55_000,
  audioBurstBytes: 110_000
};

export function createGatewayInputBudget(now) {
  return {
    frames: GATEWAY_INPUT_LIMITS.framesPerSecond,
    audioBytes: GATEWAY_INPUT_LIMITS.audioBytesPerSecond,
    updatedAt: now
  };
}

export function consumeGatewayInputBudget(budget, { now, audioBytes = 0 }) {
  const currentTime = Math.max(budget.updatedAt, Number(now) || 0);
  const elapsedSeconds = (currentTime - budget.updatedAt) / 1000;
  budget.frames = Math.min(
    GATEWAY_INPUT_LIMITS.frameBurst,
    budget.frames + elapsedSeconds * GATEWAY_INPUT_LIMITS.framesPerSecond
  );
  budget.audioBytes = Math.min(
    GATEWAY_INPUT_LIMITS.audioBurstBytes,
    budget.audioBytes + elapsedSeconds * GATEWAY_INPUT_LIMITS.audioBytesPerSecond
  );
  budget.updatedAt = currentTime;

  if (budget.frames < 1) return { allowed: false, scope: 'frames_per_second' };
  if (audioBytes > budget.audioBytes) return { allowed: false, scope: 'audio_bytes_per_second' };

  budget.frames -= 1;
  budget.audioBytes -= audioBytes;
  return { allowed: true };
}
