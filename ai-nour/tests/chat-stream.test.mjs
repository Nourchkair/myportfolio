import test from 'node:test';
import assert from 'node:assert/strict';
import { readChatStream } from '../../src/ai-nour/chat-stream.js';
import { createGeminiTextProvider } from '../src/providers/text/gemini.js';

test('Gemini SSE yields only display text and returns final usage', async () => {
  const data = (value) => `data: ${JSON.stringify(value)}\n\n`;
  const provider = createGeminiTextProvider({ apiKey: 'test', model: 'mock', fetchImpl: async (url) => {
    assert.match(url, /:streamGenerateContent\?alt=sse/);
    return new Response(data({ candidates: [{ content: { parts: [{ text: 'hidden', thought: true }, { text: 'Bon' }] } }] }) +
      data({ candidates: [{ content: { parts: [{ text: 'jour' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 2 } }),
    { headers: { 'content-type': 'text/event-stream' } });
  } });
  const deltas = [];
  const reply = await provider.generate({ contents: [], onDelta: (delta) => deltas.push(delta) });
  assert.deepEqual(deltas, ['Bon', 'jour']);
  assert.equal(reply.text, 'Bonjour');
  assert.equal(reply.usage.prompt, 7);
});

test('browser accepts a committed result, not a truncated stream preview', async () => {
  const prefix = '{"type":"accepted","version":1}\n{"type":"text_delta","text":"Hello"}\n';
  await assert.rejects(readChatStream(new Response(prefix)), { code: 'NETWORK_ERROR' });
  const deltas = [];
  const response = await readChatStream(new Response(prefix + '{"type":"completed","result":{"reply":"Hello!"}}\n'), (text) => deltas.push(text));
  assert.deepEqual(deltas, ['Hello']);
  assert.equal(response.reply, 'Hello!');
});
