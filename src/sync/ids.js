// Row ids are created on the phone so records can be made offline.

// cyrb128: small, fast, well-distributed 128-bit (non-cryptographic) hash.
function cyrb128(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0, k; i < str.length; i++) {
    k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1, h2, h3, h4].map((h) => (h >>> 0).toString(16).padStart(8, '0')).join('');
}

// Formats 32 hex chars as a version-5-style UUID (valid for Postgres `uuid`).
function toUuid(hex) {
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// Same medicine + same planned time => same id on every device, so marking a
// dose taken on two phones updates one row instead of conflicting.
export function doseLogId(medicationId, scheduledFor) {
  return toUuid(cyrb128(`dose|${medicationId}|${new Date(scheduledFor).toISOString()}`));
}

// Random v4 UUID. Uses expo-crypto on the phone; falls back to the platform
// crypto (Node tests).
export function makeNewId(randomUUID) {
  return () => {
    if (randomUUID) return randomUUID();
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    throw new Error('No UUID generator available');
  };
}
