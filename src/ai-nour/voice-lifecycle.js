export const VOICE_TIMEOUTS = Object.freeze({ setup: 25_000, microphone: 60_000, tool: 15_000, recovery: 1500, cooldown: 60_000 });

export function transientVoiceFailure(code) {
  return ['PROVIDER_CLOSE', 'PROVIDER_ERROR', 'TRANSPORT_ERROR', 'NETWORK_ERROR', 'DISCONNECTED',
    'SETUP_TIMEOUT', 'GATEWAY_TIMEOUT', 'VOICE_RESPONSE_TIMEOUT'].includes(code);
}

export function boundedVoiceOperation(signal, ms, code, operation, disposeLate = () => {}) {
  return new Promise((resolve, reject) => {
    let pending = true;
    let timer;
    const settle = (callback, value) => {
      if (!pending) return false;
      pending = false;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      callback(value);
      return true;
    };
    const fail = (code) => settle(reject, Object.assign(new Error(code), { code }));
    const abort = () => fail('ENDED');
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => fail(code), ms);
    Promise.resolve().then(() => pending ? operation() : undefined).then((value) => {
      if (!settle(resolve, value) && value !== undefined) disposeLate(value);
    }, (error) => settle(reject, error));
  });
}
