"""Dibby's poses for the plan page's scenes (packages/shared/src/scenes.ts).

    python3 packages/ui/assets/dibby/scenes.py

Reads the cut-out poses in scenes/ (plus the wave and sleep stills), adds the hard ink shadow, and
writes the webp files the web (public/dibby/scenes) and the app (assets/dibby/scenes) serve. Prints
each one's width over height, for POSES in packages/shared/src/scene-art.ts.
New pose: transparent background, whole body, eyes round and open, lit from the top left.
"""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).parent
ROOT = HERE.parents[3]
OUT = [ROOT / "apps/web/public/dibby/scenes", ROOT / "apps/mobile/assets/dibby/scenes"]
INK = (20, 18, 22)  # static-black
TALL = 520

src = {p.stem: p for p in sorted((HERE / "scenes").glob("*.webp"))}
src |= {k: HERE / "stills" / f"{k}.png" for k in ("wave", "sleep")}
for name, path in src.items():
    im = Image.open(path).convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 16 else 0).getbbox())
    size = 230 if name == "sleep" else TALL
    im = im.resize((round(im.width * size / im.height), size), Image.LANCZOS)
    step = TALL if name != "sleep" else 440  # lying down: the shadow's as deep as when he's up
    dx, dy = round(step * 0.043), round(step * 0.0345)
    shade = Image.new("RGBA", im.size, INK + (0,))
    shade.putalpha(im.getchannel("A").point(lambda a: round(a * 0.9)))
    out = Image.new("RGBA", (im.width + dx, im.height + dy), INK + (0,))
    out.alpha_composite(shade, (dx, dy))
    out.alpha_composite(im)
    for d in OUT:
        d.mkdir(parents=True, exist_ok=True)
        out.save(d / f"{name}.webp", quality=86, method=6)
    print(f"  {name}: {out.width / out.height:.3f},")
