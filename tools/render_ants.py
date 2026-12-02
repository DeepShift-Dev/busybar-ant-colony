#!/usr/bin/env python3
"""Turns tools/try_ants.ts output into a GIF: the nest's picture with the ant layer over it, over a plain sky.

    .tools/venv/bin/python ant-colony/tools/render_ants.py <ants.json> <out.gif> [first] [count]
"""
import json
import sys
from PIL import Image

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from render_growth import from_xpm  # noqa: E402


def over(base, layer_text):
    lines = layer_text.split("\n")
    w, h, n, _ = map(int, lines[1].split())
    colors = {}
    for line in lines[2:2 + n]:
        key, _, value = line.split(" ", 2)
        colors[key] = None if value == "none" else tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))
    im = base.copy()
    for y in range(h):
        row = lines[2 + n + y]
        for x in range(w):
            c = colors[row[x]]
            if c is not None:
                im.putpixel((x, y), c)
    return im


def main():
    frames = json.load(open(sys.argv[1]))
    first = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    count = int(sys.argv[4]) if len(sys.argv) > 4 else 150
    cache = {}
    out = []
    for f in frames[first:first + count]:
        if f["bg"] not in cache:
            cache[f["bg"]] = from_xpm(f["bg"])
        out.append(over(cache[f["bg"]], f["ants"]).resize((72 * 8, 16 * 8), Image.NEAREST))
    out[0].save(sys.argv[2], save_all=True, append_images=out[1:], duration=200, loop=0)
    out[len(out) // 2].save(sys.argv[2].replace(".gif", ".png"))
    print(sys.argv[2], len(out))


main()
