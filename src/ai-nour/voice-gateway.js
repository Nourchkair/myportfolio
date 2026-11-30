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
  const closed = new Promise((resolve) => { resolveClosed = resolve; });
  const send = (message) => {
    if (socket.bufferedAmount > 262_144) {
      socket.close(4000, 'Voice transport overloaded');
      throw new Error('Voice transport overloaded');
    }
    socket.send(JSON.stringify(message));
  };
  const session = {
    sendRealtimeInput: (realtimeInput) => send({ realtimeInput }),
    sendToolResponse: (toolResponse) => send({ toolResponse }),
    sendClientContent({ turns, turnComplete }) {
      const turn = typeof turns === 'string' ? { role: 'user', parts: [{ text: turns }] } : turns;
      send({ clientContent: { turns: [turn], turnComplete } });
    },
    close() {
      if (closing || socket.readyState >= WebSocket.CLOSING) return closed;
      closing = true;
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
        if (message.gateway.ended) terminal = message.gateway;
        callbacks.onstatus(message.gateway);
        return;
      }
      if (!ready && message.setupComplete && !closing) {
        ready = true;
        callbacks.onopen();
        resolve(session);
        return;
      }
      if (ready && !closing) void callbacks.onmessage(message);
    };
    socket.onclose = (event) => {
      clearInterval(heartbeat);
      clearTimeout(closeTimer);
      if (!ready) {
        const error = new Error('Voice gateway could not connect');
        error.code = terminal?.code || (closing ? 'ENDED' : 'PROVIDER_ERROR');
        error.details = terminal;
        reject(error);
      } else if (!closing) {
        void callbacks.onclose({ code: event.code, reason: event.reason, wasClean: event.wasClean, gateway: terminal });
      }
      resolveClosed();
    };
  });
  return session;
}
