"""Draws the mine: rock, wall, ore, nuggets, cracks, ladder, shaft, lift, grass.

Run: python tools/art/make-tiles.py
The result is always the same, because every random choice has a fixed seed.
"""
import heapq

import numpy as np
from PIL import Image

from pixels import (DARK_WOOD, IRON, WOOD, ascii_art, beam, blank, bolt, dot, rect, rgba, save)

SIZE = 128  # one rock texture; it repeats in both directions

# Each layer: mortar, then stone colours from dark to light, how much wider than
# tall the stones are, how many there are, and how rounded (2 = round, 5 = square).
LAYERS = [
    {"mortar": ["26120f", "3a1e16"], "stone": ["56301f", "6f4027", "87512f", "a0673b", "bb834e"], "wide": 1.15, "count": 88, "round": 3.0, "seed": 11},
    {"mortar": ["10162a", "1b2340"], "stone": ["2c3858", "3b4a6e", "4c5d84", "61739a", "8092b6"], "wide": 1.9, "count": 92, "round": 4.0, "seed": 22},
    {"mortar": ["0d0a16", "181225"], "stone": ["292237", "372e49", "463b5a", "594d6f", "72658a"], "wide": 0.95, "count": 70, "round": 2.6, "seed": 33},
    {"mortar": ["050309", "0d0713"], "stone": ["140d1e", "1d132b", "281a39", "35234a", "493062"], "wide": 1.1, "count": 60, "round": 2.4, "seed": 44, "magma": ["2c0b16", "4c121e", "7a261c"]},
]


def wrapped(delta):
    """Distance on a surface whose edges are joined, which is what hides the seam."""
    return (delta + SIZE / 2) % SIZE - SIZE / 2


def cobbles(layer):
    """Returns the stone number of every pixel (-1 = mortar) and the stone centres."""
    random = np.random.default_rng(layer["seed"])
    count, wide, power = layer["count"], layer["wide"], layer["round"]
    ys, xs = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    points = random.random((count, 2)) * SIZE
    weight = random.choice([0.72, 0.9, 1.0, 1.15, 1.3], count)
    for step in range(7):
        dx = np.abs(wrapped(xs[..., None] - points[:, 0])) / wide ** 0.5
        dy = np.abs(wrapped(ys[..., None] - points[:, 1])) * wide ** 0.5
        distance = (dx ** power + dy ** power) ** (1 / power) / weight
        order = np.argsort(distance, axis=-1)
        nearest = order[..., 0]
        if step == 6:
            break
        # Move every stone to the middle of its area, so sizes even out.
        for i in range(count):
            mine = nearest == i
            if mine.any():
                points[i, 0] = (points[i, 0] + wrapped(xs[mine] - points[i, 0]).mean()) % SIZE
                points[i, 1] = (points[i, 1] + wrapped(ys[mine] - points[i, 1]).mean()) % SIZE
    first = np.take_along_axis(distance, order[..., :1], -1)[..., 0]
    second = np.take_along_axis(distance, order[..., 1:2], -1)[..., 0]
    third = np.take_along_axis(distance, order[..., 2:3], -1)[..., 0]
    # Mortar is where two stones are equally near, and wider where three meet.
    gap = second - first
    mortar = (gap < 1.15) | ((third - first) < (1.7 if "magma" in layer else 2.6))
    return np.where(mortar, -1, nearest), points


def joint_route(joints, start, end, random):
    """The easiest way along the joints from one point to another, as (x, y) pixels."""
    spots = [(int(x), int(y)) for y, x in np.argwhere(joints)]
    nearest = lambda goal: min(spots, key=lambda p: wrapped(p[0] - goal[0]) ** 2 + wrapped(p[1] - goal[1]) ** 2)
    first, last = nearest(start), nearest(end)
    effort = random.uniform(1, 4, joints.shape)
    best, came_from, queue = {first: 0}, {}, [(0, first)]
    while queue:
        cost, (x, y) = heapq.heappop(queue)
        if (x, y) == last:
            break
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            following = ((x + dx) % SIZE, (y + dy) % SIZE)
            total = cost + effort[following[1], following[0]]
            if joints[following[1], following[0]] and total < best.get(following, np.inf):
                best[following], came_from[following] = total, (x, y)
                heapq.heappush(queue, (total, following))
    route = [last]
    while route[-1] in came_from:
        route.append(came_from[route[-1]])
    return route[::-1]


