// Run against an isolated Wrangler dev D1 with VOICE_GATEWAY_ENABLED=true
// and VOICE_GATEWAY_MOCK_ORIGIN=http://127.0.0.1:8794. Never point at production.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { WebSocket, WebSocketServer } from 'ws';

const origin = 'http://127.0.0.1:8768';
const base = 'http://127.0.0.1:8793';
const testIp = `192.0.2.${1 + Math.floor(Math.random() * 254)}`;
const mock = new WebSocketServer({ host: '127.0.0.1', port: 8794 });
await once(mock, 'listening');
const setups = [];
const comparisonPcm = process.env.LIVE_COMPARISON_PCM ? readFileSync(process.env.LIVE_COMPARISON_PCM) : null;
let replayedPcm;
let staleToolForwarded = false;
let resumeForwarded = 0;
let typedCancelToolReceived = false;
let recoveredQuestions = 0;
let failNextGatewaySetup = false;
const recoveryQuestion = 'What is the purpose of Safiy?';
const pcmOutput = Buffer.alloc(4800);
for (let sample = 0; sample < pcmOutput.length / 2; sample++) {
  pcmOutput.writeInt16LE(Math.round(4096 * Math.sin(sample * 2 * Math.PI * 440 / 24_000)), sample * 2);
}
const transcript = {
  usageMetadata: {
    promptTokenCount: 105, responseTokenCount: 25, thoughtsTokenCount: 5,
    promptTokensDetails: [{ modality: 'TEXT', tokenCount: 100 }, { modality: 'AUDIO', tokenCount: 5 }],
    responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 25 }]
  },
  serverContent: {
    inputTranscription: { text: 'Tell me about Safiy-Agent.' },
    outputTranscription: { text: 'Here is how Safiy-Agent works.' },
    turnComplete: true
  }
};
mock.on('connection', (socket) => {
  let heardAudio = false;
  let testQuestionRecovery = false;
  let delayedTurn;
  const receivedPcm = [];
  const reply = (message = transcript) => {
    socket.send(JSON.stringify(message));
    socket.send(JSON.stringify({ sessionResumptionUpdate: { resumable: true, newHandle: 'mock-provider-handle' } }));
  };
  socket.on('message', (data) => {
    const request = JSON.parse(data);
    if (request.setup) {
      setups.push(request.setup);
      if (failNextGatewaySetup && request.setup.model !== 'mock-direct-baseline') {
        failNextGatewaySetup = false;
        return socket.close(1011, 'Mock setup failure');
      }
      if (request.setup.sessionResumption?.handle && process.env.MOCK_REFUSE_RESUME === 'true') return socket.close(1008, 'Stale handle');
      socket.send(Buffer.from(JSON.stringify({ setupComplete: {} })));
    } else if (request.clientContent?.turnComplete === false &&
        request.clientContent.turns[0].parts[0].text === 'offline question recovery fixture') {
      testQuestionRecovery = true;
    } else if (request.realtimeInput?.audio) {
      const pcm = Buffer.from(request.realtimeInput.audio.data, 'base64');
      if (comparisonPcm) receivedPcm.push(pcm);
      if (!heardAudio && pcm.some(Boolean)) {
        heardAudio = true;
        socket.send(JSON.stringify({ voiceActivityDetectionSignal: { vadSignalType: 'VAD_SIGNAL_TYPE_SOS' } }));
        if (testQuestionRecovery) {
          testQuestionRecovery = false;
          socket.send(JSON.stringify({ serverContent: { inputTranscription: { text: recoveryQuestion, finished: true } } }));
          delayedTurn = setTimeout(() => reply({ usageMetadata: transcript.usageMetadata,
            serverContent: { turnComplete: true, turnCompleteReason: 'NEED_MORE_INPUT' } }), 150);
        }
      }
    } else if (request.realtimeInput?.audioStreamEnd && heardAudio) {
      heardAudio = false;
      if (comparisonPcm) replayedPcm = Buffer.concat(receivedPcm);
      socket.send(Buffer.from(JSON.stringify({ serverContent: { modelTurn: { parts: [{
        inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcmOutput.toString('base64') }
      }] } } })));
      reply();
    } else if (request.toolResponse) {
      staleToolForwarded ||= request.toolResponse.functionResponses.some(({ id }) => id.startsWith('stale-'));
      typedCancelToolReceived ||= request.toolResponse.functionResponses.some(({ id, response }) =>
        id === 'typed-cancel-tool' && response?.error === 'TURN_CANCELLED');
      if (typedCancelToolReceived) reply({ usageMetadata: transcript.usageMetadata,
        serverContent: { outputTranscription: { text: 'Cancelled tool answer must stay hidden.' }, turnComplete: true } });
    } else if (request.clientContent?.turnComplete) {
      const message = structuredClone(transcript);
      const text = request.clientContent.turns[0].parts[0].text;
      assert.equal(request.clientContent.resumeId, undefined, 'Gateway acknowledgement ID leaked upstream');
      assert.equal(request.clientContent.typedId, undefined, 'Typed ID leaked upstream');
      if (text === recoveryQuestion) {
        recoveredQuestions++;
        reply({ usageMetadata: transcript.usageMetadata,
          serverContent: { outputTranscription: { text: 'Recovered the original portfolio question.' }, turnComplete: true } });
        return;
      }
      if (text === 'Typed question on the live socket' || text.startsWith('cancel ')) delete message.serverContent.inputTranscription;
      if (text === 'resume test') resumeForwarded++;
      if (text === 'wait before turn completion') {
        delayedTurn = setTimeout(() => reply(message), 750);
        return;
      }
      if (text === 'cancel during provider output') {
        socket.send(JSON.stringify({ serverContent: { outputTranscription: { text: 'Partial answer before cancel.' } } }));
        delayedTurn = setTimeout(() => reply({ usageMetadata: transcript.usageMetadata, serverContent: {
          outputTranscription: { text: 'Stale answer after cancel.' },
          modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcmOutput.toString('base64') } }] },
          turnComplete: true
        } }), 300);
        return;
      }
      if (text === 'cancel during tool execution') {
        socket.send(JSON.stringify({ toolCall: { functionCalls: [{ id: 'typed-cancel-tool', name: 'getCurrentView', args: {} }] } }));
        return;
      }
      if (text === 'unfinished voice turn') {
        socket.send(JSON.stringify({ serverContent: {
          inputTranscription: { text: 'A partial question' },
          outputTranscription: { text: 'A partial answer' }
        } }));
        return;
      }
      if (text === 'missing metadata') delete message.usageMetadata;
      if (text === 'retire tools') {
        socket.send(JSON.stringify({ toolCall: { functionCalls: [
          { id: 'stale-cancelled', name: 'getCurrentView' },
          { id: 'stale-completed', name: 'getCurrentView' }
        ] } }));
        socket.send(JSON.stringify({ toolCallCancellation: { ids: ['stale-cancelled'] } }));
      }
      reply(message);
    }
  });
  socket.on('close', () => clearTimeout(delayedTurn));
});

