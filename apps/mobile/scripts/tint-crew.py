"""The Crews intro's mates: Dibby's poses recoloured violet, rose and sky (components/dibby/crews-intro.tsx).

React Native can't hue-shift an image, so the colours are baked in here, with the same maths as CSS
`filter: hue-rotate() saturate() brightness()` (the Filter Effects spec's matrices). Lime stays Dibby's
own colour: in the intro he's the helper, and the mates are the crew.

Everything comes from the 1024px masters in packages/ui/assets/dibby/stills and is saved at 640px, so
the mates are sharp at the ~210pt they're shown at on a 3x screen. (The animated clips only go up to
336-480px, which looked soft at that size, so the intro uses stills and moves them itself.) Edges are
cleaned as they go: the masters carry a dark rim from the background they were cut from.

    python3 apps/mobile/scripts/tint-crew.py

Needs Pillow, numpy and scipy. Run it again if a master pose changes.
"""

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent.parent
DIBBY = HERE.parent / "assets" / "dibby"
STILLS = REPO / "packages" / "ui" / "assets" / "dibby" / "stills"
OUT = DIBBY / "crew"

# hue-rotate degrees, saturate, brightness. Checked against the lilac, peach, sky and lime backgrounds.
TINTS = {
    "violet": (195, 1.9, 0.86),
    "rose": (255, 1.2, 1.0),
    "sky": (125, 1.1, 1.0),
    "lime": (0, 1.0, 1.0),
}

# (colour, master pose, output name), in the order the scenes use them.
POSES = [
    ("sky", "look", "sky-look"),
    ("rose", "hi", "rose-hi"),
    ("violet", "wave", "violet-wave"),
    ("violet", "cheer", "violet-cheer"),
    ("rose", "thumbs", "rose-thumbs"),
    ("sky", "eat", "sky-eat"),
    ("violet", "point", "violet-point"),
    ("rose", "look", "rose-look"),
    ("sky", "shrug", "sky-shrug"),
    ("lime", "think", "dibby-think"),
    ("sky", "phone", "sky-phone"),
]

SIZE = 640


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
    for old in OUT.glob("*"):
        old.unlink()
    OUT.mkdir(exist_ok=True)
    for colour, pose, name in POSES:
        im = Image.open(STILLS / f"{pose}.png")
        im = tint(im, matrix(*TINTS[colour])).resize((SIZE, SIZE), Image.LANCZOS)
        dest = OUT / f"{name}.webp"
        im.save(dest, quality=88, alpha_quality=100, method=6)
        print(f"{dest.name}: {dest.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
