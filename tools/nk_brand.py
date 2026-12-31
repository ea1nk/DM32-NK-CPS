#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 EA1NK
"""Turn lyra's packaged editor and flasher pages into DM32-NK's: name, compact head, dark workshop style, no donation
blocks (lyra's credit stays in the footer). Run after every import of lyra's editor; a page already done is left alone."""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
	"codeplug/index.html": "es", "en/codeplug/index.html": "en",
	"flash/index.html": "es", "en/flash/index.html": "en",
}
TEXT = {
	"es": {
		"credit": 'Basado en el editor y el flasher de <a href="https://github.com/donttellmeimcute/dm32-web-cps-flasher">lyra XE1POC</a> '
			'y en <a href="https://github.com/radiofoundry/radiofoundry">RadioFoundry</a> (MIT) · firmware GPL-3.0-or-later · '
			'<a href="https://github.com/ea1nk/DM32-NK">Firmware DM32-NK</a>',
		"changes": "Registro de cambios",
	},
	"en": {
		"credit": 'Based on the editor and flasher by <a href="https://github.com/donttellmeimcute/dm32-web-cps-flasher">lyra XE1POC</a> '
			'and on <a href="https://github.com/radiofoundry/radiofoundry">RadioFoundry</a> (MIT) · firmware GPL-3.0-or-later · '
			'<a href="https://github.com/ea1nk/DM32-NK">DM32-NK firmware</a>',
		"changes": "Changelog",
	},
}
MARK = "static/css/nk.css"
# The mark of DM32-NK's boot screen (the firmware's dm32-nk-splash: a dot and three arcs, amber, then DM32 and -NK)
NK_MARK = ('<svg class="nk-mark" viewBox="0 0 16 24" aria-hidden="true"><circle cx="3.5" cy="12" r="2.3"/><path d="M7.6 7.8A6 6 0 0 1 7.6 16.2M10.9 4.4A11 11 0 0 1 10.9 19.6M14.2 1.2A16 16 0 0 1 14.2 22.8"/></svg>'
	'<span class="nk-word">DM32<em>-NK</em></span><span class="nk-sub">CPS</span>')
