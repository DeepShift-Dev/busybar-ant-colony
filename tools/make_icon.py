#!/usr/bin/env python3
"""
Draws Ant Colony's two app icons: an ant seen from above, with its head, thorax, abdomen, legs and antennae; on the
front icon it carries a seed home.

    python3 tools/make_icon.py [folder]

Writes icon_front_8x8.png and icon_back_11x11.png into the folder (src/appmeta unless given), to BUSY's rules for
app icons:

- front, 8x8: the ant itself on a transparent background, a filled silhouette in three material colours (rust
  for the head, thorax and legs, a darker red for the abdomen, gold for the seed it carries in its jaws), each in
  three tones lit from the top right;
- back, 11x11: the same ant with fewer details in one colour, #888888, no shading, using the whole 11x11; diagonal
  legs and antennae are stairs of 2 px a row.

Every pixel is fully opaque or fully clear. Needs Pillow.
"""

import sys
from pathlib import Path

from PIL import Image

# R r q: highlight, base and shadow of the rust head, thorax and legs. G g k: of the darker red abdomen. S s z: of the
# gold seed held in the jaws, between the antennae. The thorax (rows 3-5) carries the two pairs of legs.
FRONT = (
    "...sS...",
    "..rzsr..",
    "...rR...",
    ".r.qr.r.",
    "..rrRr..",
    ".r.qr.r.",
    "..gggG..",
    "...kG...",
)
FRONT_COLORS = {
    "R": (255, 164, 108),
    "r": (220, 78, 40),
    "q": (120, 30, 12),
    "G": (240, 112, 80),
    "g": (164, 40, 26),
    "k": (76, 14, 8),
    "S": (255, 226, 140),
    "s": (226, 178, 52),
    "z": (150, 108, 26),
}

# Antennae, head, a 1 px neck, thorax with two pairs of legs, a 1 px waist, abdomen.
BACK = (
    ".##.....##.",
    "..##...##..",
    "...#####...",
    "##.#####.##",
    ".##..#..##.",
    "..#######..",
    "..#######..",
    ".##..#..##.",
    "##.#####.##",
    "...#####...",
    "....###....",
)
BACK_COLOR = (136, 136, 136)  # #888888


def draw(rows, colors):
    im = Image.new("RGBA", (len(rows[0]), len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c != ".":
                im.putpixel((x, y), colors[c] + (255,))
    return im


def check(rows, size):
    assert len(rows) == size and all(len(r) == size for r in rows), f"not {size}x{size}"
    # An ant is symmetric left to right: its shape must be (its light is not).
    shape = ["".join("." if c == "." else "#" for c in r) for r in rows]
    assert all(r == r[::-1] for r in shape), "shape not symmetric"


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "src" / "appmeta"
    out.mkdir(parents=True, exist_ok=True)
    check(FRONT, 8)
    check(BACK, 11)
    draw(FRONT, FRONT_COLORS).save(out / "icon_front_8x8.png")
    draw(BACK, {"#": BACK_COLOR}).save(out / "icon_back_11x11.png")
    print(f"wrote {out / 'icon_front_8x8.png'} and {out / 'icon_back_11x11.png'}")


main()