async function call(path, owner, body, requestOrigin = origin, requestIp = testIp) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { origin: requestOrigin, 'x-prototype-key': 'local-gateway-test', 'x-owner-token': owner || '', 'content-type': 'application/json', 'cf-connecting-ip': requestIp },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, data: await response.json(), retryAfter: response.headers.get('retry-after') };
}

async function visitor(requestIp = testIp) {
  const { data } = await call('/api/owner', null, {}, origin, requestIp);
  const owner = data.ownerToken;
  assert.ok(owner, JSON.stringify(data));
  const { data: session } = await call('/api/session', owner, { locale: 'en', consent: {
    age18: true, termsAccepted: true, privacyAccepted: true, acceptedAction: 'lets_explore',
    termsVersion: '2026-12-08-v2.1', privacyVersion: '2026-12-08-v2.1', acceptedAt: new Date().toISOString()
  } }, origin, requestIp);
  assert.ok(session.session?.id, JSON.stringify(session));
  return { owner, sessionId: session.session.id, requestIp };
}

async function ticket(visitor, status = 200) {
  const response = await call('/api/live/gateway-ticket', visitor.owner, { sessionId: visitor.sessionId }, origin, visitor.requestIp);
  assert.equal(response.status, status, JSON.stringify(response.data));
  return response.data;
}

