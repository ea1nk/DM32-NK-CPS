#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 EA1NK
"""Point the flasher at a DM32-NK release: downloads its images and manifests from GitHub (ea1nk/DM32-NK, with gh),
checks them against the release's SHA256SUMS and their manifests, refuses anything that carries or reaches the AMBE
codec, copies them into firmware/dm32/ (removing the old ones) and rewrites data/releases.json and
firmware/dm32/SHA256SUMS. Each image is one choice of the flasher's firmware list (preset): the plain image is
"full" (P25), the -eu one "eu" (TETRA), a -universal one "universal".

    python3 tools/nk_firmware.py [tag]        (default: the latest release)
    python3 tools/nk_firmware.py --dir DIR    (manifests and images already downloaded)

Based on lyra XE1POC's tools/set_firmware.py (MIT) for her site.
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / "firmware" / "dm32"
REPO = "ea1nk/DM32-NK"
PRESETS = {"": "full", "-eu": "eu", "-universal": "universal"}	# the version's suffix: the flasher's choice
STAMP = re.compile(r'(<p class="build-stamp">.*?</a>) · [^<]* · <time datetime="[^"]*">[^<]*</time></p>')
PAGES = ("flash/index.html", "codeplug/index.html", "en/flash/index.html", "en/codeplug/index.html")


def sha256(data):
	return hashlib.sha256(data).hexdigest()


def read_release(man_path, sums):
	m = json.loads(man_path.read_text())
	if m.get("format") != "rfoundry-release/1" or m.get("board") != "dm32":
		sys.exit(f"{man_path.name}: not a DM-32 rfoundry-release/1 manifest")
	name = m["image"]["file"]
	image = (man_path.parent / name).read_bytes()
	if len(image) != m["image"]["size"] or sha256(image) != m["image"]["sha256"]:
		sys.exit(f"{name} doesn't match its manifest")
	for f, data in ((name, image), (man_path.name, man_path.read_bytes())):
		if sums.get(f) != sha256(data):
			sys.exit(f"{f} doesn't match the release's SHA256SUMS")
	end = int(m["ranges"][0]["addr"], 16) + len(image)
	if m["codec"]["included"] or "codec" in name or any(end > int(w["addr"], 16) for w in m["codec"]["windows"]):
		sys.exit(f"refused: {name} would carry or reach the codec")
	suffix = next((s for s in sorted(PRESETS, key=len, reverse=True) if s and m["version"].endswith(s)), "")
	base = name[:-len(".bin")]
	entry = {"board": "dm32", "variant": m.get("variant", "full"), "preset": PRESETS[suffix], "version": m["version"],
		 "name": "DM32-NK " + m["version"], "git": m.get("git"), "git_time": m.get("git_time"),
		 "features": m.get("features", ""), "off": m.get("off"),
		 "image": "firmware/dm32/" + name, "manifest": f"firmware/dm32/{base}.json", "size": len(image), "sha256": sha256(image)}
	return entry, man_path.read_bytes(), image


def download(tag, into):
	args = ["gh", "release", "download", "-R", REPO, "-D", str(into), "-p", "rfoundry-dm32-*", "-p", "SHA256SUMS"]
	subprocess.run(args + ([tag] if tag else []), check=True)


def stamp_pages(entry):
	import datetime
	when = datetime.datetime.fromtimestamp(entry["git_time"] or 0, datetime.timezone.utc)
	stamp = f' · DM32-NK {entry["version"]} · <time datetime="{when:%Y-%m-%dT%H:%MZ}">{when:%Y-%m-%d %H:%M UTC}</time></p>'
	for page in PAGES:
		p = ROOT / page
		text, n = STAMP.subn(lambda m: m[1] + stamp, p.read_text(), count=1)
		if n == 1:
			p.write_text(text)


def main():
	ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
	ap.add_argument("tag", nargs="?", help="release tag, e.g. v2026.12.30-8e5602dc (default: latest)")
	ap.add_argument("--dir", type=Path, help="use these downloaded files instead of GitHub")
	args = ap.parse_args()
	with tempfile.TemporaryDirectory() as tmp:
		src = args.dir or Path(tmp)
		if not args.dir:
			download(args.tag, src)
		sums = {}
		for line in (src / "SHA256SUMS").read_text().splitlines():
			if line.strip():
				h, f = line.split(maxsplit=1)
				sums[f.lstrip("*")] = h
		releases = [read_release(p, sums) for p in sorted(src.glob("rfoundry-dm32-*.json"))]
		if not releases:
			sys.exit("no manifests in the release")
		releases.sort(key=lambda r: list(PRESETS.values()).index(r[0]["preset"]))
		if len({e["preset"] for e, _, _ in releases}) != len(releases) or len({e["git"] for e, _, _ in releases}) != 1:
			sys.exit("expected one image per choice, all from the same commit")
		DIR.mkdir(parents=True, exist_ok=True)
		for old in DIR.glob("rfoundry-dm32-*"):
			old.unlink()
		lines = []
		for entry, manifest, image in releases:
			(ROOT / entry["image"]).write_bytes(image)
			(ROOT / entry["manifest"]).write_bytes(manifest)
			lines += [f"{entry['sha256']}  {Path(entry['image']).name}", f"{sha256(manifest)}  {Path(entry['manifest']).name}"]
		(DIR / "SHA256SUMS").write_text("\n".join(lines) + "\n")
	(ROOT / "data" / "releases.json").write_text(json.dumps({"releases": [e for e, _, _ in releases]}, indent=1, ensure_ascii=False) + "\n")
	stamp_pages(releases[0][0])
	print(f"{releases[0][0]['git']}: " + ", ".join(f"{e['preset']} {e['version']}" for e, _, _ in releases))


if __name__ == "__main__":
	main()
