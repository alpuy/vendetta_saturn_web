// From the ROMs to the CD.
import { inflate, readMedia } from './media.js';
import { findRoms, romKey } from './roms.js';
import { makeAssets } from './graphics.js';
import { makeIso, makeHeader, rawSectors } from './iso.js';

// { high, low }: the program of the console, out of data/program.bin.
export async function openProgram(packed, roms, size) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packed.subarray(0, 12) }, await romKey(roms), packed.subarray(12));
  const both = await inflate(new Uint8Array(plain));
  return { high: both.subarray(0, size), low: both.subarray(size) };
}

// list: [name, bytes] of what the player chose. assets: { program, engine, config }.
// makeSound(engine, roms, jobs, constants, tell) gives a Map of results. step(text, part) tells how it goes.
export async function buildDisc(list, assets, boot, makeSound, step = () => {}) {
  const { config } = assets, n = config.constants;
  await step('Checking the ROMs', 0.02);
  const roms = await findRoms(await readMedia(list));
  await step('Unpacking the Saturn program', 0.06);
  const { high, low } = await openProgram(assets.program, roms, config.high);
  await step('Listening to the sound board', 0.1);
  const jobs = ['effects', ...config.songs];
  const sound = await makeSound(assets.engine, roms, jobs, n, done => step(`Converting the music and the sound effects (${done} of ${jobs.length})`, 0.1 + 0.7 * done / jobs.length));
  await step('Converting the graphics', 0.82);
  const files = makeAssets(roms, sound.get('effects'), n, config.assets);
  files.set('0VENDET.BIN', high);
  files.set('LOW.BIN', low);
  for (const { code } of config.songs) {
    const data = sound.get(code);
    if (data.length > n.SOUND_BIN - 2 * n.FM_RING - 5 * n.FX_RING) throw new Error('A song came out too big. Please report it.');
    files.set(`SONG${code.toString(16).toUpperCase()}.BIN`, data);
  }
  await step('Writing the CD', 0.92);
  return rawSectors(makeIso(makeHeader(boot), files));
}
