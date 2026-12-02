#!/usr/bin/env python3
"""Turns tools/grow.ts output into pictures: each colony's whole ground at chosen days, enlarged, on one sheet.

    .tools/venv/bin/python ant-colony/tools/render_growth.py <growth.json> <out.png> [day,day,...]
"""
import json
import sys
from PIL import Image, ImageDraw

SKY = [(70, 130, 200), (95, 150, 215), (120, 170, 225)]
GRASS = (70, 165, 55)


def from_xpm(text):
    lines = text.split("\n")
    w, h, n, _ = map(int, lines[1].split())
    colors = {}
    for line in lines[2:2 + n]:
        key, _, value = line.split(" ", 2)
        colors[key] = None if value == "none" else tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))
    im = Image.new("RGB", (w, h))
    for y in range(h):
        row = lines[2 + n + y]
        for x in range(w):
            c = colors[row[x]]
            if c is None:
                c = SKY[y] if y < 3 else (0, 0, 0)
                if y == 2 and (x * 7) % 3 == 0:
                    c = GRASS
            im.putpixel((x, y), c)
    return im


def main():  # noqa
    data = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    days = [int(d) for d in (sys.argv[3] if len(sys.argv) > 3 else "0,7,30,60,120,240").split(",")]
    # The whole ground, four screens by two levels: each colony's days one under the other, a line between screens.
    width, height = from_xpm(data[0]["frames"][0]).size
    scale, gap = 3, 6
    rows = [(run, d) for run in data for d in days if d < len(run["frames"])]
    sheet = Image.new("RGB", (width * scale, len(rows) * (height * scale + gap)), (30, 30, 30))
    for k, (run, d) in enumerate(rows):
        im = from_xpm(run["frames"][d]).resize((width * scale, height * scale), Image.NEAREST)
        draw = ImageDraw.Draw(im)
        for x in range(72, width, 72):
            draw.line([(x * scale, 0), (x * scale, height * scale)], fill=(255, 255, 255))
        for y in range(16, height, 16):
            draw.line([(0, y * scale), (width * scale, y * scale)], fill=(255, 255, 255))
        sheet.paste(im, (0, k * (height * scale + gap)))
    sheet.save(out)
    print(out, sheet.size)


if __name__ == "__main__":
    main()