function connect(ticket, requestOrigin = origin) {
  const messages = [];
  const start = performance.now();
  const socket = new WebSocket(base.replace('http', 'ws') + '/api/live/gateway', ['nupa-live', ticket.gatewayId, ticket.ticket], {
    origin: requestOrigin, headers: { 'cf-connecting-ip': testIp }
  });
  socket.on('error', () => {});
  socket.on('message', (data) => messages.push(JSON.parse(data)));
  const closed = new Promise((resolve) => socket.once('close', resolve));
  return {
    socket, messages, closed, start,
    send: (value) => socket.send(JSON.stringify(value)),
    async until(predicate) {
      for (let elapsed = 0; elapsed < 5000; elapsed += 20) {
        const found = messages.find(predicate);
        if (found) return found;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error(`expected gateway frame; readyState=${socket.readyState}, received ${JSON.stringify(messages)}`);
    }
  };
}

const turn = (text, resumeId) => ({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true, resumeId } });
async function end(connection) {
  connection.send({ end: true });
  const { gateway } = await connection.until((message) => message.gateway?.ended);
  await connection.closed;
  return gateway;
}

async function check() {
  const directStarted = performance.now();
  const direct = new WebSocket('ws://127.0.0.1:8794/live');
  await once(direct, 'open');
  const directReply = once(direct, 'message');
  direct.send(JSON.stringify({ setup: { model: 'mock-direct-baseline' } }));
  await directReply;
  const directSetupMs = performance.now() - directStarted;
  const directClosed = once(direct, 'close');
  direct.close();
  await directClosed;
  const [first, second, third] = [await visitor(), await visitor(), await visitor()];
  assert.equal((await call('/api/live/token', first.owner, { sessionId: first.sessionId })).status, 503);
  assert.equal((await call('/api/live/gateway-ticket', second.owner, { sessionId: first.sessionId })).status, 404);

  const limitedVisitor = await visitor(`198.51.100.${1 + Math.floor(Math.random() * 254)}`);
  for (let attempt = 0; attempt < 12; attempt++) await ticket(limitedVisitor);
  const limitedStart = await call('/api/live/gateway-ticket', limitedVisitor.owner,
    { sessionId: limitedVisitor.sessionId }, origin, limitedVisitor.requestIp);
  assert.equal(limitedStart.status, 429);
  assert.equal(limitedStart.data.error.code, 'VOICE_START_RATE_LIMITED');
  assert.equal(limitedStart.data.error.details.scope, 'owner');
  assert.ok(limitedStart.data.error.details.retryAfterMs > 0
    && limitedStart.data.error.details.retryAfterMs <= 30_000);
  assert.ok(Number(limitedStart.retryAfter) > 0 && Number(limitedStart.retryAfter) <= 30);

  const initial = await ticket(first);
  assert.equal(initial.remainingMs, 600_000);
  await connect(initial, 'http://localhost:8768').closed;
  const a = connect(initial);
  await a.until((message) => message.setupComplete);
  const firstSetupMs = performance.now() - a.start;
  await ticket(first, 409);
  const b = connect(await ticket(second));
  await b.until((message) => message.setupComplete);
  assert.equal((await b.until((message) => message.gateway?.typedTurns)).gateway.typedTurns, 1);
  const typed = turn('Typed question on the live socket');
  typed.clientContent.typedId = 'b'.repeat(24);
  b.send(typed);
  await b.until((message) => message.gateway?.typedStatus === 'accepted');
  await b.until((message) => message.gateway?.typedStatus === 'completed');
  await b.until((message) => message.serverContent?.turnComplete);
  b.send(typed);
  await b.until(() => b.messages.filter((message) => message.gateway?.typedStatus === 'completed').length === 2);
  assert.equal(b.messages.filter((message) => message.gateway?.typedStatus === 'accepted').length, 1);
  const typedHistory = await call(`/api/session/${second.sessionId}`, second.owner);
  assert.equal(typedHistory.data.session.messages.filter(({ content }) => content === 'Typed question on the live socket').length, 1);
  assert.equal((await call('/api/chat', second.owner, { sessionId: second.sessionId, message: 'Concurrent tab question' })).data.error.code, 'CONVERSATION_BUSY');
  b.send({ delivery: true });
  const completedTypedId = 'e'.repeat(24);
  const completedTyped = turn('cancel after typed persistence');
  completedTyped.clientContent.typedId = completedTypedId;
  b.send(completedTyped);
  const completedTypedStatus = await b.until((message) => message.gateway?.typedId === completedTypedId && message.gateway?.typedStatus === 'completed');
  assert.ok(completedTypedStatus.gateway.playbackReceipt);
  b.send({ typedCancel: completedTypedId });
  await b.until((message) => message.gateway?.typedId === completedTypedId && message.gateway?.cancelled === true);
  let cancelledDelivery;
  for (let attempt = 0; attempt < 10 && cancelledDelivery !== 'cancelled'; attempt++) {
    const history = await call(`/api/session/${second.sessionId}`, second.owner);
    cancelledDelivery = history.data.session.messages.find(({ meta }) => meta?.deliveryId === completedTypedStatus.gateway.playbackReceipt)?.meta?.delivery;
    if (cancelledDelivery !== 'cancelled') await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(cancelledDelivery, 'cancelled');

  const streamingCancelId = 'c'.repeat(24);
  const streamingCancel = turn('cancel during provider output');
  streamingCancel.clientContent.typedId = streamingCancelId;
  const completionCountBeforeStreamingCancel = b.messages.filter((message) => message.serverContent?.turnComplete).length;
  b.send(streamingCancel);
  await b.until((message) => message.gateway?.typedId === streamingCancelId && message.gateway?.typedStatus === 'accepted');
  await b.until((message) => message.serverContent?.outputTranscription?.text === 'Partial answer before cancel.');
  b.send({ typedCancel: streamingCancelId });
  await b.until((message) => message.gateway?.typedId === streamingCancelId && message.gateway?.cancelled === true);
  await b.until(() => b.messages.filter((message) => message.serverContent?.turnComplete).length > completionCountBeforeStreamingCancel);
  assert.equal(b.messages.some((message) => message.serverContent?.outputTranscription?.text === 'Stale answer after cancel.'), false);
  assert.equal(b.messages.some((message) => message.serverContent?.modelTurn?.parts?.some((part) => part.inlineData?.data === pcmOutput.toString('base64'))), false);

  const toolCancelId = 'd'.repeat(24);
  const toolCancel = turn('cancel during tool execution');
  toolCancel.clientContent.typedId = toolCancelId;
  const completionCountBeforeToolCancel = b.messages.filter((message) => message.serverContent?.turnComplete).length;
  b.send(toolCancel);
  await b.until((message) => message.gateway?.typedId === toolCancelId && message.gateway?.typedStatus === 'accepted');
  await b.until((message) => message.toolCall?.functionCalls?.some(({ id }) => id === 'typed-cancel-tool'));
  b.send({ typedCancel: toolCancelId });
  await b.until((message) => message.gateway?.typedId === toolCancelId && message.gateway?.cancelled === true);
  await b.until(() => b.messages.filter((message) => message.serverContent?.turnComplete).length > completionCountBeforeToolCancel);
  assert.equal(typedCancelToolReceived, true, 'Gateway should retire in-flight tools when typed output is cancelled');
  assert.equal(b.messages.some((message) => message.serverContent?.outputTranscription?.text === 'Cancelled tool answer must stay hidden.'), false);

  b.send(turn('Logical delivery test'));
  const delivered = await b.until((message) => message.playbackReceipt);
  const historyBeforePlayback = await call(`/api/session/${second.sessionId}`, second.owner);
  assert.equal(historyBeforePlayback.data.session.messages.find(({ id }) => id === delivered.playbackReceipt).meta.delivery, 'unconfirmed');
  b.send({ delivery: delivered.playbackReceipt });
  let deliveryState;
  for (let attempt = 0; attempt < 10 && deliveryState !== 'estimated_played'; attempt++) {
    const history = await call(`/api/session/${second.sessionId}`, second.owner);
    deliveryState = history.data.session.messages.find(({ id }) => id === delivered.playbackReceipt)?.meta.delivery;
    if (deliveryState !== 'estimated_played') await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(deliveryState, 'estimated_played');
  b.send({ clientContent: { turns: [{ role: 'user', parts: [{ text: 'offline question recovery fixture' }] }], turnComplete: false } });
  b.send({ realtimeInput: { audio: { data: 'AQD//wAA', mimeType: 'audio/pcm;rate=16000' } } });
  await b.until((message) => message.serverContent?.inputTranscription?.text === recoveryQuestion);
  b.send({ speechEnded: true });
  await b.until((message) => message.serverContent?.outputTranscription?.text === 'Recovered the original portfolio question.');
  assert.equal(recoveredQuestions, 1);
  const recoveredHistory = await call(`/api/session/${second.sessionId}`, second.owner);
  assert.equal(recoveredHistory.data.session.messages.filter(({ content }) => content === recoveryQuestion).length, 1);
  const blocked = connect(await ticket(third));
  await blocked.closed;
  assert.equal(blocked.messages[0]?.gateway?.code, 'LIVE_SESSION_LIMIT');
  a.send({ clientContent: { turns: [{ role: 'user', parts: [{ text: 'offline context' }] }], turnComplete: false } });
  if (comparisonPcm) {
    for (let offset = 0; offset < comparisonPcm.length; offset += 640) {
      a.send({ realtimeInput: { audio: { data: comparisonPcm.subarray(offset, offset + 640).toString('base64'), mimeType: 'audio/pcm;rate=16000' } } });
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  } else {
    a.send({ realtimeInput: { audio: { data: 'AQD//wAA', mimeType: 'audio/pcm;rate=16000' } } });
  }
  await a.until((message) => message.voiceActivityDetectionSignal);
  assert.ok(!a.messages.some((message) => message.serverContent?.modelTurn));
  a.send({ realtimeInput: { audioStreamEnd: true } });
  const audio = await a.until((message) => message.serverContent?.modelTurn);
  if (comparisonPcm) assert.deepEqual(replayedPcm, comparisonPcm);
  assert.equal(audio.serverContent.modelTurn.parts[0].inlineData.mimeType, 'audio/pcm;rate=24000');
  await a.until((message) => message.serverContent?.turnComplete);
  assert.ok(a.messages.some((message) => message.usageMetadata?.promptTokenCount === 105));
  assert.ok(!a.messages.some((message) => message.sessionResumptionUpdate));
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const bufferedAudioFrame = Buffer.alloc(640).toString('base64');
  for (let frame = 0; frame < 150; frame++) {
    a.send({ realtimeInput: { audio: { data: bufferedAudioFrame, mimeType: 'audio/pcm;rate=16000' } } });
  }
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(!a.messages.some((message) => message.gateway?.ended), 'a short buffered microphone burst should not close voice');
  const firstEnd = await end(a);
  assert.equal(firstEnd.code, 'ENDED');
  const { traceId } = a.messages.find((message) => message.gateway?.traceId).gateway;
  const trace = { event: 'gateway_path', traceId, sessionId: first.sessionId, audioFrames: 1, streamEnds: 1, outputFrames: 1 };
  assert.equal((await call('/api/live/diagnostic', first.owner, trace)).status, 200);
  assert.equal((await call('/api/live/diagnostic', second.owner, { ...trace, sessionId: second.sessionId })).status, 403);
  assert.ok(firstEnd.remainingMs < initial.remainingMs && firstEnd.remainingMs > initial.remainingMs - (comparisonPcm ? 8000 : 5000));
  assert.equal((await call('/api/meta', first.owner)).data.voiceAllowance.remainingMs, firstEnd.remainingMs);
  const history = await call(`/api/session/${first.sessionId}`, first.owner);
  assert.ok(history.data.session.messages.some((message) => message.content === 'Tell me about Safiy-Agent.'));
  await connect(initial).closed;
  const repeat = connect(await ticket(first));
  await repeat.until((message) => message.setupComplete);
  const resumedSetupMs = performance.now() - repeat.start;
  assert.ok(setups.some((setup) => setup.sessionResumption?.handle === 'mock-provider-handle'));
  repeat.send(turn('retire tools'));
  await repeat.until((message) => message.toolCallCancellation);
  await repeat.until((message) => message.serverContent?.turnComplete);
  repeat.send({ toolResponse: { functionResponses: ['stale-cancelled', 'stale-completed'].map(
    (id) => ({ id, name: 'getCurrentView', response: { ok: true } })
  ) } });
  repeat.send(turn('follow-up after late tool replies'));
  await repeat.until(() => repeat.messages.filter((message) => message.serverContent?.turnComplete).length === 2);
  assert.equal(staleToolForwarded, false);
  const resumeId = 'a'.repeat(24);
  repeat.send(turn('wait before turn completion'));
  repeat.send(turn('resume test', resumeId));
  await repeat.until((message) => message.gateway?.resumeId === resumeId && message.gateway.resumeStatus === 'busy');
  assert.equal(resumeForwarded, 0);
  await repeat.until(() => repeat.messages.filter((message) => message.serverContent?.turnComplete).length === 3);
  repeat.send(turn('resume test', resumeId));
  await repeat.until((message) => message.gateway?.resumeId === resumeId && message.gateway.resumeStatus === 'accepted');
  await repeat.until(() => repeat.messages.filter((message) => message.serverContent?.turnComplete).length === 4);
  assert.equal(resumeForwarded, 1);
  repeat.send({ setup: { model: 'forged' }, elapsedMs: 0, usageMetadata: { promptTokenCount: 0 } });
  assert.equal((await repeat.until((message) => message.gateway?.ended)).gateway.code, 'INVALID_FRAME');
  await repeat.closed;
  b.socket.terminate();
  await b.closed;
  let nextTicket;
  for (let attempts = 0; attempts < 8; attempts++) {
    const result = await call('/api/live/gateway-ticket', second.owner, { sessionId: second.sessionId });
    if (result.status === 200) { nextTicket = result.data; break; }
    assert.equal(result.status, 409);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(nextTicket, 'Disconnected connection did not release its slot');
  const repeatSecond = connect(nextTicket);
  await repeatSecond.until((message) => message.setupComplete);
  repeatSecond.send(turn('missing metadata'));
  await repeatSecond.until((message) => message.serverContent?.turnComplete);
  repeatSecond.send(turn('unfinished voice turn'));
  await repeatSecond.until((message) => message.serverContent?.outputTranscription?.text === 'A partial answer');
  repeatSecond.socket.terminate();
  await repeatSecond.closed;
  let reopenedHistory;
  for (let attempts = 0; attempts < 20; attempts++) {
    const reopened = await call(`/api/session/${second.sessionId}`, second.owner);
    reopenedHistory = reopened.data.session.messages;
    if (reopenedHistory.some((message) => message.content === 'A partial answer')) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  for (const [role, content] of [['user', 'A partial question'], ['assistant', 'A partial answer']]) {
    assert.equal(reopenedHistory.filter((message) => message.role === role && message.content === content).length, 1);
  }
  const chat = await call('/api/chat', first.owner, { sessionId: first.sessionId, message: 'What is Safiy-Agent?', locale: 'en' });
  assert.equal(chat.status, 200, JSON.stringify(chat.data));

  const recoveryVisitor = await visitor(`203.0.113.${1 + Math.floor(Math.random() * 254)}`);
  failNextGatewaySetup = true;
  const failedStart = connect(await ticket(recoveryVisitor));
  const failedResult = await failedStart.until((message) => message.gateway?.ended);
  assert.equal(failedResult.gateway.code, 'PROVIDER_CLOSE');
  await failedStart.closed;
  assert.equal((await call('/api/meta', recoveryVisitor.owner)).data.voiceAllowance.remainingMs, 600_000);
  const recovered = connect(await ticket(recoveryVisitor));
  await recovered.until((message) => message.setupComplete);
  assert.equal((await end(recovered)).code, 'ENDED');

  const persistTo = process.env.VOICE_GATEWAY_TEST_DB;
  if (persistTo) {
    const query = (sql) => JSON.parse(execFileSync('wrangler', [
      'd1', 'execute', 'ai-nour-phase1-dev', '--local', '--persist-to', persistTo, '--json', '--command', sql
    ], { encoding: 'utf8' }))[0].results;
    const cutoff = await visitor();
    const now = Date.now();
    const periodEnd = (await ticket(cutoff)).resetsAt;
    const ownerHash = createHash('sha256').update(cutoff.owner).digest('hex');
    query(`INSERT INTO voice_gateway_activations(id,owner_hash,session_id,model,period_end,admitted_at,lease_until,used_ms,settled_at)
      VALUES('${randomUUID()}','${ownerHash}','${cutoff.sessionId}','mock',${periodEnd},${now},${now},599400,${now})`);
    const finalSlice = connect(await ticket(cutoff));
    await finalSlice.until((message) => message.setupComplete);
    const result = await finalSlice.until((message) => message.gateway?.ended);
    assert.equal(result.gateway.code, 'VOICE_ALLOWANCE_EXHAUSTED');
    assert.equal(result.gateway.remainingMs, 0);
    await finalSlice.closed;
    await ticket(cutoff, 409);
  assert.equal((await call('/api/chat', cutoff.owner, { sessionId: cutoff.sessionId, message: 'What is Safiy-Agent?', locale: 'en' })).status, 200);
    const measured = query(`SELECT usd_micros,input_tokens,output_tokens FROM cost_events
      WHERE capability='live_gateway' AND request_id='gateway:${traceId}'`);
    assert.deepEqual(measured[0], { usd_micros: 773, input_tokens: 225, output_tokens: 30 });
    const gatewayTrace = query(`SELECT detail FROM ops_events WHERE event='live.gateway.closed' AND json_extract(detail,'$.traceId')='${traceId}'`);
    const { path, providerCloseCode } = JSON.parse(gatewayTrace[0].detail);
    assert.equal(providerCloseCode, 1000);
    assert.equal(path.forwardedPcmBytes, (comparisonPcm?.length ?? 6) + 96_000);
    assert.equal(path.forwardedStreamEnds, 1);
    assert.equal(path.providerVadFrames, 1);
    assert.equal(path.relayedAudioFrames, 1);
    assert.equal(path.usageFrames, 1);
  }
  console.log(JSON.stringify({
    directMockSetupMs: directSetupMs, gatewayMockSetupMs: firstSetupMs, resumedMockSetupMs: resumedSetupMs,
    firstActiveMs: 600_000 - firstEnd.remainingMs, gatewayProviderConnections: setups.length - 1,
    resumeFallback: process.env.MOCK_REFUSE_RESUME === 'true'
  }));
}

try {
  if (process.env.VOICE_GATEWAY_BROWSER_FIXTURE === 'true') {
    console.log('Mock provider ready at ws://127.0.0.1:8794/live');
    await once(process, 'SIGTERM');
  } else {
    await check();
  }
} finally {
  for (const socket of mock.clients) socket.terminate();
  await new Promise((resolve) => mock.close(resolve));
}
