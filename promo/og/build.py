#!/usr/bin/env python3
"""Make the OG image variant with a QR code to the window animation (see ../README.md).

  pip install pillow segno numpy opencv-python-headless
  python promo/og/build.py     # -> promo/og/og-advent-2026-qr-graficky-vecer.png (1200 x 630)

Takes og-advent-2026.png (a copy of grafit-games-web/assets/og-advent-2026.png). The text column on the
left is lifted up (the original text pixels are moved, not redrawn, so the fonts stay exactly the same),
which frees the bottom left for the QR code; the picture of the window on the right is not touched.
The QR has no caption and encodes TARGET (utm_source=graficky-vecer for Simple Analytics).
"""
from pathlib import Path

import cv2
import numpy as np
import segno
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
SRC = HERE / "og-advent-2026.png"
OUT = HERE / "og-advent-2026-qr-graficky-vecer.png"
TARGET = "https://grafit.games/calendar/2026/okno/?utm_source=graficky-vecer"

LEFT = 640                      # the text column is x < LEFT; the window picture starts at about 660
# (first row, last row in the original) -> first row in the new image
STRIPS = [
    ((95, 124), 30),            # logo
    ((181, 237), 82),           # Adventní
    ((258, 314), 152),          # kalendář
    ((332, 393), 224),          # Grafit.games 2026
    ((419, 487), 302),          # subtitle, two lines
]
SIDE = [((523, 540), 482), ((570, 594), 520)]   # coloured dots, grafit.games/calendar: right of the QR
QR_XY = (49, 410)               # top left of the QR card (its quiet zone is part of the card)
SIDE_X = 279            # the original text starts at x = 64; the side column is cut from x = 60
PAD = 6


def main() -> None:
    img = Image.open(SRC).convert("RGB")
    a = np.array(img)
    text = (a[:, :LEFT].max(axis=2) > 75).astype(np.uint8) * 255      # bright pixels = text, logo, dots
    text = cv2.dilate(text, np.ones((7, 7), np.uint8))
    clean = a.copy()
    clean[:, :LEFT] = cv2.inpaint(np.ascontiguousarray(a[:, :LEFT]), text, 5, cv2.INPAINT_TELEA)
    out = Image.fromarray(clean)

    def move(rows, new_y, x0, x1, new_x):
        """Copy the original rows x0..x1 to (new_x, new_y), keeping only the text pixels (soft edge)."""
        y0, y1 = rows
        box = (x0, y0 - PAD, x1, y1 + PAD + 1)
        alpha = Image.fromarray(text[box[1]:box[3], box[0]:box[2]]).filter(ImageFilter.GaussianBlur(1.5))
        out.paste(img.crop(box), (new_x, new_y - PAD), alpha)

    for rows, y in STRIPS:
        move(rows, y, 40, LEFT, 40)
    for rows, y in SIDE:
        move(rows, y, 60, 400, SIDE_X)

    qr = segno.make(TARGET, error="q", micro=False, boost_error=False)
    tmp = HERE / "_qr.png"
    qr.save(tmp, scale=4, border=4, dark="#000000", light="#ffffff")
    card = Image.open(tmp).convert("RGB")
    tmp.unlink()
    mask = Image.new("L", card.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, card.size[0] - 1, card.size[1] - 1), 12, fill=255)
    out.paste(card, QR_XY, mask)
    out.save(OUT, optimize=True)
    print(f"{OUT.name}: {out.size[0]}x{out.size[1]}, QR card {card.size[0]} px")


if __name__ == "__main__":
    main()
