#!/usr/bin/env python3
"""Smoke check for the advent calendar (stdlib only).

  python tools/check.py --site _site            # after: python tools/build.py --web ... --out _site
  python tools/check.py --site _site --release  # the stricter check before going live

Verifies that
  1. every local reference (href/src/url()) in the site's HTML and CSS resolves to a file,
  2. no day is half-done (a game without its encrypted image, or the other way round),
     and every stub game is listed in placeholders.json,
  3. the themes in themes.js start at day 1 and have a palette block in calendar.css,
  4. nothing from private/ is tracked by git (this repo is public),
  5. every localStorage/sessionStorage key in calendar.js contains the year,
  6. normalizePassword() in calendar.js matches a Python reference (when node is available).
It also verifies that the engine and pack named in a Godot export's GODOT_CONFIG exist.
It also prints the size of games/ and warns (never fails) above 700 MB in total or 90 MB in one file.
With --release it also requires that the date lock is on, and that every day open today
(Prague time, or --through-day N) is complete and no longer a placeholder (placeholders.json),
plus the finale from day 24. Days that are
not open yet may be missing: the calendar is released a few days at a time.
Exit code 1 on any problem.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))  # also works with python -I
import unlock  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {".git", "private", "node_modules"}
GAMES_WARN_TOTAL_MB = 700   # GitHub recommends staying under about 1 GB per repository / Pages site
GAMES_WARN_FILE_MB = 90     # GitHub rejects files over 100 MB
REF_RE = re.compile(r"""(?:href|src)\s*=\s*["']([^"'#?][^"']*)["']|url\(\s*["']?([^"')]+)["']?\s*\)""", re.I)
problems = []


def local_target(site: Path, source: Path, ref: str):
    if ref.startswith(("data:", "http:", "https:", "//", "mailto:", "javascript:", "#", "%23")):
        return None  # fragment-only refs also come from SVG filters nested inside a data: URI
    path = unquote(urlparse(ref).path)
    if not path:
        return None
    base = site if path.startswith("/") else source.parent
    return (base / path.lstrip("/")).resolve()


def check_refs(site: Path) -> int:
    files = [p for ext in ("*.html", "*.css") for p in site.rglob(ext)
             if not SKIP_DIRS & set(p.relative_to(site).parts)]
    for f in files:
        text = f.read_text(encoding="utf-8-sig", errors="replace")
        for m in REF_RE.finditer(text):
            ref = m.group(1) or m.group(2)
            target = local_target(site, f, ref.strip())
            if target is None:
                continue
            if target.is_dir():
                target = target / "index.html"
            if not target.exists():
                problems.append(f"{f.relative_to(site)}: missing '{ref}'")
    return len(files)


def has_game(day: int) -> bool:
    return (ROOT / "games" / str(day) / "index.html").is_file()


def has_image(day: int) -> bool:
    return (ROOT / "images" / f"{day}.json").is_file()


def load_placeholders() -> dict:
    """placeholders.json lists the days whose game/image (and the finale) are still stand-ins."""
    path = ROOT / "placeholders.json"
    if not path.is_file():
        return {"games": [], "images": [], "finale": False}
    data = json.loads(path.read_text(encoding="utf-8"))
    return {"games": data.get("games", []), "images": data.get("images", []), "finale": bool(data.get("finale"))}


def check_placeholders(through: int | None):
    """A stub game (meta placeholder) must be listed; with --release no open day may still be listed."""
    ph = load_placeholders()
    for day in range(1, unlock.LAST_DAY + 1):
        index = ROOT / "games" / str(day) / "index.html"
        if index.is_file() and 'name="placeholder"' in index.read_text(encoding="utf-8-sig") and day not in ph["games"]:
            problems.append(f"games/{day} is a stub but day {day} is missing from placeholders.json 'games'")
    print(f"  placeholders left: {len(ph['games'])} games, {len(ph['images'])} images, finale: {'yes' if ph['finale'] else 'no'}")
    if through is None:
        return
    for day in range(1, through + 1):
        if day in ph["games"]:
            problems.append(f"release: day {day} is open but its game is still a placeholder")
        if day in ph["images"]:
            problems.append(f"release: day {day} is open but its image is still a placeholder")
    if through >= unlock.LAST_DAY and ph["finale"]:
        problems.append("release: all days are open but the finale is still a placeholder")


