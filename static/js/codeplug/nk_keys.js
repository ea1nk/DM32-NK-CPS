// SPDX-License-Identifier: MIT
// Copyright (c) 2026 EA1NK
// DM32-NK's own keys of the codeplug settings area (the firmware's core/codeplug/codeplug_kv.h), as the editor's model
// sees them: one row each, the model's general[name] holding the decoded value, null for absent (the radio keeps its
// own). A row reads its value from the area's entries (read) and gives the keys to store for a value (write: a map of
// key to bytes, null to delete); valid checks a value before it is written. A fixed-length record keeps the bytes a
// stored value has past its length, so a newer firmware's record survives an edit.
import { getValue } from "./kv.js";

const u24be = (b, o) => (b[o] << 16) | (b[o + 1] << 8) | b[o + 2];
const u24le = (b, o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const printable = (s, max) => typeof s === "string" && s.length <= max && /^[ -~]*$/.test(s);
const ascii = (b) => String.fromCharCode(...b);
const bytesOf = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

// A fixed-length record: decode(bytes) -> value; encode(value, bytes) fills a buffer that starts as the old value
function record(key, len, decode, encode, valid, short = len) {
	return {
		keys: [key],
		read(entries) {
			const v = getValue(entries, key);
			return v && v.length >= short ? decode(v) : null;
		},
		write(value, entries) {
			const old = getValue(entries, key);
			const b = new Uint8Array(Math.max(len, old?.length ?? 0));
			if (old) b.set(old);
			encode(value, b);
			return new Map([[key, b]]);
		},
		valid,
	};
}

// A printable text of up to max characters, stored as its bytes; empty removes the key
function text(key, max) {
	return {
		keys: [key],
		read(entries) {
			const v = getValue(entries, key);
			return v && v.length ? ascii(v.subarray(0, max)) : null;
		},
		write: (value) => new Map([[key, value ? bytesOf(value) : null]]),
		valid: (value) => printable(value, max),
	};
}

// DM32-NK's keys moved from 0x000C-0x0011 to 0x3000-0x3005 (lyra's options took the old numbers; the firmware's
// codeplug_nk_migrate). An old value with DM32-NK's layout means a radio with firmware from before the move: the row reads
// it (over a new one, as the firmware moves it over), and writes the value to both keys, so that firmware still sees it
// and the new one moves it at its first start; clearing takes both away. A value of lyra's options there is never touched
function moved(row, old, ours) {
	const key = row.keys[0];
	const { read, write } = row;	// the row's own, before this replaces them
	const oldOurs = (entries) => { const v = getValue(entries, old); return v && ours(v) ? v : null; };
	// the entries as the row expects them: the old value of ours under the new key
	const view = (entries) => (oldOurs(entries) ? [{ key, value: oldOurs(entries) }, ...entries.filter((e) => e.key !== key)] : entries);
	return {
		...row,
		read: (entries) => read(view(entries)),
		write(value, entries) {
			const map = write(value, view(entries));
			if (oldOurs(entries)) map.set(old, map.get(key));
			return map;
		},
		clear: (entries) => {
			const map = new Map(row.keys.map((k) => [k, null]));
			return oldOurs(entries) ? map.set(old, null) : map;
		},
	};
}
const OLD = {	// the old key and DM32-NK's layout there (codeplug_kv.c codeplug_nk_migrate)
	dstarMsgs: [0x000C, (v) => v.length === 102 && v[0] === 1],
	dstarOpts: [0x000D, (v) => v.length === 2],
	nxdnStatus: [0x000F, (v) => v.length === 4],
	m17Text: [0x0010, (v) => v.length >= 1 && v.length <= 52 && v.every((c) => c >= 0x20 && c <= 0x7E)],
	pocsag: [0x0011, (v) => v.length === 8 && v[0] < 0x20],
};

export const POCSAG_RIC_MAX = 2097151;	// 21 bits (radio_pocsag.h RADIO_POCSAG_RIC_MAX)
export const POCSAG_RATES = [512, 1200, 2400];	// rate 0, 1, 2
export const POCSAG_FNS = ["A", "B", "C", "D"];	// function 0..3: A numeric, D text
export const NXDN_OPT_ANSWER = 0x01;	// radio_nxdn.h RADIO_NXDN_OPT_ANSWER
export const NXDN_UNIT_MAX = 0xFFEF;	// radio_nxdn.h RADIO_NXDN_UNIT_MAX
// radio_dstar.h DSTAR_OPT_*
export const DSTAR_OPT = { fmDetect: 0x01, autoReply: 0x02, dsql: 0x04, csql: 0x08, pocket: 0x10 };
export const DSTAR_SUFFIX_CHARS = 4;
export const DSTAR_MESSAGE_CHARS = 20;	// dv_frame.h
export const DSTAR_MSG_MEMS = 5;
export const DSTAR_MSG_NONE = 0xFF;
export const M17_TEXT_LEN = 52;		// m17_engine.h
export const DPMR_ID_MAX = 9999999;	// dpmr_codeplug.c: an address above it reads as none
export const DPMR_CODE_AUTO = 0xFF;

const DSTAR_MSGS_KEY = 0x3000, DSTAR_MESSAGE_KEY = 0x0A00 + 9;	// the memories; the message sent (dstar_codeplug.h)
const DSTAR_MSGS_LEN = 2 + DSTAR_MSG_MEMS * DSTAR_MESSAGE_CHARS;

export const NK_KEYS = [
	// CODEPLUG_KEY_POCSAG (radio_pocsag.c): our RIC, the destination's (u24 big-endian each), the rate, the function
	{ name: "pocsag", ...record(0x3005, 8,
		// read as radio_pocsag_set_settings takes it: a number past 21 bits none, an unknown rate 1200, a function D
		(v) => ({ ric: u24be(v, 0) <= POCSAG_RIC_MAX ? u24be(v, 0) : 0, to: u24be(v, 3) <= POCSAG_RIC_MAX ? u24be(v, 3) : 0,
			rate: v[6] < POCSAG_RATES.length ? v[6] : 1, fn: Math.min(v[7], POCSAG_FNS.length - 1) }),
		(p, b) => { b.set([p.ric >> 16, p.ric >> 8, p.ric, p.to >> 16, p.to >> 8, p.to].map((x) => x & 0xFF), 0); b[6] = p.rate; b[7] = p.fn; },
		(p) => isInt(p.ric, 0, POCSAG_RIC_MAX) && isInt(p.to, 0, POCSAG_RIC_MAX) &&
			isInt(p.rate, 0, POCSAG_RATES.length - 1) && isInt(p.fn, 0, POCSAG_FNS.length - 1)) },
	// CODEPLUG_KEY_NXDN_STATUS (radio_nxdn.c): options, our status, the unit a radio check goes to (u16 big-endian)
	{ name: "nxdnStatus", ...record(0x3003, 4,
		// radio_nxdn_set_status_opts: a unit out of range is 1
		(v) => ({ opts: v[0], status: v[1], unit: ((v[2] << 8) | v[3]) >= 1 && ((v[2] << 8) | v[3]) <= NXDN_UNIT_MAX ? (v[2] << 8) | v[3] : 1 }),
		(p, b) => { b[0] = p.opts; b[1] = p.status; b[2] = p.unit >> 8; b[3] = p.unit & 0xFF; },
		(p) => isInt(p.opts, 0, 255) && isInt(p.status, 0, 255) && isInt(p.unit, 1, NXDN_UNIT_MAX)) },
	// CODEPLUG_KEY_DSTAR_SUFFIX (dstar_codeplug.h): up to four printable bytes after MYCALL
	{ name: "dstarSuffix", ...text(0x000B, DSTAR_SUFFIX_CHARS) },
	// CODEPLUG_KEY_DSTAR_OPTS (radio_dstar.c): the options, then the CSQL code (a one-byte record has none: 00)
	{ name: "dstarOpts", ...record(0x3001, 2,
		(v) => ({ opts: v[0], csql: v.length > 1 && v[1] < 100 ? v[1] : 0 }),	// radio_dstar_set_csql_code: 00 past 99
		(p, b) => { b[0] = p.opts; b[1] = p.csql; },
		(p) => isInt(p.opts, 0, 255) && isInt(p.csql, 0, 99), 1) },
	// The D-STAR TX message memories (ui_svc_storage.c): CODEPLUG_KEY_DSTAR_MSGS holds version 1, the one sent (0xFF
	// none) and five texts of 20 bytes (NUL padded); the text sent is also kept where the radio reads the message
	// (0x0A09). With no memories saved, memory 1 is that message, as the radio shows it
	{
		name: "dstarMsgs", keys: [DSTAR_MSGS_KEY, DSTAR_MESSAGE_KEY],
		read(entries) {
			const v = getValue(entries, DSTAR_MSGS_KEY);
			if (v && v.length >= DSTAR_MSGS_LEN && v[0] === 1) {
				const texts = Array.from({ length: DSTAR_MSG_MEMS }, (_, i) => {
					const t = v.subarray(2 + i * DSTAR_MESSAGE_CHARS, 2 + (i + 1) * DSTAR_MESSAGE_CHARS);
					const end = t.indexOf(0);
					return ascii(end < 0 ? t : t.subarray(0, end)).replace(/[^ -~]/g, " ");
				});
				return { active: v[1] < DSTAR_MSG_MEMS && texts[v[1]] ? v[1] : DSTAR_MSG_NONE, texts };
			}
			const sent = getValue(entries, DSTAR_MESSAGE_KEY);
			if (!sent?.length) return null;
			return { active: 0, texts: [ascii(sent.subarray(0, DSTAR_MESSAGE_CHARS)), "", "", "", ""] };
		},
		write(p) {
			const b = new Uint8Array(DSTAR_MSGS_LEN);
			b[0] = 1;
			b[1] = p.active;
			p.texts.forEach((t, i) => b.set(bytesOf(t), 2 + i * DSTAR_MESSAGE_CHARS));
			const sent = p.active < DSTAR_MSG_MEMS ? p.texts[p.active] : "";
			return new Map([[DSTAR_MSGS_KEY, b], [DSTAR_MESSAGE_KEY, sent ? bytesOf(sent) : null]]);
		},
		valid: (p) => (p.active === DSTAR_MSG_NONE || isInt(p.active, 0, DSTAR_MSG_MEMS - 1)) &&
			Array.isArray(p.texts) && p.texts.length === DSTAR_MSG_MEMS && p.texts.every((t) => printable(t, DSTAR_MESSAGE_CHARS)),
	},
	// CODEPLUG_KEY_M17_TEXT (radio_m17.c): the text our calls carry in their META, up to 52 printable characters
	{ name: "m17Text", ...text(0x3004, M17_TEXT_LEN) },
	// TETRA TMO cell lock (DM32-NK's images with TETRA, radio_tetra.c): 1 stays on the cell and retries it after a loss;
	// absent off, as the radio writes it
	{
		name: "tmoLock", keys: [0x3006],
		read: (entries) => { const v = getValue(entries, 0x3006); return v && v.length ? v[0] === 1 : null; },
		write: (on) => new Map([[0x3006, on ? Uint8Array.of(1) : null]]),
		valid: (on) => typeof on === "boolean",
	},
	// dPMR's radio-wide record (0x0A00 + kind 10, dpmr_codeplug.c dpmr_wide_*): version 1, flags (CSF), the channel
	// code (0xFF automatic), our address and the destination (u24 little-endian each)
	{ name: "dpmr", ...record(0x0A00 + 10, 9,
		(v) => v[0] === 1 ? { csf: (v[1] & 1) !== 0, code: v[2] <= 63 ? v[2] : DPMR_CODE_AUTO,
			own: u24le(v, 3) <= DPMR_ID_MAX ? u24le(v, 3) : 0, dst: u24le(v, 6) <= DPMR_ID_MAX ? u24le(v, 6) : 0 } : null,
		(p, b) => { b[0] = 1; b[1] = p.csf ? 1 : 0; b[2] = p.code; b.set([p.own, p.own >> 8, p.own >> 16, p.dst, p.dst >> 8, p.dst >> 16].map((x) => x & 0xFF), 3); },
		(p) => typeof p.csf === "boolean" && (p.code === DPMR_CODE_AUTO || isInt(p.code, 0, 63)) &&
			isInt(p.own, 0, DPMR_ID_MAX) && isInt(p.dst, 0, DPMR_ID_MAX)) },
];

// The 32 dPMR446 channels (ETSI TS 102 490): 446.003125 MHz and on every 6.25 kHz. A dPMR channel on one of them
// is fixed: its frequencies and mode aren't edited (the radio gives them; TX on the same frequency)
export const DPMR446_FIRST = 446003125, DPMR446_STEP = 6250, DPMR446_COUNT = 32;
export const dpmr446Index = (hz) => {
	const n = (hz - DPMR446_FIRST) / DPMR446_STEP;
	return Number.isInteger(n) && n >= 0 && n < DPMR446_COUNT ? n : -1;
};
export const fixedDpmr = (c) => c?.kind === 10 && dpmr446Index(c.rxHz) >= 0;
// In the PMR446 band (446.0 to 446.2 MHz) but off a dPMR446 channel, or transmitting on another frequency
export const dpmr446Bad = (c) => c?.kind === 10 && c.rxHz >= 446000000 && c.rxHz <= 446200000 &&
	(dpmr446Index(c.rxHz) < 0 || (!c.rxOnly && c.txHz !== c.rxHz));

for (const row of NK_KEYS) if (OLD[row.name]) Object.assign(row, moved(row, ...OLD[row.name]));

export const nkSame = (a, b) => a === b || (a != null && b != null && JSON.stringify(a) === JSON.stringify(b));