# Our own interface texts (editor.nk.*), merged into each page's translations on every run
STRINGS = {
	"es": {
		"flash.task.update.text": "Instala la imagen de este sitio en una DM-32UV que ya ejecuta DM32-NK, RadioFoundry u Open25-DM32. Los canales y la calibración se mantienen.",
		"flash.start.privacy": "Esta página no cuenta visitas ni envía nada: el firmware que elijas, tus copias de seguridad y los datos de tu radio se quedan en tu equipo.",
		"flash.done.ready": "DM32-NK está en funcionamiento.", "flash.c7.done.ready": "DM32-NK está en funcionamiento.",
		"flash.preset.full": "Normal · P25", "flash.preset.eu": "EU · TETRA", "flash.preset.universal": "Todo en uno · P25 y TETRA (experimental)",
		"flash.nk.preset_missing": "Tu radio lleva la imagen {now}, que este sitio no ofrece: la que instales cambiará sus modos. Elige la variante con cuidado.",
		"flash.beta.title": "Versión de prueba {ref}.", "flash.beta.text": "Esta página instala una compilación que aún no está publicada.", "flash.beta.link": "Volver a la versión publicada",
		"flash.nk.tetra_title": "Voz TETRA (opcional)",
		"flash.nk.tetra_text": "Para oír la voz en TETRA, la imagen necesita las tablas del códec de ETSI, que no podemos distribuir. Descarga de ETSI el archivo de la norma EN 300 395-2 (lee antes sus condiciones) y elígelo aquí: las tablas se añaden a la imagen en tu navegador y no salen de tu ordenador. La imagen resultante es solo para tu radio.",
		"flash.nk.tetra_link": "Archivo de ETSI (en_30039502v010303p0.zip)",
		"flash.nk.tetra_pick": "Archivo de ETSI (.zip)",
		"flash.nk.tetra_ready": "Tablas de voz de ETSI {edition} listas ({name}): se añaden a la imagen al descargarla.",
		"flash.nk.tetra_bad": "No se pudieron usar las tablas: {error}",
		"flash.nk.tetra_remove": "Quitar las tablas de voz",
		"flash.nk.tetra_source": "{version} con la voz TETRA de ETSI {edition}",
		"editor.nk.page_general": "General", "editor.nk.page_modes": "Modos", "editor.nk.page_keys": "Claves",
		"editor.nk.pocsag_ric": "Mi RIC", "editor.nk.pocsag_ric_help": "Tu número de busca (0 a 2097151); 0: ninguno.",
		"editor.nk.pocsag_to": "RIC de destino", "editor.nk.pocsag_to_help": "El busca al que se envían los avisos.",
		"editor.nk.pocsag_rate": "Velocidad", "editor.nk.pocsag_fn": "Función",
		"editor.nk.pocsag_fn_a": "A (numérico)", "editor.nk.pocsag_fn_d": "D (texto)",
		"editor.nk.ascii_only": "Solo letras, cifras y signos sin acentos.",
		"editor.nk.none": "Ninguno", "editor.nk.auto": "Automático",
		"editor.nk.nxdn_answer": "Contestar comprobaciones", "editor.nk.nxdn_answer_help": "La radio contesta sola cuando otra pregunta por su estado.",
		"editor.nk.nxdn_status": "Mi estado", "editor.nk.nxdn_status_help": "El valor que se envía como estado (0 a 255).",
		"editor.nk.nxdn_unit": "Unidad a comprobar", "editor.nk.nxdn_unit_help": "La unidad a la que va la comprobación de radio.",
		"editor.nk.dstar_suffix": "Mi sufijo", "editor.nk.dstar_suffix_help": "Hasta 4 caracteres tras tu indicativo (MYCALL, en General).",
		"editor.nk.dstar_fm_detect": "Detectar FM", "editor.nk.dstar_fm_detect_help": "Una señal FM en un canal D-STAR se oye en FM.",
		"editor.nk.dstar_auto_reply": "Respuesta automática", "editor.nk.dstar_auto_reply_help": "Una llamada a tu indicativo se contesta con tu mensaje.",
		"editor.nk.dstar_dsq": "Silenciador digital", "editor.nk.dstar_dsq_help": "DSQL: solo llamadas a tu indicativo. CSQL: solo las que llevan tu código.",
		"editor.nk.dstar_csql": "Código CSQL",
		"editor.nk.dstar_pocket": "Aviso de llamada", "editor.nk.dstar_pocket_help": "Avisa de una llamada que abre DSQL o CSQL.",
		"editor.nk.tmo_lock": "Fijar celda", "editor.nk.tmo_lock_help": "TETRA TMO se queda en su celda y la reintenta si se pierde, sin pasar a celdas vecinas. Solo en las imágenes con TETRA.",
		"editor.nk.dstar_msg": "Mensaje {n}", "editor.nk.dstar_msg_active": "Mensaje de TX",
		"editor.nk.dstar_msg_active_help": "La memoria que se envía con tus llamadas.",
		"editor.nk.m17_text": "Texto de TX", "editor.nk.m17_text_help": "El texto que llevan tus llamadas M17 (hasta 52 caracteres).",
		"editor.nk.dpmr_addressing": "Direccionamiento", "editor.nk.dpmr_own": "Mi ID",
		"editor.nk.dpmr_id_help": "ISF: 1 a 255. CSF: hasta 7 cifras.", "editor.nk.dpmr_dst": "Destino",
		"editor.nk.dpmr_dst_help": "A quién llamas al pulsar el PTT; 0: ninguno.", "editor.nk.dpmr_code": "Código de canal", "editor.ctab.dpmr": "dPMR",
		"editor.nk.dpmr446": "Canal dPMR446", "editor.nk.dpmr446_pick": "Elegir canal…", "editor.nk.dpmr446_none": "Fuera de PMR446",
		"editor.problem.nk_dpmr446": "Canal dPMR en la banda PMR446 fuera de sus 32 canales, o que transmite en otra frecuencia.",
		"editor.nk.dpmr_groups": "Grupos que se escuchan", "editor.nk.dpmr_groups_help": "Solo CSF: hasta 16 grupos de 7 cifras, separados por comas.",
		"editor.nk.dpmr_ch_own_help": "ISF: 1 a 255. CSF: 7 cifras. En blanco: el canal usa los datos de Radio > Modos > dPMR.",
		"editor.nk.dpmr_ch_dst_help": "ISF: 1 a 255 (255: todos). CSF: 7 cifras, * en las 4 últimas para un grupo. En blanco: ninguno.",
		"editor.field.own": "Mi ID", "editor.field.dst": "Destino", "editor.field.groups": "Grupos",
		"editor.problem.nk_dpmr_block_bad": "El bloque dPMR del canal no se puede leer; se conserva tal cual hasta que cambies un campo.",
		"editor.problem.nk_dpmr_no_own": "Sin Mi ID el canal usa los datos de Radio > Modos > dPMR: destino y grupos no se guardan.",
		"editor.problem.nk_dpmr_isf": "ISF: un número de 1 a 255.",
		"editor.problem.nk_dpmr_csf": "CSF: 7 cifras (no 0000000 ni d000000).",
		"editor.problem.nk_dpmr_csf_wild": "CSF: 7 cifras, con * solo en las 4 últimas.",
		"editor.problem.nk_dpmr_groups_many": "Como mucho {max} grupos.",
		"editor.field.pocsag": "POCSAG", "editor.field.nxdnStatus": "Estados NXDN", "editor.field.dstarSuffix": "Sufijo D-STAR",
		"editor.field.dstarOpts": "Opciones D-STAR", "editor.field.dstarMsgs": "Mensajes D-STAR", "editor.field.m17Text": "Texto M17",
		"editor.field.dpmr": "dPMR (Radio > Modos)",
		"editor.problem.nk_invalid": "{field}: valor fuera de rango.",
	},
	"en": {
		"flash.task.update.text": "Install this site's image on a DM-32UV that already runs DM32-NK, RadioFoundry or Open25-DM32. Its channels and calibration stay.",
		"flash.start.privacy": "This page counts no visits and sends nothing: the firmware you select, your backups and your radio data stay on your device.",
		"flash.done.ready": "DM32-NK is running.", "flash.c7.done.ready": "DM32-NK is running.",
		"flash.preset.full": "Standard · P25", "flash.preset.eu": "EU · TETRA", "flash.preset.universal": "All-in-one · P25 and TETRA (experimental)",
		"flash.nk.preset_missing": "Your radio runs the {now} image, which this site doesn't offer: the one you install changes its modes. Pick the variant with care.",
		"flash.beta.title": "Test build {ref}.", "flash.beta.text": "This page installs a build that isn't published yet.", "flash.beta.link": "Back to the published build",
		"flash.nk.tetra_title": "TETRA voice (optional)",
		"flash.nk.tetra_text": "To hear TETRA voice, the image needs ETSI's codec tables, which we may not distribute. Download the EN 300 395-2 archive from ETSI (read its terms first) and pick it here: the tables go into the image in your browser and never leave your computer. The result is for your own radio only.",
		"flash.nk.tetra_link": "ETSI's archive (en_30039502v010303p0.zip)",
		"flash.nk.tetra_pick": "ETSI's archive (.zip)",
		"flash.nk.tetra_ready": "ETSI {edition} voice tables ready ({name}): they go into the image when it is downloaded.",
		"flash.nk.tetra_bad": "The tables couldn't be used: {error}",
		"flash.nk.tetra_remove": "Remove the voice tables",
		"flash.nk.tetra_source": "{version} with ETSI {edition} TETRA voice",
		"editor.nk.page_general": "General", "editor.nk.page_modes": "Modes", "editor.nk.page_keys": "Keys",
		"editor.nk.pocsag_ric": "My RIC", "editor.nk.pocsag_ric_help": "Your pager number (0 to 2097151); 0: none.",
		"editor.nk.pocsag_to": "Destination RIC", "editor.nk.pocsag_to_help": "The pager that pages are sent to.",
		"editor.nk.pocsag_rate": "Bit rate", "editor.nk.pocsag_fn": "Function",
		"editor.nk.pocsag_fn_a": "A (numeric)", "editor.nk.pocsag_fn_d": "D (text)",
		"editor.nk.ascii_only": "Letters, digits and plain signs only.",
		"editor.nk.none": "None", "editor.nk.auto": "Automatic",
		"editor.nk.nxdn_answer": "Answer radio checks", "editor.nk.nxdn_answer_help": "The radio answers on its own when another asks for its status.",
		"editor.nk.nxdn_status": "My status", "editor.nk.nxdn_status_help": "The value sent as a status (0 to 255).",
		"editor.nk.nxdn_unit": "Unit to check", "editor.nk.nxdn_unit_help": "The unit a radio check goes to.",
		"editor.nk.dstar_suffix": "My suffix", "editor.nk.dstar_suffix_help": "Up to 4 characters after your callsign (MYCALL, in General).",
		"editor.nk.dstar_fm_detect": "FM detect", "editor.nk.dstar_fm_detect_help": "An FM signal on a D-STAR channel is heard in FM.",
		"editor.nk.dstar_auto_reply": "Auto reply", "editor.nk.dstar_auto_reply_help": "A call to your callsign is answered with your message.",
		"editor.nk.dstar_dsq": "Digital squelch", "editor.nk.dstar_dsq_help": "DSQL: only calls to your callsign. CSQL: only calls with your code.",
		"editor.nk.dstar_csql": "CSQL code",
		"editor.nk.dstar_pocket": "Pocket beep", "editor.nk.dstar_pocket_help": "Announces a call that opens DSQL or CSQL.",
		"editor.nk.tmo_lock": "Lock cell", "editor.nk.tmo_lock_help": "TETRA TMO stays on its cell and retries it after a loss, without moving to neighbor cells. Images with TETRA only.",
		"editor.nk.dstar_msg": "Message {n}", "editor.nk.dstar_msg_active": "TX message",
		"editor.nk.dstar_msg_active_help": "The memory sent with your calls.",
		"editor.nk.m17_text": "TX text", "editor.nk.m17_text_help": "The text your M17 calls carry (up to 52 characters).",
		"editor.nk.dpmr_addressing": "Addressing", "editor.nk.dpmr_own": "My ID",
		"editor.nk.dpmr_id_help": "ISF: 1 to 255. CSF: up to 7 digits.", "editor.nk.dpmr_dst": "Destination",
		"editor.nk.dpmr_dst_help": "Who you call on PTT; 0: none.", "editor.nk.dpmr_code": "Channel code", "editor.ctab.dpmr": "dPMR",
		"editor.nk.dpmr446": "dPMR446 channel", "editor.nk.dpmr446_pick": "Pick a channel…", "editor.nk.dpmr446_none": "Off PMR446",
		"editor.problem.nk_dpmr446": "A dPMR channel in the PMR446 band off its 32 channels, or transmitting on another frequency.",
		"editor.nk.dpmr_groups": "Talkgroups heard", "editor.nk.dpmr_groups_help": "CSF only: up to 16 talkgroups of 7 digits, separated by commas.",
		"editor.nk.dpmr_ch_own_help": "ISF: 1 to 255. CSF: 7 digits. Blank: the channel uses Radio > Modes > dPMR.",
		"editor.nk.dpmr_ch_dst_help": "ISF: 1 to 255 (255: all). CSF: 7 digits, * in the last 4 for a group. Blank: none.",
		"editor.field.own": "My ID", "editor.field.dst": "Destination", "editor.field.groups": "Talkgroups",
		"editor.problem.nk_dpmr_block_bad": "The channel's dPMR block can't be read; it is kept as stored until a field changes.",
		"editor.problem.nk_dpmr_no_own": "Without My ID the channel uses Radio > Modes > dPMR: destination and talkgroups aren't kept.",
		"editor.problem.nk_dpmr_isf": "ISF: a number from 1 to 255.",
		"editor.problem.nk_dpmr_csf": "CSF: 7 digits (not 0000000 or d000000).",
		"editor.problem.nk_dpmr_csf_wild": "CSF: 7 digits, * only in the last 4.",
		"editor.problem.nk_dpmr_groups_many": "At most {max} talkgroups.",
		"editor.field.pocsag": "POCSAG", "editor.field.nxdnStatus": "NXDN status", "editor.field.dstarSuffix": "D-STAR suffix",
		"editor.field.dstarOpts": "D-STAR options", "editor.field.dstarMsgs": "D-STAR messages", "editor.field.m17Text": "M17 text",
		"editor.field.dpmr": "dPMR (Radio > Modes)",
		"editor.problem.nk_invalid": "{field}: value out of range.",
	},
}


