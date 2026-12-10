"""Clean the edges of Dibby's poses and clips (assets/dibby), so he's smooth on a light screen.

The renders were cut out of a dark or violet background, and the half-see-through pixels round his
outline kept that colour. On a dark screen it disappears; on a light one it's a grey or violet rim, and
in the animated clips it shifts from frame to frame, so the outline looks wavy. Two clips (cheer.webp,
think-loop.webp) were also cut with almost no soft pixels at all, so their outline is stair-stepped.

For every frame this:
1. gives each edge pixel the colour of the nearest solid part of Dibby (keeping its transparency), and
2. where a clip has hardly any soft edge, softens the outline by a fraction of a pixel.

    python3 apps/mobile/scripts/clean-dibby-edges.py           # everything in assets/dibby, and the splash
    python3 apps/mobile/scripts/clean-dibby-edges.py cheer.webp

Run it on new or re-exported files only: each run re-encodes the clips. Needs Pillow, numpy and scipy.
Animated clips keep their timing and loop, with transparency at quality 90 (smooth to the eye; at low
settings it drops to a handful of levels, and that's what makes an outline wobble).
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

DIBBY = Path(__file__).resolve().parent.parent / "assets" / "dibby"
# Not Dibby cut-outs: the face tile and the app icon are opaque.
SKIP = {"face.webp", "icon-192.webp"}
# The launch screen's Dibby (also the welcome screen's, crew-scene.tsx) is the same cut-out.
EXTRA = [DIBBY.parent / "splash-dibby.png"]
SOLID = 250
# Below this share of soft pixels on the outline, the cut was too hard and gets softened.
HARD_EDGE = 0.4


def clean(frame: Image.Image, soften: bool) -> Image.Image:
    rgba = frame.convert("RGBA")
    if soften:
        r, g, b, a = rgba.split()
        rgba = Image.merge("RGBA", (r, g, b, a.filter(ImageFilter.GaussianBlur(0.6))))
    px = np.asarray(rgba).copy()
    alpha = px[..., 3]
    solid = alpha >= SOLID
    if not solid.any():
        return rgba
    # For every pixel, where the nearest solid pixel is.
    _, (iy, ix) = distance_transform_edt(~solid, return_indices=True)
    edge = (alpha > 0) & ~solid
    px[edge, :3] = px[iy[edge], ix[edge], :3]
    # Fully see-through pixels too, so nothing dark bleeds in when the phone scales him.
    clear = alpha == 0
    px[clear, :3] = px[iy[clear], ix[clear], :3]
    return Image.fromarray(px, "RGBA")


def hard(frame: Image.Image) -> bool:
    a = np.asarray(frame.convert("RGBA"))[..., 3]
    outline = (a > 0) & (a < SOLID)
    # Soft pixels compared with the length of the outline (roughly the figure's perimeter).
    solid = a >= SOLID
    perimeter = solid.sum() - (solid[1:-1, 1:-1] & solid[:-2, 1:-1] & solid[2:, 1:-1] & solid[1:-1, :-2] & solid[1:-1, 2:]).sum()
    return outline.sum() < HARD_EDGE * max(perimeter, 1)


def run(path: Path) -> None:
    im = Image.open(path)
    before = path.stat().st_size
    if getattr(im, "n_frames", 1) > 1:
        soften = hard(im)
        frames, durations = [], []
        for i in range(im.n_frames):
            im.seek(i)
            durations.append(im.info.get("duration", 40))
            frames.append(clean(im, soften))
        loop = im.info.get("loop", 0)
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations, loop=loop, quality=76, alpha_quality=90, method=4)
    else:
        soften = hard(im)
        clean(im, soften).save(path, optimize=True)
    print(f"{path.name}: {'softened, ' if soften else ''}{before // 1024} → {path.stat().st_size // 1024} KB")


def main() -> None:
    names = sys.argv[1:]
    paths = [DIBBY / n for n in names] if names else sorted(p for p in DIBBY.rglob("*") if p.suffix in (".png", ".webp") and p.parent.name != "crew") + EXTRA
    for p in paths:
        if p.name not in SKIP:
            run(p)


if __name__ == "__main__":
    main()
