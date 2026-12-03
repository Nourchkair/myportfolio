export async function readChatStream(response, onDelta) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let accepted = false;
  try {
    for (;;) {
      const chunk = await reader.read();
      pending += decoder.decode(chunk.value, { stream: !chunk.done });
      if (pending.length > 192_000) break;
      const lines = pending.split('\n');
      pending = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const frame = JSON.parse(line);
        if (frame.type === 'accepted' && frame.version === 1 && !accepted) { accepted = true; continue; }
        if (!accepted) throw new Error('Unknown chat stream version');
        if (frame.type === 'text_delta' && typeof frame.text === 'string') onDelta?.(frame.text);
        if (frame.type === 'completed' && typeof frame.result?.reply === 'string') return frame.result;
        if (frame.type === 'failed') throw Object.assign(new Error('Chat failed'), frame.error);
      }
      if (chunk.done) break;
    }
    throw Object.assign(new Error('Chat stream ended before completion'), { code: 'NETWORK_ERROR' });
  } finally {
    await reader.cancel().catch(() => {});
  }
}
