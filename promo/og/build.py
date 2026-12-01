#!/usr/bin/env python3
"""Make the OG image variant with a QR code to the window animation (see ../README.md).

  pip install pillow
  python promo/og/build.py     # -> promo/og/og-advent-2026-qr-graficky-vecer.png (1200 x 630)

Takes og-advent-2026.png (a copy of grafit-games-web/assets/og-advent-2026.png) and pins a white card with
the QR from promo/qr/okno-graficky-vecer.png (utm_source=graficky-vecer) into the sky of the window.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
QR = HERE.parent / "qr" / "okno-graficky-vecer.png"
SRC = HERE / "og-advent-2026.png"
OUT = HERE / "og-advent-2026-qr-graficky-vecer.png"
FONT = "C:/Windows/Fonts/segoeuib.ttf"

CARD = (888, 22, 1128, 306)     # x0, y0, x1, y1 (white card; the QR carries its own quiet zone)
QR_SIZE = 216


def main() -> None:
    img = Image.open(SRC).convert("RGB")
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = CARD
    d.rounded_rectangle((x0 + 4, y0 + 6, x1 + 4, y1 + 6), 18, fill=(6, 10, 30))          # soft shadow
    d.rounded_rectangle(CARD, 18, fill="white")
    qr = Image.open(QR).convert("RGB").resize((QR_SIZE, QR_SIZE), Image.NEAREST)
    img.paste(qr, (x0 + (x1 - x0 - QR_SIZE) // 2, y0 + 10))
    font = ImageFont.truetype(FONT, 21)
    text = "Otevři okno do adventu"
    w = d.textlength(text, font=font)
    d.text(((x0 + x1 - w) / 2, y1 - 42), text, font=font, fill=(17, 24, 54))
    img.save(OUT, optimize=True)
    print(f"{OUT.name}: {img.size[0]}x{img.size[1]}")


if __name__ == "__main__":
    main()
