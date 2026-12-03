#!/usr/bin/env python3
"""
Draws Ant Colony's sky: src/animations/sky_<time>.anim, a strip 72x3 across the top of the front display with the
grass along its foot, for dawn, day, dusk and night. The BUSY Bar plays them by itself, 25 frames a second; the
nest's picture is drawn over them with the sky left clear. Also the rain of a passing shower (src/visitors.ts):
src/animations/rain.anim and rain_night.anim, drops falling through the same strip onto the grass, clear between them,
played over the sky and under the nest's picture. And src/animations/card_ants.anim, a line of little ants marching
across the free rows of the "Catching up" card (72x3, between its two lines of words), carrying eggs, a leaf and a seed.

    .tools/venv/bin/python ant-colony/tools/make_art.py [--sheet <out.png>]

Everything is drawn here pixel by pixel. The frames are packed with the BUSY Bar firmware's own encoder
(scripts/seq2anim.py of github.com/busy-app/busybar-firmware), found in ../.tools/firmware-encoder/scripts or in
BUSY_FIRMWARE_SCRIPTS.
"""

import math
import os
import random
import sys
import types
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
APP = HERE.parent
ENCODER = Path(os.environ.get("BUSY_FIRMWARE_SCRIPTS", APP.parent / ".tools/firmware-encoder/scripts"))
OUT = APP / "src/animations"
FPS = 25
W, H = 72, 3
# One loop: a cloud crosses the sky once in it.
FRAMES = 78 * 25

TIMES = {
    "dawn": {"sky": [(52, 74, 140), (228, 150, 104)], "grass": [(52, 120, 44), (66, 140, 52)], "sun": [(255, 200, 110)], "sun_at": [(69, 1), (70, 1), (70, 0)], "cloud": (240, 196, 176), "stars": 0},
    "day": {"sky": [(58, 118, 198), (96, 152, 216)], "grass": [(64, 158, 50), (88, 180, 64)], "sun": [(255, 218, 72)], "sun_at": [(70, 0), (71, 0), (71, 1)], "cloud": (236, 242, 250), "stars": 0},
    "dusk": {"sky": [(78, 44, 104), (222, 110, 60)], "grass": [(44, 104, 40), (58, 122, 48)], "sun": [(255, 120, 60)], "sun_at": [(2, 1), (3, 1)], "cloud": (200, 120, 130), "stars": 2},
    "night": {"sky": [(4, 7, 24), (8, 13, 36)], "grass": [(22, 62, 28), (30, 78, 34)], "sun": [(232, 228, 196)], "sun_at": [(64, 0), (65, 0), (64, 1)], "cloud": None, "stars": 9},
}
FLOWERS = [(9, (255, 112, 150)), (27, (255, 226, 84)), (55, (246, 246, 255)), (66, (190, 140, 255))]
# The rain: one loop of two seconds, about eight drops in the air at a time. Each falls a row every two frames,
# drifting a column with the wind, and splashes on the grass. Colors: the drop, the splash, the splash's sides.
RAIN_FRAMES = 2 * FPS
RAIN_DROPS = 70
RAIN = {
    "rain": [(190, 210, 236, 210), (222, 234, 250, 190), (200, 214, 236, 110)],
    "rain_night": [(92, 110, 144, 200), (122, 138, 170, 170), (100, 116, 150, 100)],
}


# The ants on the "Catching up" card: the red ants' colours (bright on the card's black), top lit, legs darkest, and
# what they carry. One loop: the line moves on a whole display width, a pixel every STEP frames (8 pixels a second),
# so its end joins its start. Each ant: where it is in the line, what it carries, and which foot it starts on.
ANT_TOP, ANT_BODY, ANT_LEGS = (240, 90, 50, 255), (200, 60, 34, 255), (150, 38, 22, 255)
CARRIED = {"egg": [(244, 236, 214, 255)], "leaf": [(110, 196, 72, 255), (84, 160, 56, 255)], "seed": [(214, 176, 112, 255)]}
CARD_STEP = 3
CARD_FRAMES = W * CARD_STEP
LINE = [(0, "egg", 0), (15, None, 1), (28, "leaf", 0), (45, "seed", 1), (59, None, 0)]


def card_ants_frames():
    """A side view of each ant, facing right, six pixels long: abdomen, waist, head; three legs that change feet with every step."""
    frames = []
    for f in range(CARD_FRAMES):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        moved = f // CARD_STEP

        def put(x, y, color):
            im.putpixel(((x + moved) % W, y), color)

        for at, load, foot in LINE:
            for x in (1, 2, 4, 5):
                put(at + x, 0, ANT_TOP)
            for x in range(6):
                put(at + x, 1, ANT_BODY)
            for x in ((1, 3, 5) if (moved + foot) % 2 == 0 else (0, 2, 4)):
                put(at + x, 2, ANT_LEGS)
            # Held in the jaws, in front of the head.
            if load is not None:
                for k, color in enumerate(CARRIED[load]):
                    put(at + 6 + k, 0, color)
                    put(at + 6 + k, 1, color)
        frames.append(im)
    return frames


def encoder():
    """The firmware's converter, handed pictures instead of files. Its command line part wants colorlog, which the converter does not use."""
    sys.modules.setdefault("colorlog", types.ModuleType("colorlog"))
    sys.path.insert(0, str(ENCODER))
    try:
        import seq2anim
    except ImportError as e:
        raise SystemExit(f"The firmware's encoder was not found in {ENCODER} ({e}). Set BUSY_FIRMWARE_SCRIPTS.")

    class Direct:
        @staticmethod
        def open(picture):
            return picture

    seq2anim.Image = Direct
    return seq2anim.BSBAnimConverter()


