// Browser-reported data is advisory. Accept only named numeric counters,
// relative times, and a server-issued correlation ID; never accept payloads.
const BROWSER_TRACE_FIELDS = [
  'socketOpenMs', 'setupMs', 'micGraphMs', 'micFirstFrameMs', 'audioSentMs', 'audioFrames', 'audioBytes',
  'streamEndMs', 'streamEnds', 'speechEndedMs', 'speechEnds', 'firstAudibleMs',
  'activityStarts', 'activityEnds', 'contextFrames', 'textTurns', 'toolReplies',
  'providerFrames', 'providerVadFrames', 'inputTranscriptFrames', 'outputTranscriptFrames',
  'firstOutputMs', 'outputFrames', 'turnCompletes', 'usageFrames', 'audioScheduledMs',
  'audioRunningMs', 'audioFailures', 'closeCode', 'closeMs',
  'speechStarts', 'speechEnds', 'failedSends', 'suppressedOutput', 'interruptions',
  'toolStarts', 'toolFinishes', 'verifiedActions', 'failedActions', 'playbackDrains'
];
const BROWSER_STAGES = new Set([
  'speechStarts', 'speechEnded', 'speechEnds', 'failedSends', 'suppressedOutput', 'interruptions',
  'toolStarts', 'toolFinishes', 'verifiedActions', 'failedActions', 'playbackDrains',
  'audioReceived', 'audioScheduled', 'generationComplete', 'turnComplete'
]);

// Callers supply fixed stage codes; never include provider or visitor payloads.
export function markVoiceStage(active, stage, now) {
  const stages = active.path.stages ??= [];
  if (stages.length === 32) stages.shift();
  stages.push({ stage, turn: active.turnSequence || 0, ms: Math.max(0, now - active.admittedAt) });
}

export function cleanGatewayBrowserTrace(body) {
  if (typeof body.traceId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.traceId)) return null;
  const trace = { traceId: body.traceId };
  for (const key of BROWSER_TRACE_FIELDS) {
    const value = body[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      trace[key] = Math.min(100_000_000, Math.round(value));
    }
  }
  if (Array.isArray(body.stages)) {
    trace.stages = body.stages.slice(-32).flatMap((entry) => {
      if (!BROWSER_STAGES.has(entry?.stage) || !Number.isSafeInteger(entry.turn) || entry.turn < 0 ||
          entry.turn > 10_000 || !Number.isSafeInteger(entry.ms) || entry.ms < 0 || entry.ms > 86_400_000) return [];
      return [{ stage: entry.stage, turn: entry.turn, ms: entry.ms }];
    });
  }
  return trace;
}
