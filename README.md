# DM32-NK CPS

**Web: <https://ea1nk.github.io/DM32-NK-CPS/>**

- Flasher: <https://ea1nk.github.io/DM32-NK-CPS/en/flash/>
- Codeplug editor: <https://ea1nk.github.io/DM32-NK-CPS/en/codeplug/>
- Español: [flasher](https://ea1nk.github.io/DM32-NK-CPS/flash/) · [editor de codeplug](https://ea1nk.github.io/DM32-NK-CPS/codeplug/)

The web flasher and codeplug editor (CPS) of the [DM32-NK](https://github.com/ea1nk/DM32-NK) firmware for the
Baofeng DM-32UV, in English and Spanish. Everything runs in the browser (Chrome or Edge, Web Serial): your radio,
backups and files never leave your computer. The rest of this README is in Spanish.

El flasher y el editor de codeplug (CPS) web del firmware [DM32-NK](https://github.com/ea1nk/DM32-NK) para la
Baofeng DM-32UV. Todo corre en el navegador (Chrome o Edge, con Web Serial): la radio, las copias de seguridad y tus
archivos no salen de tu equipo.

## Qué hace

- **Flasher**: copia de seguridad, instalación y actualización con las imágenes de la última release de DM32-NK:
  normal (P25) o EU (TETRA).
- **Voz TETRA**: eliges el archivo de la norma EN 300 395-2 que descargas de ETSI y la página mete sus tablas en la
  imagen EU, en tu navegador. Las tablas son de ETSI: no están en este repositorio ni en ninguna imagen publicada, y
  la imagen resultante es solo para tu radio.
- **Editor de codeplug**:
  - la pestaña Radio por páginas, con una página por modo, como en la radio;
  - los ajustes de DM32-NK que guarda el codeplug: POCSAG, estados NXDN, D-STAR (sufijo, opciones y mensajes),
    texto M17 y dPMR;
  - canales dPMR con su pestaña y sus datos (direccionamiento, código, ID, destino y grupos). Los canales dPMR446
    se eligen de la lista de 32 y quedan fijos.

  No cambia ningún formato del codeplug.

## Cómo está hecho

- La rama `lyra` guarda el editor y el flasher de origen tal como se importaron. `main` añade lo de DM32-NK encima.
- `tools/nk_brand.py` adapta las páginas de origen a DM32-NK. Hay que pasarlo tras cada importación.
- `tools/nk_firmware.py` baja y comprueba las imágenes de una release de DM32-NK, que nunca se guardan en el repo.
  El workflow de Pages (`.github/workflows/pages.yml`) lo ejecuta en cada publicación: en cada push, una vez al día
  y a mano.
- `node --test tests/*.mjs` pasa las pruebas.

En local: `python3 tools/nk_firmware.py && python3 -m http.server 8765`, y abre <http://127.0.0.1:8765/>.

## Licencias

MIT (ver `LICENSE` y `NOTICE`). `static/js/flasher/nk_tetra.js` es GPL-3.0-or-later, como las herramientas del
firmware de las que viene.
