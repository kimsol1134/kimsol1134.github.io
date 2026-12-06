// The day's results carried in a shared link, no server. The app reads and writes the same bytes, so any
// change here must keep tools/chain-vectors.json passing on both sides.
//
// payload = base64url (no padding) of:
//   u8 version = 1 | u16 BE day | u8 count (0..8)
//   per entry, oldest first: u8 nameLen + UTF-8 name | u16 BE seconds | u8 flags (bit0 flawless, bit1 hint)
//                            | u8 rhythmLen (0..64) + ceil(rhythmLen/2) bytes of 4-bit values, high nibble first

export const VERSION = 1, MAX_ENTRIES = 8, MAX_RHYTHM = 64, MAX_NAME_POINTS = 4, MAX_NAME_BYTES = 12;

const utf8 = new TextEncoder();
const text = new TextDecoder('utf-8');

// Trim, then drop code points from the end until there are at most 4 and they fit in 12 UTF-8 bytes.
export function normalizeName(name) {
  const points = Array.from(String(name ?? '').trim());
  while (points.length > MAX_NAME_POINTS || utf8.encode(points.join('')).length > MAX_NAME_BYTES) points.pop();
  return points.join('');
}

const clampInt = (v, lo, hi) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
};
const nibble = v => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(15, Math.max(0, n)) : 0;
};

function entryOf(e) {
  return {
    name: normalizeName(e?.name),
    seconds: clampInt(e?.seconds, 0, 65535),
    flawless: !!e?.flawless,
    hint: !!e?.hint,
    rhythm: Array.from(e?.rhythm ?? []).slice(0, MAX_RHYTHM).map(nibble)
  };
}

export function encode(chain) {
  const day = clampInt(chain?.day, 0, 65535);
  const entries = Array.from(chain?.entries ?? []).slice(-MAX_ENTRIES).map(entryOf);
  const bytes = [VERSION, day >> 8, day & 255, entries.length];
  for (const e of entries) {
    const name = utf8.encode(e.name);
    bytes.push(name.length, ...name, e.seconds >> 8, e.seconds & 255, (e.flawless ? 1 : 0) | (e.hint ? 2 : 0), e.rhythm.length);
    for (let i = 0; i < e.rhythm.length; i += 2) bytes.push((e.rhythm[i] << 4) | (e.rhythm[i + 1] ?? 0));
  }
  return toBase64Url(bytes);
}

// null for a wrong version, more than 8 entries, a rhythm over 64 or a short payload (as Chain.Decode in the
// app); bytes after the last entry are ignored.
export function decode(payload) {
  const bytes = fromBase64Url(payload);
  if (!bytes) return null;
  let at = 0;
  const need = n => at + n <= bytes.length;
  if (!need(4) || bytes[0] !== VERSION) return null;
  const day = (bytes[1] << 8) | bytes[2], count = bytes[3];
  at = 4;
  if (count > MAX_ENTRIES) return null;
  const entries = [];
  for (let k = 0; k < count; k++) {
    if (!need(1)) return null;
    const nameLen = bytes[at++];
    if (!need(nameLen + 4)) return null;
    const name = normalizeName(text.decode(bytes.subarray(at, at + nameLen)));
    at += nameLen;
    const seconds = (bytes[at] << 8) | bytes[at + 1], flags = bytes[at + 2], rhythmLen = bytes[at + 3];
    at += 4;
    const packed = Math.ceil(rhythmLen / 2);
    if (rhythmLen > MAX_RHYTHM || !need(packed)) return null;
    const rhythm = [];
    for (let i = 0; i < rhythmLen; i++) {
      const b = bytes[at + (i >> 1)];
      rhythm.push(i % 2 === 0 ? b >> 4 : b & 15);
    }
    at += packed;
    entries.push({ name, seconds, flawless: (flags & 1) !== 0, hint: (flags & 2) !== 0, rhythm });
  }
  return { day, entries };
}

// Add my result: replace an older entry with the same non-empty name, keep only the newest entry's rhythm,
// and drop the oldest entries beyond 8.
export function withEntry(chain, entry) {
  const mine = entryOf(entry);
  const entries = Array.from(chain?.entries ?? [])
    .map(entryOf)
    .filter(e => !mine.name || e.name !== mine.name)
    .map(e => ({ ...e, rhythm: [] }));
  entries.push(mine);
  while (entries.length > MAX_ENTRIES) entries.shift();
  return { day: clampInt(chain?.day, 0, 65535), entries };
}

// The stroke in eight bars for the shared text: heavy (slow) cells tall, light (quick) cells short. It shows how
// someone drew, never where. Integer arithmetic, so the app (Chain.Strip) writes the same bars.
const BARS = '▁▂▃▄▅▆▇█';
export function strip(rhythm, count = 8) {
  const r = Array.isArray(rhythm) ? rhythm.map(v => clampInt(v, 0, 15)) : [];
  if (r.length < 2) return '';
  const k = Math.min(count, r.length);
  let out = '';
  for (let b = 0; b < k; b++) {
    const from = Math.floor(b * r.length / k), to = Math.floor((b + 1) * r.length / k);
    let sum = 0;
    for (let i = from; i < to; i++) sum += r[i];
    const n = to - from;
    out += BARS[Math.floor((14 * sum + 15 * n) / (30 * n))];
  }
  return out;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += ALPHABET[a >> 2] + ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)];
    if (b !== undefined) out += ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)];
    if (c !== undefined) out += ALPHABET[c & 63];
  }
  return out;
}

// Lenient about padding and the standard alphabet, since messengers and people retype links.
export function fromBase64Url(s) {
  if (typeof s !== 'string') return null;
  s = s.trim().replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  if (s.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor(s.length * 3 / 4));
  let bits = 0, value = 0, at = 0;
  for (const ch of s) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return null;
    value = ((value << 6) | v) & 0xffff;
    bits += 6;
    if (bits >= 8) { bits -= 8; out[at++] = (value >> bits) & 255; }
  }
  return out;
}
