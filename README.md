# Vendetta for Sega Saturn: CD maker

**BETA.** A web page that makes the CD image of the Sega Saturn port of *Vendetta* (*Crime Fighters 2*, Konami, 1991) from your own ROMs of the arcade game. It works in the browser: no file is uploaded anywhere.

**[Open the page](https://alpuy.github.io/vendetta_saturn_web/)**

If something goes wrong, please [report it](https://github.com/alpuy/vendetta_saturn_web/issues/new/choose). Reports from real consoles are especially welcome.

## What you need

- The ROMs of the **Japanese 4-player version** (MAME set `vendettan`): a ZIP, two ZIPs (`vendetta.zip` and `vendettan.zip`) or the loose files. They are recognised by their contents, not by their names.
- To play: a Saturn with a **4 MB RAM cartridge**, a SAROO, or an emulator set to use that cartridge.

## With a SAROO

Put `vendetta.bin` and `vendetta.cue` in a folder of their own inside `/SAROO/ISO/`, and add this at the end of `/SAROO/saroocfg.txt`, with two spaces before `V1.000`:

```
[T-00000G  V1.000]
exmem_4M
```

## What is in this repository

| | |
|---|---|
| `js/` | The page: reads the ZIPs, converts the graphics and the music, and writes the CD |
| `data/engine.wasm` | The sound board of the arcade (Z80, YM2151 and K053260). It runs the sound program of your ROMs to get the music and the sound effects out of them |
| `data/program.bin` | The Saturn program. It is encrypted with a key that is calculated from the ROMs, so it is useless without them |
| `data/boot.bin` | The boot code that the console requires, the same on every Saturn disc. It is Sega's, and the same that [libyaul](https://github.com/yaul-org/libyaul) publishes |
| `data/config.json` | Sizes, and how long each song lasts |

There are no ROMs and no music here. The only images of the game are four screenshots.

## Trying it on your computer

```
python3 -m http.server
```

and open <http://localhost:8000>. The same thing without a browser (Node 20 or newer):

```
node tests/build.mjs vendetta.bin vendetta.zip
```

## Credits

The emulation of the YM2151 is [ymfm](https://github.com/aaronsgiles/ymfm), by Aaron Giles (BSD 3-clause licence, in `data/ymfm-license.txt`).

A fan project, not affiliated with Konami or with Sega. The game belongs to its owners.
