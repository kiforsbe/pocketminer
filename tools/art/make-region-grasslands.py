"""The grasslands region's own big things: landmarks, lava, far background.

Run: python tools/art/make-region-grasslands.py [landmarks] [flow] [pool] [backdrop]     (nothing named: all)

Everything lands in assets/tiles/grasslands. The region uses the common pictures for plants,
moss, ruins and animals (make-life.py), so those are not made here. The landmarks come from
generated pictures in tools/art/source (grasslands-landmark-*.png). Lava and background must
repeat, so they are drawn here, with the helpers of make-region-jungle.py.
"""
import sys
from importlib import import_module

import numpy as np
from PIL import Image

from pixels import ascii_art, blank, dot, rgba, save

jungle = import_module("make-region-jungle")
HERE = "tiles/grasslands/"
# Crust to white-hot. The first two are the magma of the abyss rock.
LAVA = ["3c0c18", "7a1c18", "bc3010", "ec6410", "fc9c1c", "ffd23c", "fff4a8"]


def bright_line(image, left, right, top, bottom):
    """The washing line is as thin as an outline and came out just as dark. Gives it the colour of rope."""
    pixels = np.array(image)
    clear = pixels[..., 3] == 0
    for x in range(left, right):
        for y in range(top, bottom):
            if not clear[y, x] and clear[y - 1, x] and (clear[y + 1, x] or clear[y + 2, x]):
                pixels[y, x] = rgba("c8a878")
    return Image.fromarray(pixels)


def landmarks():
    """Violet geode, derailed mine train, dwarf workshop."""
    workshop = bright_line(jungle.landmark("grasslands-landmark-3"), 56, 199, 8, 40)
    return jungle.row_of([jungle.landmark("grasslands-landmark-1", green=True), jungle.landmark("grasslands-landmark-2"), workshop], 224, 128)


def noise(width, height, seed, across, down):
    """Soft hills between 0 and 1 that repeat in both directions, `across` by `down` of them."""
    random = np.random.default_rng(seed)
    knots = random.random((down, across))
    y, x = np.mgrid[0:height, 0:width]
    fy, fx = y * down / height, x * across / width
    iy, ix = fy.astype(int), fx.astype(int)
    smooth = lambda t: t * t * (3 - 2 * t)
    ty, tx = smooth(fy - iy), smooth(fx - ix)
    at = lambda dy, dx: knots[(iy + dy) % down, (ix + dx) % across]
    return (at(0, 0) * (1 - tx) + at(0, 1) * tx) * (1 - ty) + (at(1, 0) * (1 - tx) + at(1, 1) * tx) * ty


def flow():
    """A lava fall, four frames of 32x64 that repeat downwards. The lava moves 16 rows in every
    frame; slow dark crusts float on it. Its edges stay where they are."""
    sheet = blank(128, 64)
    thick, thin = noise(32, 64, 5, 7, 3), noise(32, 64, 9, 16, 5)
    heat = thick * 0.55 + thin * 0.45
    heat = (heat - heat.min()) / (heat.max() - heat.min())
    edge = lambda y, phase: round(1.3 * np.sin(2 * np.pi * y / 64 + phase) + 0.8 * np.sin(6 * np.pi * y / 64 + phase))
    for frame in range(4):
        cell = blank(32, 64)
        for y in range(64):
            left, right = 4 + edge(y, 0.3), 27 + edge(y, 2.2)
            for x in range(left, right + 1):
                near = min(x - left, right - x)
                hot = heat[(y - 16 * frame) % 64, x]
                level = 0 if near == 0 else 2 if near == 1 else 1 if hot < 0.2 else 2 if hot < 0.34 else 3 if hot < 0.52 else 4 if hot < 0.68 else 5 if hot < 0.84 else 6
                dot(cell, x, y, LAVA[level])
        sheet.paste(cell, (frame * 32, 0))
    return sheet


# A bubble in its four frames: swelling, big, bursting, only a ring left.
BUBBLES = [
    ["..555..", ".56655.", "5444443"],
    ["..5555..", ".566555.", "56655544", "55555443", "54444433"],
    ["5..6..5.", "...5...6", ".5....5.", "4......4", "54.44.45"],
    [".......", "4.555.4", ".44444."],
]


