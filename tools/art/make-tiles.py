"""Draws the mine: rock, wall, ore, nuggets, cracks, ladder, shaft, lift, grass.

Rock, wall and grass exist once per region. The stones come from stones.py; the
colours and the character of each layer are listed here.

Run: python tools/art/make-tiles.py
The result is always the same, because every random choice has a fixed seed.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import (DARK_WOOD, IRON, WOOD, ascii_art, beam, blank, bolt, dot, rect, rgba, save)
from stones import SIZE, beds, caps, cobbles, glints, lichen, pits, polish, rock, roots, sand, spores, stack, wall_layer

# The four layers of the grasslands, from the top down. stones.py explains the fields.
LAYERS = [
    {"mortar": ["26120f", "3a1e16"], "stone": ["56301f", "6f4027", "87512f", "a0673b", "bb834e"], "wide": 1.15, "count": 88, "round": 3.0, "seed": 11},
    {"mortar": ["10162a", "1b2340"], "stone": ["2c3858", "3b4a6e", "4c5d84", "61739a", "8092b6"], "wide": 1.9, "count": 92, "round": 4.0, "seed": 22},
    {"mortar": ["0d0a16", "181225"], "stone": ["292237", "372e49", "463b5a", "594d6f", "72658a"], "wide": 0.95, "count": 70, "round": 2.6, "seed": 33},
    {"mortar": ["050309", "0d0713"], "stone": ["140d1e", "1d132b", "281a39", "35234a", "493062"], "wide": 1.1, "count": 60, "round": 2.4, "seed": 44, "magma": ["2c0b16", "4c121e", "7a261c"]},
]

# The other regions. Three things decide the colours: neighbouring layers differ in
# hue and brightness; no layer has the middle tone of an ore (so the red rock is
# darker than iron, the sand duller than gold, the snow stones darker than silver);
# and deeper is darker, as in the grasslands.
REGIONS = {
    "desert": [
        # Flat sandstone slabs with beds of loose sand running between them.
        {"mortar": ["5a3a24", "74502f"], "stone": ["94693f", "aa7f4e", "bd9460", "cfa974", "e0c08c"], "wide": 2.3, "count": 62, "round": 7.0, "seed": 111, "wallDark": 0.74,
         "detail": [(beds, {"lines": 12}), (sand, {"colours": ["f0d69c", "d8b278", "bf955c", "8a6039"], "ribbons": [(18, 11), (78, 15)]})]},
        # Ochre blocks full of holes from the wind.
        {"mortar": ["2c1f0c", "3e2d12"], "stone": ["5c4417", "745720", "8c6b2b", "a58239", "be9c50"], "wide": 1.25, "count": 50, "round": 7.0, "seed": 122,
         "detail": [(pits, {"amount": 170})]},
        # Red canyon rock: tall boulders with stripes that run on from one to the next.
        {"mortar": ["17060d", "240a13"], "stone": ["36111b", "471824", "5a212b", "6f2d33", "874140"], "wide": 0.8, "count": 46, "round": 3.2, "seed": 133,
         "detail": [(beds, {"lines": 20, "broken": 0.2})]},
        {"mortar": ["0a0305", "140608"], "stone": ["1c090d", "290e13", "38141a", "4a1c20", "612a2a"], "wide": 1.1, "count": 74, "round": 2.2, "seed": 144, "calm": True, "gap": 1.4,
         "magma": ["4a120a", "80280e", "cc5f1a"], "glow": 4, "routes": (((12, 20), (66, 44)), ((108, 60), (90, 112)), ((20, 84), (58, 106)))},
    ],
    "frozen": [
        # Round field stones with snow lying on them.
        {"mortar": ["17223d", "223050"], "stone": ["37486c", "465980", "566b93", "687ea6", "8197bc"], "wide": 1.25, "count": 72, "round": 2.8, "seed": 211, "wallDark": 0.72,
         "detail": [(caps, {"colours": ["e9f3fc", "c3d7ec", "93aed0"], "share": 0.7, "deep": 3})]},
        # Clear ice: big splinters, thin joints, slanted light.
        {"mortar": ["123f58", "1c5470"], "stone": ["1f617f", "2b7694", "3a8ca8", "56a7bf", "a6e0ea"], "wide": 1.0, "count": 38, "round": 1.5, "seed": 222, "calm": True, "gap": 0.8,
         "detail": [(polish, {"share": 0.75})]},
        # Thin slate that bends.
        {"mortar": ["0c1024", "141a33"], "stone": ["1d2745", "273356", "334168", "42527c", "586a96"], "wide": 3.6, "count": 96, "round": 5.0, "seed": 233, "wave": 5,
         "detail": [(beds, {"lines": 8})]},
        {"mortar": ["020408", "05090f"], "stone": ["070c12", "0b131b", "101c26", "182833", "253b47"], "wide": 0.8, "count": 44, "round": 1.6, "seed": 244, "calm": True,
         "detail": [(glints, {"colours": ["1f6f86", "7fe9f5"], "amount": 26, "stars": 4})]},
    ],
    "jungle": [
        # Small clods of earth under moss, with roots between them.
        {"mortar": ["20140c", "2e1e12"], "stone": ["412c1a", "543a22", "684a2c", "7e5e3a", "98764c"], "wide": 1.1, "count": 120, "round": 2.3, "seed": 311,
         "detail": [(caps, {"colours": ["8fb83a", "5f8f2a", "3c6420"], "share": 0.4, "deep": 2}),
                    (roots, {"colours": ["b98a58", "8f6238", "20120a"], "strands": ((22, 6, 78, 3, 0.15), (30, 48, 52, 2, 0.6), (92, 30, 86, 3, -0.12), (86, 78, 44, 2, -0.5), (60, 110, 40, 2, 0.1))})]},
        # Old square blocks, as if a temple once stood here.
        {"mortar": ["151c18", "202a23"], "stone": ["3a463c", "4a584b", "5c6b5b", "71806d", "8b9984"], "wide": 1.6, "count": 40, "round": 9.0, "seed": 322,
         "detail": [(lichen, {"colours": ["6a8f3a", "4c7030"], "amount": 34})]},
        # Upright pillars of teal stone.
        {"mortar": ["051418", "0a2025"], "stone": ["0f3338", "164349", "20555a", "2f6b6e", "4a8a88"], "wide": 0.32, "count": 74, "round": 5.0, "seed": 333},
        {"mortar": ["07030f", "0e0719"], "stone": ["180b2b", "22113c", "2f1a50", "402668", "5a3a88"], "wide": 1.1, "count": 50, "round": 2.0, "seed": 344, "calm": True, "gap": 1.5,
         "detail": [(spores, {"colours": ["3f7f7a", "9df0c0"], "groups": 9})]},
    ],
}

# Ore colours: outline, dark, middle, light, highlight.
ORES = [
    ("coal", ["07070f", "1d2233", "343c54", "5a6888", "a9bddb"]),
    ("copper", ["3a1008", "99380f", "d9621d", "f8944a", "ffd9a6"]),
    ("tin", ["13262b", "47727a", "7ea9ad", "afd3d2", "effffb"]),
    ("iron", ["210b0c", "672620", "9a4030", "c56b4e", "f3d3c4"]),
    ("silver", ["161a30", "7382a8", "b1c0dc", "dfe9f8", "ffffff"]),
    ("gold", ["43200a", "b86a09", "f0ab10", "ffd83a", "fffbc4"]),
    ("ruby", ["36041a", "970d2f", "dc1f42", "ff5f70", "ffd9dc"]),
    ("sapphire", ["071040", "173fae", "2b74ec", "66b2ff", "dcf5ff"]),
]
GEMS = {"ruby", "sapphire"}
ROUGH = {"coal", "iron"}  # broken with flatter faces than the soft metals


def inside(points, xs, ys):
    """True for the pixels inside a polygon."""
    result = np.zeros(xs.shape, bool)
    for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]):
        crosses = (y0 > ys) != (y1 > ys)
        with np.errstate(divide="ignore", invalid="ignore"):
            result ^= crosses & (xs < (x1 - x0) * (ys - y0) / (y1 - y0) + x0)
    return result


def paint(cell, solid, level, colours):
    """Lays one lump over the cell: its outline is the outer ring of its own pixels."""
    padded = np.pad(solid, 1)
    core = solid & padded[:-2, 1:-1] & padded[2:, 1:-1] & padded[1:-1, :-2] & padded[1:-1, 2:]
    cell[solid] = rgba(colours[0])
    for number in range(4):
        cell[core & (level == number)] = rgba(colours[number + 1])


def chunk(cell, x, y, width, height, colours, seed, rough=False):
    """An irregular lump whose box starts at x, y. Light comes from the top left."""
    random = np.random.default_rng(seed)
    ys, xs = np.mgrid[0:cell.shape[0], 0:cell.shape[1]] + 0.5
    corners = 6 if rough else 7
    turn = random.random() * 6.28
    points = []
    for i in range(corners):
        angle = turn + (i + random.uniform(-0.28, 0.28)) * 2 * np.pi / corners
        reach = random.uniform(0.88, 1.15)
        points.append([np.cos(angle) * reach, np.sin(angle) * reach])
    low = np.min(points, 0)
    span = np.max(points, 0) - low
    # Stretch the outline so the lump fills its box exactly.
    points = [(x + (px - low[0]) / span[0] * width, y + (py - low[1]) / span[1] * height) for px, py in points]
    solid = inside(points, xs, ys)
    across = (xs - x - width / 2) / width * 2
    down = (ys - y - height / 2) / height * 2
    slope = across * 0.8 + down + (0.22 * np.sign(across - down * 0.4 - 0.1) if rough else 0)
    level = np.select([slope < -0.42, slope < 0.42], [2, 1], 0)
    # One strong glint near the top left corner, three pixels in an L.
    gx, gy = int(x + width * 0.3), int(y + height * 0.27)
    for px, py in ((gx, gy), (gx + 1, gy), (gx, gy + 1)) if width > 6 else ():  # on a crumb it would be all one sees
        level[min(py, cell.shape[0] - 1), min(px, cell.shape[1] - 1)] = 3
    paint(cell, solid, level, colours)


def crystal(cell, x, y, length, width, angle, colours):
    """A pointed crystal centred on x, y. Angle 0 points up, 90 to the right."""
    ys, xs = np.mgrid[0:cell.shape[0], 0:cell.shape[1]] + 0.5
    turn = np.radians(angle)
    ahead = np.array([np.sin(turn), -np.cos(turn)])
    side = np.array([np.cos(turn), np.sin(turn)])
    half, wide = length / 2, width / 2
    shape = [(half, 0), (half - wide * 1.1, wide), (-half + wide * 0.5, wide), (-half, wide * 0.4),
             (-half, -wide * 0.4), (-half + wide * 0.5, -wide), (half - wide * 1.1, -wide)]
    points = [tuple(np.array([x, y]) + ahead * a + side * b) for a, b in shape]
    solid = inside(points, xs, ys)
    along = (xs - x) * ahead[0] + (ys - y) * ahead[1]
    beside = (xs - x) * side[0] + (ys - y) * side[1]
    # The long face nearest the light is bright, the other one is dark.
    if side[0] * 0.8 + side[1] < 0:
        beside = -beside
    level = np.select([beside < -wide * 0.12, beside < wide * 0.42], [2, 1], 0)
    level[(beside < -wide * 0.12) & (np.abs(along - half * 0.25) < 1.3)] = 3
    paint(cell, solid, level, colours)


# One lump of ore in each cell: four big ones, four middling, four small and two crumbs, as
# (width, height) and for crystals (length, width, angle). src/render/edges.js scatters them.
LUMP = 18  # pixels of a cell
LUMPS = [(13, 11), (11, 13), (14, 10), (12, 12), (10, 8), (8, 9), (9, 9), (10, 9), (7, 6), (6, 6), (6, 7), (7, 7), (5, 4), (4, 4)]
SPLINTERS = [(15, 8, -12), (14, 8, 38), (15, 7.5, 72), (13, 8.5, 8), (11, 6.5, -40), (11, 6, 15), (12, 6, 100), (10, 6.5, 55), (8, 5, 20), (8, 4.5, -60), (7, 5, 90), (8, 5, -10), (5, 4, 30), (5, 3.6, -45)]


def ore_sheet():
    """One row of lumps for each of the eight ores."""
    sheet = blank(LUMP * len(LUMPS), LUMP * len(ORES))
    for row, (name, colours) in enumerate(ORES):
        colours = [blend(colours[0], colours[1], 0.4), *colours[1:]]  # a soft outline: they are part of the wall
        for look, (width, height) in enumerate(LUMPS):
            cell = np.zeros((LUMP, LUMP, 4), np.uint8)
            if name in GEMS:
                crystal(cell, LUMP / 2 - 0.5, LUMP / 2 - 0.5, *SPLINTERS[look], colours)
            else:
                chunk(cell, (LUMP - width) // 2, (LUMP - height) // 2, width, height, colours, seed=row * 100 + look, rough=name in ROUGH)
            sheet.paste(Image.fromarray(cell), (look * LUMP, row * LUMP))
    return sheet


def blend(one, other, share):
    """A colour between two, as text."""
    return "".join(f"{round(int(one[i:i + 2], 16) * (1 - share) + int(other[i:i + 2], 16) * share):02x}" for i in (0, 2, 4))


def nugget_sheet():
    """The same lumps, one at a time, for ore that has come loose."""
    sheet = blank(96, 48)
    sizes = [(10, 9), (9, 9), (10, 8), (9, 10)]
    for column, (name, colours) in enumerate(ORES):
        for look, (width, height) in enumerate(sizes):
            cell = np.zeros((12, 12, 4), np.uint8)
            if name in GEMS:
                crystal(cell, 6, 6, 11, 6.5, (15, -35, 60, 0)[look], colours)
            else:
                chunk(cell, (12 - width) // 2, (12 - height) // 2, width, height, colours, seed=900 + column * 10 + look, rough=name in ROUGH)
            sheet.paste(Image.fromarray(cell), (column * 12, look * 12))
    return sheet


def cracks():
    """Dark cracks from the middle outwards; the pale lower edge shows on black rock."""
    lines = [
        [(7, 4), (7, 6), (9, 8), (8, 10), (9, 12)],
        [(7, 7), (4, 6), (2, 7)],
        [(9, 8), (12, 6), (13, 4)],
        [(7, 4), (5, 1)],
        [(8, 10), (5, 12), (4, 15)],
        [(9, 8), (12, 10), (15, 10)],
        [(4, 6), (2, 3), (0, 2)],
        [(9, 12), (12, 15)],
        [(12, 6), (10, 3), (10, 0)],
        [(5, 12), (1, 11)],
    ]
    sheet = blank(48, 16)
    for stage, (amount, thick) in enumerate(((1, False), (5, False), (10, True))):
        cell = blank(16, 16)
        for line in lines[:amount]:
            for (x0, y0), (x1, y1) in zip(line, line[1:]):
                steps = max(abs(x1 - x0), abs(y1 - y0))
                for i in range(steps + 1):
                    x, y = round(x0 + (x1 - x0) * i / steps), round(y0 + (y1 - y0) * i / steps)
                    if (x + y) % 3 and 0 <= y + 1 < 16 and x + 1 < 16 and not cell.getpixel((x + 1, y + 1))[3]:
                        dot(cell, x + 1, y + 1, "8d7f8c")
                    dot(cell, x, y, "09060d")
                    if thick and 4 <= x <= 11:
                        dot(cell, x + 1, y, "09060d")
        sheet.paste(cell, (stage * 16, 0))
    return sheet


def ladder():
    image = blank(32, 32)
    for i, y in enumerate((2, 10, 18, 26)):
        beam(image, 6, y, 20, 5, seed=70 + i, vertical=False)
    for x, seed in ((4, 81), (23, 82)):
        beam(image, x, 0, 5, 32, seed=seed, vertical=True)
    for y in (4, 12, 20, 28):  # one nail where each rung meets a rail
        for x in (6, 25):
            dot(image, x, y, IRON[0])
            dot(image, x, y - 1, IRON[4])
    return image


def shaft():
    image = blank(64, 64, "120b12")
    # Boards at the back, too dark to compete with the lift in front of them.
    for i, x in enumerate(range(8, 56, 8)):
        beam(image, x, 0, 8, 64, ["100910", "1a1016", "23161a", "2a1b1e", "302022"], seed=90 + i, vertical=True)
    for x, y in ((11, 20), (27, 44), (43, 12), (51, 50)):
        dot(image, x, y, "4a3a40")
    # The shadow the frame throws on the boards.
    rect(image, 8, 0, 3, 64, "120b12")
    beam(image, 8, 27, 48, 7, DARK_WOOD, seed=99, vertical=False)
    rect(image, 8, 34, 48, 2, "120b12")
    for x, seed in ((0, 101), (56, 102)):
        beam(image, x, 0, 8, 64, seed=seed, vertical=True)
        bolt(image, x, 26, 8)
    return image


def lift():
    """The cage hangs between the shaft posts; only its floor reaches over them."""
    image = blank(64, 64)
    edge, dark, middle, light, shine = IRON
    for x, seed in ((9, 112), (50, 113)):
        beam(image, x, 14, 5, 46, seed=seed, vertical=True)  # posts
    beam(image, 8, 9, 48, 7, seed=111, vertical=False)       # roof
    for x in (8, 48):
        bolt(image, x, 8, 8)
    # A low rail on each side leaves the way out open.
    for x in (14, 46):
        beam(image, x, 44, 4, 5, seed=114, vertical=False)
        rect(image, 17 if x == 14 else 46, 44, 1, 5, WOOD[0])
    # Iron floor, the bottom four rows at full width.
    for y, colour in zip(range(60, 64), (edge, light, middle, edge)):
        rect(image, 0, y, 64, 1, colour)
    for x in range(3, 64, 8):
        dot(image, x, 61, shine)
        dot(image, x + 1, 62, dark)
    rect(image, 0, 60, 1, 4, edge)
    rect(image, 63, 60, 1, 4, edge)
    # The hook in the middle of the roof holds the rope.
    hook = ascii_art([
        "...####...", "..#hlm#...", ".#l####m#.", ".#l#..#m#.", ".#l#..#m#.", ".#ml##md#.",
        "..#mmdd#..", "##########", "#hllllmmd#", "##########",
    ], {"#": edge, "h": shine, "l": light, "m": middle, "d": dark})
    image.alpha_composite(hook, (27, 0))
    return image


def grass():
    """Row 4 is the ground line: blades stand above it, turf hangs below it."""
    outline_colour, dark, middle, light, shine = "12340f", "1f6a1c", "3f9c1e", "74cc26", "c3f04a"
    random = np.random.default_rng(7)
    image = blank(64, 16)
    # Hanging lobes of turf, each a few pixels wide; widths add up to 64.
    x = 0
    for width, depth in ((7, 10), (5, 7), (8, 12), (6, 8), (5, 11), (7, 7), (6, 10), (8, 13), (5, 8), (7, 11)):
        for i in range(width):
            drop = depth - (2 if i in (0, width - 1) else 0) - (1 if i in (1, width - 2) and width > 5 else 0)
            for y in range(3, drop + 1):
                colour = light if y < 6 else middle if y < drop - 2 else dark
                if y == 6 and i % 3 == 1:
                    colour = light
                if i == width - 1 and y > 5:
                    colour = dark
                dot(image, x + i, y, colour)
            dot(image, x + i, drop + 1, outline_colour)
        x += width
    for x in range(64):
        dot(image, x, 3, shine if random.random() < 0.7 else light)
        if random.random() < 0.5:
            height = int(random.integers(1, 4))
            for i in range(height):
                dot(image, x, 2 - i, shine if i == height - 1 else light if x % 2 else middle)
    return image


def ground_cover(colours, lobes, edge_soft=True):
    """The hanging part of sand, snow or leaves. Colours: outline, dark, middle, light, shine.

    `lobes` are (width, depth) from left to right; the widths add up to 64.
    """
    outline_colour, dark, middle, light, shine = colours
    if sum(width for width, _ in lobes) != 64:
        raise ValueError("the lobes must fill 64 pixels")
    image, x = blank(64, 16), 0
    for width, depth in lobes:
        for i in range(width):
            corner = min(i, width - 1 - i)
            drop = depth - ((2 if corner == 0 else 1 if corner == 1 and width > 5 else 0) if edge_soft else 0)
            for y in range(3, drop + 1):
                dot(image, x + i, y, shine if y == 3 else light if y < 5 else dark if y >= drop - 1 or (i == width - 1 and y > 5) else middle)
            dot(image, x + i, drop + 1, outline_colour)
        x += width
    return image


def desert_ground():
    """Dune sand: shallow scoops with ripples, and dry tufts here and there."""
    image = ground_cover(["7c5228", "c08e4c", "dcb06a", "f0cf8c", "fff0ba"], [(11, 8), (9, 6), (14, 10), (8, 7), (12, 9), (10, 6)])
    for x, y in ((3, 6), (4, 6), (5, 6), (24, 6), (25, 6), (26, 6), (27, 7), (28, 7), (29, 7), (46, 6), (47, 6), (48, 7), (49, 7)):
        dot(image, x, y, "c08e4c")  # ripples
    straw = {"o": "5c4a1c", "d": "8a7a30", "l": "c9b552"}
    tuft = ascii_art(["l.d.l", ".dld.", ".ldd."], straw)
    small = ascii_art(["...", "l.d", ".d."], straw)
    for x, picture in ((6, tuft), (19, small), (34, tuft), (52, small), (57, tuft)):
        image.alpha_composite(picture, (x, 0))
    return image


def frozen_ground():
    """Snow in soft heaps, with icicles of different lengths under its edge."""
    image = ground_cover(["45618c", "a5c3e2", "cfe2f4", "f0f8ff", "ffffff"], [(9, 7), (7, 5), (12, 8), (8, 6), (10, 7), (6, 5), (12, 8)])
    for x, length in ((2, 5), (6, 3), (12, 7), (20, 4), (24, 6), (31, 8), (39, 4), (42, 6), (49, 7), (55, 3), (59, 6)):
        top = max(y for y in range(16) if image.getpixel((x, y))[3])  # the snow's lowest row here
        for i in range(length):
            y = top + i
            if y > 15:
                break
            wide = 3 if i < length / 3 else 2 if i < length * 0.7 else 1
            for dx in range(wide):
                dot(image, x + dx, y, "f2fdff" if dx == 0 else "8fd3ef" if dx == 1 else "4f97c6")
    for x, width in ((1, 6), (12, 4), (18, 9), (33, 5), (41, 8), (54, 7)):
        rect(image, x, 2, width, 1, "ffffff")
        rect(image, x + 1, 1, width - 3, 1, "e6f2fd")
    return image


def jungle_ground():
    """Thick leaves over the edge, long blades, and vines down to the last row."""
    image = ground_cover(["0b2c18", "15612c", "239036", "55c23a", "b8f04e"], [(6, 9), (8, 12), (5, 7), (7, 10), (9, 12), (5, 8), (8, 11), (6, 7), (10, 12)])
    for x in (10, 29, 46, 60):  # a vine: a swinging stem with a leaf on each side in turn
        for y in range(6, 16):
            sway = round(np.sin(y * 0.8 + x))
            dot(image, x + sway, y, "0f4a24" if y % 3 else "2f8f35")
            if y % 3 == 0:
                side = 1 if y % 2 else -1
                dot(image, x + sway + side, y, "7ddc3f")
                dot(image, x + sway + side * 2, y, "39a838")
                dot(image, x + sway + side, y + 1, "39a838")
    random = np.random.default_rng(17)
    for x in range(64):
        if random.random() < 0.72:
            height = int(random.choice([1, 2, 2, 3, 3]))
            for i in range(height):
                dot(image, x, 2 - i, "b8f04e" if i == height - 1 else "55c23a" if x % 2 else "239036")
    for x in (17, 50):  # one small flower now and then
        rect(image, x, 5, 3, 1, "ff6a6a")
        rect(image, x + 1, 4, 1, 3, "ff6a6a")
        dot(image, x + 1, 5, "ffe25a")
    return image


GROUNDS = {"desert": desert_ground, "frozen": frozen_ground, "jungle": jungle_ground}


def stone_shapes():
    """The outline of every single stone of every rock, for the holes through which ore is seen.

    Each region gets a picture with one solid shape per stone, joints included, so that two
    missing neighbours leave one hole. Where each shape is, and where its stone lies in the
    128x128 texture, goes into src/render/stones.js: a page opened from disk cannot measure
    a picture itself.
    """
    lists = {}
    for region, layers in {"grassland": LAYERS, **REGIONS}.items():
        shapes, lists[region] = [], []
        for layer in layers:
            stones, _ = cobbles(layer)
            while (stones < 0).any():  # the joints go to the stones beside them
                for turn in ((0, 1), (1, 1), (0, -1), (1, -1)):
                    beside = np.roll(stones, turn[1], turn[0])
                    stones = np.where((stones < 0) & (beside >= 0), beside, stones)
            found = []
            for number in np.unique(stones):
                ys, xs = np.nonzero(stones == number)
                # A stone over the edge of the texture goes on at the other side.
                xs, ys = (np.where(at < SIZE / 2, at + SIZE, at) if at.min() == 0 and at.max() == SIZE - 1 else at for at in (xs, ys))
                shape = np.zeros((ys.max() - ys.min() + 1, xs.max() - xs.min() + 1), bool)
                shape[ys - ys.min(), xs - xs.min()] = True
                found.append([int(xs.min()), int(ys.min()), shape.shape[1], shape.shape[0], 0, 0])
                shapes.append((shape, found[-1]))
            lists[region].append(found)
        x = y = tall = 0
        for shape, entry in sorted(shapes, key=lambda pair: -pair[0].shape[0]):  # in rows, the tall ones first
            if x + entry[2] > 512:
                x, y, tall = 0, y + tall, 0
            entry[4:] = [x, y]
            x, tall = x + entry[2], max(tall, entry[3])
        sheet = np.zeros((y + tall, 512, 4), np.uint8)
        for shape, (_, _, width, height, x, y) in shapes:
            sheet[y:y + height, x:x + width][shape] = rgba("ffffff")
        save(Image.fromarray(sheet), f"tiles/{'grasslands' if region == 'grassland' else region}/stones.png")
    rows = ",\n".join(f"    {region}: {json.dumps(layers, separators=(',', ':'))}" for region, layers in lists.items())
    STONES.write_text(STONES_HEAD + rows + ",\n  });\n\n  Object.assign(PocketMiner, { STONES });\n})();\n", encoding="utf-8", newline="\n")


STONES = Path(__file__).resolve().parents[2] / "src" / "render" / "stones.js"
STONES_HEAD = """"use strict";