def sub1(pattern, repl, html, flags=re.S):
	"""Replace one match; a missing one stops the run, so a changed page from lyra is noticed."""
	out, n = re.subn(pattern, repl, html, count=1, flags=flags)
	if n != 1:
		raise SystemExit(f"not found: {pattern[:70]}")
	return out


def brand(html, lang):
	t = TEXT[lang]
	up = "../" if html.count('data-root="../../"') == 0 else "../../"
	html = html.replace("DM32 Web CPS &amp; Flasher", "DM32-NK CPS")
	html = sub1(r'<html lang="(\w+)" dir="ltr">', r'<html lang="\1" dir="ltr" data-theme="dark">', html)
	html = sub1(r'(<link rel="stylesheet" href="[^"]*static/css/station\.css[^"]*">)',
		rf'\1\n<link rel="stylesheet" href="{up}{MARK}">', html)
	# the brand: our mark, no avatar; the nav without lyra's home page
	html = sub1(r'<a class="brand" href="[^"]*">.*?</a>',
		'<span class="brand">' + NK_MARK + '</span>', html)
	html = sub1(r'\s*<a class="support-nav".*?</a>', "", html)
	html = sub1(r'\s*<button class="theme-toggle".*?</button>', "", html)
	html = sub1(r'<a href="[^"]*index\.html">(Inicio|Home)</a>', "", html)
	# the head: title and lead only
	html = sub1(r'<p class="station-model">.*?</p>\s*', "", html)
	html = re.sub(r'\s*<p class="page-actions">.*?</p>', "", html, count=1, flags=re.S)
	html = sub1(r'<figure class="station-art".*?</figure>', "", html)
	# donations: lyra's own; her credit stays in the footer
	html = re.sub(r'\s*<section class="wrap creator-wrap".*?</section>\s*</div>\s*</div>\s*</section>', "\n", html, count=1, flags=re.S)
	html = sub1(r'\s*<div class="footer-support">.*?</div>', "", html)
	html = sub1(r'(<div class="wrap footer-row">\s*)<p>.*?</p>', rf'\1<p>{t["credit"]}</p>', html)
	html = re.sub(r'<a href="https://github.com/donttellmeimcute/DM32-nxdn-p25/commits/main">[^<]*</a>',
		f'<a href="https://github.com/ea1nk/DM32-NK/releases">{t["changes"]}</a>', html)
	html = html.replace("NXDN-P25-DM32 ", "DM32-NK ")
	html = re.sub(r'<script[^>]*src="[^"]*/(?:pwa|kofi-supporters|visit-counter)\.js[^"]*"[^>]*></script>', "", html)
	html = sub1(r'</body>', f'<script type="module" src="{up}static/js/nk.js"></script>\n</body>', html)
	return html


