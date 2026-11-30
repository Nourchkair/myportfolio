// Browser-reported data is advisory. Accept only named numeric counters,
// relative times, and a server-issued correlation ID; never accept payloads.
const BROWSER_TRACE_FIELDS = [
  'socketOpenMs', 'setupMs', 'micGraphMs', 'micFirstFrameMs', 'audioSentMs', 'audioFrames', 'audioBytes',
  'streamEndMs', 'streamEnds', 'activityStarts', 'activityEnds', 'contextFrames', 'textTurns', 'toolReplies',
  'providerFrames', 'providerVadFrames', 'inputTranscriptFrames', 'outputTranscriptFrames',
  'firstOutputMs', 'outputFrames', 'turnCompletes', 'usageFrames', 'audioScheduledMs',
  'audioRunningMs', 'audioFailures', 'closeCode', 'closeMs'
];

export function cleanGatewayBrowserTrace(body) {
  if (typeof body.traceId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.traceId)) return null;
  const trace = { traceId: body.traceId };
  for (const key of BROWSER_TRACE_FIELDS) {
    const value = body[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      trace[key] = Math.min(100_000_000, Math.round(value));
    }
  }
  return trace;
}
