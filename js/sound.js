// The sound program of the board, run by engine.wasm: its interpreter of the Z80 and the two sound chips.
import { convertSong } from './songs.js';

export class SoundBoard {
  static async load(wasm, roms) {
    const none = () => 0, { instance } = await WebAssembly.instantiate(wasm, { wasi_snapshot_preview1: { fd_close: none, fd_seek: none, fd_write: none } });
    const x = instance.exports, board = new SoundBoard();
    x._initialize();
    board.x = x; board.samples = roms.samples;
    new Uint8Array(x.memory.buffer).set(roms.sound, x.sound_rom());
    new Uint8Array(x.memory.buffer).set(roms.samples, x.samples_rom());
    return board;
  }
  result(size) { return new Uint8Array(this.x.memory.buffer, this.x.result(), size).slice(); }
  effects() { return this.result(this.x.effects()); }
  // song: { code, begin, end }
  song({ code, begin, end }, n) {
    const writes = new Uint32Array(this.result(this.x.song(code, end + 0.1)).buffer);
    return convertSong(n, writes, begin, end, this.samples);
  }
}
