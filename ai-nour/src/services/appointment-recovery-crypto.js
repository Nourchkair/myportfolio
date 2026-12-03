const encoder = new TextEncoder();

async function keyBytes(secret) {
  return crypto.subtle.digest('SHA-256', encoder.encode(String(secret)));
}

export async function recoveryCodeHash(secret, challengeId, code) {
  const key = await crypto.subtle.importKey('raw', await keyBytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(`nupa-recovery-v1:${challengeId}:${code}`));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function encryptRecoveryCode(secret, challengeId, code) {
  const key = await crypto.subtle.importKey('raw', await keyBytes(secret), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(challengeId) }, key, encoder.encode(code));
  const packed = new Uint8Array(iv.length + data.byteLength);
  packed.set(iv);
  packed.set(new Uint8Array(data), iv.length);
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function decryptRecoveryCode(secret, challengeId, encrypted) {
  const packed = Uint8Array.from(atob(encrypted), (char) => char.charCodeAt(0));
  if (packed.length < 29) throw new Error('Invalid encrypted recovery code');
  const key = await crypto.subtle.importKey('raw', await keyBytes(secret), 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packed.subarray(0, 12), additionalData: encoder.encode(challengeId) }, key, packed.subarray(12));
  return new TextDecoder().decode(clear);
}

export function generateRecoveryCode() {
  const ceiling = 0x1_0000_0000;
  const range = 1_000_000;
  const limit = Math.floor(ceiling / range) * range;
  const sample = new Uint32Array(1);
  do { crypto.getRandomValues(sample); } while (sample[0] >= limit);
  return String(sample[0] % range).padStart(6, '0');
}