def scale(color, k):
    return tuple(max(0, min(255, round(c * k))) for c in color)


def sky_frames(name):
    t = TIMES[name]
    rnd = random.Random(5)
    # The grass: a blade on most columns, some taller ones that sway, now this way, now that.
    blades = [x for x in range(W) if rnd.random() < 0.55]
    tall = [x for x in range(W) if rnd.random() < 0.16 and all(abs(x - f) > 1 for f, _ in FLOWERS)]
    phase = {x: rnd.random() * math.tau for x in tall}
    stars = []
    while len(stars) < t["stars"]:
        x, y = rnd.randrange(2, W - 10), rnd.randrange(0, 2)
        if all(abs(x - sx) > 4 for sx, _, _ in stars):
            stars.append((x, y, rnd.random() * math.tau))
    frames = []
    for f in range(FRAMES):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 255))
        for y in range(2):
            for x in range(W):
                im.putpixel((x, y), t["sky"][y] + (255,))
        for x in range(W):
            im.putpixel((x, 2), (t["grass"][0] if x in blades else scale(t["grass"][0], 0.7)) + (255,))
        for sx, sy, ph in stars:
            k = 0.45 + 0.55 * (0.5 + 0.5 * math.sin(f / FPS * 1.3 + ph))
            im.putpixel((sx, sy), scale((210, 214, 240), k) + (255,))
        for (x, y) in t["sun_at"]:
            im.putpixel((x, y), t["sun"][0] + (255,))
        if t["cloud"] is not None:
            cx = W + 2 - (f * (W + 8)) // FRAMES
            for (dx, dy) in [(1, 0), (2, 0), (3, 0), (0, 1), (1, 1), (2, 1), (3, 1), (4, 1), (5, 1)]:
                if 0 <= cx + dx < W:
                    im.putpixel((cx + dx, dy), t["cloud"] + (255,))
        for x in tall:
            # A slow sway: the tip leans left, stands, leans right.
            lean = round(math.sin(f / FPS * 0.9 + phase[x]) * 0.8)
            tip = x + lean
            if 0 <= tip < W:
                im.putpixel((tip, 1), t["grass"][1] + (255,))
        for (x, color) in FLOWERS:
            im.putpixel((x, 2), t["grass"][1] + (255,))
            im.putpixel((x, 1), (scale(color, 0.35) if name == "night" else color) + (255,))
        frames.append(im)
    return frames


def rain_frames(name):
    drop, splash, side = RAIN[name]
    rnd = random.Random(17)
    frames = [Image.new("RGBA", (W, H), (0, 0, 0, 0)) for _ in range(RAIN_FRAMES)]

    def put(f, x, y, color):
        if 0 <= x < W:
            frames[f % RAIN_FRAMES].putpixel((x, y), color)

    taken = set()
    for _ in range(RAIN_DROPS):
        # Drops that start together stay apart, so each reads as one.
        while True:
            start, x = rnd.randrange(RAIN_FRAMES), rnd.randrange(1, W + 2)
            if all(((start + d) % RAIN_FRAMES, x + dx) not in taken for d in range(-1, 2) for dx in range(-2, 3)):
                break
        taken.add((start, x))
        for f in (start, start + 1):
            put(f, x, 0, drop)
        for f in (start + 2, start + 3):
            put(f, x - 1, 1, drop)
        put(start + 4, x - 1, 2, splash)
        put(start + 5, x - 2, 2, side)
        put(start + 5, x, 2, side)
    return frames


def main():
    args = sys.argv[1:]
    sheet = args[args.index("--sheet") + 1] if "--sheet" in args else None
    convert = encoder()
    OUT.mkdir(parents=True, exist_ok=True)
    stills = []
    for name in TIMES:
        frames = sky_frames(name)
        path = OUT / f"sky_{name}.anim"
        meta = {"fps": FPS, "color_mode": "argb8888", "sections": []}
        with open(path, "wb") as out:
            convert._do_convert(meta, frames, out)
        print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size / 1024:.0f} KiB")
        stills.append(frames[FRAMES // 3])
    for name in RAIN:
        frames = rain_frames(name)
        path = OUT / f"{name}.anim"
        meta = {"fps": FPS, "color_mode": "argb8888", "sections": []}
        with open(path, "wb") as out:
            convert._do_convert(meta, frames, out)
        print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size / 1024:.0f} KiB")
        under = sky_frames("day" if name == "rain" else "night")[0]
        stills.append(Image.alpha_composite(under, frames[0]))
    frames = card_ants_frames()
    path = OUT / "card_ants.anim"
    with open(path, "wb") as out:
        convert._do_convert({"fps": FPS, "color_mode": "argb8888", "sections": []}, frames, out)
    print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size / 1024:.0f} KiB")
    stills.append(frames[0])
    if sheet:
        big = Image.new("RGBA", (W * 8, (H * 8 + 4) * len(stills)), (30, 30, 30, 255))
        for i, im in enumerate(stills):
            big.paste(im.resize((W * 8, H * 8), Image.NEAREST), (0, i * (H * 8 + 4)))
        big.save(sheet)


main()
