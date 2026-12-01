#!/usr/bin/env python3
"""Generate the QR codes for the poster animation (okno/): SVG + PNG, production and staging.

  pip install segno          # the only dependency, works offline afterwards
  python promo/make_qr.py    # writes promo/qr/*.svg and *.png

Error correction Q, quiet zone 4 modules, black on white, no logo. Change the URLs below
when the address moves, run again, commit promo/qr/ and re-test the printed poster with a phone.
"""
import math
import sys
from pathlib import Path

import segno

TARGETS = {
    "okno-produkce": "https://grafit.games/calendar/2026/okno/",
    # What the poster carries: the same page, with the source in the link so Simple Analytics can tell
    # visits from paper from all others (it shows utm_source as the referrer "plakat").
    "okno-plakat": "https://grafit.games/calendar/2026/okno/?utm_source=plakat",
    # Grafický večer, 1. 12. 2026: the same page with its own source, shown in Simple Analytics as "graficky-vecer".
    "okno-graficky-vecer": "https://grafit.games/calendar/2026/okno/?utm_source=graficky-vecer",
    # The TV version of the OG image (shown on a screen, 16:9): its own source "televize".
    "okno-televize": "https://grafit.games/calendar/2026/okno/?utm_source=televize",
    "okno-staging": "https://bremondr.github.io/adventni-kalendar/calendar/2026/okno/",
}
ERROR = "q"        # 25 % recoverable; the codes are small, so the extra robustness is cheap
BORDER = 4         # quiet zone in modules (the standard minimum)
MIN_PX = 2000      # PNG is at least this wide, with an integer pixel size per module
OUT = Path(__file__).resolve().parent / "qr"


def main() -> int:
    OUT.mkdir(exist_ok=True)
    for name, url in TARGETS.items():
        qr = segno.make(url, error=ERROR, micro=False, boost_error=False)
        scale = math.ceil(MIN_PX / (qr.symbol_size(border=BORDER)[0]))
        qr.save(OUT / f"{name}.svg", scale=10, border=BORDER, dark="#000000", light="#ffffff", xmldecl=True)
        qr.save(OUT / f"{name}.png", scale=scale, border=BORDER, dark="#000000", light="#ffffff")
        w = qr.symbol_size(border=BORDER)[0] * scale
        print(f"{name}: version {qr.version}, {qr.error}, {w}x{w} px  <- {url}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
