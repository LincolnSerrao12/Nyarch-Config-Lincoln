#!/usr/bin/env python3
"""Render a PNG as truecolor half-block text (for terminals without image support, e.g. VS Code with GPU accel off).
usage: png2halfblock.py in.png out.txt COLS ROWS [preview.png]"""
import sys
from PIL import Image
src, out, cols, rows = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.open(src).convert("RGBA")
# premultiply so transparent edges don't bleed dark fringes
im = im.convert("RGBa").resize((cols, rows * 2), Image.LANCZOS).convert("RGBA")
px = im.load()
A = 110  # alpha threshold
lines = []
for y in range(0, rows * 2, 2):
    s = ""
    for x in range(cols):
        t, b = px[x, y], px[x, y + 1]
        to, bo = t[3] >= A, b[3] >= A
        if to and bo:
            s += f"\x1b[38;2;{t[0]};{t[1]};{t[2]}m\x1b[48;2;{b[0]};{b[1]};{b[2]}m▀\x1b[0m"
        elif to:
            s += f"\x1b[38;2;{t[0]};{t[1]};{t[2]}m▀\x1b[0m"
        elif bo:
            s += f"\x1b[38;2;{b[0]};{b[1]};{b[2]}m▄\x1b[0m"
        else:
            s += " "
    lines.append(s)
open(out, "w").write("\n".join(lines) + "\n")
if len(sys.argv) > 5:  # preview: 8x16 px per cell
    pv = Image.new("RGB", (cols * 8, rows * 16), (0, 36, 81))
    for y in range(rows * 2):
        for x in range(cols):
            p = px[x, y]
            if p[3] >= A:
                pv.paste(p[:3], (x * 8, y * 8, x * 8 + 8, y * 8 + 8))
    pv.save(sys.argv[5])
