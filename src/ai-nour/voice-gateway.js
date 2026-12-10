export function openVoiceGateway(apiBase, ticket, callbacks) {
  const url = new URL('/api/live/gateway', apiBase);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(url, ['nupa-live', ticket.gatewayId, ticket.ticket]);
  let ready = false;
  let closing = false;
  let terminal;
  let resolveClosed;
  let heartbeat;
  let closeTimer;
  let relayTimer;
  let outputQueue = Promise.resolve();
  const watchRelay = () => {
    clearTimeout(relayTimer);
    if (!terminal && !closing) relayTimer = setTimeout(() => socket.close(4001, 'Voice relay stopped responding'), 40_000);
  };
  const startedAt = performance.now();
  const trace = {};
  let observedTurn = 0;
  const mark = (key) => { trace[key] ??= Math.round(performance.now() - startedAt); };
  const count = (key, amount = 1) => { trace[key] = (trace[key] ?? 0) + amount; };
  const noteStage = (stage, turn = observedTurn) => {
    const stages = trace.stages ??= [];
    if (stages.length === 32) stages.shift();
    stages.push({ stage, turn, ms: Math.round(performance.now() - startedAt) });
  };
  const closed = new Promise((resolve) => { resolveClosed = resolve; });
  const send = (message) => {
    if (socket.readyState !== WebSocket.OPEN || terminal || (closing && !message.end)) {
      throw new Error('Voice connection is closed');
    }
    if (socket.bufferedAmount > 262_144) {
      socket.close(4000, 'Voice transport overloaded');
      throw new Error('Voice transport overloaded');
    }
    socket.send(JSON.stringify(message));
    const input = message.realtimeInput;
    if (input?.audio) {
      const data = input.audio.data;
      mark('audioSentMs');
      count('audioFrames');
      count('audioBytes', data.length * 3 / 4 - (data.endsWith('==') ? 2 : Number(data.endsWith('='))));
    }
    if (input?.audioStreamEnd) { mark('streamEndMs'); count('streamEnds'); }
    if (message.speechEnded) { mark('speechEndedMs'); count('speechEnds'); noteStage('speechEnded'); }
    if (input?.activityStart) count('activityStarts');
    if (input?.activityEnd) count('activityEnds');
    if (message.clientContent) count(message.clientContent.turnComplete ? 'textTurns' : 'contextFrames');
    if (message.toolResponse) count('toolReplies');
  };
  const session = {
    isWritable: () => socket.readyState === WebSocket.OPEN && !closing && !terminal,
    noteMicGraph: () => mark('micGraphMs'),
    noteMicFrame: () => mark('micFirstFrameMs'),
    notePlaybackScheduled: () => {
      if (!trace.stages?.some(({ stage, turn }) => stage === 'audioScheduled' && turn === observedTurn)) noteStage('audioScheduled');
      mark('audioScheduledMs');
      // Relative time from the latest local speech-end boundary to the first
      // scheduled playback chunk. This is diagnostic evidence only; it does not
      // prove an audible onset without an acoustic measurement.
      const endpoint = trace.speechEndedMs ?? trace.streamEndMs;
      if (trace.firstAudibleMs == null && endpoint != null) {
        const now = Math.round(performance.now() - startedAt);
        if (now >= endpoint) trace.firstAudibleMs = now - endpoint;
      }
    },
    notePlaybackRunning: () => mark('audioRunningMs'),
    notePlaybackError: () => count('audioFailures'),
    noteStage: (stage) => { count(stage); noteStage(stage); },
    sendRealtimeInput: (realtimeInput) => send({ realtimeInput }),
    noteSpeechEnded: () => send({ speechEnded: true }),
    sendToolResponse: (toolResponse) => send({ toolResponse }),
    sendDelivery: (delivery) => send({ delivery }),
    cancelTypedTurn: (typedId) => send({ typedCancel: typedId }),
    sendClientContent({ turns, turnComplete, resumeId, typedId }) {
      const turn = typeof turns === 'string' ? { role: 'user', parts: [{ text: turns }] } : turns;
      send({ clientContent: { turns: [turn], turnComplete, resumeId, typedId } });
    },
    close() {
      if (closing || socket.readyState >= WebSocket.CLOSING) return closed;
      closing = true;
      clearTimeout(relayTimer);
      if (socket.readyState === WebSocket.OPEN) {
        try { send({ end: true }); } catch {}
        closeTimer = setTimeout(() => socket.close(), 3000);
      } else {
        socket.close();
      }
      return closed;
    }
  };
  session.ready = new Promise((resolve, reject) => {
    socket.onopen = () => {
      mark('socketOpenMs');
      heartbeat = setInterval(() => {
        if (!closing && socket.readyState === WebSocket.OPEN) {
          try { send({ ping: true }); } catch {}
        }
      }, 4000);
    };
    socket.onmessage = ({ data }) => {
      let message;
      try { message = JSON.parse(data); } catch { socket.close(4000, 'Invalid response'); return; }
      if (message.gateway) {
        if (message.gateway.traceId) trace.traceId = message.gateway.traceId;
        if (message.gateway.ended) {
          terminal = message.gateway;
          clearInterval(heartbeat);
        }
        if (ready) watchRelay();
        callbacks.onstatus(message.gateway);
        return;
      }
      count('providerFrames');
      const content = message.serverContent;
      const hasAudio = content?.modelTurn?.parts?.some((part) =>
        part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/'));
      if (message.voiceActivity || message.voiceActivityDetectionSignal) count('providerVadFrames');
      if (content?.inputTranscription?.text) count('inputTranscriptFrames');
      if (content?.outputTranscription?.text) count('outputTranscriptFrames');
      if (content?.turnComplete) count('turnCompletes');
      if (message.usageMetadata) count('usageFrames');
      if (hasAudio) {
        mark('firstOutputMs');
        count('outputFrames');
      }
      if (!ready && message.setupComplete && !closing) {
        mark('setupMs');
        ready = true;
        watchRelay();
        resolve(session);
        callbacks.onopen();
        return;
      }
      if (ready && !closing && !terminal) {
        watchRelay();
        callbacks.onpriority?.(message);
        const deliver = () => {
          if (closing || terminal) return;
          if (Number.isSafeInteger(message.nupaTurn)) {
            observedTurn = message.nupaTurn;
            if (hasAudio) noteStage('audioReceived');
            if (content?.generationComplete) noteStage('generationComplete');
            if (content?.turnComplete) noteStage('turnComplete');
          }
          return callbacks.onmessage(message);
        };
        outputQueue = outputQueue.then(deliver, deliver).catch(() => socket.close(4000, 'Could not process voice output'));
      }
    };
    socket.onclose = (event) => {
      clearInterval(heartbeat);
      clearTimeout(closeTimer);
      clearTimeout(relayTimer);
      mark('closeMs');
      trace.closeCode = event.code;
      if (trace.traceId) callbacks.ondiagnostic?.(trace);
      if (!ready) {
        const error = new Error('Voice gateway could not connect');
        error.code = terminal?.code || (closing ? 'ENDED' : 'TRANSPORT_ERROR');
        error.details = terminal;
        reject(error);
      } else if (!closing) {
        void callbacks.onclose({ code: event.code, reason: event.reason, wasClean: event.wasClean, gateway: terminal });
      }
      resolveClosed(terminal);
    };
  });
  return session;
}
