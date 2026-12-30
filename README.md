# DM32-NK CPS

**English** · [Español](LEEME.md)

**Web: <https://ea1nk.github.io/DM32-NK-CPS/>**

- Flasher: <https://ea1nk.github.io/DM32-NK-CPS/en/flash/>
- Codeplug editor: <https://ea1nk.github.io/DM32-NK-CPS/en/codeplug/>

The web flasher and codeplug editor (CPS) of the [DM32-NK](https://github.com/ea1nk/DM32-NK) firmware for the
Baofeng DM-32UV, in English and Spanish. Everything runs in the browser (Chrome or Edge, with Web Serial): your
radio, backups and files never leave your computer.

## What it does

- **Flasher**: backup, install and update with the images of DM32-NK's latest release, standard (P25) or EU (TETRA).
- **TETRA voice**: pick the EN 300 395-2 archive you download from ETSI, and the page puts its tables into the EU
  image, in your browser. The tables are ETSI's: they are not in this repository nor in any published image, and the
  resulting image is for your own radio only.
- **Codeplug editor**:
  - the Radio tab in pages, with a page per mode, as on the radio;
  - DM32-NK's settings kept in the codeplug: POCSAG, NXDN status, D-STAR (suffix, options and messages), M17 text
    and dPMR;
  - dPMR channels with their own tab and data (addressing, code, ID, destination and talkgroups). dPMR446 channels
    are picked from the list of 32 and then stay fixed.

  No codeplug format changes.

## How it is built

- The `lyra` branch keeps the original editor and flasher as they were imported. `main` adds DM32-NK's work on top.
- `tools/nk_brand.py` adapts the original pages to DM32-NK. Run it after every import.
- `tools/nk_firmware.py` downloads and checks the images of a DM32-NK release, which are never stored in the
  repository. The Pages workflow (`.github/workflows/pages.yml`) runs it on every deploy: on each push, once a day
  and by hand.
- `node --test tests/*.mjs` runs the tests.

Locally: `python3 tools/nk_firmware.py && python3 -m http.server 8765`, then open <http://127.0.0.1:8765/>.

## Licenses

MIT (see `LICENSE` and `NOTICE`). `static/js/flasher/nk_tetra.js` is GPL-3.0-or-later, like the firmware tools it
comes from.
