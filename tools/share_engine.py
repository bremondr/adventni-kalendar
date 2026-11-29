#!/usr/bin/env python3
"""Make a Godot web export use the shared engine instead of its own copy (stdlib only).

  python tools/share_engine.py 7              # games/7 -> uses games/_engine/4.7.2/
  python tools/share_engine.py 7 --dry-run    # only say what would happen
  python tools/share_engine.py 7 --version 4.7.2

Every Godot web export carries its own copy of the engine (about 40 MB of .wasm plus the .js loader and
two audio worklets), so 24 games are roughly 1 GB. The engine files are identical for every game made
with the same Godot version and the same export template, so they can live once in
games/_engine/<version>/ (named godot.js, godot.wasm, godot.audio.worklet.js,
godot.audio.position.worklet.js) while each game keeps only its own index.html and .pck (and icons).

What the script does for the export in games/<N>/ (any file prefix: index.*, advent-calendar.* ...):
  1. reads GODOT_CONFIG in games/<N>/index.html to find the export's file prefix,
  2. if games/_engine/<version>/ is empty, moves the game's engine files there (the first game defines
     the shared engine); otherwise requires them to be byte for byte identical to the shared ones and
     refuses (changing nothing) if they are not: that game was exported with another Godot version or
     template, and stays standalone,
  3. deletes the game's own copies, and rewrites index.html so that `<script src>`, `executable` and
     the `fileSizes` key point to the shared engine, and `mainPack` to the game's own .pck.

Nothing about the file names is hard-coded in the calendar or in build.py: games/<N>/index.html is still
a self-contained page, it just loads the engine from ../_engine/<version>/. It is safe to run twice.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_VERSION = "4.7.2"
CONFIG_RE = re.compile(r"const GODOT_CONFIG = (\{.*?\});")
# suffix of the export's file -> name in the shared engine folder
ENGINE_SUFFIXES = {".js": "godot.js", ".wasm": "godot.wasm",
                   ".audio.worklet.js": "godot.audio.worklet.js",
                   ".audio.position.worklet.js": "godot.audio.position.worklet.js"}
REQUIRED = {".js", ".wasm"}


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def read_config(html: str):
    m = CONFIG_RE.search(html)
    if not m:
        return None, None
    return m, json.loads(m.group(1))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("day", type=int, help="day number (games/<day>/)")
    parser.add_argument("--version", default=DEFAULT_VERSION, help=f"Godot version of the shared engine (default {DEFAULT_VERSION})")
    parser.add_argument("--root", default=str(ROOT), help="repository root (for tests)")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    game = root / "games" / str(args.day)
    engine = root / "games" / "_engine" / args.version
    index = game / "index.html"
    if not index.is_file():
        print(f"{index} not found", file=sys.stderr)
        return 1
    with index.open(encoding="utf-8", newline="") as fh:
        html = fh.read()
    m, config = read_config(html)
    if config is None:
        print("games/%d/index.html has no GODOT_CONFIG: not a Godot web export" % args.day, file=sys.stderr)
        return 1
    executable = config["executable"]
    if "_engine/" in executable:
        print(f"games/{args.day} already uses a shared engine ({executable}); nothing to do")
        return 0

    own = {}
    for suffix, shared_name in ENGINE_SUFFIXES.items():
        f = game / f"{executable}{suffix}"
        if f.is_file():
            own[suffix] = f
    missing = [s for s in REQUIRED if s not in own]
    if missing:
        print(f"games/{args.day}: missing {', '.join(executable + s for s in missing)}", file=sys.stderr)
        return 1
    pack = config.get("mainPack") or f"{executable}.pck"
    if not (game / pack).is_file():
        print(f"games/{args.day}: missing {pack}", file=sys.stderr)
        return 1

    # Compare with (or define) the shared engine before touching anything.
    defining = not any((engine / name).exists() for name in ENGINE_SUFFIXES.values())
    if not defining:
        for suffix, f in own.items():
            shared = engine / ENGINE_SUFFIXES[suffix]
            if not shared.is_file():
                print(f"shared engine lacks {shared.relative_to(root).as_posix()}; this game has {f.name}. "
                      "Not changed.", file=sys.stderr)
                return 1
            if sha256(shared) != sha256(f):
                print(f"{f.name} differs from {shared.relative_to(root).as_posix()}: this export is not from the "
                      f"same Godot version/template (4.7.2, release, threads off, no extensions). Not changed; "
                      "the game stays standalone.", file=sys.stderr)
                return 1
    rel_engine = "../_engine/" + args.version
    print(("defining" if defining else "joining") + f" shared engine games/_engine/{args.version}/ with games/{args.day}")
    if args.dry_run:
        print("dry run: nothing changed")
        return 0

    # 1. engine files
    if defining:
        engine.mkdir(parents=True, exist_ok=True)
    for suffix, f in own.items():
        if defining:
            shutil.move(str(f), str(engine / ENGINE_SUFFIXES[suffix]))
        else:
            f.unlink()
    # 2. index.html
    sizes = config.get("fileSizes", {})
    config["fileSizes"] = {f"{rel_engine}/godot.wasm" if key == f"{executable}.wasm" else key: value
                           for key, value in sizes.items()}
    config["executable"] = f"{rel_engine}/godot"
    config["mainPack"] = pack
    new_config = json.dumps(config, separators=(",", ":"), ensure_ascii=False)
    new_html = html[:m.start(1)] + new_config + html[m.end(1):]  # offsets are valid only before other edits
    script_old = f'src="{executable}.js"'
    if script_old not in new_html:
        print(f"warning: {script_old} not found in index.html; adjust the script tag by hand", file=sys.stderr)
    new_html = new_html.replace(script_old, f'src="{rel_engine}/godot.js"')
    with index.open("w", encoding="utf-8", newline="") as fh:
        fh.write(new_html)
    print(f"games/{args.day}/index.html now loads the engine from {rel_engine}/godot.*; "
          f"removed {len(own)} engine file(s) from the game")
    return 0


if __name__ == "__main__":
    sys.exit(main())
