#!/usr/bin/env python3
"""DEMO flyer (staging QR) -> PDF + PNG preview with headless Edge. Reuses helpers from ../poster/build.py.

  python promo/flyer/build.py           # A5 and A4 -> promo/flyer/out/
"""
import argparse
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "poster"))
import build as poster  # noqa: E402

OUT = HERE / "out"
BUILD = HERE / "_build"
SIZES = {"a5": (148, 210), "a4": (210, 297)}
SLUG = poster.SLUG

BODY = f"""<div class="scene"></div>
  {poster.LIGHTS_SVG}
  <h1>Adventní kalendář<small>Grafit.games 2026</small></h1>
  <p class="lead">{poster.LEAD}</p>
  <div class="stamp"><b>DEMO</b><span>staging, není ostrá verze</span></div>
  <div class="qrcard"><img src="../../qr/okno-staging.png" alt="QR kód na zkušební verzi animace"></div>
  <p class="cta">Naskenuj a mrkni z okna</p>
  <p class="note">QR vede na zkušební verzi</p>
  <div class="safe"><div class="foot">
    <div class="event">Grafický večer: <b>Šifry a šifrovací hry</b><br>1. 12. 2026, 18:00<br>TH:A-1455 (ggLab), FIT ČVUT</div>
    <div class="r"><img class="logo" src="../../poster/logo-grafit.png" alt="graFIT.games"><span class="url">grafit.games/calendar</span></div>
  </div></div>"""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--edge", default=poster.EDGE)
    args = ap.parse_args()
    BUILD.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)
    tpl = (HERE / "flyer.html").read_text(encoding="utf-8")
    for size, (w, h) in SIZES.items():
        page = (f"<style>:root{{--trim-w:{w}mm;--trim-h:{h}mm}}"
                f"@page{{size:{w + 2 * SLUG}mm {h + 2 * SLUG}mm;margin:0}}</style>")
        html = tpl.replace("<!--PAGE-->", page).replace("<!--BODY-->", BODY).replace("<!--MARKS-->", poster.marks(w, h))
        src = BUILD / f"flyer-{size}.html"
        src.write_text(html, encoding="utf-8")
        pdf = OUT / f"letak-demo-{size}.pdf"
        poster.run(args.edge, "--no-pdf-header-footer", f"--print-to-pdf={pdf}", src.as_uri())
        print("wrote", pdf)
        if size == "a5":
            pw, ph = w + 2 * SLUG, h + 2 * SLUG
            scale = 1650 / (ph * poster.PX_MM)
            png = OUT / "nahled-demo.png"
            poster.run(args.edge, "--hide-scrollbars", f"--force-device-scale-factor={scale:.4f}",
                       f"--window-size={math.ceil(pw * poster.PX_MM)},{math.ceil(ph * poster.PX_MM)}", f"--screenshot={png}", src.as_uri())
            print("wrote", png)
    return 0


if __name__ == "__main__":
    sys.exit(main())
