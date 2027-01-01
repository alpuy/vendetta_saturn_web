// node tests/build.mjs OUTPUT.bin ROMS...     the same as the page does
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { buildDisc } from '../js/build.js';
import { SoundBoard } from '../js/sound.js';
const [out, ...files] = process.argv.slice(2), read = async n => new Uint8Array(await readFile(n));
const data = n => read(new URL('../data/' + n, import.meta.url));
const assets = { program: await data('program.bin'), engine: await data('engine.wasm'), boot: await data('boot.bin'), config: JSON.parse(new TextDecoder().decode(await data('config.json'))) };
const makeSound = async (engine, roms, jobs, constants, tell) => {
  const board = await SoundBoard.load(engine, roms), results = new Map();
  for (const job of jobs) {
    results.set(job.code ?? job, job === 'effects' ? board.effects() : board.song(job, constants));
    await tell(results.size);
  }
  return results;
};
const list = await Promise.all(files.map(async f => [basename(f), await read(f)]));
const image = await buildDisc(list, assets, makeSound, t => console.log(t));
await writeFile(out, image);
console.log(image.length, 'bytes');
