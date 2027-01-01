// The sound takes some seconds: it is made apart, so that the page does not stop.
import { SoundBoard } from './sound.js';
onmessage = async ({ data: { wasm, roms, jobs, constants } }) => {
  try {
    const board = await SoundBoard.load(wasm, roms);
    for (const job of jobs) {
      const bytes = job === 'effects' ? board.effects() : board.song(job, constants);
      postMessage({ name: job === 'effects' ? job : job.code, bytes }, [bytes.buffer]);
    }
    postMessage({ done: true });
  } catch (e) { postMessage({ error: e.message }); }
};
