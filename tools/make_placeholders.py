#!/usr/bin/env python3
"""Generate placeholder content so the calendar can be tried end to end before the real content exists.

  python tools/make_placeholders.py --images private/obrazky --games
      --images DIR   writes 24 numbered PNGs (1.png .. 24.png), styled with the palette of each week
                     (read from calendar.css and themes.js). They are plaintext, so DIR belongs in
                     private/. Encrypt them afterwards with encrypt-image.ps1.
      --games        writes a stub for every day that has no game yet: games/<day>/index.html and
                     games/<day>/Build/Day_<day>.loader.js. The loader fakes Unity's
                     createUnityInstance() and draws "placeholder" on the canvas. Days that already
                     have a game folder are never touched, so a real build is safe.

Needs Pillow for --images (pip install pillow). The stubs and the numbered images are listed in
placeholders.json; tools/check.py --release refuses to go live while a day that is open still
appears there. Remove a day from that file when its real game or image replaces the placeholder.
"""
import argparse
import json
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SIZE = (800, 600)

STUB_INDEX = """<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="placeholder" content="true">
  <title>Zástupná hra dne {day}</title>
  <style>
    body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0f1522; color: #e6ebf5;
           font-family: system-ui, sans-serif; text-align: center; padding: 24px; box-sizing: border-box; }}
    h1 {{ font-size: 28px; margin: 0 0 8px; }}
    p {{ margin: 0; color: #9aa6bf; }}
  </style>
</head>
<body>
  <main>
    <h1>Zástupná hra dne {day}</h1>
    <p>Tady bude hra. Do té doby slouží jen k vyzkoušení kalendáře.</p>
  </main>
</body>
</html>
"""

STUB_LOADER = """// PLACEHOLDER for the Unity loader of day {day}. It fakes createUnityInstance() so the calendar can be
// tried before the real game exists. A real Unity WebGL build (Build/Day_{day}.loader.js, ...) replaces
// this whole folder; remove day {day} from placeholders.json when you do.
window.createUnityInstance = function (canvas, config, onProgress) {{
  var w = canvas.width || 960, h = canvas.height || 600;
  canvas.width = w;
  canvas.height = h;
  var ctx = canvas.getContext("2d");
  if (ctx) {{
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1c2740");
    g.addColorStop(1, "#0d1424");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.fillStyle = "#e6ebf5";
    ctx.font = "700 " + Math.round(h * 0.09) + "px system-ui, sans-serif";
    ctx.fillText("Zástupná hra dne {day}", w / 2, h * 0.46);
    ctx.fillStyle = "#9aa6bf";
    ctx.font = Math.round(h * 0.045) + "px system-ui, sans-serif";
    ctx.fillText("Tady bude hra. Heslo dne ti dá Ondra.", w / 2, h * 0.56);
  }}
  if (onProgress) onProgress(1);
  return Promise.resolve({{
    Quit: function () {{ return Promise.resolve(); }},
    SetFullscreen: function () {{}}
  }});
}};
"""


def theme_palettes():
    css = (ROOT / "calendar.css").read_text(encoding="utf-8-sig")
    pals = {}
    for m in re.finditer(r'\.door\[data-theme="(theme-\d)"\] \{\n(.*?)\n\}', css, re.S):
        pals[m.group(1)] = dict(re.findall(r"--([\w-]+):\s*([^;]+);", m.group(2)))
    return pals


def theme_starts():
    js = (ROOT / "themes.js").read_text(encoding="utf-8-sig")
    return [(i, int(d)) for i, d in re.findall(r'id:\s*"([^"]+)"\s*,\s*name:\s*(?:"[^"]*"|null)\s*,\s*startDay:\s*(\d+)', js)]


def theme_for_day(day, starts):
    theme = starts[0][0]
    for tid, start in starts:
        if day >= start:
            theme = tid
    return theme


