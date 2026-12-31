// SPDX-License-Identifier: MIT
// Copyright (c) 2026 EA1NK
// DM32-NK's settings keys through the editor's model: an image without them reads null and encodes byte for byte; a
// value set writes only its key, reads back the same, and keeps a longer stored value's extra bytes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { CodeplugImage } from "../static/js/codeplug/image.js";
import { decode, encode } from "../static/js/codeplug/model.js";
import { decodeArea, dedupe, getValue } from "../static/js/codeplug/kv.js";

const SAMPLE = new URL("../build/muestra.bin", import.meta.url);

function image() {
	return existsSync(SAMPLE) ? CodeplugImage.from(new Uint8Array(readFileSync(SAMPLE))) : CodeplugImage.blank();
}
const entries = (img) => dedupe(decodeArea(img.bytes).entries);

test("an untouched codeplug encodes as it was", () => {
	const img = image();
	const m = decode(img);
	const out = encode(m);
	assert.deepEqual(entries(out).map((e) => [e.key, [...e.value]]), entries(img).map((e) => [e.key, [...e.value]]));
});

test("POCSAG: set, written as its own key only, read back", () => {
	const img = image();
	const m = decode(img);
	m.general = { ...m.general, pocsag: { ric: 2097151, to: 1234567, rate: 2, fn: 0 } };
	const out = encode(m);
	assert.deepEqual([...getValue(entries(out), 0x3005)], [0x1F, 0xFF, 0xFF, 0x12, 0xD6, 0x87, 2, 0]);
	const before = new Map(entries(img).map((e) => [e.key, [...e.value]]));
	const after = new Map(entries(out).map((e) => [e.key, [...e.value]]));
	for (const [k, v] of after) if (k !== 0x3005) assert.deepEqual(v, before.get(k), `key 0x${k.toString(16)}`);
	assert.deepEqual(decode(out).general.pocsag, { ric: 2097151, to: 1234567, rate: 2, fn: 0 });
	// cleared: the key goes, the radio keeps its own
	const m2 = decode(out);
	m2.general = { ...m2.general, pocsag: null };
	assert.equal(getValue(entries(encode(m2)), 0x3005), null);
});

// Set a value, encode, and return the area's entries and the model read back
function roundTrip(name, value) {
	const img = image();
	const m = decode(img);
	m.general = { ...m.general, [name]: value };
	const out = encode(m);
	return { before: entries(img), after: entries(out), back: decode(out).general[name] };
}
const changedKeys = (before, after) => {
	const a = new Map(before.map((e) => [e.key, e.value.join()])), b = new Map(after.map((e) => [e.key, e.value.join()]));
	return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort((x, y) => x - y);
};

test("NXDN status, D-STAR suffix and options, M17 text, dPMR: bytes as the firmware stores them", () => {
	const cases = [
		["nxdnStatus", { opts: 1, status: 42, unit: 0x1234 }, 0x3003, [1, 42, 0x12, 0x34]],
		["dstarSuffix", "ID92", 0x000B, [0x49, 0x44, 0x39, 0x32]],
		["dstarOpts", { opts: 0x0B, csql: 17 }, 0x3001, [0x0B, 17]],
		["m17Text", "EA1NK DM-32UV", 0x3004, [...Buffer.from("EA1NK DM-32UV")]],
		["dpmr", { csf: true, code: 5, own: 2140001, dst: 255 }, 0x0A0A, [1, 1, 5, 0x61, 0xA7, 0x20, 0xFF, 0, 0]],
	];
	for (const [name, value, key, bytes] of cases) {
		const { before, after, back } = roundTrip(name, value);
		assert.deepEqual([...getValue(after, key)], bytes, name);
		assert.deepEqual(changedKeys(before, after), [key], name);
		assert.deepEqual(back, value, name);
	}
});

test("D-STAR messages: the memories and the message sent, together", () => {
	const texts = ["CQ DE EA1NK", "QRV 434.425", "", "", ""];
	const { before, after, back } = roundTrip("dstarMsgs", { active: 1, texts });
	const msgs = getValue(after, 0x3000);
	assert.equal(msgs.length, 102);
	assert.deepEqual([msgs[0], msgs[1]], [1, 1]);
	assert.equal(Buffer.from(msgs.subarray(22, 33)).toString(), "QRV 434.425");
	assert.equal(Buffer.from(getValue(after, 0x0A09)).toString(), "QRV 434.425");
	assert.deepEqual(back, { active: 1, texts });
	// none sent: the message key goes, the memories stay
	const m = decode(encode(Object.assign(decode(image()), {})));
	m.general = { ...m.general, dstarMsgs: { active: 0xFF, texts } };
	const out = entries(encode(m));
	assert.equal(getValue(out, 0x0A09), null);
	assert.ok(getValue(out, 0x3000));
	assert.ok(before);
});