def check_content(through: int | None):
    """Rolling content check.

    Staging (through is None): a day may be missing entirely, but not half-done
    (a game without its image, or an image without its game).
    Release: every day up to `through` (the days open today) must be complete, and
    the finale from day 24. Days after that may be missing; they are only reported.
    """
    if through is None:
        for day in range(1, unlock.LAST_DAY + 1):
            if has_game(day) != has_image(day):
                what = "games/%d/index.html" % day if has_game(day) else "images/%d.json" % day
                problems.append(f"day {day} is half-done: only {what} exists")
        return
    for day in range(1, through + 1):
        if not has_game(day):
            problems.append(f"release: day {day} is open but games/{day}/index.html is missing")
        if not has_image(day):
            problems.append(f"release: day {day} is open but images/{day}.json is missing")
    if through >= unlock.LAST_DAY and not (ROOT / "messages" / "finale.json").is_file():
        problems.append("release: all days are open but messages/finale.json is missing")
    pending = [d for d in range(through + 1, unlock.LAST_DAY + 1) if not (has_game(d) and has_image(d))]
    print(f"  days open today: 1..{through}")
    if pending:
        print(f"  not ready yet, and not published yet: {', '.join(map(str, pending))}")


def check_games_size():
    """Print the size of games/ and warn when it gets close to GitHub's limits (warning only)."""
    files = [p for p in (ROOT / "games").rglob("*") if p.is_file() and p.name != ".gitkeep"]
    if not files:
        return
    sizes = {p: p.stat().st_size for p in files}
    total = sum(sizes.values()) / 1e6
    biggest = max(sizes, key=sizes.get)
    big_mb = sizes[biggest] / 1e6
    print(f"  games/: {total:.1f} MB in {len(files)} files; largest {biggest.relative_to(ROOT).as_posix()} ({big_mb:.1f} MB)")
    if total > GAMES_WARN_TOTAL_MB:
        print(f"  WARNING: games/ is {total:.0f} MB (over {GAMES_WARN_TOTAL_MB} MB); the repo and the Pages site should stay under about 1 GB")
    for path, size in sorted(sizes.items(), key=lambda kv: -kv[1]):
        if size / 1e6 > GAMES_WARN_FILE_MB:
            print(f"  WARNING: {path.relative_to(ROOT).as_posix()} is {size / 1e6:.0f} MB (over {GAMES_WARN_FILE_MB} MB; GitHub rejects files over 100 MB)")


def check_godot_games():
    """A Godot export's index.html names its engine and pack in GODOT_CONFIG; they must exist.

    Works for a standalone export (files next to index.html) and for the shared engine
    (games/_engine/<version>/, see tools/share_engine.py). Also warns when a game still carries
    its own copy of an engine that is identical to a shared one.
    """
    shared = {}
    for wasm in (ROOT / "games" / "_engine").glob("*/godot.wasm"):
        shared[wasm.stat().st_size] = wasm
    for index in sorted((ROOT / "games").glob("*/index.html")):
        text = index.read_text(encoding="utf-8-sig")
        m = re.search(r"const GODOT_CONFIG = (\{.*?\});", text)
        if not m:
            continue
        rel = index.parent.relative_to(ROOT).as_posix()
        try:
            config = json.loads(m.group(1))
        except ValueError:
            problems.append(f"{rel}/index.html: GODOT_CONFIG is not valid JSON")
            continue
        exe = config.get("executable", "")
        pack = config.get("mainPack") or f"{exe}.pck"
        needed = [f"{exe}.wasm", f"{exe}.js", pack]
        for name in needed:
            if not (index.parent / name).resolve().is_file():
                problems.append(f"{rel}: GODOT_CONFIG needs '{name}' but it does not exist")
        own = index.parent / f"{exe}.wasm"
        if "_engine" not in exe and own.is_file() and own.stat().st_size in shared:
            import filecmp
            if filecmp.cmp(own, shared[own.stat().st_size], shallow=False):
                print(f"  WARNING: {rel} carries its own copy of the shared engine; run tools/share_engine.py {index.parent.name} to save {own.stat().st_size / 1e6:.0f} MB")


def check_themes():
    text = (ROOT / "themes.js").read_text(encoding="utf-8-sig")
    found = re.findall(r'id:\s*"([^"]+)"\s*,\s*name:\s*(?:"[^"]*"|null)\s*,\s*startDay:\s*(\d+)', text)
    ids, starts = [i for i, _ in found], [int(d) for _, d in found]
    if not found or starts[0] != 1 or starts != sorted(set(starts)) or starts[-1] > 24:
        problems.append("themes.js: themes must start at day 1 with ascending startDay <= 24")
    css = (ROOT / "calendar.css").read_text(encoding="utf-8-sig")
    for theme_id in ids:
        if f'[data-theme="{theme_id}"]' not in css:
            problems.append(f"calendar.css: no palette block for {theme_id}")


def check_private():
    out = subprocess.run(["git", "ls-files", "--cached"], cwd=ROOT,
                         capture_output=True, text=True).stdout.splitlines()
    leaked = [p for p in out if p.startswith("private/") or "/private/" in p]
    if leaked:
        problems.append(f"private files are tracked/staged ({len(leaked)}), e.g. {leaked[0]}")


