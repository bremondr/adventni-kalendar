#!/usr/bin/env python3
"""Render the poster variants to PDF and PNG with headless Edge (see ../README.md).

  python promo/poster/build.py            # A3 + A4, variants A and B -> promo/poster/out/
  python promo/poster/build.py --edge "C:\\path\\msedge.exe"

The PDF page = trim size + 10 mm slug on every side; the background runs 3 mm over the trim; crop
marks sit in the slug; text stays 5 mm inside the trim. Needs Edge or Chrome.
"""
import argparse
import math
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
BUILD = HERE / "_build"          # generated HTML, gitignored
SIZES = {"a3": (297, 420), "a4": (210, 297)}
SLUG = 10
PX_MM = 96 / 25.4
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

COLORS = ["#e8943a", "#bfe3ff", "#a8f0ff", "#f6c453"]  # accents of weeks 1-4 (calendar.css)
bulbs = []
for i in range(18):
    x = 2 + i * 96 / 17
    t = x / 100
    y = 1.5 + 3 * 4 * t * (1 - t) / 1.0 * 0.75 + 1.1 * (i % 2)   # follows the sagging wire, alternate bulbs hang lower
    c = COLORS[i % 4]
    bulbs.append(f'<circle cx="{x:.1f}" cy="{y:.2f}" r="1.35" fill="{c}"/><circle cx="{x:.1f}" cy="{y:.2f}" r="2.7" fill="{c}" opacity=".2"/>')
LIGHTS_SVG = ('<svg class="lightsvg" viewBox="0 0 100 8" style="height:calc(var(--u)*8)" aria-hidden="true">'
              '<path d="M0,1.5 Q50,4.5 100,1.5" fill="none" stroke="#8a7a58" stroke-width=".25"/>' + "".join(bulbs) + "</svg>")

DOTS = "".join('<span class="g">' + "".join(f'<i style="background:var(--w{w})"></i>' for _ in range(6)) + "</span>"
               for w in (1, 2, 3, 4))
FOOT = """<div class="foot">
  <div class="event">Grafický večer: <b class="what">Šifry a šifrovací hry</b><br>1. 12. 2026, 18:00<br>TH:A-1455 (ggLab), FIT ČVUT</div>
  <div class="r"><img class="logo" src="../logo-grafit.png" alt="graFIT.games"><span class="url">grafit.games/calendar</span></div>
</div>"""
LEAD = "Každý den od 1. prosince jedna hra a jedno slovo. Čtyřiadvacet dní a jedno finále."
QR = '<div class="qrcard"><img src="../../qr/okno-produkce.png" alt="QR kód na animaci okna"></div>'
BODY = {
    "A": f"""<div class="scene"></div>
  <h1>Adventní kalendář<small>Grafit.games 2026</small></h1>
  {LIGHTS_SVG}
  {QR}
  <p class="cta">Naskenuj a mrkni z okna</p>
  <p class="lead">{LEAD}</p>
  <div class="safe">{FOOT}</div>""",
    "B": f"""<div class="halo"></div>
  {LIGHTS_SVG}
  <h1>Adventní kalendář<small>Grafit.games 2026</small></h1>
  <div class="dotsrow"><div class="dots">{DOTS}</div></div>
  <p class="lead">{LEAD}</p>
  {QR}
  <p class="cta">Naskenuj a mrkni z okna</p>
  <div class="safe">{FOOT}</div>""",
}


def marks(w, h):
    """Crop marks in the slug, starting 3 mm (the bleed) away from each trim corner."""
    out = []
    for x in (SLUG, SLUG + w):
        for y in (SLUG, SLUG + h):
            hx = x + 3 if x > SLUG else x - 3 - 6
            vy = y + 3 if y > SLUG else y - 3 - 6
            out.append(f'<div class="mark h" style="left:{hx}mm;top:{y}mm"></div>')
            out.append(f'<div class="mark v" style="left:{x}mm;top:{vy}mm"></div>')
    return "".join(out)


def run(edge, *flags):
    subprocess.run([edge, "--headless", "--disable-gpu", "--virtual-time-budget=5000", *flags], check=True, capture_output=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--edge", default=EDGE)
    args = ap.parse_args()
    BUILD.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)
    tpl = (HERE / "poster.html").read_text(encoding="utf-8")
    for size, (w, h) in SIZES.items():
        for v in "AB":
            page = (f"<style>:root{{--trim-w:{w}mm;--trim-h:{h}mm}}"
                    f"@page{{size:{w + 2 * SLUG}mm {h + 2 * SLUG}mm;margin:0}}</style>")
            html = (tpl.replace("<!--PAGE-->", page).replace("VARIANT", v)
                    .replace("<!--BODY-->", BODY[v]).replace("<!--MARKS-->", marks(w, h)))
            src = BUILD / f"poster-{size}-{v}.html"
            src.write_text(html, encoding="utf-8")
            pdf = OUT / f"plakat-{v.lower()}-{size}.pdf"
            run(args.edge, "--no-pdf-header-footer", f"--print-to-pdf={pdf}", src.as_uri())
            print("wrote", pdf.relative_to(HERE.parent.parent))
            if size == "a3":   # PNG preview of the whole page incl. crop marks, 1650 px tall
                pw, ph = w + 2 * SLUG, h + 2 * SLUG
                scale = 1650 / (ph * PX_MM)
                png = OUT / f"nahled-{v.lower()}.png"
                run(args.edge, "--hide-scrollbars", f"--force-device-scale-factor={scale:.4f}",
                    f"--window-size={math.ceil(pw * PX_MM)},{math.ceil(ph * PX_MM)}", f"--screenshot={png}", src.as_uri())
                print("wrote", png.relative_to(HERE.parent.parent))
    return 0


if __name__ == "__main__":
    sys.exit(main())
