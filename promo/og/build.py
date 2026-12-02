#!/usr/bin/env python3
"""Make the OG image variant with a QR code to the window animation (see ../README.md).

  pip install pillow segno numpy opencv-python-headless
  python promo/og/build.py     # -> og-advent-2026-qr-graficky-vecer.png (1200 x 630) and
                               #    og-advent-2026-qr-televize-16x9.png (1920 x 1080), both in promo/og/

Takes og-advent-2026.png (a copy of grafit-games-web/assets/og-advent-2026.png). The text column on the
left is lifted up (the original text pixels are moved, not redrawn, so the fonts stay exactly the same),
which frees the bottom left for the QR code; the picture of the window on the right is not touched.
The QR has no caption; each variant has its own utm_source for Simple Analytics (see VARIANTS).
"""
from pathlib import Path

import cv2
import numpy as np
import segno
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
SRC = HERE / "og-advent-2026.png"
# Variants: name -> settings. "stretch" makes the 1200 x 630 base 1200 x 675 (16:9) by stretching a band of
# plain sky; "final" is the size the file is scaled to; the QR is drawn after scaling, with whole pixels per module.
VARIANTS = {
    "graficky-vecer": dict(out="og-advent-2026-qr-graficky-vecer.png", stretch=False, final=None,
                           qr_px=4, qr_xy=(49, 410), side_x=279),
    "televize": dict(out="og-advent-2026-qr-televize-16x9.png", stretch=True, final=(1920, 1080),
                     qr_px=8, qr_xy=(78, 682), side_x=308, side_dy=30),
    # Flyer (A3/A4 landscape, 1 : sqrt 2): base without QR; letak.py scales it to 300 dpi and draws the QR.
    "letak": dict(out="_letak-base.png", stretch=True, final=None, qr=False, extra=219, text_dy=70, side_x=349, side_dy=269),
}
URL = "https://grafit.games/calendar/2026/okno/?utm_source={}"
SKY = (240, 328)                # rows of plain sky that are stretched for 16:9 (below the comet, above the crossbar)
EXTRA = 45                      # 630 + 45 = 675 = 1200 / 16 * 9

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
PAD = 6


def build(name: str, cfg: dict, img: Image.Image, text: np.ndarray, clean: np.ndarray) -> None:
    base = clean
    if cfg["stretch"]:
        y0, y1 = SKY
        extra = cfg.get("extra", EXTRA)
        band = cv2.resize(clean[y0:y1], (clean.shape[1], y1 - y0 + extra), interpolation=cv2.INTER_CUBIC)
        base = np.concatenate([clean[:y0], band, clean[y1:]])
    out = Image.fromarray(base)

    def move(rows, new_y, x0, x1, new_x):
        """Copy the original rows x0..x1 to (new_x, new_y), keeping only the text pixels (soft edge)."""
        r0, r1 = rows
        box = (x0, r0 - PAD, x1, r1 + PAD + 1)
        alpha = Image.fromarray(text[box[1]:box[3], box[0]:box[2]]).filter(ImageFilter.GaussianBlur(1.5))
        out.paste(img.crop(box), (new_x, new_y - PAD), alpha)

    for rows, y in STRIPS:
        move(rows, y + cfg.get("text_dy", 0), 40, LEFT, 40)
    for rows, y in SIDE:
        move(rows, y + cfg.get("side_dy", 0), 60, 400, cfg["side_x"])
    if cfg["final"]:
        out = out.resize(cfg["final"], Image.LANCZOS)

    if not cfg.get("qr", True):
        out.save(HERE / cfg["out"], optimize=True)
        print(f"{cfg['out']}: {out.size[0]}x{out.size[1]}, no QR")
        return
    url = URL.format(name)
    qr = segno.make(url, error="q", micro=False, boost_error=False)
    tmp = HERE / "_qr.png"
    qr.save(tmp, scale=cfg["qr_px"], border=4, dark="#000000", light="#ffffff")
    card = Image.open(tmp).convert("RGB")
    tmp.unlink()
    mask = Image.new("L", card.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, card.size[0] - 1, card.size[1] - 1), 12 * cfg["qr_px"] // 4, fill=255)
    out.paste(card, cfg["qr_xy"], mask)
    out.save(HERE / cfg["out"], optimize=True)
    print(f"{cfg['out']}: {out.size[0]}x{out.size[1]}, QR card {card.size[0]} px  <- {url}")


def main() -> None:
    img = Image.open(SRC).convert("RGB")
    a = np.array(img)
    text = (a[:, :LEFT].max(axis=2) > 75).astype(np.uint8) * 255      # bright pixels = text, logo, dots
    text = cv2.dilate(text, np.ones((7, 7), np.uint8))
    clean = a.copy()
    clean[:, :LEFT] = cv2.inpaint(np.ascontiguousarray(a[:, :LEFT]), text, 5, cv2.INPAINT_TELEA)
    for name, cfg in VARIANTS.items():
        build(name, cfg, img, text, clean)


if __name__ == "__main__":
    main()