I18N = re.compile(r'(<script type="application/json" id="i18n">)(.*?)(</script>)', re.S)
KEY = re.compile(r"""\bt(?:Or)?\(\s*["'`]([a-z][a-z0-9_]*\.[a-z0-9_.]+)["'`]""")
IMPORT = re.compile(r"""from\s+["']([^"']+?\.js)(?:\?v=[0-9A-Za-z]+)?["']""")


def used_keys(entry):
	"""The text keys of a script and of every module it imports"""
	seen, todo, keys = set(), [ROOT / entry], set()
	while todo:
		f = todo.pop().resolve()
		if f in seen or not f.is_file():
			continue
		seen.add(f)
		text = f.read_text()
		keys |= set(KEY.findall(text))
		todo += [f.parent / m for m in IMPORT.findall(text)]
	return keys


def flasher_texts(name, labels):
	"""The editor's pages: the flash.* texts of the flasher modules the editor loads too (its progress bars, the radio
	link), taken from the flasher page of the same language, plural forms with them"""
	if "codeplug/" not in name:
		return labels
	flash = json.loads(I18N.search((ROOT / name.replace("codeplug/", "flash/")).read_text())[2])
	for k in used_keys("static/js/editor/app.js"):
		if k.startswith("flash.") and k not in labels:
			labels.update({x: v for x, v in flash.items() if x == k or x.startswith(k + ".")})
	return labels