test("dPMR446: the 32 fixed channels, and what validate refuses", async () => {
	const { dpmr446Index, fixedDpmr, dpmr446Bad } = await import("../static/js/codeplug/nk_keys.js");
	assert.equal(dpmr446Index(446003125), 0);
	assert.equal(dpmr446Index(446196875), 31);
	assert.equal(dpmr446Index(446203125), -1);
	assert.equal(dpmr446Index(446006250), -1);
	assert.ok(fixedDpmr({ kind: 10, rxHz: 446009375 }));
	assert.ok(!fixedDpmr({ kind: 0, rxHz: 446009375 }));
	assert.ok(!fixedDpmr({ kind: 10, rxHz: 433475000 }));
	assert.ok(dpmr446Bad({ kind: 10, rxHz: 446100000, txHz: 446100000 }));
	assert.ok(dpmr446Bad({ kind: 10, rxHz: 446009375, txHz: 446015625, rxOnly: false }));
	assert.ok(!dpmr446Bad({ kind: 10, rxHz: 446009375, txHz: 446009375, rxOnly: false }));
	// the sample's 32 channels pass
	const m = decode(image());
	assert.deepEqual(m.channels.filter(dpmr446Bad).map((c) => c.name), []);
});

test("dPMR channel block: addresses as the firmware converts them, the sample's blocks kept, edits written", async () => {
	const { dpmrAir, dpmrText, decodeDpmr, encodeDpmr } = await import("../static/js/codeplug/mode_dpmr.js");
	// dpmr_isf_address, dpmr_b2_address (annex A): ISF n<<16|0xFFFF; CSF three base-10 then four base-11 digits
	assert.equal(dpmrAir("5", false), 0x05FFFF);
	assert.equal(dpmrAir("256", false), 0);
	assert.equal(dpmrAir("2140001", true), 214 * 14641 + 1);
	assert.equal(dpmrAir("214****", true), 0);
	assert.equal(dpmrAir("214****", true, true), 214 * 14641 + 10 * 1331 + 10 * 121 + 10 * 11 + 10);
	assert.equal(dpmrAir("*******", true, true), 0xF833A6);
	assert.equal(dpmrAir("3******", true, true), 0xF8339C + 3);
	assert.equal(dpmrAir("1000000", true), 0);
	for (const s of ["2140001", "214****", "*******", "3******", "0000001"]) assert.equal(dpmrText(dpmrAir(s, true, true), true), s);
	// a block: ISF, code 1, own 5, to 1 (the sample's channel 532)
	const b = Uint8Array.from([1, 0, 1, 255, 255, 5, 255, 255, 1, 0]);
	assert.deepEqual(decodeDpmr(b), { csf: false, code: 1, own: "5", dst: "1", groups: "" });
	assert.deepEqual([...encodeDpmr(decodeDpmr(b))], [...b]);
	const csf = encodeDpmr({ csf: true, code: 0xFF, own: "2140001", dst: "214****", groups: "2149999, 2140000" });
	assert.equal(csf.length, 16);
	assert.deepEqual(decodeDpmr(csf), { csf: true, code: 0xFF, own: "2140001", dst: "214****", groups: "2149999, 2140000" });
	assert.equal(encodeDpmr({ csf: false, code: 0xFF, own: "", dst: "", groups: "" }).length, 0);
	// through the model: a TX flag and block written for an edited channel, the others untouched
	const img = image();
	const m = decode(img);
	const c = m.channels.find((x) => x.kind === 10 && x.number === 532);
	if (!c) return;	// no sample codeplug
	c.params = { ...c.params, csf: true, own: "2140001", dst: "2149999", groups: "2140000" };
	const out = encode(m);
	const back = decode(out).channels.find((x) => x.number === 532);
	assert.deepEqual(back.params, { csf: true, code: 1, own: "2140001", dst: "2149999", groups: "2140000" });
	assert.equal(back.tagTx, true);
	assert.deepEqual(changedKeys(entries(img), entries(out)), [0x0400 + 531]);
});

test("records read as the firmware takes them: out-of-range values normalized, so nothing blocks a write", async () => {
	const { NK_KEYS } = await import("../static/js/codeplug/nk_keys.js");
	const row = (n) => NK_KEYS.find((r) => r.name === n);
	const at = (key, bytes) => [{ key, value: Uint8Array.from(bytes) }];
	assert.deepEqual(row("pocsag").read(at(0x3005, [0xFF, 0xFF, 0xFF, 0, 0, 5, 9, 7])), { ric: 0, to: 5, rate: 1, fn: 3 });
	assert.deepEqual(row("nxdnStatus").read(at(0x3003, [1, 2, 0, 0])), { opts: 1, status: 2, unit: 1 });
	assert.deepEqual(row("nxdnStatus").read(at(0x3003, [1, 2, 0xFF, 0xFF])), { opts: 1, status: 2, unit: 1 });
	assert.deepEqual(row("dstarOpts").read(at(0x3001, [3, 0xFF])), { opts: 3, csql: 0 });
	assert.deepEqual(row("dstarOpts").read(at(0x3001, [3])), { opts: 3, csql: 0 });
	for (const n of ["pocsag", "nxdnStatus", "dstarOpts"]) assert.ok(row(n).valid(row(n).read(at(row(n).keys[0], [0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]))), n);
});