def rock(layer):
    stones, points = cobbles(layer)
    random = np.random.default_rng(layer["seed"] + 1)
    count = len(points)
    tone = random.choice([1, 1, 2, 2, 2, 2, 3], count)  # most stones share the middle tone
    pixels = np.zeros((SIZE, SIZE, 4), np.uint8)
    solid = stones >= 0
    near = lambda dx, dy: np.roll(stones, (-dy, -dx), (0, 1))  # the pixel at an offset, wrapping round
    ys, xs = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    shade = tone[stones].astype(int)
    # A slow slope across each stone makes it bulge: lighter top left, darker bottom right.
    across = wrapped(xs - points[stones, 0]) + 1.3 * wrapped(ys - points[stones, 1])
    shade += (across < -5.5).astype(int) - (across > 6.0).astype(int)
    above, left = near(0, -1) != stones, near(-1, 0) != stones
    below, right = near(0, 1) != stones, near(1, 0) != stones
    lit = above | (left & (across < 0))
    shade[lit & ~below & ~right] += 1
    shade[below | (right & ~above)] -= 1
    # A few short chips keep big stones from looking like plastic.
    for _ in range(count):
        x, y = random.integers(0, SIZE, 2)
        for i in range(int(random.integers(2, 4))):
            shade[(y + (i == 2)) % SIZE, (x + i) % SIZE] -= 1
    shade = np.clip(shade, 0, 4)
    for level, colour in enumerate(layer["stone"]):
        pixels[solid & (shade == level)] = rgba(colour)
    # Mortar right below a stone lies in its shadow.
    shadow = near(0, -1) >= 0
    pixels[~solid] = rgba(layer["mortar"][1])
    pixels[~solid & shadow] = rgba(layer["mortar"][0])
    if "magma" in layer:
        # Faint seams that follow the joints on long, bending routes. Few and
        # uneven, because anything striking shows up as a grid every 128 pixels.
        faint, warm, bright = layer["magma"]
        for start, end in (((14, 22), (70, 58)), ((104, 74), (88, 122)), ((38, 98), (52, 112))):
            route = joint_route(~solid, start, end, random)
            for step, (x, y) in enumerate(route):
                fade = min(step, len(route) - 1 - step)  # cold at both ends
                hot = fade > 8 and (step // 6) % 4 == 1
                pixels[y, x] = rgba(bright if hot else warm if fade > 3 else faint)
    return Image.fromarray(pixels)


def mix(colour, other, amount):
    a, b = rgba(colour), rgba(other)
    return "".join(f"{round(p + (q - p) * amount):02x}" for p, q in zip(a[:3], b[:3]))


def wall_layer(layer):
    """The same kind of rock for the back of a cave: darker, cooler and flatter."""
    tint = "0b0b1c"
    stone = [mix(c, layer["stone"][1], 0.55) for c in layer["stone"]]
    return {
        **{k: v for k, v in layer.items() if k != "magma"},
        "stone": [mix(c, tint, 0.66) for c in stone],
        "mortar": [mix(c, tint, 0.72) for c in layer["mortar"]],
        "seed": layer["seed"] + 500,
    }


def stack(pictures):
    sheet = blank(SIZE, SIZE * len(pictures))
    for i, picture in enumerate(pictures):
        sheet.paste(picture, (0, i * SIZE))
    return sheet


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
    for px, py in ((gx, gy), (gx + 1, gy), (gx, gy + 1)):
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


# Heaps inside a 16x16 cell, back to front: (x, y, width, height). They touch the
# sides so neighbours join into a vein, and each look leaves other corners open.
# Sizes and heights differ a lot, or the lumps would line up in rows.
HEAPS = [
    [(9, 0, 7, 6), (5, 8, 11, 8), (0, 1, 12, 10)],
    [(0, 0, 7, 7), (0, 9, 8, 7), (3, 1, 13, 14)],
    [(5, 0, 11, 9), (0, 3, 8, 8), (8, 8, 8, 7), (1, 9, 9, 7)],
    [(0, 0, 10, 7), (6, 9, 10, 7), (0, 5, 10, 10), (9, 2, 7, 9)],
]
# The top left corner of a vein: everything leans on the right and bottom sides,
# and the outer corner stays empty. The other three corners are mirrored places.
CORNER_HEAP = [(9, 1, 7, 7), (1, 9, 7, 7), (5, 5, 11, 11)]
# Crystals, back to front: (centre x, centre y, length, width, angle).
CLUSTERS = [
    [(11, 6.5, 12, 7, 38), (5, 8.5, 14, 8, -8)],
    [(11, 10.5, 11, 7, 105), (6, 6.5, 14, 8, -38)],
    [(4.5, 7, 11, 6.5, -20), (10, 8.5, 15, 8, 32)],
    [(11, 5, 10, 6.5, 12), (7.5, 11, 14, 7.5, -72)],
]
CORNER_CLUSTER = [(12, 5.5, 9, 6, 18), (5.5, 12, 9, 6, -75), (10.5, 10.5, 12, 7.5, -35)]


def corner_places(corner, gems):
    """Where the lumps of an outer corner lie: 0 top left, 1 top right, 2 bottom left, 3 bottom right."""
    to_right, to_bottom = corner % 2 == 1, corner >= 2
    places = []
    for x, y, width, height, *angle in CORNER_CLUSTER if gems else CORNER_HEAP:
        if gems:  # x and y are the centre here, and the crystal turns along
            turn = angle[0]
            if to_right:
                x, turn = 16 - x, -turn
            if to_bottom:
                y, turn = 16 - y, 180 - turn
            places.append((x, y, width, height, turn))
        else:
            places.append((16 - x - width if to_right else x, 16 - y - height if to_bottom else y, width, height))
    return places


def close_gaps(cell, colour):
    """Fills holes between lumps with shadow, so no bare rock shows inside a heap."""
    solid = np.pad(cell[..., 3] > 0, 2)
    grow = lambda m: m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    closed = ~grow(grow(~grow(grow(solid))))[2:-2, 2:-2]
    cell[closed & (cell[..., 3] == 0)] = rgba(colour)


def ore_sheet():
    """Columns 0-3 are full looks, columns 4-7 the outer corners of a vein."""
    sheet = blank(128, 128)
    for row, (name, colours) in enumerate(ORES):
        for look in range(8):
            cell, gems = np.zeros((16, 16, 4), np.uint8), name in GEMS
            places = corner_places(look - 4, gems) if look >= 4 else (CLUSTERS if gems else HEAPS)[look]
            if gems:
                for place in places:
                    crystal(cell, *place, colours)
            else:
                for i, place in enumerate(places):
                    chunk(cell, *place, colours, seed=row * 100 + look * 10 + i, rough=name in ROUGH)
            close_gaps(cell, colours[0])
            sheet.paste(Image.fromarray(cell), (look * 16, row * 16))
    return sheet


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


if __name__ == "__main__":
    save(stack([rock(layer) for layer in LAYERS]), "tiles/rock.png")
    save(stack([rock(wall_layer(layer)) for layer in LAYERS]), "tiles/wall.png")
    save(ore_sheet(), "tiles/ore.png")
    save(nugget_sheet(), "sprites/nuggets.png")
    save(cracks(), "tiles/cracks.png")
    save(ladder(), "tiles/ladder.png")
    save(shaft(), "tiles/shaft.png")
    save(lift(), "tiles/lift.png")
    save(grass(), "tiles/grass.png")