def strings(html, lang, name=""):
	"""Merge STRINGS into the page's translations, when it has them, and an editor page's flasher texts"""
	m = I18N.search(html)
	if not m:
		return html
	labels = flasher_texts(name, json.loads(m[2]))
	labels.update(STRINGS[lang])
	return html[:m.start(2)] + json.dumps(labels, ensure_ascii=False) + html[m.end(2):]


DESCRIPTION = {
	"es": "CPS y flasher web de DM32-NK para la Baofeng DM-32UV: canales, zonas, contactos y ajustes, y la instalación del firmware. Todo se queda en tu equipo.",
	"en": "DM32-NK's web CPS and flasher for the Baofeng DM-32UV: channels, zones, contacts and settings, and installing the firmware. Everything stays on your device.",
}


def clean(html, lang):
	"""What lyra's pages say of her site, on every run (idempotent): her site's addresses in the page's metadata, the
	issues link, the description"""
	html = re.sub(r'\s*<meta property="og:url" content="https://donttellmeimcute[^"]*">', "", html)
	html = re.sub(r'\s*<link rel="(?:alternate|canonical)"[^>]*href="https://donttellmeimcute[^"]*">', "", html)
	html = html.replace("https://github.com/donttellmeimcute/DM32-nxdn-p25/issues", "https://github.com/ea1nk/DM32-NK/issues")
	html = re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]*(")', lambda m: m[1] + DESCRIPTION[lang] + m[2], html)
	# the mark leads to the site's home page (index.html at the root)
	up = "../../" if 'data-root="../../"' in html else "../"
	# our favicon: the boot screen's mark
	html = re.sub(r'<link rel="(icon|apple-touch-icon)" href="[^"]*"[^>]*>', lambda m: f'<link rel="{m[1]}" href="{up}static/img/nk-mark.svg" type="image/svg+xml">', html)
	html = html.replace('<span class="nk-logo" aria-hidden="true">NK</span><span>DM32·NK <b>CPS</b></span>', NK_MARK)
	html = html.replace('<span class="brand">' + NK_MARK + '</span>', f'<a class="brand" href="{up}index.html">' + NK_MARK + '</a>')
	return html


def stamp(html):
	"""Version our files' links by content (?v=), so a browser fetches them again after a change."""
	for f in ("static/css/nk.css", "static/js/nk.js"):
		v = hashlib.sha256((ROOT / f).read_bytes()).hexdigest()[:10]
		html = re.sub(rf'({re.escape(f)})(\?v=[0-9a-f]+)?"', rf'\1?v={v}"', html)
	return html


VERSIONED = re.compile(r"""(["'])([^"'\s]+?\.(?:js|css))\?v=[0-9A-Za-z]+\1""")


def lyra(path):
	"""The file as lyra's import has it (branch lyra), or None when the file is ours."""
	rel = path.relative_to(ROOT).as_posix()
	r = subprocess.run(["git", "-C", ROOT, "show", f"lyra:{rel}"], capture_output=True)
	return r.stdout if r.returncode == 0 else None


def versions():
	"""Each ?v= in the pages and the scripts that names a file changed from lyra's (or ours) set from that file's
	content, until nothing changes: a file's links are part of its content, so a change climbs up to the pages. A link
	to a file as lyra has it keeps lyra's ?v=, so only what we changed differs from her import."""
	files = [ROOT / n for n in PAGES] + sorted((ROOT / "static/js").rglob("*.js"))
	theirs = {f: lyra(f) for f in files}
	for _ in range(20):
		changed = False
		for f in files:
			text = f.read_text()

			def fix(m):
				target = (f.parent / m[2]).resolve()
				if not target.is_file():
					return m[0]
				data = target.read_bytes()
				if target in theirs and theirs[target] == data and theirs[f] is not None:
					# unchanged: the ?v= lyra's copy of this file gives it
					old = re.search(rf"""{re.escape(m[1] + m[2])}\?v=([0-9A-Za-z]+){re.escape(m[1])}""", theirs[f].decode())
					return f"{m[1]}{m[2]}?v={old[1]}{m[1]}" if old else m[0]
				v = hashlib.sha256(data).hexdigest()[:10]
				return f"{m[1]}{m[2]}?v={v}{m[1]}"
			new = VERSIONED.sub(fix, text)
			if new != text:
				f.write_text(new)
				changed = True
		if not changed:
			return
	raise SystemExit("versions did not settle")


def main():
	for name, lang in PAGES.items():
		p = ROOT / name
		html = p.read_text()
		done = MARK in html
		if not done:
			html = brand(html, lang)
		p.write_text(stamp(strings(clean(html, lang), lang, name)))
		print(f"{name}: {'texts' if done else 'done'}")
	versions()


if __name__ == "__main__":
	sys.exit(main())
