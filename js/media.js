// Files out of what the player gives: a ZIP (also inside another ZIP) or loose files.
const u16 = (b, o) => b[o] | b[o + 1] << 8;
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const MAX = 0x100000;                 // no ROM of the board is bigger

export async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export const isZip = b => b.length > 21 && u32(b, 0) === 0x04034b50;
async function readZip(b) {
  let end = b.length - 22;
  while (end >= 0 && u32(b, end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('The ZIP file is damaged or incomplete.');
  const files = [];
  for (let i = 0, at = u32(b, end + 16), n = u16(b, end + 10); i < n; i++) {
    if (u32(b, at) !== 0x02014b50) throw new Error('The ZIP file is damaged.');
    const flags = u16(b, at + 8), method = u16(b, at + 10), packed = u32(b, at + 20), size = u32(b, at + 24);
    const nameLength = u16(b, at + 28), local = u32(b, at + 42);
    const name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + u16(b, at + 30) + u16(b, at + 32);
    if (name.endsWith('/') || (size > MAX && !/\.zip$/i.test(name))) continue;
    if (flags & 1) throw new Error('The ZIP file has a password: extract it first.');
    const from = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const raw = b.subarray(from, from + packed);
    if (method !== 0 && method !== 8) throw new Error(`"${name}" uses an unknown ZIP method (${method}): extract it first.`);
    const data = method ? await inflate(raw) : raw;
    if (data.length !== size) throw new Error(`"${name}" is damaged in the ZIP.`);
    files.push([name, data]);
  }
  return files;
}

// list: [name, bytes] of each file chosen. Returns the same with the ZIP files opened.
export async function readMedia(list, depth = 0) {
  const out = [];
  for (const [name, bytes] of list) {
    if (isZip(bytes) && depth < 3) out.push(...await readMedia(await readZip(bytes), depth + 1));
    else if (bytes.length <= MAX) out.push([name, bytes]);
  }
  return out;
}

export function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
