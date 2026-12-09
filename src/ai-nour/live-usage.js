export function usageTotals(metadata) {
  const details = (items) => Object.fromEntries((items || []).map((item) => [
    String(item.modality || '').toLowerCase(),
    Number(item.tokenCount || 0)
  ]));
  const prompt = details(metadata?.promptTokensDetails);
  const response = details(metadata?.responseTokensDetails);
  return {
    text: prompt.text || 0,
    audioIn: prompt.audio || 0,
    audioOut: response.audio || 0,
    thoughts: Number(metadata?.thoughtsTokenCount || 0)
  };
}

export function usageDelta(current, previous = {}) {
  return {
    textInput: Math.max(0, current.text - (previous.text || 0)),
    audioInput: Math.max(0, current.audioIn - (previous.audioIn || 0)),
    audioOutput: Math.max(0, current.audioOut - (previous.audioOut || 0)),
    thoughtsTokenCount: Math.max(0, current.thoughts - (previous.thoughts || 0))
  };
}
