// A Saturn CD: one data track (ISO 9660, everything in the root folder, the program first) in sectors of 2352.
// The same as platform/saturn/tools/disc.py of the port.
import { join } from './media.js';
const SECTOR = 2048, RAW = 2352, LOAD = 0x06004000, BOOT = 16 * SECTOR;
const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0));
const text = (s, n) => bytes(s.padEnd(n).slice(0, n));
const ascii = b => String.fromCharCode(...b);
const le = (v, n) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * i)) & 255);
const be = (v, n) => le(v, n).reverse();
const both = (v, n) => [...le(v, n), ...be(v, n)];
const pad = b => join([b, new Uint8Array((SECTOR - b.length % SECTOR) % SECTOR)]);

// The boot code that every Saturn disc has (the first 32 KB), out of an image of one.
export function bootCode(d) {
  if (ascii(d.subarray(16, 31)) === 'SEGA SEGASATURN')      // sectors of 2352
    d = join(Array.from({ length: 16 }, (_, i) => d.subarray(16 + i * RAW, 16 + i * RAW + SECTOR)));
  if (ascii(d.subarray(0, 15)) !== 'SEGA SEGASATURN' || d.length < BOOT)
    throw new Error('That is not the image of a Saturn disc (use its first .bin, .iso or .img file).');
  return d.slice(0, BOOT);
}

// Only the security code (100-DFF) and the regions of that disc are used. boot: from bootCode(), or null.
export function makeHeader(boot) {
  let areas = bytes('JTUBKAEL'), regions = new Uint8Array(0);
  if (boot) {
    let n = 0;
    while (n < 8 && ascii(boot.subarray(0xe00 + 32 * n, 0xe08 + 32 * n)) === '\xa0\x0e\0\tFor ') n++;
    areas = boot.subarray(0x40, 0x40 + n);
    regions = boot.subarray(0xe00, 0xe00 + 32 * n);
  }
  return join([text('SEGA SEGASATURN', 16), text('SEGA TP HOMEBREW', 16), text('T-00000G  V1.000', 16), text('20260101CD-1/1', 16),
    text(ascii(areas), 16), text('JM', 16), text('VENDETTA', 112), new Uint8Array(16),
    Uint8Array.from([0x1800, 0, 0, 0, LOAD, 0, 0, 0].flatMap(v => be(v, 4))),
    boot ? boot.subarray(0x100, 0xe00) : new Uint8Array(0xd00), regions,
    Uint8Array.from([0xd0, 0x01, 0x40, 0x2b, 0, 9, 0, 9, ...be(LOAD, 4)])]);     // jump to the program
}

function record(name, at, size, folder = false) {
  const b = new Uint8Array(33 + name.length + (name.length + 1) % 2);
  b.set([b.length, 0, ...both(at, 4), ...both(size, 4), 126, 1, 1, 0, 0, 0, 0, folder ? 2 : 0, 0, 0, ...both(1, 2), name.length, ...name]);
  return b;
}

// files: a Map from name to bytes. The Saturn starts the first one in alphabetical order.
export function makeIso(header, files) {
  const list = [...files].sort((a, b) => a[0] < b[0] ? -1 : 1), SELF = [0], UP = [1];
  const folder = [record(SELF, 20, SECTOR, true), record(UP, 20, SECTOR, true)], body = [];
  let at = 21;
  for (const [name, data] of list) {
    folder.push(record(bytes(name + ';1'), at, data.length));
    body.push(pad(data));
    at += Math.ceil(data.length / SECTOR);
  }
  const d = new Uint8Array(SECTOR);
  d.set(bytes('\x01CD001\x01'));
  d.set(text('SEGA SEGASATURN', 32), 8);
  d.set(text('VENDETTA', 32), 40);
  d.set(both(at, 4), 80);
  d.set([...both(1, 2), ...both(1, 2), ...both(SECTOR, 2), ...both(10, 4), ...le(18, 4)], 120);
  d.set(be(19, 4), 148);
  d.set(record(SELF, 20, SECTOR, true), 156);
  d.fill(32, 190, 813);
  for (let i = 813; i < 881; i += 17) d.set(bytes('0'.repeat(16) + '\0'), i);
  d[881] = 1;
  const start = new Uint8Array(BOOT);
  start.set(header);
  return join([start, d, pad(bytes('\xffCD001\x01')), pad(Uint8Array.from([1, 0, ...le(20, 4), ...le(1, 2), 0, 0])),
    pad(Uint8Array.from([1, 0, ...be(20, 4), ...be(1, 2), 0, 0])), pad(join(folder)), ...body]);
}

// ---- sectors of 2352 bytes with their error codes ----
const CRC = new Uint32Array(256), DOUBLE = new Uint8Array(256), HALF = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  let v = i;
  for (let k = 0; k < 8; k++) v = v >>> 1 ^ (v & 1 ? 0xd8018001 : 0);
  CRC[i] = v;
  DOUBLE[i] = i << 1 ^ (i & 0x80 ? 0x11d : 0);
}
for (let i = 0; i < 256; i++) HALF[i ^ DOUBLE[i]] = i;

function parity(s, from, to, majors, minors, majorStep, minorStep) {
  const size = majors * minors;
  for (let major = 0; major < majors; major++) {
    let at = (major >> 1) * majorStep + (major & 1), a = 0, b = 0;
    for (let minor = 0; minor < minors; minor++) {
      const v = s[from + at];
      at += minorStep;
      if (at >= size) at -= size;
      a = DOUBLE[a ^ v];
      b ^= v;
    }
    a = HALF[DOUBLE[a] ^ b];
    s[to + major] = a;
    s[to + major + majors] = a ^ b;
  }
}

export function rawSectors(image) {
  const count = image.length / SECTOR, out = new Uint8Array(count * RAW), bcd = v => Math.floor(v / 10) << 4 | v % 10;
  for (let i = 0; i < count; i++) {
    const s = out.subarray(i * RAW, (i + 1) * RAW), f = i + 150;
    s.fill(255, 1, 11);
    s.set([bcd(Math.floor(f / 4500)), bcd(Math.floor(f / 75) % 60), bcd(f % 75), 1], 12);
    s.set(image.subarray(i * SECTOR, (i + 1) * SECTOR), 16);
    let crc = 0;
    for (let k = 0; k < 2064; k++) crc = crc >>> 8 ^ CRC[(crc ^ s[k]) & 255];
    s.set(le(crc >>> 0, 4), 2064);
    parity(s, 12, 2076, 86, 24, 2, 86);
    parity(s, 12, 2248, 52, 43, 86, 88);
  }
  return out;
}
export const makeCue = name => `FILE "${name}" BINARY\n  TRACK 01 MODE1/2352\n    INDEX 01 00:00:00\n`;
