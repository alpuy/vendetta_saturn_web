// A song: what the sound program writes to the chips, without what changes nothing, and the samples it uses.
// The same as platform/saturn/tools/songs.py of the port.
import { be } from './graphics.js';
import { join } from './media.js';
const Z80 = 3579545, BLOCK = 80 * 64;

class Song {
  constructor(n) {
    this.n = n; this.events = []; this.at = 0;
    this.regs = new Map(); this.keys = new Array(8).fill(0);
    this.triggers = []; this.longest = [];
    this.k = new Array(64).fill(0); this.playing = 0;
    this.volume = [0, 0, 0, 0]; this.pan = [0, 0, 0, 0];
    this.voice = [null, null, null, null];
  }
  put(block, reg, v) {
    while (block - this.at > 255) { this.events.push(255, this.n.EV_WAIT, 0); this.at += 255; }
    this.events.push(block - this.at, reg, v);
    this.at = block;
  }
  ym(block, reg, v) {
    if (reg >= 0x10 && reg < 0x15) return;            // timers
    if (reg === 8) {
      if (this.keys[v & 7] === v) return;
      this.keys[v & 7] = v;
    } else {
      const slot = reg === 0x19 ? 0x100 | v >> 7 : reg;   // two in one: AM and PM
      if (this.regs.get(slot) === v) return;
      this.regs.set(slot, v);
    }
    this.put(block, reg, v);
  }
  heard(i, t) {                                       // how much of its sample was needed
    if (this.voice[i]) {
      const [trigger, since] = this.voice[i], [, size, rate] = this.triggers[trigger];
      this.longest[trigger] = Math.max(this.longest[trigger] ?? 0, Math.min(size, Math.trunc((t - since) / Z80 * rate) + 64));
    }
    this.voice[i] = null;
  }
  pcm(t, block, reg, v) {
    const n = this.n;
    if (reg !== 0x28) this.k[reg] = v;
    for (let i = 0; i < 4; i++) {
      const r = this.k.slice(8 + 8 * i, 16 + 8 * i);
      if (reg === 0x28) {
        if (this.playing & ~v & 1 << i) { this.heard(i, t); this.put(block, n.EV_STOP + i, 0); }
        if (v & ~this.playing & 1 << i && t > 0) {
          const rate = Math.round(Z80 / (4096 - (r[0] | (r[1] & 15) << 8)));
          const a = [r[4] | r[5] << 8 | (r[6] & 15) << 16, r[2] | r[3] << 8, rate];
          let which = this.triggers.findIndex(b => a.every((x, j) => x === b[j]));
          if (which < 0) which = this.triggers.push(a) - 1;
          this.voice[i] = [which, t];
          this.put(block, n.EV_PLAY + i, which);
        }
      }
      const pan = this.k[0x2c + (i >> 1)] >> 3 * (i % 2) & 7;
      if (this.volume[i] !== (r[7] & 0x7f)) this.put(block, n.EV_VOLUME + i, this.volume[i] = r[7] & 0x7f);
      if (this.pan[i] !== pan) this.put(block, n.EV_PAN + i, this.pan[i] = pan);
    }
    if (reg === 0x28) this.playing = v;
  }
}

// writes: pairs of time and chip, register and value. The song goes back to "begin" at "end" (seconds).
export function convertSong(n, writes, begin, end, samples) {
  const s = new Song(n), first = Math.round(begin * Z80 / BLOCK), last = Math.round(end * Z80 / BLOCK);
  let back = 0, saved = null;
  for (let i = 0; i < writes.length; i += 2) {
    const t = writes[i], w = writes[i + 1], block = Math.floor(t / BLOCK);
    if (block >= last) break;
    if (begin && !saved && block >= first) {
      s.put(first, n.EV_WAIT, 0);
      back = s.events.length;
      saved = { regs: new Map(s.regs), volume: [...s.volume], pan: [...s.pan] };
    }
    if (w >> 16 === 89) s.ym(block, w >> 8 & 255, w & 255);
    else s.pcm(t, block, w >> 8 & 255, w & 255);
  }
  if (saved) {                                        // the chips, as they were at that point
    for (const [slot, v] of saved.regs) s.ym(last, slot & 0x100 ? 0x19 : slot, v);
    for (let i = 0; i < 4; i++) {
      if (saved.volume[i] !== s.volume[i]) s.put(last, n.EV_VOLUME + i, saved.volume[i]);
      if (saved.pan[i] !== s.pan[i]) s.put(last, n.EV_PAN + i, saved.pan[i]);
    }
  }
  s.put(last, n.EV_END, saved ? 1 : 0);
  for (let i = 0; i < 4; i++) s.heard(i, saved ? 2 ** 40 : end * Z80);

  const used = new Uint8Array(samples.length + 4), where = [], pcm = [];
  s.triggers.forEach(([data], i) => used.fill(1, data & ~1, data + s.longest[i] + 3 & ~1));
  let length = 0;
  for (let a = 0; (a = used.indexOf(1, a)) >= 0;) {
    let b = used.indexOf(0, a);
    if (b < 0) b = used.length;
    where.push([a, length - a]);
    const part = new Uint8Array(b - a);
    part.set(samples.subarray(a, b));
    pcm.push(part); length += b - a; a = b;
  }
  const at = n.SONG_HEAD + n.SONG_TRIGGER * s.triggers.length, sound = at + s.events.length + 1 & ~1;
  const parts = [be(at, 4), be(saved ? at + back : 0, 4), be(s.triggers.length, 2), new Uint8Array(6)];
  s.triggers.forEach(([data, , rate], i) => {
    const move = where.findLast(([from]) => from <= data)[1];
    parts.push(be(sound + data + move, 4), be(s.longest[i], 2), be(rate, 2));
  });
  return join([...parts, Uint8Array.from(s.events), new Uint8Array(sound - at - s.events.length), ...pcm]);
}
