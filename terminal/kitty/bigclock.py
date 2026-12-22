#!/usr/bin/env python3
"""Big crimson 12-hour clock for the kitty rice.

Layout (digits 5 rows tall, AM/PM 3 rows tall, sharing one baseline):

    ####  #   :  ####  ####   :  ...        ###  #   #
    ...                                     ####  ## ##
    ...                                     #  #  # # #

Colours use ANSI colour 1 so they follow the kitty theme (crimson).
Test without a terminal:  bigclock.py --once 73x13 [--at 13:05:09]
"""
import os
import re
import shutil
import signal
import sys
import time

# 3x5 digit font (each "pixel" is drawn 2 columns wide so it looks square)
DIGITS = {
    "0": ["###", "#.#", "#.#", "#.#", "###"],
    "1": [".#.", "##.", ".#.", ".#.", "###"],
    "2": ["###", "..#", "###", "#..", "###"],
    "3": ["###", "..#", "###", "..#", "###"],
    "4": ["#.#", "#.#", "###", "..#", "..#"],
    "5": ["###", "#..", "###", "..#", "###"],
    "6": ["###", "#..", "###", "#.#", "###"],
    "7": ["###", "..#", "..#", "..#", "..#"],
    "8": ["###", "#.#", "###", "#.#", "###"],
    "9": ["###", "#.#", "###", "..#", "###"],
    ":": [".", "#", ".", "#", "."],
}

# 5x5 letter font, drawn with half-block characters (1 column per pixel,
# 2 pixel rows per text row) -> 5 cols x 3 rows, about 60% of digit height.
LETTERS = {
    "A": [".###.", "#...#", "#####", "#...#", "#...#"],
    "M": ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
    "P": ["####.", "#...#", "####.", "#....", "#...."],
}

DIGIT_ROWS = 5
LETTER_ROWS = 3
DIGIT_GAP = 2      # columns between digits
COLON_GAP = 1      # columns either side of a colon
SUFFIX_GAP = 3     # columns between the seconds and AM/PM
LETTER_GAP = 1     # columns between A/P and M

RESET = "\x1b[0m"
COLOR = "\x1b[38;2;125;196;228m"   # sapphire #7dc4e4
DATE_COLOR = "\x1b[1;38;2;183;189;248m"   # lavender #b7bdf8


def render_digits(text):
    """Return DIGIT_ROWS strings for e.g. '01:40:15'."""
    rows = [""] * DIGIT_ROWS
    for i, ch in enumerate(text):
        glyph = DIGITS[ch]
        if i:
            gap = COLON_GAP if (ch == ":" or text[i - 1] == ":") else DIGIT_GAP
            rows = [r + " " * gap for r in rows]
        for y in range(DIGIT_ROWS):
            rows[y] += "".join("██" if p == "#" else "  " for p in glyph[y])
    return rows


def render_suffix(word):
    """Return LETTER_ROWS strings for 'AM'/'PM' using half blocks."""
    out = [""] * LETTER_ROWS
    for i, ch in enumerate(word):
        glyph = LETTERS[ch]
        # one blank pixel row on top so the bottom pixel sits on the baseline
        px = ["....."] + glyph
        if i:
            out = [r + " " * LETTER_GAP for r in out]
        for y in range(LETTER_ROWS):
            top, bot = px[2 * y], px[2 * y + 1]
            line = ""
            for t, b in zip(top, bot):
                line += {(True, True): "█", (True, False): "▀",
                         (False, True): "▄", (False, False): " "}[(t == "#", b == "#")]
            out[y] += line
    return out


def build_block(now):
    hour = now.tm_hour % 12 or 12
    suffix = "AM" if now.tm_hour < 12 else "PM"
    digits = render_digits("%02d:%02d:%02d" % (hour, now.tm_min, now.tm_sec))
    letters = render_suffix(suffix)
    pad = " " * SUFFIX_GAP
    block = []
    for y in range(DIGIT_ROWS):
        ly = y - (DIGIT_ROWS - LETTER_ROWS)      # bottom-align with the digits
        tail = letters[ly] if ly >= 0 else ""
        block.append(digits[y] + (pad + tail if tail else ""))
    return block, suffix


def frame(cols, rows, now):
    block, _ = build_block(now)
    width = max(len(r) for r in block)
    date = time.strftime("%A  %d %B %Y", now)
    total_h = DIGIT_ROWS + 2                       # block + blank + date
    top = max(0, (rows - total_h) // 2)
    out = ["\x1b[H\x1b[2J"]
    for y, line in enumerate(block):
        # keep the AM/PM tail aligned even though only some rows have it
        left = max(0, (cols - width) // 2)
        out.append("\x1b[%d;%dH%s%s%s" % (top + 1 + y, left + 1, COLOR, line.rstrip(), RESET))
    dleft = max(0, (cols - len(date)) // 2)
    out.append("\x1b[%d;%dH%s%s%s" % (top + 1 + DIGIT_ROWS + 1, dleft + 1, DATE_COLOR, date, RESET))
    return "".join(out)


def main():
    argv = sys.argv[1:]
    fake = None
    if "--at" in argv:
        h, m, s = map(int, argv[argv.index("--at") + 1].split(":"))
        fake = time.struct_time((2026, 11, 20, h, m, s, 4, 324, 0))
    if "--once" in argv:
        cols, rows = map(int, argv[argv.index("--once") + 1].lower().split("x"))
        text = re.sub(r"\x1b\[[0-9;]*m", "", frame(cols, rows, fake or time.localtime()))
        # plain-text dump for testing: replay cursor moves onto a grid
        grid = [[" "] * cols for _ in range(rows)]
        for m in re.finditer(r"\x1b\[(\d+);(\d+)H((?:(?!\x1b).)*)", text):
            r, c = int(m.group(1)) - 1, int(m.group(2)) - 1
            for i, ch in enumerate(m.group(3)):
                if r < rows and c + i < cols:
                    grid[r][c + i] = ch
        print("\n".join("".join(row).rstrip() for row in grid))
        return

    dirty = {"size": True}
    signal.signal(signal.SIGWINCH, lambda *_: dirty.__setitem__("size", True))
    sys.stdout.write("\x1b[?25l")
    try:
        last = None
        while True:
            now = time.localtime()
            if now.tm_sec != last or dirty["size"]:
                last, dirty["size"] = now.tm_sec, False
                cols, rows = shutil.get_terminal_size((80, 24))
                sys.stdout.write(frame(cols, rows, now))
                sys.stdout.flush()
            time.sleep(0.1)
    except (KeyboardInterrupt, SystemExit):
        pass
    finally:
        sys.stdout.write("\x1b[?25h" + RESET + "\x1b[2J\x1b[H")
        sys.stdout.flush()


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    main()
