"""The people behind the counter at their full size: shopkeeper, estate agent, stamping Bailiff.

Run: python tools/art/make-people.py [keeper] [agent] [bailiff]     (nothing named: all)

Every person is one generated picture, plus copies of it in which one thing was redrawn
(mouth, eyes, arm). Only that part is taken from a copy, so nothing else can move.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import blank, save

shop = import_module("make-shop")
SOURCE = Path(__file__).resolve().parent / "source"
CELL = (240, 216)


def cells(names, block, left, bottom, purple=False, cell=CELL, change=None):
    """The pictures in real pixels, all cut alike and with the same colours.

    `change(name, picture)` may repair a picture first.
    `block`: pixels of the picture for one of ours. `left`: where the cell begins.
    `bottom`: the first row below the person, who stands on the last row of the cell.
    """
    wide, high = round(cell[0] * block), round(cell[1] * block)
    parts = []
    for name in names:
        part = Image.new("RGB", (wide, high), (255, 0, 255))
        picture = Image.open(SOURCE / f"{name}.png").convert("RGB")
        part.paste(change(name, picture) if change else picture, (-left, high - bottom))
        parts.append(np.array(part))
    strip = np.hstack(parts)
    solid = ~shop.background_mask(np.dstack([strip, np.full(strip.shape[:2], 255, np.uint8)]), (255, 0, 255))
    result = no_specks(shop.snapped(strip, solid, cell[0] * len(names), cell[1], 40, purple))
    return [result.crop((i * cell[0], 0, (i + 1) * cell[0], cell[1])) for i in range(len(names))]


def no_specks(image):
    """Single solid pixels in the air go, single holes in a figure are filled."""
    pixels = np.array(image)
    solid = np.pad(pixels[..., 3] > 0, 1)
    around = sum(np.roll(solid, (dy, dx), (0, 1)).astype(int) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx)[1:-1, 1:-1]
    solid = solid[1:-1, 1:-1]
    pixels[solid & (around <= 1)] = 0
    for y, x in np.argwhere(~solid & (around == 8)):
        pixels[y, x] = pixels[y, x - 1]
    return Image.fromarray(pixels)


def with_part(base, other, *boxes):
    """`base` with the rectangles `boxes` (left, top, right, bottom) taken from `other`."""
    result = base.copy()
    for box in boxes:
        result.paste(other.crop(box), box[:2])
    return result


def sheet(rows):
    image = blank(CELL[0] * len(rows[0]), CELL[1] * len(rows))
    for y, row in enumerate(rows):
        for x, cell in enumerate(row):
            image.paste(cell, (x * CELL[0], y * CELL[1]))
    return image


def places(block, left, bottom):
    """Turns rectangles measured in a generated picture into rectangles in the cell."""
    def place(x0, y0, x1, y1):
        across = [min(CELL[0], max(0, round((x - left) / block))) for x in (x0, x1)]
        down = [min(CELL[1], max(0, round(CELL[1] - (bottom - y) / block))) for y in (y0, y1)]
        return across[0], down[0], across[1], down[1]
    return place


def nose_up(cell, pixels=3):
    """The shopkeeper's nose goes up a little; what was below it fills the space."""
    before = np.array(cell)
    ys, xs = np.mgrid[0:CELL[1], 0:CELL[0]]
    nose = (np.abs((xs - 149) / 15.9) ** 2.6 + np.abs((ys - 112.5) / 11.6) ** 2.6 <= 1) & (before[..., 3] > 0)
    after = before.copy()
    for x in np.nonzero(nose.any(0))[0]:
        last = np.nonzero(nose[:, x])[0][-1]
        after[last - pixels + 1:last + 1, x] = before[last + 1, x]
    y, x = np.nonzero(nose)
    after[y - pixels, x] = before[y, x]
    return Image.fromarray(after)


