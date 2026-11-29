#!/usr/bin/env python3
"""Generate the placeholder pictures and pieces for the puzzle demo (needs Pillow).

  python tools/make_demo_pieces.py

Draws four Christmas trees, one per weekly theme, using the colours of the
[data-theme="theme-N"] blocks in calendar.css. Each tree carries a placeholder "hidden"
element (a small gift bag in the bottom corner); this is NOT a real cipher. Every picture
is cut into 3x2 plain rectangles and written to puzzle-demo/pieces/<day>.png
(days 1-6 = picture 1, 7-12 = picture 2, 13-18 = picture 3, 19-24 = picture 4).
The jigsaw shape is drawn at runtime by puzzle-demo/puzzle.js.

The output is deterministic, so running it again produces identical files.
"""
import math
import random
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "puzzle-demo" / "pieces"
COLS, ROWS = 3, 2
PIECE = 480                      # px per piece; whole picture is 1440 x 960
W, H = COLS * PIECE, ROWS * PIECE
SS = 2                           # supersampling factor for smooth edges


def read_palettes():
    css = (ROOT / "calendar.css").read_text(encoding="utf-8-sig")
    palettes = {}
    for n in range(1, 5):
        m = re.search(r'\[data-theme="theme-%d"\]\s*\{(.*?)\}' % n, css, re.S)
        palettes[n] = dict(re.findall(r"--([\w-]+):\s*(#[0-9a-fA-F]{6})", m.group(1)))
    return palettes


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def draw_tree(n, p):
    rnd = random.Random(2026 * 10 + n)
    w, h = W * SS, H * SS
    bg, g1, g2 = rgb(p["bg"]), rgb(p["glow-1"]), rgb(p["glow-2"])
    text, muted, accent = rgb(p["text"]), rgb(p["muted"]), rgb(p["accent"])
    light, shadow = rgb(p["accent-light"]), rgb(p["accent-shadow"])
    panel = rgb(p["panel"])

    # Sky: vertical gradient from the page background to the first glow.
    img = Image.new("RGB", (w, h), bg)
    d = ImageDraw.Draw(img)
    for y in range(h):
        d.line([(0, y), (w, y)], fill=mix(bg, g1, (y / h) ** 1.4 * 0.8))
    glow = Image.new("RGB", (w, h), bg)
    ImageDraw.Draw(glow).ellipse([w * 0.62, -h * 0.25, w * 1.1, h * 0.45], fill=g2)
    glow = glow.filter(ImageFilter.GaussianBlur(h * 0.12))
    img = Image.blend(img, glow, 0.35)
    d = ImageDraw.Draw(img)

    # Stars / snow, scattered all over so that every piece looks different.
    for _ in range(170):
        x, y, r = rnd.randrange(w), rnd.randrange(h), rnd.choice((2, 3, 4, 6)) * SS
        d.ellipse([x - r, y - r, x + r, y + r], fill=mix(bg, text, rnd.uniform(0.25, 0.9)))

    # Ground.
    ground_y = int(h * 0.86)
    d.rectangle([0, ground_y, w, h], fill=mix(panel, text, 0.12))
    d.ellipse([-w * 0.1, ground_y - h * 0.04, w * 1.1, ground_y + h * 0.08], fill=mix(panel, text, 0.12))

    # Tree: four stacked triangles in two greens derived from the palette.
    cx = w // 2
    dark, mid = mix(panel, accent, 0.18), mix(g1, accent, 0.28)
    trunk_w, trunk_h = int(w * 0.04), int(h * 0.08)
    d.rectangle([cx - trunk_w, ground_y - trunk_h, cx + trunk_w, ground_y + 6 * SS], fill=mix(shadow, muted, 0.35))
    tiers, top = 4, int(h * 0.10)
    bottom = ground_y - trunk_h + 10 * SS
    tier_h = (bottom - top) / (tiers + 0.6)
    edges = []
    for i in range(tiers):
        ty = top + i * tier_h * 0.8
        half = w * (0.07 + 0.065 * (i + 1))
        pts = [(cx, ty), (cx - half, ty + tier_h * 1.4), (cx + half, ty + tier_h * 1.4)]
        d.polygon(pts, fill=dark if i % 2 == 0 else mid)
        d.line([pts[0], pts[1], pts[2], pts[0]], fill=mix(mid, light, 0.35), width=3 * SS)
        edges.append((ty, half))

    # Garland and baubles on the tiers, in the accent colours.
    colours = [accent, light, text, muted]
    for i, (ty, half) in enumerate(edges):
        for k in range(5 + i):
            t = (k + 0.5) / (5 + i)
            y = ty + tier_h * 1.2 + math.sin(t * math.pi) * tier_h * 0.12
            x = cx - half * 0.85 + t * half * 1.7
            r = rnd.choice((10, 13, 16)) * SS
            c = colours[(k + i) % len(colours)]
            d.ellipse([x - r, y - r, x + r, y + r], fill=c)
            d.ellipse([x - r * 0.45, y - r * 0.6, x - r * 0.1, y - r * 0.25], fill=mix(c, (255, 255, 255), 0.6))
    # Star on top.
    sx, sy, R = cx, top - 4 * SS, 34 * SS
    star = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        rr = R if k % 2 == 0 else R * 0.45
        star.append((sx + rr * math.cos(a), sy + rr * math.sin(a)))
    d.polygon(star, fill=accent, outline=light)

    # Placeholder hidden element: a small gift bag in the lower-left corner.
    gx, gy, gs = int(w * 0.14), ground_y + int(h * 0.01), int(h * 0.1)
    d.rectangle([gx, gy - gs, gx + gs, gy], fill=accent)
    d.rectangle([gx + gs * 0.44, gy - gs, gx + gs * 0.56, gy], fill=panel)
    d.rectangle([gx, gy - gs * 0.62, gx + gs, gy - gs * 0.5], fill=panel)
    d.arc([gx + gs * 0.1, gy - gs * 1.45, gx + gs * 0.9, gy - gs * 0.8], 180, 360, fill=light, width=4 * SS)

    return img.resize((W, H), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    palettes = read_palettes()
    for n in range(1, 5):
        img = draw_tree(n, palettes[n])
        for idx in range(COLS * ROWS):
            col, row = idx % COLS, idx // COLS
            piece = img.crop((col * PIECE, row * PIECE, (col + 1) * PIECE, (row + 1) * PIECE))
            day = (n - 1) * COLS * ROWS + idx + 1
            piece.save(OUT / f"{day}.png", optimize=True)
        print(f"picture {n}: days {(n - 1) * 6 + 1}..{n * 6}")


if __name__ == "__main__":
    main()