// Where every stone of every rock texture lies. Made by tools/art/make-tiles.py; do not edit.
//
// STONES[region][layer] is a list of [x, y, width, height, sheetX, sheetY]: its box in the
// 128x128 texture (it may reach over the edge and go on at the other side) and where its
// shape is in stones.png of the region. terrain.js takes some of them out of the wall to
// show the ore behind it.
(() => {
  const STONES = Object.freeze({
"""


if __name__ == "__main__":
    stone_shapes()
    save(stack([rock(layer) for layer in LAYERS]), "tiles/grasslands/rock.png")
    save(stack([rock(wall_layer(layer)) for layer in LAYERS]), "tiles/grasslands/wall.png")
    save(ore_sheet(), "tiles/ore.png")
    save(nugget_sheet(), "sprites/things/nuggets.png")
    save(cracks(), "tiles/cracks.png")
    save(ladder(), "tiles/ladder.png")
    save(shaft(), "tiles/shaft.png")
    save(lift(), "tiles/lift.png")
    save(grass(), "tiles/grasslands/grass.png")
    for region, layers in REGIONS.items():
        save(stack([rock(layer) for layer in layers]), f"tiles/{region}/rock.png")
        save(stack([rock(wall_layer(layer)) for layer in layers]), f"tiles/{region}/wall.png")
        save(GROUNDS[region](), f"tiles/{region}/grass.png")