def pool():
    """A lava lake, four frames of 32x32 that join left and right. Crusts drift, bubbles burst."""
    sheet = blank(128, 32)
    depths = noise(32, 32, 21, 4, 5) * 0.6 + noise(32, 32, 22, 8, 9) * 0.4
    ink = {str(i): colour for i, colour in enumerate(LAVA)}
    for frame in range(4):
        cell, turn = blank(32, 32), 2 * np.pi * frame / 4
        for x in range(32):
            top = jungle.SURFACE + round(0.8 * np.sin(2 * np.pi * x / 32 + turn) + 0.5 * np.sin(4 * np.pi * x / 32 - turn))
            for y in range(top, 32):
                depth = y - top
                sway = round(1.5 * np.sin(2 * np.pi * y / 16 + turn))
                hot = depths[y, (x + sway) % 32] + 0.24 - depth * 0.024
                level = 6 if depth == 0 else 5 if depth == 1 else 1 if hot < 0.24 else 2 if hot < 0.44 else 3 if hot < 0.64 else 4 if hot < 0.82 else 5
                if depth <= 1 and (x + 8 * frame) % 32 in range(5, 13):  # a crust drifts by
                    level = 1 if depth else 2
                dot(cell, x, y, LAVA[level])
        for x, y, late in ((4, 11, 0), (19, 11, 2)):
            bubble = ascii_art(BUBBLES[(frame + late) % 4], ink)
            cell.alpha_composite(bubble, (x, y - bubble.height + 1))
        for x, y, late in ((11, 20, 1), (25, 24, 3)):  # small ones below the surface
            step = (frame + late) % 4
            if step < 3:
                for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1))[: 4 if step else 2]:
                    dot(cell, x + dx, y - step * 2 + dy, LAVA[5 if step else 4])
        sheet.paste(cell, (frame * 32, 0))
    return sheet


def dripstone(shape, x, foot, length, width, up):
    """One tapering stone from `foot`, upwards or downwards."""
    for n in range(length):
        half = width * (1 - n / length) ** 1.5 + 0.4
        y = foot - n if up else foot + n
        shape.ellipse(x + np.sin(n * 0.12 + x) * 0.8, y, half, 1)


def backdrop():
    """A wide cave with dripstones, and crystals that glimmer far away."""
    far, middle, near, crystals = (jungle.Silhouette(384, 192) for _ in range(4))
    random = np.random.default_rng(31)
    top, bottom = far.ground(34, 18, 21, True), far.ground(146, 16, 22)
    for x in range(8, 384, 17):
        x += int(random.integers(-5, 6))
        dripstone(far, x, int(top[x % 384]) - 3, int(random.integers(12, 44)), int(random.integers(3, 7)), False)
        if random.random() < 0.7:
            dripstone(far, x + 6, int(bottom[(x + 6) % 384]) + 3, int(random.integers(10, 36)), int(random.integers(3, 8)), True)
    top, bottom = middle.ground(14, 12, 23, True), middle.ground(170, 12, 24)
    for x, length, width in ((30, 62, 11), (52, 30, 7), (128, 44, 9), (215, 74, 13), (238, 36, 8), (318, 50, 10), (362, 28, 7)):
        dripstone(middle, x, int(top[x]) - 3, length, width, False)
    for x, length, width in ((36, 40, 12), (92, 60, 14), (112, 26, 8), (196, 34, 10), (276, 66, 15), (298, 32, 9), (350, 22, 8)):
        dripstone(middle, x, int(bottom[x]) + 4, length, width, True)
    for x in (160,):  # one column that has grown together
        dripstone(middle, x, 178, 110, 15, True)
        dripstone(middle, x, 8, 110, 13, False)
    near.ground(184, 8, 25)
    facets = jungle.Silhouette(384, 192)  # the lit left half of every crystal
    for x, sizes in ((66, ((-9, 12, 3, -0.5), (0, 30, 5, -0.12), (9, 19, 4, 0.35), (17, 10, 3, 0.7))),
                     (244, ((-14, 14, 3, -0.6), (-5, 24, 4, -0.25), (5, 38, 6, 0.1), (16, 17, 4, 0.5))),
                     (326, ((-6, 16, 4, -0.4), (3, 25, 5, 0.15)))):
        for shift, tall, half, lean in sizes:
            foot = int(bottom[x + shift]) + 4
            for step in range(tall + 4):
                wide = half * min(1, (tall + 4 - step) / (half * 1.8))
                middle_x = x + shift + lean * step
                crystals.ellipse(middle_x, foot - step, wide, 0.6)
                facets.ellipse(middle_x - wide * 0.55, foot - step, wide * 0.45, 0.6)
    facets.solid &= crystals.solid
    image = jungle.layered(384, 192, "080811", [(far, "0e0f1c", "121426"), (crystals, "1f1838", None), (facets, "33285c", None), (middle, "151628", "1b1d34"), (near, "1b1c32", None)])
    return image


PICTURES = {"landmarks": landmarks, "flow": flow, "pool": pool, "backdrop": backdrop}

if __name__ == "__main__":
    for wanted in sys.argv[1:] or PICTURES:
        save(PICTURES[wanted](), f"{HERE}{wanted}.png")
