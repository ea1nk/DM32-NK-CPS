// SPDX-License-Identifier: MIT
// Copyright (c) 2026 EA1NK
// DM32-NK's touches over lyra's editor that CSS alone can't make: each cell of a table's mode column gets data-nk-mode
// (its text, lower case) and each frequency cell data-nk-freq, so nk.css can colour them. Reads the header row's labels;
// changes nothing the editor reads.
const MODE = /^(modo|mode)$/i;
const FREQ = /mhz/i;

function mark(table) {
	const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
	const mode = heads.findIndex((h) => MODE.test(h));
	const freqs = heads.map((h, i) => (FREQ.test(h) ? i : -1)).filter((i) => i >= 0);
	if (mode < 0 && !freqs.length) return;
	for (const row of table.tBodies[0]?.rows ?? []) {
		const c = row.cells[mode];
		if (c && !c.querySelector("select, input")) {
			const v = c.textContent.trim().toLowerCase().split(/[\s(]/)[0];	// "AM (solo recepción)": am
			if (c.dataset.nkMode !== v) c.dataset.nkMode = v;
		}
		for (const i of freqs) if (row.cells[i] && !("nkFreq" in row.cells[i].dataset)) row.cells[i].dataset.nkFreq = "";
	}
}

let queued = false;
new MutationObserver(() => {
	if (queued) return;
	queued = true;
	requestAnimationFrame(() => {
		queued = false;
		document.querySelectorAll("table.grid").forEach(mark);
	});
}).observe(document.body, { childList: true, subtree: true, characterData: true });