def check_storage_keys():
    """Storage keys must carry the year: all years share one origin (grafit.games)."""
    js = (ROOT / "calendar.js").read_text(encoding="utf-8-sig")
    consts = dict(re.findall(r'const\s+(\w+)\s*=\s*"([^"]*)"', js))
    names = set()
    for m in re.finditer(r'(?:local|session)Storage\.\w+\(\s*(?:"([^"]+)"|(\w+))', js):
        names.add(m.group(1) or m.group(2))
    if not names:
        problems.append("calendar.js: no storage keys found (check_storage_keys is out of date?)")
    for name in sorted(names):
        value = consts.get(name, name)
        if not re.search(r"(?<!\d)20\d\d(?!\d)", value):
            problems.append(f"calendar.js: storage key {name} = {value!r} must contain the year")


def check_password_normalization():
    """Compare normalizePassword() in calendar.js with a Python reference (needs node; skipped without)."""
    import json
    import shutil
    import unicodedata
    node = shutil.which("node")
    if not node:
        print("  (node not found: password normalization check skipped)")
        return
    js = (ROOT / "calendar.js").read_text(encoding="utf-8-sig")
    m = re.search(r"function normalizePassword\(.*?\n}\n", js, re.S)
    if not m:
        problems.append("calendar.js: normalizePassword() not found")
        return
    samples = ["Příšerně Žluťoučký", "  PŘÍŠERNĚ  ", "žščřůě", "ŽŠČŘŮĚ", "Ahoj Světe", "a\tb\u00a0c", "", "Zimní", "ÁÉÍÓÚÝ ďťň"]
    script = m.group(0) + "\nconsole.log(JSON.stringify(%s.map(normalizePassword)));" % json.dumps(samples)
    out = subprocess.run([node, "-e", script], capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0:
        problems.append(f"normalizePassword() failed in node: {out.stderr.strip()[:200]}")
        return
    got = json.loads(out.stdout)
    for sample, actual in zip(samples, got):
        decomposed = unicodedata.normalize("NFD", sample)
        stripped = "".join(c for c in decomposed if not unicodedata.category(c).startswith("M"))
        expected = "".join(stripped.lower().split())
        if actual != expected:
            problems.append(f"normalizePassword({sample!r}) = {actual!r}, expected {expected!r}")


def check_okno(site: Path):
    """The poster animation okno/ is public: it must be built, indexable, shareable and free of demo leftovers."""
    page = next(iter(site.glob("calendar/*/okno/index.html")), None) or site / "okno" / "index.html"
    if not page.is_file():
        problems.append("okno/index.html is missing from the built site (build.py must always copy okno/)")
        return
    html = page.read_text(encoding="utf-8-sig")
    if re.search(r"""name=["']robots["'][^>]*noindex""", html, re.I):
        problems.append("okno/index.html: must not be noindex")
    for prop in ("og:title", "og:description", "og:image", "og:url"):
        if f'property="{prop}"' not in html:
            problems.append(f"okno/index.html: missing <meta property=\"{prop}\">")
    if 'content="https://grafit.games/assets/og-advent-2026-v2.png"' not in html:
        problems.append("okno/index.html: og:image must be https://grafit.games/assets/og-advent-2026-v2.png")
    for f in (ROOT / "okno").iterdir():
        if re.search(r"demo", f.read_text(encoding="utf-8-sig", errors="replace"), re.I):
            problems.append(f"okno/{f.name}: mentions 'demo' (the page is public, not a demo)")
    js = (ROOT / "okno" / "okno.js").read_text(encoding="utf-8-sig")
    if 'LIVE_CALENDAR_URL = "/calendar/"' not in js or 'id="cta" href="../"' not in html:
        problems.append("okno: the end button must lead to ../ (staging) and /calendar/ on grafit.games (LIVE_CALENDAR_URL in okno.js)")


def check_release():
    js = (ROOT / "calendar.js").read_text(encoding="utf-8-sig")
    if not re.search(r"const\s+ENFORCE_SERVER_DATE_LIMIT\s*=\s*true\b", js):
        problems.append("release: ENFORCE_SERVER_DATE_LIMIT must be true in calendar.js")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--site", required=True, help="assembled site folder (from tools/build.py --web)")
    parser.add_argument("--release", action="store_true", help="stricter checks before going live")
    parser.add_argument("--through-day", default="auto",
                        help="with --release: a number or 'auto' (the days open today in Prague, the default)")
    args = parser.parse_args()

    n = check_refs(Path(args.site).resolve())
    through = unlock.resolve(args.through_day) if args.release else None
    check_content(through)
    check_placeholders(through)
    check_games_size()
    check_godot_games()
    check_themes()
    check_okno(Path(args.site).resolve())
    check_private()
    check_storage_keys()
    check_password_normalization()
    if args.release:
        check_release()
    print(f"checked {n} html/css files")
    if problems:
        print("\nFAILED:")
        print("\n".join(f"  - {p}" for p in problems))
        return 1
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
