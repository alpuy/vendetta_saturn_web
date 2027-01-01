import { buildDisc } from './build.js';
import { bootCode, makeCue } from './iso.js';

const $ = id => document.getElementById(id);
let game = [], boot = null, busy = false, urls = [];

function say(message, error = false) { $('status').textContent = message; $('status').classList.toggle('error', error); }
function update() { $('make').disabled = busy || !game.length || !(boot || $('no-disc').checked); }
const bytesOf = async file => new Uint8Array(await file.arrayBuffer());
function forget() { $('result').hidden = true; urls.forEach(URL.revokeObjectURL); urls = []; }

function chooseGame(files) {
  if (!files.length) return;
  game = [...files];
  $('game-name').textContent = game.length === 1 ? game[0].name : `${game.length} files`;
  $('drop').classList.add('ready');
  forget(); say(''); update();
}
async function chooseDisc(files) {
  if (!files.length) return;
  boot = null;
  $('disc-drop').classList.remove('ready');
  $('disc-name').textContent = 'Choose a disc image, or drop it here';
  try {
    boot = bootCode(await bytesOf(files[0].slice(0, 16 * 2352)));
    $('disc-name').textContent = files[0].name;
    $('disc-drop').classList.add('ready');
    say('');
  } catch (e) { say(e.message, true); }
  forget(); update();
}
function area(drop, input, choose) {
  input.addEventListener('change', () => choose(input.files));
  for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); });
  for (const t of ['dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); });
  drop.addEventListener('drop', e => choose(e.dataTransfer.files));
}
area($('drop'), $('game'), chooseGame);
area($('disc-drop'), $('disc'), chooseDisc);
$('no-disc').addEventListener('change', () => { forget(); update(); });

async function get(name) {
  const r = await fetch('data/' + name);
  if (!r.ok) throw new Error(`Could not load ${name} from this page. Reload it and try again.`);
  return new Uint8Array(await r.arrayBuffer());
}
// The sound, shared out among some workers. Gives a Map: 'effects' or the code of the song -> bytes.
function makeSound(engine, roms, jobs, constants, tell) {
  const count = Math.min(4, Math.max(1, navigator.hardwareConcurrency || 2)), results = new Map(), workers = [];
  const shares = Array.from({ length: count }, () => []);
  // the effects take as long as all the songs together
  jobs.forEach((job, i) => shares[i === 0 || count === 1 ? 0 : 1 + i % (count - 1)].push(job));
  return new Promise((resolve, reject) => {
    for (const share of shares.filter(s => s.length)) {
      const w = new Worker(new URL('worker.js', import.meta.url), { type: 'module' });
      workers.push(w);
      w.onerror = e => reject(new Error('The sound could not be converted: ' + (e.message || 'this browser does not support it')));
      w.onmessage = ({ data }) => {
        if (data.error) reject(new Error('The sound could not be converted: ' + data.error));
        else if (data.name !== undefined) {
          results.set(data.name, data.bytes); tell(results.size);
          if (results.size === jobs.length) resolve(results);
        }
      };
      w.postMessage({ wasm: engine, roms: { sound: roms.sound, samples: roms.samples }, jobs: share, constants });
    }
  }).finally(() => workers.forEach(w => w.terminate()));
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('make').disabled) return;
  busy = true; update(); forget();
  $('progress').hidden = false;
  const step = async (text, part) => {
    say(text + '…');
    $('progress').firstElementChild.value = part;
    await new Promise(r => setTimeout(r));          // let the page be drawn
  };
  try {
    const [program, engine, config] = await Promise.all([get('program.bin'), get('engine.wasm'), get('config.json')]);
    const list = await Promise.all(game.map(async f => [f.name, await bytesOf(f)]));
    const image = await buildDisc(list, { program, engine, config: JSON.parse(new TextDecoder().decode(config)) }, boot, makeSound, step);
    for (const [id, data] of [['bin', image], ['cue', makeCue('vendetta.bin')]]) {
      urls.push($(id).href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' })));
    }
    $('result').hidden = false;
    say('Your CD is ready.');
  } catch (error) {
    console.error(error);
    say(error.message, true);
  }
  $('progress').hidden = true;
  busy = false; update();
});
