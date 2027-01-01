// The files of each memory of the console: graphics, program of the board and sound effects.
// The same as platform/saturn/tools/assets.py of the port. Only bits are moved: nothing is lost.
import { join } from './media.js';
export const be = (v, n) => Uint8Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * (n - 1 - i))) & 255);
const number = (b, o, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[o + i]; return v; };

// Blocks without repetitions and, for each of the original ones, which it is.
function unique(data, size) {
  const seen = new Map(), blocks = [], count = data.length / size, index = new Uint8Array(count * 2);
  for (let i = 0; i < count; i++) {
    const b = data.subarray(i * size, (i + 1) * size), key = String.fromCharCode(...b);
    let n = seen.get(key);
    if (n === undefined) { n = blocks.length; seen.set(key, n); blocks.push(b); }
    index[2 * i] = n >> 8; index[2 * i + 1] = n;
  }
  return [join(blocks), index, blocks.length];
}
function spriteBlocks(rom) {
  const out = new Uint8Array(rom.length);
  for (let i = 0; i < rom.length; i += 2) { out[i] = rom[i + 1]; out[i + 1] = rom[i]; }
  return out;
}
// From 4 planes of 1 bit to 4 bits per pixel, the left one in the high half.
function packedTiles(rom) {
  const out = new Uint8Array(rom.length);
  for (let i = 0; i < rom.length; i += 4)
    for (let x = 0; x < 8; x++) {
      const s = 7 - x, v = (rom[i] >> s & 1) | (rom[i + 1] >> s & 1) << 1 | (rom[i + 2] >> s & 1) << 2 | (rom[i + 3] >> s & 1) << 3;
      out[i + (x >> 1)] |= x & 1 ? v : v << 4;
    }
  return out;
}

// n: the sizes of core/sound_pack.h. expected: what the program of the console was compiled with.
export function makeAssets(roms, effects, n, expected) {
  const heads = n.FX_CODES * n.FX_HEAD, tableSize = heads + n.FX_MAX_TRIGGERS * n.FX_TRIGGER;
  const table = effects.subarray(0, tableSize), sound = effects.subarray(tableSize);
  const [blocks, blockIndex, nblocks] = unique(spriteBlocks(roms.sprites), 128);
  const [tiles, tileIndex, ntiles] = unique(packedTiles(roms.tiles), 32);
  // the samples are split between two memories, where none is cut
  const used = [];
  for (let p = heads; p < tableSize; p += n.FX_TRIGGER) used.push([number(table, p, 4), number(table, p, 4) + number(table, p + 4, 2)]);
  let split = Math.min(sound.length, 0x80000 - n.SOUND_BIN);
  for (let cut; (cut = used.filter(([a, b]) => a < split && split < b)).length;) split = Math.min(...cut.map(([a]) => a));
  split &= ~1;
  const got = { ASSET_BLOCKS: nblocks, ASSET_BLOCK_INDEX: blocks.length, ASSET_SOUND_CART: blocks.length + blockIndex.length,
    ASSET_SOUND_SPLIT: split, ASSET_TILES: ntiles, ASSET_TILE_INDEX: tiles.length };
  for (const [k, v] of Object.entries(expected)) if (got[k] !== v) throw new Error(`The conversion went wrong (${k}). Please report it.`);
  const total = roms.sound.reduce((a, b) => a + b, 0) & 0xffff;
  return new Map([
    ['CART.BIN', join([blocks, blockIndex, sound.subarray(split)])],
    ['TILES.BIN', join([tiles, tileIndex])],
    ['MAIN.BIN', roms.main],
    ['EXTRA.BIN', join([roms.eeprom, be(total, 2), new Uint8Array(2), table])],
    ['SOUND.BIN', sound.slice(0, split)],
  ]);
}
