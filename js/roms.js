// The ten ROMs of the board, found by their contents and not by their names.
import { join } from './media.js';

// SHA-1 of each one: the same as in MAME's "vendettan" (Crime Fighters 2, Japan, 4 players, ver. N).
const ROMS = {
  '081n01.17c': 'a22c82810f2a2b66fc112e2d043e8025d0dc2841',
  '081b02': '22d979f5dbde7912dd927bf5538fdbfc5b82905e',
  '081a09': 'cc2b1dff4404ecd72b604e25d00fffdf7f0f8b52',
  '081a08': '2da12fe4c13921bf0d4ebffec326f8d207ec4fad',
  '081a04': '28066ff0a07c3e56e7192918a882778c1b316b37',
  '081a05': 'ce803f2aca7d7dedad00ab30e112443848747bd2',
  '081a06': '2b7fc9d7fe43cd85dc8b975fe639c273cb0d9256',
  '081a07': 'be539f21518e13038ab1d4cc2b2a901dd3e621f4',
  '081a03': 'fe15ee57f19f5acaad6c1642d51f390046a7468a',
  'vendettaj.nv': '370cd40a12c471b3b6690ecbdde9c7979bc2a652',
};
const PROGRAM = '081n01.17c';
const hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');

// 16-bit ROMs side by side on a wider bus, word by word.
function interleave(parts) {
  const n = parts.length, out = new Uint8Array(parts[0].length * n);
  parts.forEach((p, k) => {
    for (let i = 0, o = 2 * k; i < p.length; i += 2, o += 2 * n) { out[o] = p[i]; out[o + 1] = p[i + 1]; }
  });
  return out;
}

export async function findRoms(files) {
  const wanted = new Map(Object.entries(ROMS).map(([n, h]) => [h, n])), r = {};
  for (const [, data] of files) {
    const name = wanted.get(hex(await crypto.subtle.digest('SHA-1', data)));
    if (name) r[name] = data;
  }
  const missing = Object.keys(ROMS).filter(n => !r[n]);
  if (missing.length === wanted.size) throw new Error('None of the game\'s ROMs are there. Choose vendetta.zip or vendettan.zip.');
  if (missing.length === 1 && missing[0] === PROGRAM) throw new Error('This is another version of the game. The Japanese 4-player one is needed (MAME set "vendettan"): it is the one with the ROM 081n01.17c.');
  if (missing.length) throw new Error(`Missing ROMs, or not the right version: ${missing.join(', ')}. If you have both vendetta.zip and vendettan.zip, choose the two at once.`);
  return {
    main: r[PROGRAM], sound: r['081b02'], samples: r['081a03'], eeprom: r['vendettaj.nv'],
    tiles: interleave([r['081a09'], r['081a08']]),
    sprites: interleave([r['081a04'], r['081a05'], r['081a06'], r['081a07']]),
  };
}

// The Saturn program is encrypted with a key that comes out of the ROMs: without them it can't be read.
export async function romKey(roms) {
  const hash = await crypto.subtle.digest('SHA-256', join([new TextEncoder().encode('vendetta-saturn'), roms.main, roms.sound, roms.samples]));
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
