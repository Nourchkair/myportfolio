export const REPLY_WATCHDOG_DEFAULTS = Object.freeze({
  slowMs: 9000,
  missedMs: 32000
});

/**
 * Two-stage reply watchdog. The slow stage is informational: the upstream turn
 * may still be valid. Only the missed stage should invite a repeat, and the
 * caller is responsible for fencing or cancelling the stale turn first.
 */
export function createReplyWatchdog({
  slowMs = REPLY_WATCHDOG_DEFAULTS.slowMs,
  missedMs = REPLY_WATCHDOG_DEFAULTS.missedMs,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  onSlow = () => {},
  onMissed = () => {}
} = {}) {
  let slowTimer = null;
  let missedTimer = null;
  let running = false;

  function clear() {
    if (slowTimer) clearTimer(slowTimer);
    if (missedTimer) clearTimer(missedTimer);
    slowTimer = null;
    missedTimer = null;
  }

  function stop() {
    running = false;
    clear();
  }

  function start() {
    stop();
    running = true;
    slowTimer = setTimer(() => {
      slowTimer = null;
      if (!running) return;
      onSlow();
    }, slowMs);
    missedTimer = setTimer(() => {
      missedTimer = null;
      if (!running) return;
      running = false;
      onMissed();
    }, missedMs);
  }

  return {
    start,
    stop,
    get active() { return running; }
  };
}
