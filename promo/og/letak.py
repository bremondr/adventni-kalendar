#!/usr/bin/env python3
"""Flyer from the TV poster: A3 and A4 landscape, 300 dpi, PNG + PDF, QR with ?utm_source=letak.

  pip install pillow segno numpy opencv-python-headless
  python promo/og/build.py     # makes _letak-base.png (1200 x 849, the poster without a QR, 1 : sqrt 2)
  python promo/og/letak.py     # -> promo/og/out-letak/letak-a3.{png,pdf}, letak-a4.{png,pdf}

The picture is scaled up (it is a 1200 px raster), the QR is drawn afterwards with a whole number of
pixels per module, so it stays sharp. No bleed: the picture fills the page, check your print shop's margins.
"""
from pathlib import Path

import segno
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
BASE = HERE / "_letak-base.png"
OUT = HERE / "out-letak"
URL = "https://grafit.games/calendar/2026/okno/?utm_source=letak"
DPI = 300
SIZES = {"a3": (420, 297), "a4": (297, 210)}   # landscape, mm
QR_XY = (49, 530)                               # card position in the 1200 px base picture
QR_SIDE = 270                                   # card side in base pixels (about 23 % of the page height)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    base = Image.open(BASE).convert("RGB")
    for name, (w_mm, h_mm) in SIZES.items():
        w, h = round(w_mm / 25.4 * DPI), round(h_mm / 25.4 * DPI)
        k = w / base.size[0]
        out = base.resize((w, h), Image.LANCZOS)
        qr = segno.make(URL, error="q", micro=False, boost_error=False)
        modules = qr.symbol_size(border=4)[0]
        px = max(1, round(QR_SIDE * k / modules))
        tmp = OUT / "_qr.png"
        qr.save(tmp, scale=px, border=4, dark="#000000", light="#ffffff")
        card = Image.open(tmp).convert("RGB")
        tmp.unlink()
        mask = Image.new("L", card.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, card.size[0] - 1, card.size[1] - 1), 3 * px, fill=255)
        out.paste(card, (round(QR_XY[0] * k), round(QR_XY[1] * k)), mask)
        out.save(OUT / f"letak-{name}.png", optimize=True, dpi=(DPI, DPI))
        out.save(OUT / f"letak-{name}.pdf", "PDF", resolution=DPI, quality=98, subsampling=0)  # JPEG inside, almost lossless
        print(f"letak-{name}: {w}x{h} px, QR {card.size[0]} px ({card.size[0] / DPI * 25.4:.0f} mm), {modules} modules x {px} px  <- {URL}")


if __name__ == "__main__":
    main()