def shopkeeper():
    """Columns: mouth closed, mouth open. Rows: smiling, nose twitch, eyes open, hand up."""
    cut = 5.42, 2, 1182
    place = places(*cut)
    closed, opened, look, hand = cells(["big-keeper", "big-keeper-open", "big-keeper-look", "big-keeper-hand"], *cut)
    columns = closed, with_part(closed, opened, place(560, 765, 830, 905))
    return sheet([
        columns,
        [nose_up(cell) for cell in columns],
        [with_part(cell, look, place(490, 540, 735, 640), place(490, 640, 620, 690)) for cell in columns],
        [with_part(cell, hand, place(850, 600, 1322, 1182)) for cell in columns],
    ])


def agent():
    """Columns: mouth closed, mouth open. Rows: smiling, winking, looking at you, coins in his eyes."""
    cut = 5.52, -10, 1179
    place = places(*cut)
    closed, opened, wink, look, coins = cells(["big-agent", "big-agent-open", "big-agent-wink", "big-agent-look", "big-agent-coins"], *cut)
    columns = closed, with_part(closed, opened, place(380, 480, 860, 770))
    return sheet([
        columns,
        [with_part(cell, wink, place(430, 270, 690, 465)) for cell in columns],
        [with_part(cell, look, place(465, 255, 860, 475)) for cell in columns],
        [with_part(cell, coins, place(440, 205, 860, 480), place(862, 520, 1323, 1179)) for cell in columns],
    ])


def bailiff():
    """Stamp raised, coming down, pressed on the paper."""
    cut = 5.65, -21, 1190
    place = places(*cut)
    raised, halfway, pressed = cells(["big-bailiff", "big-bailiff-halfway", "big-bailiff-pressed"], *cut, purple=True)
    # Beside the hat, beside the monocle, and everything from his shoulder down to the desk.
    arm = place(906, 100, 1323, 440), place(862, 440, 1323, 600), place(740, 600, 1323, 1190)
    return sheet([[
        raised,
        with_part(raised, halfway, *arm),
        with_part(raised, pressed, *arm),
    ]])


def hatless(sheet_image):
    """The Bailiff with the stamp pressed, taken apart: (him with his bald head, his hat)."""
    cell = np.array(sheet_image.crop((480, 0, 720, 216)))
    rows, columns = np.mgrid[:216, :240]
    red, green, blue, solid = (cell[..., channel].astype(int) for channel in range(4))
    skin = (green > red + 14) & (green > 70)
    # The brim hangs lower on the left. Ear, eyebrow and monocle are just below it.
    below_brim = np.where(columns < 79, 80, np.where(columns < 140, 70, 69))
    hat = (solid > 0) & ~skin & (rows < below_brim) & (columns > 58) & (columns < 166)
    lost = np.zeros_like(cell)
    lost[hat] = cell[hat]
    bald = cell.copy()
    bald[hat] = 0
    # A dome where the hat was, lit from the top left like the rest of him.
    ink, dark, middle, light, shine = (10, 6, 12), (47, 110, 116), (95, 184, 176), (150, 230, 214), (218, 250, 238)
    across, down = (columns - 115) / 35, (rows - 72) / 34
    far = np.hypot(across, down)
    free = (bald[..., 3] == 0) & (rows < 74)
    for limit, colour in ((1.0, ink), (0.955, dark), (0.87, middle)):
        bald[free & (far < limit)] = (*colour, 255)
    bald[free & (np.hypot(across + 0.12, down + 0.1) < 0.66)] = (*light, 255)
    bald[free & (np.hypot((columns - 101) / 9, (rows - 50) / 4.5) < 1)] = (*shine, 255)
    # Three hairs, of which he is proud.
    for start, lean in ((109, -1), (115, 0), (121, 1)):
        for step in range(9):
            bald[38 - step, start + round(lean * step * step / 14)] = (*middle, 255)
    return Image.fromarray(bald), Image.fromarray(lost[14:82, 58:166])


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["keeper", "agent", "bailiff"]
    if "keeper" in wanted:
        save(shopkeeper(), "sprites/people/shopkeeper-huge.png")
    if "agent" in wanted:
        save(agent(), "sprites/people/agent.png")
    if "bailiff" in wanted:
        stamping = bailiff()
        save(stamping, "sprites/people/bailiff-stamp.png")
        bald, hat = hatless(stamping)
        save(bald, "sprites/people/bailiff-bald.png")
        save(hat, "sprites/people/bailiff-hat.png")
