import { ProviderError } from '../errors.js';

function usageSummary(metadata = {}) {
  const details = (items) => Object.fromEntries((items || []).map((item) => [String(item.modality || '').toLowerCase(), Number(item.tokenCount || 0)]));
  const promptDetails = details(metadata.promptTokensDetails);
  const responseDetails = details(metadata.responseTokensDetails);
  return {
    prompt: Number(metadata.promptTokenCount || 0),
    output: Number(metadata.candidatesTokenCount || 0),
    total: Number(metadata.totalTokenCount || 0),
    promptText: promptDetails.text || 0,
    promptAudio: promptDetails.audio || 0,
    outputAudio: responseDetails.audio || 0,
    promptDetails,
    responseDetails
  };
}

export function createGeminiTextProvider({
  apiKey,
  model,
  baseUrl = 'https://generativelanguage.googleapis.com',
  fetchImpl = fetch,
  timeoutMs = 30_000
}) {
  if (!apiKey) throw new Error('Gemini text provider requires an API key');

  async function callOnce(body, signal, onDelta) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const combined = signal ? AbortSignal.any([controller.signal, signal]) : controller.signal;
    try {
      const response = await fetchImpl(
        `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:${onDelta ? 'streamGenerateContent?alt=sse&' : 'generateContent?'}key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: combined
        }
      );
      if (onDelta && response.ok && response.headers.get('content-type')?.includes('text/event-stream')) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '', text = '', metadata, finishReason;
        try {
          const consume = (line) => {
            if (!line.startsWith('data:')) return;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') return;
            const item = JSON.parse(payload);
            const candidate = item.candidates?.[0];
            const delta = (candidate?.content?.parts || []).filter((part) => !part.thought && typeof part.text === 'string').map(({ text }) => text).join('');
            if (text.length + delta.length > 24_000) throw new ProviderError('TEXT_STREAM_TOO_LARGE', 'Text stream exceeded its limit', { status: 502 });
            if (delta) { text += delta; onDelta(delta); }
            metadata = item.usageMetadata || metadata;
            finishReason = candidate?.finishReason || finishReason;
          };
          for (;;) {
            const chunk = await reader.read();
            buffer += decoder.decode(chunk.value, { stream: !chunk.done });
            if (buffer.length > 128_000) throw new ProviderError('TEXT_STREAM_TOO_LARGE', 'Text stream exceeded its limit', { status: 502 });
            const lines = buffer.split('\n');
            buffer = lines.pop();
            lines.forEach(consume);
            if (chunk.done) { consume(buffer); break; }
          }
          if (!metadata || !finishReason) throw new ProviderError('TEXT_STREAM_INCOMPLETE', 'Text stream did not complete', { status: 502 });
          return { text, parts: [{ text }], toolCalls: [], usage: usageSummary(metadata), model, finishReason };
        } finally { await reader.cancel().catch(() => {}); }
      }
      const text = await response.text();
      let json = {};
      try { json = text ? JSON.parse(text) : {}; } catch {}
      if (!response.ok) {
        const status = response.status;
        throw new ProviderError(
          'GEMINI_TEXT_HTTP_ERROR',
          `Gemini text request failed with HTTP ${status}`,
          { status, retryable: status === 429 || status >= 500 }
        );
      }
      const candidate = json.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      const outputText = parts.filter((part) => typeof part.text === 'string').map((part) => part.text).join('');
      const toolCalls = parts
        .filter((part) => part.functionCall)
        .map((part) => ({
          id: part.functionCall.id || null,
          name: part.functionCall.name,
          args: part.functionCall.args || {}
        }));
      return {
        text: outputText,
        parts,
        toolCalls,
        usage: usageSummary(json.usageMetadata),
        finishReason: candidate?.finishReason || null,
        model
      };
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new ProviderError('GEMINI_TEXT_TIMEOUT', 'Gemini text request timed out', { status: 504, retryable: true });
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function generate({ systemInstruction, contents, tools, temperature = 0.4, maxOutputTokens = 500, signal, onDelta }) {
    const body = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature,
        topP: 0.95,
        maxOutputTokens
      },
      ...(tools?.length ? { tools: [{ functionDeclarations: tools }] } : {})
    };

    try {
      return await callOnce(body, signal, onDelta);
    } catch (error) {
      if (error instanceof ProviderError && error.retryable && !onDelta && !signal?.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        signal?.throwIfAborted();
        return await callOnce(body, signal);
      }
      throw error;
    }
  }

  return { name: 'gemini', model, generate };
}