test("TETRA voice in the browser: the tables' room found and filled, as tools/tetra_tables.py does (synthetic data)", async () => {
	const { parseTable, tablesRoom, withTetraVoice, tablesFromArchive } = await import("../static/js/flasher/nk_tetra.js");
	const { crc32 } = await import("../static/js/flasher/bytes.js");
	assert.deepEqual(parseTable("static Word16 t[4] = { 1, -2, /* 9, */ 3 * 2,\n 4 };", "t", 4), [1, -2, 6, 4]);
	const BODY = 8960, head = (crc) => { const b = new Uint8Array(16), v = new DataView(b.buffer); [0x54545443, 1, BODY, crc].forEach((x, i) => v.setUint32(4 * i, x >>> 0, true)); return b; };
	const body = Uint8Array.from({ length: BODY }, (_, i) => i & 0xFF);
	const block = new Uint8Array([...head(crc32(body)), ...body]);
	const empty = new Uint8Array([...head(0xFFFFFFFF), ...new Uint8Array(BODY).fill(0xFF)]);
	const img = new Uint8Array([...new Uint8Array(400).fill(0x11), ...empty, ...new Uint8Array(100).fill(0x22)]);
	assert.equal(tablesRoom(img), 400);
	const r = await withTetraVoice(img, { image: { sha256: "x" } }, block);
	assert.deepEqual(r.image.subarray(400, 400 + block.length), block);
	assert.equal(r.manifest.image.sha256.length, 64);
	assert.equal(tablesRoom(r.image), 400);	// tables already there: the same place
	assert.throws(() => tablesRoom(new Uint8Array(400 + empty.length - 1).fill(0x11)));
	await assert.rejects(tablesFromArchive(new Uint8Array([1, 2, 3])));	// not one of ETSI's archives
});

test("keys moved to 0x3000: an old key of ours is read and moved on save, one of lyra's options is left alone", async () => {
	const { NK_KEYS } = await import("../static/js/codeplug/nk_keys.js");
	const { setValue } = await import("../static/js/codeplug/kv.js");
	const row = (n) => NK_KEYS.find((r) => r.name === n);
	const v = (bytes) => Uint8Array.from(bytes);
	// a radio with firmware from before the move: DM32-NK's values at the old keys
	const old = [
		{ key: 0x000D, value: v([0x19, 23]) }, { key: 0x000F, value: v([1, 5, 0x07, 0xD1]) },
		{ key: 0x0010, value: v([...Buffer.from("HOLA")]) }, { key: 0x0011, value: v([0x1E, 0x84, 0xF8, 0x1E, 0x84, 0xF9, 1, 3]) },
	];
	assert.deepEqual(row("dstarOpts").read(old), { opts: 0x19, csql: 23 });
	assert.deepEqual(row("nxdnStatus").read(old), { opts: 1, status: 5, unit: 2001 });
	assert.equal(row("m17Text").read(old), "HOLA");
	assert.deepEqual(row("pocsag").read(old), { ric: 2000120, to: 2000121, rate: 1, fn: 3 });
	const w = row("m17Text").write("ADIOS", old);
	assert.deepEqual([...w.get(0x3004)], [...Buffer.from("ADIOS")]);
	assert.deepEqual([...w.get(0x0010)], [...Buffer.from("ADIOS")]);	// the old firmware still sees it
	assert.deepEqual([...row("m17Text").clear(old)].map(([k]) => k).sort((a, b) => a - b), [0x0010, 0x3004]);
	// lyra's options at those numbers: splash seconds, FM busy, TMO lock, a printable quick message
	const lyra = [
		{ key: 0x000D, value: v([5]) }, { key: 0x000F, value: v([1]) }, { key: 0x0010, value: v([1]) },
		{ key: 0x0011, value: v([...Buffer.from("QRV 2M!!")]) },
	];
	for (const n of ["dstarOpts", "nxdnStatus", "m17Text", "pocsag"]) assert.equal(row(n).read(lyra), null, n);
	assert.equal(row("m17Text").write("X", lyra).has(0x0010), false);	// hers stays
	assert.equal(row("m17Text").clear(lyra).has(0x0010), false);
	// an old value of ours wins over a new one, as the firmware moves it over
	const both = setValue(old, 0x3004, v([...Buffer.from("NUEVO")]));
	assert.equal(row("m17Text").read(both), "HOLA");
	// a radio already moved: only the new key, written alone
	const moved = [{ key: 0x3004, value: v([...Buffer.from("HOLA")]) }];
	assert.deepEqual([...row("m17Text").write("X", moved).keys()], [0x3004]);
});

test("TETRA cell lock at 0x3006: 1 when on, no key when off, as the radio writes it", () => {
	const on = roundTrip("tmoLock", true);
	assert.deepEqual([...getValue(on.after, 0x3006)], [1]);
	assert.deepEqual(changedKeys(on.before, on.after), [0x3006]);
	assert.equal(on.back, true);
	const m = decode(encode(Object.assign(decode(image()), {})));
	m.general = { ...m.general, tmoLock: null };
	assert.equal(getValue(entries(encode(m)), 0x3006), null);
});
