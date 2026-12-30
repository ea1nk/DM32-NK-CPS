// SPDX-License-Identifier: MIT
// Copyright (c) 2026 EA1NK
// The dPMR mode module of DM32-NK's Codeplug Editor: kind 10 on the channel-mode layer (channelmodes.js), with the
// channel's own parameter block as the firmware keeps it (core/nxdn/dpmr_codeplug.c, dpmr_conv_*): version 1, flags
// (bit 0 CSF), the channel code (0 to 63, 0xFF automatic), our air address and the destination's (3 octets each, low
// first), the number of talkgroups and 3 octets each. No block: the channel uses the radio-wide dPMR settings (Radio >
// Modes > dPMR). The editor holds the addresses as the radio shows them (dpmr_address_text): a Common ID 1 to 255
// (ISF) or seven characters (CSF, '*' in the last four of a destination); the air form follows TS 102 490 annex A.

export const DPMR_GROUPS_MAX = 16, DPMR_CODE_AUTO = 0xFF;
const HEAD = 10;
const ID_ALL = 0xF833A6;	// CSF "*******"
const PREFIX_ALL = 0xF8339C;	// CSF "d******": all of prefix d

const rd24 = (b, o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
const wr24 = (b, o, v) => { b[o] = v & 0xFF; b[o + 1] = (v >> 8) & 0xFF; b[o + 2] = (v >> 16) & 0xFF; };

// An address as typed to air (dpmr_address_parse): 0 when it isn't one. wild: '*' allowed (a CSF destination)
export function dpmrAir(text, csf, wild = false) {
	const s = String(text ?? "").trim();
	if (!csf) {
		if (!/^\d{1,3}$/.test(s) || +s < 1 || +s > 255) return 0;
		return ((+s << 16) | 0xFFFF) >>> 0;
	}
	if (s.length !== 7) return 0;
	if (s.slice(1) === "******") {
		if (!wild) return 0;
		if (/\d/.test(s[0])) return PREFIX_ALL + +s[0];
		return s[0] === "*" ? ID_ALL : 0;
	}
	let id = 0, zeros = true;
	for (let i = 0; i < 7; i++) {
		const base = i >= 3 ? 11 : 10;
		let d;
		if (/\d/.test(s[i])) d = +s[i];
		else if (s[i] === "*" && i >= 3 && wild) d = 10;
		else return 0;
		zeros = zeros && (i === 0 || d === 0);
		id = id * base + d;
	}
	return zeros ? 0 : id;	// A.3.3.4: 0000000, 1000000 ... 9000000 aren't addresses
}

// An air address as the radio shows it (dpmr_address_text): "" when none or not one
export function dpmrText(air, csf) {
	if (!air) return "";
	if (!csf) return (air & 0xFFFF) === 0xFFFF ? String(air >>> 16) : "";
	if (air >= PREFIX_ALL && air <= ID_ALL) return air === ID_ALL ? "*******" : `${air - PREFIX_ALL}******`;
	if (air >= 14641000) return "";
	const d = [];
	for (let i = 6, v = air; i >= 0; i--) {
		const base = i >= 3 ? 11 : 10;
		d[i] = v % base;
		v = Math.floor(v / base);
	}
	return d.map((x) => (x === 10 ? "*" : String(x))).join("");
}

const splitGroups = (s) => String(s ?? "").split(/[\s,;]+/).filter(Boolean);
const NONE = () => ({ csf: false, code: DPMR_CODE_AUTO, own: "", dst: "", groups: "" });

// The block's bytes into the editor's fields; one that can't be read (another version, a wrong length) shows as none
// with bad set, and is kept as stored until a field changes
export function decodeDpmr(b) {
	if (!b || !b.length) return NONE();
	const n = b[9];
	if (b.length < HEAD || b[0] !== 1 || (b[1] & ~1) || n > DPMR_GROUPS_MAX || b.length !== HEAD + 3 * n) return { ...NONE(), bad: true };
	const csf = (b[1] & 1) !== 0;
	const groups = Array.from({ length: n }, (_, i) => dpmrText(rd24(b, HEAD + 3 * i), true));
	return { csf, code: b[2], own: dpmrText(rd24(b, 3), csf), dst: dpmrText(rd24(b, 6), csf), groups: csf ? groups.join(", ") : "" };
}

// The fields as a block; no own ID: no block (the radio-wide settings). Fields that can't be stored give the block
// as it was (validate says why)
export function encodeDpmr(p, prev = null) {
	if (!p.own) return new Uint8Array(0);
	const own = dpmrAir(p.own, p.csf), dst = p.dst ? dpmrAir(p.dst, p.csf, true) : 0;
	const groups = p.csf ? splitGroups(p.groups).map((g) => dpmrAir(g, true)) : [];
	if (!own || (p.dst && !dst) || groups.some((g) => !g) || groups.length > DPMR_GROUPS_MAX) return prev ?? new Uint8Array(0);
	const b = new Uint8Array(HEAD + 3 * groups.length);
	b[0] = 1;
	b[1] = p.csf ? 1 : 0;
	b[2] = p.code;
	wr24(b, 3, own);
	wr24(b, 6, dst);
	b[9] = groups.length;
	groups.forEach((g, i) => wr24(b, HEAD + 3 * i, g));
	return b;
}

export const dpmrKind = {
	id: 10,
	feature: "DPMR",
	systemType: null,
	contacts: false,
	ownFreqs: true,
	defaultTx: true,
	recordFields: [],
	flags: {},
	newParams: NONE,
	decode: decodeDpmr,
	encode: encodeDpmr,
	fields: () => [
		{ key: "csf", label: "editor.nk.dpmr_addressing", type: "select", options: () => [[false, "ISF"], [true, "CSF"]] },
		{ key: "code", label: "editor.nk.dpmr_code", type: "select",
			options: () => [[DPMR_CODE_AUTO, "editor.nk.auto"], ...Array.from({ length: 64 }, (_, i) => [i, String(i)])] },
		{ key: "own", label: "editor.nk.dpmr_own", type: "text", help: "editor.nk.dpmr_ch_own_help" },
		{ key: "dst", label: "editor.nk.dpmr_dst", type: "text", help: "editor.nk.dpmr_ch_dst_help" },
		{ key: "groups", label: "editor.nk.dpmr_groups", type: "text", help: "editor.nk.dpmr_groups_help", show: (p) => p.csf },
	],
	validate(c, p, problem) {
		if (p.bad) problem.warn("own", "nk_dpmr_block_bad");
		if (!p.own) {
			if (p.dst || splitGroups(p.groups).length) problem.err("own", "nk_dpmr_no_own");
			return;
		}
		if (!dpmrAir(p.own, p.csf)) problem.err("own", p.csf ? "nk_dpmr_csf" : "nk_dpmr_isf");
		if (p.dst && !dpmrAir(p.dst, p.csf, true)) problem.err("dst", p.csf ? "nk_dpmr_csf_wild" : "nk_dpmr_isf");
		if (p.csf) {
			const g = splitGroups(p.groups);
			if (g.length > DPMR_GROUPS_MAX) problem.err("groups", "nk_dpmr_groups_many", { max: DPMR_GROUPS_MAX });
			if (g.some((x) => !dpmrAir(x, true))) problem.err("groups", "nk_dpmr_csf");
		}
	},
};
