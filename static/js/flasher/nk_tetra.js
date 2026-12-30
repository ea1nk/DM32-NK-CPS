// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 EA1NK
// TETRA voice for DM32-NK's TETRA images, in the browser: the speech codebooks of ETSI's EN 300 395-2 archive (the
// .zip the user downloads from ETSI and picks here) written into the room the image keeps for them. A port of the
// firmware's tools/tetra_tables.py (M17Forge contributors, GPL-3.0-or-later) and tools/fork/tetra_voice.py: only the
// tables' numbers are read, no ETSI code, and nothing leaves the user's computer. The tables are ETSI's: an image with
// them is for the user's own radio, not to pass on. The layout is tetra_tables_t's (core/tetra/tetra_acelp.h).
import { unzip } from "./zip.js?v=9d89568e6b";
import { crc32 } from "./bytes.js?v=b13dcbcbc9";

export const ETSI_URL = "https://www.etsi.org/deliver/etsi_en/300300_300399/30039502/01.03.03_60/en_30039502v010303p0.zip";
// The archives whose tables are known to be the right ones (both hold the same)
const KNOWN = {
	"1fe18c4773c8ccb52ef23ca5b4a0b0841b38d54ddd5d9c7d86eb8b060f132f39": "V1.3.1",
	"06fa7611fc92d46a2c0fb173aa3e007dc80a0c3f03b94eb8ed181c9b7e5f3034": "V1.3.3",
};
const MAGIC = 0x54545443, VERSION = 1;
const TABLES = [["C-CODE/CLSP_334.TAB", "dico1_clsp", 256 * 3], ["C-CODE/CLSP_334.TAB", "dico2_clsp", 512 * 3],
	["C-CODE/CLSP_334.TAB", "dico3_clsp", 512 * 4], ["C-CODE/ENER_QUA.TAB", "t_qua_ener", 64 * 2]];
const BODY = 2 * TABLES.reduce((n, t) => n + t[2], 0);
const MIN_CHANGED = 8000;	// the tables are about 8.9 KB of an empty block: fewer changed bytes means they did not go in

export class TetraError extends Error {}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (bytes) => hex(await crypto.subtle.digest("SHA-256", bytes));

// The numbers of `static Word16 name[...] = { ... };`, each a literal or a product of two ("16231 * 2")
export function parseTable(text, name, count) {
	const clean = text.replace(/\/\*[\s\S]*?\*\//g, " ");
	const m = new RegExp(`\\b${name}\\s*\\[[^\\]]*\\]\\s*=\\s*\\{([\\s\\S]*?)\\}\\s*;`).exec(clean);
	if (!m) throw new TetraError(`${name} is not in the archive`);
	const out = m[1].split(",").map((e) => e.trim()).filter(Boolean).map((e) => {
		const p = /^(-?\d+)(?:\s*\*\s*(\d+))?$/.exec(e);
		if (!p) throw new TetraError(`${name}: ${e} is not a number`);
		return Number(p[1]) * Number(p[2] ?? 1);
	});
	if (out.length !== count || out.some((n) => n < -32768 || n > 32767)) throw new TetraError(`${name}: not ${count} 16-bit numbers`);
	return out;
}

// The block tetra_tables_t describes, from ETSI's .zip: {block, edition}
export async function tablesFromArchive(zipBytes) {
	const edition = KNOWN[await sha256(zipBytes)];
	if (!edition) throw new TetraError("not one of ETSI's EN 300 395-2 archives (V1.3.1, V1.3.3)");
	const files = await unzip(zipBytes);
	const body = new Uint8Array(BODY);
	const v = new DataView(body.buffer);
	let at = 0;
	for (const [member, name, n] of TABLES) {
		const data = files.get(member);
		if (!data) throw new TetraError(`${member} is not in the archive`);
		for (const x of parseTable(new TextDecoder("ascii").decode(data), name, n)) v.setInt16((at++) * 2, x, true);
	}
	const block = new Uint8Array(16 + BODY);
	const h = new DataView(block.buffer);
	[MAGIC, VERSION, BODY, crc32(body)].forEach((x, i) => h.setUint32(4 * i, x >>> 0, true));
	block.set(body, 16);
	return { block, edition };
}

// Where an image keeps room for the tables: their header with erased bytes after it, or tables already there
export function tablesRoom(image) {
	const v = new DataView(image.buffer, image.byteOffset, image.byteLength);
	const found = [];
	for (let at = 0; at + 16 + BODY <= image.length; at += 4) {
		if (v.getUint32(at, true) !== MAGIC || v.getUint32(at + 4, true) !== VERSION || v.getUint32(at + 8, true) !== BODY) continue;
		const body = image.subarray(at + 16, at + 16 + BODY);
		if (body.every((b) => b === 0xFF) || v.getUint32(at + 12, true) === crc32(body)) found.push(at);
	}
	if (found.length !== 1) throw new TetraError(found.length ? "more than one place for the TETRA tables" : "this image has no room for TETRA tables");
	return found[0];
}

// The image with the tables, and its manifest with the new SHA-256: {image, manifest, changed}
export async function withTetraVoice(image, manifest, block) {
	const out = image.slice();
	out.set(block, tablesRoom(image));
	let changed = 0;
	for (let i = 0; i < out.length; i++) if (out[i] !== image[i]) changed++;
	if (changed < MIN_CHANGED) throw new TetraError(`only ${changed} bytes changed: the tables did not go in`);
	return { image: out, manifest: { ...manifest, image: { ...manifest.image, sha256: await sha256(out) } }, changed };
}

export const hasTetra = (release) => String(release?.features ?? "").split(",").includes("TETRA");
