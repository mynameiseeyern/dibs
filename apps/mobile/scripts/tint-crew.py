"""The Crews intro's mates: Dibby's poses recoloured violet, rose and sky (components/dibby/crews-intro.tsx).

React Native can't hue-shift an image, so the colours are baked in here. Each pose goes through the same
maths as CSS `filter: hue-rotate() saturate() brightness()` (the Filter Effects spec's matrices), frame by
frame for the animated ones, and lands in assets/dibby/crew/. Lime stays Dibby's own colour: in the intro
he's the helper, and the mates are the crew.

    python3 apps/mobile/scripts/tint-crew.py

It also cleans the edges as it goes (the same as scripts/clean-dibby-edges.py on the fix/dibby-edges
branch): the source cut-outs carry a dark rim, which shows as a wavy outline on a light screen.

Needs Pillow, numpy and scipy. Run it again if a source pose changes.
"""

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

HERE = Path(__file__).resolve().parent
DIBBY = HERE.parent / "assets" / "dibby"
OUT = DIBBY / "crew"

# hue-rotate degrees, saturate, brightness. Checked against the lilac, peach and sky scene backgrounds.
TINTS = {
    "violet": (195, 1.9, 0.86),
    "rose": (255, 1.2, 1.0),
    "sky": (125, 1.1, 1.0),
}

# (colour, source pose under assets/dibby, output name). Animated .webp stay animated.
POSES = [
    ("sky", "motion/look.webp", "sky-look.webp"),
    ("rose", "motion/talk-hi.webp", "rose-talk-hi.webp"),
    ("violet", "motion/hi.webp", "violet-hi.webp"),
    ("violet", "cheer.png", "violet-cheer.png"),
    ("rose", "thumbs.png", "rose-thumbs.png"),
    ("sky", "motion/hop.webp", "sky-hop.webp"),
    ("violet", "motion/point.webp", "violet-point.webp"),
    ("rose", "look.png", "rose-look.png"),
    ("sky", "shrug.png", "sky-shrug.png"),
    ("sky", "motion/phone.webp", "sky-phone.webp"),
]

# Animated poses are shown at about 180pt, so 240px (the figure fills about two thirds of it) is sharp enough on a phone
# and keeps the app download small.
ANIM_SIZE = 240


def matrix(deg: float, sat: float, bright: float) -> np.ndarray:
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    hue = np.array([
        [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928],
        [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283],
        [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072],
    ])
    saturate = np.array([
        [0.213 + 0.787 * sat, 0.715 - 0.715 * sat, 0.072 - 0.072 * sat],
        [0.213 - 0.213 * sat, 0.715 + 0.285 * sat, 0.072 - 0.072 * sat],
        [0.213 - 0.213 * sat, 0.715 - 0.715 * sat, 0.072 + 0.928 * sat],
    ])
    return bright * (saturate @ hue)


def clean_edges(frame: Image.Image) -> Image.Image:
    """Soften a hard-cut outline a touch, and give every edge pixel the nearest solid pixel's colour."""
    px = np.asarray(frame.convert("RGBA")).copy()
    a = px[..., 3]
    solid = a >= 250
    if not solid.any():
        return frame
    if ((a > 0) & ~solid).sum() < 0.4 * solid.sum() ** 0.5 * 4:
        r, g, b, al = Image.fromarray(px, "RGBA").split()
        px = np.asarray(Image.merge("RGBA", (r, g, b, al.filter(ImageFilter.GaussianBlur(0.6))))).copy()
        a = px[..., 3]
        solid = a >= 250
    _, (iy, ix) = distance_transform_edt(~solid, return_indices=True)
    rest = ~solid
    px[rest, :3] = px[iy[rest], ix[rest], :3]
    return Image.fromarray(px, "RGBA")


def tint(frame: Image.Image, m: np.ndarray) -> Image.Image:
    a = np.asarray(clean_edges(frame)).astype(np.float32) / 255
    rgb = np.clip(a[..., :3] @ m.T, 0, 1)
    return Image.fromarray((np.dstack([rgb, a[..., 3:]]) * 255).round().astype(np.uint8), "RGBA")


def main() -> None:
    OUT.mkdir(exist_ok=True)
    for colour, src, name in POSES:
        m = matrix(*TINTS[colour])
        im = Image.open(DIBBY / src)
        dest = OUT / name
        if getattr(im, "n_frames", 1) > 1:
            frames, durations = [], []
            scale = ANIM_SIZE / max(im.size)
            size = (round(im.size[0] * scale), round(im.size[1] * scale))
            for i in range(im.n_frames):
                im.seek(i)
                frames.append(tint(im, m).resize(size, Image.LANCZOS))
                durations.append(im.info.get("duration", 40))
            frames[0].save(dest, save_all=True, append_images=frames[1:], duration=durations, loop=0, quality=62, method=4, alpha_quality=90)
        else:
            tint(im, m).save(dest, optimize=True)
        print(f"{name}: {dest.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
