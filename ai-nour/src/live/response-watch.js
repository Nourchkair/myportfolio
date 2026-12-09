export const RESPONSE_TIMEOUTS = Object.freeze({ first: 30_000, progress: 25_000, hard: 120_000 });

// Input is evidence that a turn may be pending, not permission to finalize it.
export function observeResponseInput(active, now) {
  active.responseInputAt ??= now;
}

// Only generation signals can advance this clock. Repeated end markers,
// context deltas, usage metadata and transport traffic cannot extend it.
export function startResponse(active, now) {
  active.responseWatch ??= { started: now, progress: null };
}

export function progressResponse(active, now) {
  startResponse(active, now);
  active.responseWatch.progress = now;
}

export function responseTimeout(active, now, limits = RESPONSE_TIMEOUTS) {
  const watch = active.responseWatch;
  if (!watch) return active.responseInputAt != null && now - active.responseInputAt >= limits.hard
    ? 'endpoint_unresolved' : null;
  if (now - watch.started >= limits.hard) return 'turn_deadline';
  if (watch.progress === null) return now - watch.started >= limits.first ? 'first_output' : null;
  return now - watch.progress >= limits.progress ? 'no_progress' : null;
}

export function recoverableQuestion(active, content, now) {
  // Recover an explicitly finished question only after Gemini has closed it
  // without any output or tool. A timeout/disconnect alone is ambiguous.
  const question = active.user?.trim();
  if (content?.turnCompleteReason !== 'NEED_MORE_INPUT' || !active.transcriptionFinished ||
      content.modelTurn || content.outputTranscription?.text ||
      active.turnRequested || active.typedTurn || active.outputInterrupted || active.responseWatch?.progress != null ||
      active.recoveryAttempted || !active.localSpeechEndedAt || now - active.localSpeechEndedAt > 5000 ||
      !question || question.length < 12 || !/\?$/.test(question)) return null;
  return question;
}
