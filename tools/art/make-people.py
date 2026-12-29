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


def cells(names, block, left, bottom, colours=40):
    """The pictures in real pixels, all cut alike and with the same colours.

    `block`: pixels of the picture for one of ours. `left`: where the cell begins.
    `bottom`: the first row below the person, who stands on the last row of the cell.
    """
    wide, high = round(CELL[0] * block), round(CELL[1] * block)
    parts = []
    for name in names:
        part = Image.new("RGB", (wide, high), (255, 0, 255))
        part.paste(Image.open(SOURCE / f"{name}.png").convert("RGB"), (-left, high - bottom))
        parts.append(np.array(part))
    strip = np.hstack(parts)
    solid = ~shop.background_mask(np.dstack([strip, np.full(strip.shape[:2], 255, np.uint8)]), (255, 0, 255))
    result = no_specks(shop.snapped(strip, solid, CELL[0] * len(names), CELL[1], colours))
    return [result.crop((i * CELL[0], 0, (i + 1) * CELL[0], CELL[1])) for i in range(len(names))]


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
