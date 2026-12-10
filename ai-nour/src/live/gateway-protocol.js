import { liveCostMicros } from '../cost/service.js';

export const GATEWAY_PROTOCOL = 'nupa-live';
export const MAX_BROWSER_FRAME = 24_576;
export const GEMINI_LIVE_RPC = 'google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent';

export function pcm16ByteLength(data) {
  if (typeof data !== 'string' || !data.length || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return 0;
  const padding = data.endsWith('==') ? 2 : Number(data.endsWith('='));
  const bytes = data.length * 3 / 4 - padding;
  return bytes % 2 === 0 ? bytes : 0;
}

export function gatewaySetup(config, setup, handle) {
  return {
    setup: {
      model: `models/${config.liveModel.replace(/^models\//, '')}`,
      generationConfig: {
        responseModalities: ['AUDIO'],
        maxOutputTokens: 4096,
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: setup.voice } } }
      },
      systemInstruction: { role: 'user', parts: [{ text: setup.systemInstruction }] },
      tools: [{ functionDeclarations: setup.tools }],
      contextWindowCompression: setup.contextWindowCompression,
      sessionResumption: handle ? { handle } : {},
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      ...(config.voiceGateway?.automaticEndpointing ? {
        realtimeInputConfig: {
          automaticActivityDetection: {
            disabled: false,
            startOfSpeechSensitivity: 'START_SENSITIVITY_LOW',
            endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
            prefixPaddingMs: 120,
            silenceDurationMs: 550
          }
        }
      } : {})
    }
  };
}

function onlyKeys(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length > 0 && Object.keys(value).every((key) => keys.includes(key));
}

export function browserFrame(raw, tools, retiredTools) {
  if (typeof raw !== 'string' || raw.length > MAX_BROWSER_FRAME) return null;
  let frame;
  try { frame = JSON.parse(raw); } catch { return null; }
  if (!onlyKeys(frame, ['end', 'ping', 'clientContent', 'realtimeInput', 'toolResponse', 'delivery', 'typedCancel', 'speechEnded']) || Object.keys(frame).length !== 1) return null;
  if (typeof frame.typedCancel === 'string' && /^[a-f0-9]{24}$/.test(frame.typedCancel)) return frame;
  if (frame.delivery === true || (typeof frame.delivery === 'string' && /^[a-f0-9-]{36}$/.test(frame.delivery))) return frame;
  if (frame.end === true || frame.ping === true || frame.speechEnded === true) return frame;
  if (onlyKeys(frame.realtimeInput, ['audio', 'audioStreamEnd', 'activityStart', 'activityEnd'])) {
    const input = frame.realtimeInput;
    if (Object.keys(input).length !== 1) return null;
    if (input.audioStreamEnd === true) return frame;
    if (input.activityStart && JSON.stringify(input.activityStart) === '{}') return frame;
    if (input.activityEnd && JSON.stringify(input.activityEnd) === '{}') return frame;
    const audio = input.audio;
    if (onlyKeys(audio, ['data', 'mimeType']) && audio.mimeType === 'audio/pcm;rate=16000'
      && typeof audio.data === 'string' && audio.data.length <= 8_192 && pcm16ByteLength(audio.data)) return frame;
  }
  if (onlyKeys(frame.clientContent, ['turns', 'turnComplete', 'resumeId', 'typedId'])) {
    const { turns, turnComplete, resumeId, typedId } = frame.clientContent;
    if (typeof turnComplete === 'boolean' && Array.isArray(turns) && turns.length === 1
      && (resumeId === undefined || (turnComplete && typeof resumeId === 'string' && /^[a-f0-9]{24}$/.test(resumeId)))
      && (typedId === undefined || (turnComplete && resumeId === undefined && typeof typedId === 'string' && /^[a-f0-9]{24}$/.test(typedId)))
      && turns[0]?.role === 'user' && onlyKeys(turns[0], ['role', 'parts'])
      && Array.isArray(turns[0].parts) && turns[0].parts.length === 1
      && onlyKeys(turns[0].parts[0], ['text']) && typeof turns[0].parts[0].text === 'string'
      && turns[0].parts[0].text.length <= 8_000) return frame;
  }
  if (onlyKeys(frame.toolResponse, ['functionResponses'])) {
    const { functionResponses } = frame.toolResponse;
    if (Array.isArray(functionResponses) && functionResponses.length > 0 && functionResponses.length <= 8
      && new Set(functionResponses.map((item) => item?.id)).size === functionResponses.length
      && functionResponses.every((item) => onlyKeys(item, ['id', 'name', 'response'])
        && typeof item.id === 'string' && typeof item.name === 'string'
        && (tools.get(item.id) ?? retiredTools?.get(item.id)) === item.name
        && item.response && typeof item.response === 'object' && !Array.isArray(item.response))) return frame;
  }
  return null;
}

function count(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export function gatewayUsage(metadata, rates) {
  if (!metadata || (!Number.isSafeInteger(metadata.promptTokenCount) && !Number.isSafeInteger(metadata.responseTokenCount)
    && !Array.isArray(metadata.promptTokensDetails) && !Array.isArray(metadata.responseTokensDetails))) return null;
  const parts = (details) => (Array.isArray(details) ? details : []).reduce((sum, part) => ({
    audio: sum.audio + (part.modality === 'AUDIO' ? count(part.tokenCount) : 0),
    other: sum.other + (part.modality === 'AUDIO' ? 0 : count(part.tokenCount))
  }), { audio: 0, other: 0 });
  const input = parts(metadata.promptTokensDetails);
  const output = parts(metadata.responseTokensDetails);
  // Unclassified tokens are costed at the higher audio rate.
  const textInput = input.other;
  const audioInput = Math.max(input.audio, count(metadata.promptTokenCount) - textInput);
  const audioOutput = Math.max(output.audio, count(metadata.responseTokenCount) - output.other);
  const textOutput = output.other + count(metadata.thoughtsTokenCount);
  return {
    inputTokens: audioInput + textInput,
    outputTokens: audioOutput + textOutput,
    usdMicros: liveCostMicros({ textInput, audioInput, audioOutput, textOutput }, rates)
  };
}