def hex_rgb(h):
    h = h.strip().lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def make_images(out_dir):
    from PIL import Image, ImageDraw, ImageFilter, ImageFont

    pals, starts = theme_palettes(), theme_starts()
    out_dir.mkdir(parents=True, exist_ok=True)

    def font(size):
        for name in ("arialbd.ttf", "segoeuib.ttf", "DejaVuSans-Bold.ttf"):
            for base in ("C:/Windows/Fonts", "/usr/share/fonts/truetype/dejavu", "/Library/Fonts"):
                p = Path(base) / name
                if p.exists():
                    return ImageFont.truetype(str(p), size)
        return ImageFont.load_default()

    w, h = SIZE
    for day in range(1, 25):
        pal = pals[theme_for_day(day, starts)]
        top, bottom = hex_rgb(pal["door-from"]), hex_rgb(pal["door-to"])
        accent, light, text, muted = (hex_rgb(pal[k]) for k in ("accent", "accent-light", "text", "muted"))
        glow = hex_rgb(pal["glow-2"])

        img = Image.new("RGB", SIZE, bottom)
        px = img.load()
        for y in range(h):
            t = y / (h - 1)
            row = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
            for x in range(w):
                px[x, y] = row
        halo = Image.new("RGB", SIZE, (0, 0, 0))
        ImageDraw.Draw(halo).ellipse((w * 0.45, -h * 0.35, w * 1.25, h * 0.55), fill=glow)
        halo = halo.filter(ImageFilter.GaussianBlur(90))
        img = Image.blend(img, Image.composite(halo, img, halo.convert("L")), 0.55)

        rnd = random.Random(day * 7919)
        flakes = Image.new("RGBA", SIZE, (0, 0, 0, 0))
        fd = ImageDraw.Draw(flakes)
        for _ in range(70):
            x, y, r = rnd.randrange(w), rnd.randrange(h), rnd.choice((2, 2, 3, 4, 6))
            fd.ellipse((x - r, y - r, x + r, y + r), fill=(*text, rnd.randrange(40, 130)))
        img = Image.alpha_composite(img.convert("RGBA"), flakes)

        number = str(day)
        f = font(330 if len(number) == 1 else 290)
        d = ImageDraw.Draw(img)
        bbox = d.textbbox((0, 0), number, font=f)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        cx, cy = (w - tw) / 2 - bbox[0], (h - th) / 2 - bbox[1] - 10
        shadow = Image.new("RGBA", SIZE, (0, 0, 0, 0))
        ImageDraw.Draw(shadow).text((cx + 8, cy + 12), number, font=f, fill=(0, 0, 0, 150))
        img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(10)))
        d = ImageDraw.Draw(img)
        d.text((cx, cy), number, font=f, fill=accent, stroke_width=6, stroke_fill=light)
        d.text((cx, cy), number, font=f, fill=accent)

        d.rounded_rectangle((14, 14, w - 15, h - 15), radius=26, outline=(*light, 150), width=3)
        d.text((44, 38), "Grafit Advent 2026", font=font(26), fill=muted)
        d.text((44, h - 70), "den %d  ·  zástupný obrázek" % day, font=font(26), fill=muted)
        img.convert("RGB").save(out_dir / f"{day}.png", optimize=True)
    print(f"wrote 24 images to {out_dir}")


def make_games():
    made = 0
    for day in range(1, 25):
        folder = ROOT / "games" / str(day)
        if folder.exists() and any(p.name != ".gitkeep" for p in folder.iterdir()):
            continue
        (folder / "Build").mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(STUB_INDEX.format(day=day), encoding="utf-8", newline="\n")
        (folder / "Build" / f"Day_{day}.loader.js").write_text(STUB_LOADER.format(day=day), encoding="utf-8", newline="\n")
        made += 1
    print(f"wrote {made} game stubs")
    return made


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--images", help="folder for the 24 plaintext numbered PNGs (keep it inside private/)")
    parser.add_argument("--games", action="store_true", help="write stub games for days without a game folder")
    args = parser.parse_args()
    if not args.images and not args.games:
        parser.error("nothing to do: pass --images DIR and/or --games")
    if args.images:
        make_images(Path(args.images))
    if args.games:
        make_games()


if __name__ == "__main__":
    main()
