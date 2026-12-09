export const MIC_TARGET_RATE = 16000;

export function base64FromInt16(samples) {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((sample, index) => view.setInt16(index * 2, sample, true));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function resampleTo16k(float32, sourceRate) {
  const ratio = sourceRate / MIC_TARGET_RATE;
  const length = Math.floor(float32.length / ratio);
  const output = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const position = i * ratio;
    const lower = Math.floor(position);
    const upper = Math.min(float32.length - 1, lower + 1);
    const fraction = position - lower;
    const sample = (float32[lower] || 0) * (1 - fraction) + (float32[upper] || 0) * fraction;
    output[i] = Math.max(-1, Math.min(1, sample)) * 0x7fff;
  }
  return output;
}

export function base64ToInt16(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const usable = bytes.byteLength - (bytes.byteLength % 2);
  return new Int16Array(bytes.buffer, 0, usable / 2);
}

export function parseAudioFormat(mimeType) {
  const params = {};
  for (const part of String(mimeType || '').split(';').slice(1)) {
    const [key, value] = part.trim().split('=');
    if (key && value) params[key.toLowerCase()] = value;
  }
  return {
    sampleRate: Math.max(8000, Math.min(96000, Number(params.rate) || 24000)),
    channels: Math.max(1, Math.min(2, Number(params.channels) || 1))
  };
}
