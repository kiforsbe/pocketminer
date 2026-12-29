"""The jungle region below ground: plants, ruins, landmarks, water, far background, animals.

Run: python tools/art/make-region-jungle.py [floor] [ceiling] [moss] [ruins] [landmarks]
     [flow] [pool] [backdrop] [critters]     (nothing named: all)

Everything lands in assets/tiles/jungle. Plants, ruins and landmarks come from generated
pictures in tools/art/source (jungle-*.png). Water, moss, webs and the background must
repeat, and the animals are tiny, so those are drawn here. Rock, wall and the plants above
ground are not made here. make-region-grasslands.py uses the helpers of this file.
"""
import sys
from importlib import import_module

import numpy as np
from PIL import Image

from pixels import ascii_art, blank, dot, outline, rect, rgba, save

life = import_module("make-life")
shop = import_module("make-shop")
find_figures = import_module("snap-figures").figures
DARK = life.DARK
HERE = "tiles/jungle/"


# --- Generated pictures -------------------------------------------------------

def figures(name, join=6, green=False):
    """All figures of a generated picture from left to right, as (pixels, solid).

    `green`: the picture stands on flat green, because violet things would vanish on magenta.
    """
    pixels = np.array(Image.open(life.SOURCE / f"{name}.png").convert("RGBA"))
    if green:
        rgb = pixels[..., :3].astype(int)
        spill = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
        solid = spill < 60
        # What is left of the green in blended edges goes away.
        pixels[..., 1] = np.where(spill > 0, np.maximum(rgb[..., 0], rgb[..., 2]), rgb[..., 1])
    else:
        solid = ~shop.background_mask(pixels, (255, 0, 255))
    # One picture came with white bars along its edges: they are as wide as the picture.
    return [(pixels[top:bottom, left:right, :3], solid[top:bottom, left:right])
            for left, top, right, bottom in sorted(find_figures(solid, join))
            if right - left < 0.97 * pixels.shape[1] or bottom - top > 0.4 * pixels.shape[0]]


def without_crumbs(image, smallest=6):
    """Takes away loose bits of fewer than `smallest` pixels."""
    pixels = np.array(image)
    solid, seen = pixels[..., 3] > 0, np.zeros(pixels.shape[:2], bool)
    for start in zip(*np.nonzero(solid)):
        if seen[start]:
            continue
        seen[start] = True
        queue, part = [start], []
        while queue:
            y, x = queue.pop()
            part.append((y, x))
            for ny in range(max(0, y - 1), min(solid.shape[0], y + 2)):
                for nx in range(max(0, x - 1), min(solid.shape[1], x + 2)):
                    if solid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        queue.append((ny, nx))
        if len(part) < smallest:
            for at in part:
                pixels[at] = 0
    return Image.fromarray(pixels)


def fitted(figure, width, height, block, colours, purple=False):
    """A figure in real pixels: `block` picture pixels each, or smaller if it would not fit."""
    pixels, solid = figure
    scale = max(block, solid.shape[0] / height, solid.shape[1] / width)
    tall, wide = (max(1, round(size / scale)) for size in solid.shape)
    return without_crumbs(life.dark_rim(shop.snapped(pixels, solid, wide, tall, colours, purple)))


def row_of(things, cell_width, cell_height, hanging=False):
    """Finished pictures side by side, in the middle of their cells, on the last or first row."""
    sheet = blank(cell_width * len(things), cell_height)
    for i, thing in enumerate(things):
        if hanging:  # without the line along the top it grows out of the ceiling
            thing = thing.crop((0, 1, thing.width, thing.height))
        y = 0 if hanging else cell_height - thing.height
        sheet.alpha_composite(thing, (i * cell_width + (cell_width - thing.width) // 2, y))
    return sheet


def stacked(rows):
    sheet = blank(rows[0].width, sum(row.height for row in rows))
    y = 0
    for row in rows:
        sheet.paste(row, (0, y))
        y += row.height
    return sheet


def landmark(name, green=False, colours=44):
    """One generated scene, at most 224x128."""
    pixels, solid = max(figures(name, 40, green), key=lambda figure: figure[1].size)
    return fitted((pixels, solid), 222, 127, 1, colours, purple=green)


def landmarks():
    """Temple shrine with the golden idol, giant mushroom, root with eyes."""
    return row_of([landmark(f"jungle-landmark-{i}") for i in (1, 2, 3)], 224, 128)


def ruins():
    """Pillar, broken pillar, stone frog, stone face, camp with hammock, temple lamp."""
    things = figures("jungle-ruins-1", 20) + figures("jungle-ruins-2", 20)
    return row_of([fitted(thing, 94, 63, 7, 30) for thing in things], 96, 64)


def emerald(image):
    """The crystals came out in pure green, harder than anything else here: a little blue calms them."""
    pixels = np.array(image).astype(int)
    green, blue = pixels[..., 1], pixels[..., 2]
    pixels[..., 2] = np.where(green > blue, blue + (green - blue) * 45 // 100, blue)
    pixels[..., 1] = green * 94 // 100
    return Image.fromarray(pixels.astype(np.uint8))


def floor_decor():
    """Ferns, red mushrooms, violet mushrooms, orchids, roots, green crystals, bones with flowers, grinning plants."""
    def cells(name, green=False):
        return [fitted(thing, 32, 32, 7, 15, purple=green) for thing in figures(name, green=green)]
    one, two, three = (cells(f"jungle-floor-{i}") for i in (1, 2, 3))
    kinds = [one[:4], one[4:8], cells("jungle-floor-5", True)[:4], two[:4], two[4:8], [emerald(thing) for thing in three[:4]], three[4:8], cells("jungle-floor-4")[:4]]
    if any(len(kind) != 4 for kind in kinds):
        raise ValueError(f"every kind needs four looks, found {[len(kind) for kind in kinds]}")
    return stacked([row_of(kind, 32, 32) for kind in kinds])


# --- Hanging things that are drawn --------------------------------------------

def dewy_webs():
    """The common cobwebs, paler and with drops of dew. Look 0 is for a left corner, 1 for a right one."""
    sheet = np.array(life.cobwebs())
    for old, new in ((life.WEB, "b4d4c4"), (life.WEB_DIM, "5c8478")):
        sheet[(sheet == rgba(old)).all(-1)] = rgba(new)
    solid = sheet[..., 3] > 0
    image = Image.fromarray(sheet)
    random = np.random.default_rng(8)
    for look in range(4):
        # A drop hangs where threads cross: many solid neighbours.
        places = [(x, y) for y in range(3, 27) for x in range(look * 32 + 2, look * 32 + 30)
                  if solid[y, x] and solid[y - 1:y + 2, x - 1:x + 2].sum() >= 5 and not solid[y + 1, x]]
        taken = []
        for n in random.permutation(len(places)):
            x, y = places[n]
            if all(abs(x - a) + abs(y - b) > 5 for a, b in taken) and len(taken) < 7:
                taken.append((x, y))
                dot(image, x, y, "f4fff8")
                dot(image, x, y + 1, "8ce4d4")
                if len(taken) % 2:
                    dot(image, x + 1, y, "b4f4e4")
                    dot(image, x + 1, y + 1, "4ca89c")
    return image


SPORE_PODS = [
    ["..gg..", ".gLLg.", "gLWLLg", "gLLLlg", ".gllg.", "..gg.."],
    [".gg.", "gLLg", "gLlg", ".gg."],
]


def spores():
    """Glowing pods on threads, letting go of loose spores."""
    sheet = blank(128, 32)
    colours = {"g": "3c8a2c", "l": "7cd038", "L": "b8f85c", "W": "f8ffd8"}
    looks = [((6, 13, 0), (16, 21, 0), (26, 8, 1)), ((5, 7, 1), (13, 16, 0), (23, 11, 0), (28, 20, 1)),
             ((9, 20, 0), (21, 12, 0)), ((4, 14, 1), (11, 8, 0), (18, 19, 1), (26, 14, 0))]
    random = np.random.default_rng(5)
    for look, pods in enumerate(looks):
        for x, length, kind in pods:
            for y in range(length):
                dot(sheet, look * 32 + x, y, "2c5a38" if y % 4 else "4c8a4c")
            pod = ascii_art(SPORE_PODS[kind], colours)
            sheet.alpha_composite(pod, (look * 32 + x - pod.width // 2, length))
            for n in range(2 if kind else 3):  # loose spores below
                sx, sy = x + int(random.integers(-4, 5)), length + pod.height + 1 + n * 2
                if 1 <= sx <= 30 and sy < 31:
                    dot(sheet, look * 32 + sx, sy, "d8ff8c" if n % 2 else "7cd038")
    return sheet


def ceiling_decor():
    """Thick roots, vines with leaves, vines with flowers, webs with dew, glowing spores."""
    first = [fitted(thing, 32, 33, 7, 15) for thing in figures("jungle-ceiling-1")]
    second = [fitted(thing, 32, 33, 7, 15) for thing in figures("jungle-ceiling-2")]
    return stacked([row_of(first[:4], 32, 32, True), row_of(first[4:8], 32, 32, True), row_of(second[:4], 32, 32, True), dewy_webs(), spores()])


# --- Ground cover -------------------------------------------------------------

# Under it, dark, middle, light, tips.
COVERS = [
    ["12240e", "1f5a1c", "2f8a2a", "5cc43c", "b4f06c"],
    ["1c0c30", "4c1c78", "8434b8", "c068ec", "f4c8ff"],
    ["06202a", "0c5a64", "149c98", "3ce4c8", "d0fff0"],
]
LEAF = ["l.", "ll", "mm", ".m"]
CAP = [".lll.", "lTllm", "..T.."]


def cover():
    """Lush moss with leaves, violet mycelium, glowing teal fungus. Joins in any order, like tiles/moss."""
    sheet, line = blank(128, 36), life.MOSS_LINE
    for kind, (under, dark, middle, light, tip) in enumerate(COVERS):
        ink = {"l": light, "m": middle, "d": dark, "T": tip}
        for look in range(4):
            random = np.random.default_rng(kind * 10 + look + 40)
            cell, phase = blank(32, 12), random.uniform(0, 6, 3)
            for x in range(32):
                swell = np.sin(np.pi * x / 31) ** 0.6
                wave = np.sin(x * 0.8 + phase[0]) + 0.8 * np.sin(x * 0.37 + phase[1])
                above = round(max(0, swell * (1.3 + 0.8 * np.sin(x * 0.55 + phase[2])))) if kind != 1 else 0
                below = 2 + round(max(0, swell * (2.2 + 1.7 * wave)))
                top, bottom = line - above, min(10, line + below)
                for y in range(top, bottom):
                    colour = light if y == top else middle if y < line + below * 0.5 else dark
                    if y > top and random.random() < 0.15:
                        colour = light if y < line + 2 else middle
                    dot(cell, x, y, colour)
                dot(cell, x, bottom, under)
            if kind == 0:  # leaves hang over the edge, two blades stand up
                for x in (4 + look, 12 + look * 2 % 5, 21, 26 - look):
                    cell.alpha_composite(ascii_art(LEAF if x % 2 else [row[::-1] for row in LEAF], ink), (x, line + 2 + (x + look) % 3))
                for x in random.choice(np.arange(6, 26), 3, replace=False):
                    for y in range(int(random.integers(0, 2)), line):
                        dot(cell, int(x), y, tip if y < 2 else light)
            elif kind == 1:  # white threads creep along and down
                for x in random.choice(np.arange(4, 28), 6, replace=False):
                    for n in range(int(random.integers(2, 6))):
                        dot(cell, int(x) + (n % 3 == 2), line + n, tip if n < 2 else light)
                for x in random.choice(np.arange(5, 26), 2, replace=False):  # pinheads
                    dot(cell, int(x), line - 1, light)
                    dot(cell, int(x), line - 2, light)
                    dot(cell, int(x), line - 3, tip)
            else:  # little caps
                for x in ((5, 19), (12, 23), (8, 21), (4, 15))[look]:
                    cell.alpha_composite(ascii_art(CAP, ink), (x, line - 3 + (x % 2)))
            for y, colour in ((line, light), (line + 1, middle), (line + 2, under)):
                for x in (0, 31):
                    for clear in range(12):
                        if clear not in (line, line + 1, line + 2):
                            cell.putpixel((x, clear), (0, 0, 0, 0))
                    dot(cell, x, y, colour)
            sheet.paste(cell, (look * 32, kind * 12))
    return sheet


# --- Water --------------------------------------------------------------------

def streaks(width, period, seed, longest, levels):
    """Upright streaks that repeat every `period` rows: a number below `levels` for every pixel."""
    random = np.random.default_rng(seed)
    field = np.zeros((period, width), int)
    for x in range(width):
        y = int(random.integers(0, period))
        end = y + period
        while y < end:
            length, level = int(random.integers(longest // 3, longest + 1)), int(random.integers(0, levels))
            for n in range(min(length, end - y)):
                field[(y + n) % period, x] = level
            y += length
    return field


def flow():
    """A thin fall of water between mossy edges: four frames of 32x64 that repeat downwards.
    The water moves 16 rows in every frame, the moss stays."""
    sheet = blank(128, 64)
    water = ["12525c", "1c7c80", "2ca49c", "5cd0bc", "b4f4dc", "f4fff4"]
    field = streaks(32, 64, 3, 22, 3)
    random = np.random.default_rng(6)
    edge = lambda y, phase: round(1.4 * np.sin(2 * np.pi * y / 64 + phase) + 0.9 * np.sin(6 * np.pi * y / 64 + phase * 2))
    tufts = [(int(random.integers(0, 64)), side, int(random.integers(3, 6))) for side in (0, 1, 0, 1, 0, 1, 0)]
    for frame in range(4):
        cell = blank(32, 64)
        for y in range(64):
            left, right = 9 + edge(y, 0.4), 22 + edge(y, 2.6)
            for x in range(left, right + 1):
                level = field[(y - 16 * frame) % 64, x] + 1
                middle = abs(x - 15.5) < 3.5
                level += middle
                if x in (left, right):
                    level = 0
                elif field[(y - 16 * frame + 9) % 64, (x * 5) % 32] == 2 and field[(y - 16 * frame) % 64, x] == 2 and middle:
                    level = 5
                dot(cell, x, y, water[level])
        for start, side, size in tufts:  # moss cushions that grow into the water
            for n in range(size * 2):
                y = (start + n) % 64
                wide = round(size * np.sin(np.pi * (n + 0.7) / (size * 2 + 0.4)))
                at = 9 + edge(y, 0.4) if side == 0 else 22 + edge(y, 2.6)
                for i in range(-2, wide):
                    x = at + i if side == 0 else at - i
                    colour = "5cc43c" if n < size * 0.7 and i < wide - 1 else "2f8a2a" if n < size * 1.5 else "1f5a1c"
                    dot(cell, x, y, colour if i < wide - 1 or n < 2 else "12240e")
        for phase, base, side in ((0.4, 9, -1), (2.6, 22, 1)):  # a thin green seam all along
            for y in range(64):
                x = base + edge(y, phase) + side
                dot(cell, x, y, "1f5a1c" if (y * 7 + base) % 5 else "2f8a2a")
        sheet.paste(cell, (frame * 32, 0))
    return sheet


SURFACE = 10  # the row of a pool's upper edge
PAD = ["..llllll...", ".lTllmllll.", "dmmmmdmmmmd", ".ddddddddd."]
PAD_SMALL = [".lll..", "lTlmll", ".dddd."]


def pool():
    """Green jungle water with lily pads: four frames of 32x32 that join left and right."""
    sheet = blank(128, 32)
    shine, light, upper, body, deep, deepest = "b8f4a0", "4cb45c", "247848", "185840", "114236", "0c302c"
    random = np.random.default_rng(12)
    glints = [(int(random.integers(0, 32)), int(random.integers(14, 30)), int(random.integers(3, 7))) for _ in range(7)]
    for frame in range(4):
        cell = blank(32, 32)
        turn = 2 * np.pi * frame / 4
        for x in range(32):
            top = SURFACE + round(0.8 * np.sin(2 * np.pi * x / 32 + turn) + 0.4 * np.sin(4 * np.pi * x / 32 - turn))
            for y in range(top, 32):
                wave = round(1.3 * np.sin(2 * np.pi * x / 32 + y * 0.1))
                depth = y - top
                colour = (light if (x + frame * 8) % 16 > 4 else shine) if depth == 0 else light if depth == 1 and (x + 8 * frame) % 16 < 9 \
                    else upper if depth < 4 + wave else body if depth < 10 + wave else deep if depth < 16 + wave else deepest
                dot(cell, x, y, colour)
        for gx, gy, length in glints:  # light that sways below the surface
            for n in range(length):
                dot(cell, (gx + n + round(1.6 * np.sin(turn + gy))) % 32, gy, upper if gy < 20 else body)
        ink = {"l": "84d83c", "m": "4ca82c", "d": "1c5420", "T": "d0f880"}
        for pad, x, late in ((PAD, 3, 0), (PAD_SMALL, 21, 1)):
            bob = (0, 1, 1, 0)[(frame + late) % 4]
            cell.alpha_composite(ascii_art(pad, ink), (x, SURFACE - 2 + bob + (len(pad) < 4)))
        sheet.paste(cell, (frame * 32, 0))
    return sheet


# --- Far background -----------------------------------------------------------

class Silhouette:
    """A mask that is drawn on with round and tapering shapes and repeats sideways."""

    def __init__(self, width, height):
        self.solid = np.zeros((height, width), bool)
        self.y, self.x = np.mgrid[0:height, 0:width]

    def ellipse(self, cx, cy, rx, ry, part=None):
        """`part`: "upper" for a dome only."""
        width = self.solid.shape[1]
        across = (self.x - cx + width / 2) % width - width / 2
        inside = (across / rx) ** 2 + ((self.y - cy) / ry) ** 2 <= 1
        self.solid |= inside & (self.y <= cy) if part == "upper" else inside

    def limb(self, points, thick, thin):
        """A bent limb through the points, getting thinner."""
        points = np.array(points, float)
        steps = 40 * (len(points) - 1)
        for i in range(steps + 1):
            t = i / steps * (len(points) - 1)
            n = min(int(t), len(points) - 2)
            before, after = points[max(0, n - 1)], points[min(len(points) - 1, n + 2)]
            a, b, f = points[n], points[n + 1], t - n
            at = 0.5 * (2 * a + (b - before) * f + (2 * before - 5 * a + 4 * b - after) * f * f + (3 * a - before - 3 * b + after) * f ** 3)
            radius = max(0.6, thick + (thin - thick) * i / steps)
            self.ellipse(*at, radius, radius)

    def ground(self, base, swing, seed, ceiling=False):
        """Rolling floor (or ceiling) made of waves that fit the width."""
        random, width = np.random.default_rng(seed), self.solid.shape[1]
        x = np.arange(width) * 2 * np.pi / width
        edge = base + sum(swing / (n ** 0.8) * np.sin(n * x + random.uniform(0, 6)) for n in (1, 2, 3, 5, 8, 13)) / 2
        self.solid |= self.y < edge if ceiling else self.y >= edge
        return edge


def layered(width, height, base, layers):
    """Fills with `base`, then lays every (silhouette, colour, rim colour or None) over it."""
    pixels = np.zeros((height, width, 4), np.uint8)
    pixels[:] = rgba(base)
    for shape, colour, rim in layers:
        pixels[shape.solid] = rgba(colour)
        if rim:  # a faint light on upper edges
            above = np.zeros_like(shape.solid)
            above[1:] = shape.solid[:-1]
            above[0] = True
            pixels[shape.solid & ~above] = rgba(rim)
    return Image.fromarray(pixels)


def mushroom(shape, x, foot, height, cap, thick):
    top = foot - height
    shape.limb([(x + 4, foot), (x - 2, foot - height * 0.5), (x, top)], thick * 1.4, thick * 0.8)
    shape.ellipse(x, top + 3, cap, cap * 0.62, "upper")
    shape.ellipse(x, top + 3, cap, cap * 0.12)


def backdrop():
    """A cave wood of giant mushrooms, trunks and hanging roots, in tones just above black."""
    far, middle, near = (Silhouette(384, 192) for _ in range(3))
    far.ground(150, 16, 3)
    far.ground(26, 14, 4, True)
    for x, height, cap in ((40, 74, 30), (118, 48, 20), (205, 88, 36), (262, 54, 19), (338, 66, 26)):
        mushroom(far, x, 160, height, cap, 4)
    middle.ground(168, 12, 7)
    middle.ground(12, 10, 8, True)
    for x, lean in ((84, 9), (300, -11)):  # trunks from floor to ceiling
        middle.limb([(x, 192), (x + lean, 130), (x - lean, 66), (x, -6)], 12, 9)
        for side in (-1, 1):
            middle.limb([(x, 150), (x + side * 18, 164), (x + side * 34, 184)], 7, 2)
            middle.limb([(x - lean * 0.6, 50), (x + side * 20, 30), (x + side * 40, 2)], 5, 3)
    for x, length in ((14, 56), (26, 38), (140, 70), (152, 44), (176, 58), (232, 40), (246, 82), (362, 48)):
        middle.limb([(x, 0), (x + 3, length * 0.5), (x - 1, length)], 1.8, 0.6)
    mushroom(middle, 170, 178, 40, 17, 3)
    mushroom(middle, 366, 178, 34, 15, 3)
    near.ground(184, 7, 11)
    for x, size in ((22, 22), (134, 18), (222, 26), (330, 20)):  # ferns
        for angle in (-75, -50, -22, 8, 34, 60, 78):
            a = np.radians(angle)
            tip = (x + np.sin(a) * size * 1.3, 186 - np.cos(a) * size + abs(angle) * 0.08)
            near.limb([(x, 188), (x + np.sin(a) * size * 0.6, 186 - np.cos(a) * size * 0.95), tip], 1.6, 0.6)
    image = layered(384, 192, "050c11", [(far, "08151a", "0a1b20"), (middle, "0b1f22", "0f292a"), (near, "0e2a29", None)])
    random = np.random.default_rng(2)
    for _ in range(26):  # spores far away
        dot(image, int(random.integers(0, 384)), int(random.integers(30, 160)), "163c38")
    return image


# --- Critters -----------------------------------------------------------------

INK = life.INK
CRITTERS = {
    "caterpillar": ({"Y": "f4d850", "y": "d08c28", "L": "6cd040", "l": "2c8434", "o": "e85838"}, [
        ["....LL...LL....o..o",
         "..LLlLLLLlLLL..YooY",
         ".LLlLLlLLlLLlLYYYYY",
         "YYYyYYYyYYYyYYYW#W#",
         "YYYyYYYyYYYyYYYYYYY",
         "yyy.yyy.yyy.yyy##yy"],
        [".....LLLLLL........",
         "...LLlLLlLLLL..o..o",
         "..LlLLlLLlLLlL.YooY",
         "..YYYyYYYyYYYYYYYYY",
         ".YYYyYYYYyYYYYYW#W#",
         ".YYY..yyy..YYyYYYYY",
         ".yyy.......yyyy##yy"],
        [".......WWW.WWW....",
         "....LL.W#W.W#W....",
         "..LLlLLWWWLWWWLL..",
         ".LlLLlLLlLLlLLlLL.",
         "yYYYyYYYy###yYYYyy"],
        ["........#W.#W.......",
         "........WW.WW.......",
         "..LL..LlWWlWWL..LL..",
         "yyLLYYyYYyYYYyYYLLyy"],
    ]),
    "ant": ({"R": "f07040", "r": "b03824", "o": "702018", "G": "84dc48", "g": "348c34"}, [
        ["....gGGGGg..........",
         "..gGGGGgGGGg........",
         ".gGGGgGGGGgGGg......",
         "..ggGGGGGGGGgg...o.o",
         "......go.og.....o.o.",
         "..RRr..oo..RR..RRRr.",
         ".RRRRr.RRr.rRrRRRW#.",
         ".rRRrrrrRrrrrrrRRRR.",
         "..rrr..rrr.rr..rr##.",
         "...o..o..o...o......",
         "..o..o....o...o....."],
        ["...gGGGGg...........",
         ".gGGGGgGGGg.........",
         "gGGGgGGGGgGGg.......",
         ".ggGGGGGGGGgg...o..o",
         ".....go.og......o.o.",
         "..RRr..oo..RR..RRRr.",
         ".RRRRr.RRr.rRrRRRW#.",
         ".rRRrrrrRrrrrrrRRRR.",
         "..rrr..rrr.rr..rr##.",
         "....o.o.o..o........",
         "....o.o..o.o........"],
        ["....gGGGGg..........",
         "..gGGGGgGGGg........",
         ".gGGGgGGGGgGGg...o.o",
         "..ggGGGGGGGGgg..o.o.",
         "..RRr..oo..RR..RRRr.",
         ".RRRRr.RRr.rRrRRRW#.",
         ".rRRrrrrRrrrrrrRRRR.",
         "..rrr..rrr.rr..rr##.",
         "..oo..oo.oo..oo....."],
        ["....o..o....o.......",
         ".....o..o..o........",
         "..rrr.o.ro.o...rr##.",
         ".rRRrr.rrr.r..rRRRR.",
         ".RRRRrrRRrrRRrRRR#W.",
         "..RRr..RR..RR..RRRo.",
         ".gggGGGGGGGGggg..o.o",
         "...ggGGGgGGgg......."],
    ]),
    "monkey": ({"M": "b0703c", "m": "7c4826", "l": "f4c890", "e": "e09c68", "c": "fcd83c", "C": "fff4a0"}, [
        ["mmm......MMMM...",
         "..m.....MMMMMM..",
         "..m....eMllllle.",
         "..m....eMl#ll#e.",
         ".mm..MMMMlllll..",
         ".m.MMMMMMMl##l..",
         ".mMMMMMMMMMM....",
         "..MMMmmMMMMM....",
         ".MMm....mm.MM...",
         "ll.......ll.ll.."],
        [".mm......MMMM...",
         "m..m....MMMMMM..",
         "...m...eMllllle.",
         "..mm...eMl#ll#e.",
         "..m..MMMMlllll..",
         "..mMMMMMMMl##l..",
         "...MMMMMMMMM....",
         "...MMmmmMMM.....",
         "....MMmMMm......",
         "....ll.ll......."],
        ["......MMMM.....",
         ".....MMMMMM....",
         "....eMllllle...",
         "....eMl#ll#e...",
         ".....Mlllll....",
         "......l##l.....",
         "mm..MMMMMMM....",
         "..mMMMlllMMM...",
         "..mMMlllllMM...",
         ".m.MMlllllMM...",
         ".mmmMMmmmMMMll."],
        ["......MMMM.....",
         ".....MMMMMM....",
         "....eMllllle.c.",
         "....eMl#ll#ecC.",
         ".....Mlllll.cC.",
         "......l##l.ccC.",
         "mm..MMMMMMMlcc.",
         "..mMMMlllMMMl..",
         "..mMMlllllMM...",
         ".m.MMlllllm....",
         ".mmmMMmmmMMMll."],
    ]),
    "worm": ({"P": "f4a49c", "p": "c86878", "D": "5a3c20", "s": "3c9430", "R": "f8f0dc", "r": "f05838", "y": "fcd440"}, [
        ["......r.rr.r.....",
         ".....rrryyrrr....",
         "......rryyrr.....",
         ".......PPPp......",
         "......PPW#pW#....",
         "......Pppppp.....",
         "..ss..ppppp.ss...",
         ".sDDssDDDDDssDDs.",
         "DDDDDDDDDDDDDDDDD"],
        ["........r.rr.r...",
         ".......rrryyrrr..",
         "........rryyrr...",
         ".........PPPp....",
         "........PPW#pW#..",
         "........Pppppp...",
         ".......Ppppp.....",
         ".......Ppp.......",
         "..ss..Pppp..ss...",
         ".sDDssDDDDDssDDs.",
         "DDDDDDDDDDDDDDDDD"],
        ["...............r.r..",
         "..............rryrr.",
         "......PPP......ryr..",
         ".....PpppP.....PPp..",
         "....Ppp.ppP...PW#pW#",
         "...Ppp...ppP.Pppppp.",
         ".Pppp.....ppppppp..."],
        ["................r.r.",
         "...............rryrr",
         "................ryr.",
         "................PPp.",
         ".PP....PPP....PPW#W#",
         ".ppP..PpppP..Ppppppp",
         "..ppppp...ppppppp..."],
    ]),
    "frog": ({"G": "64c838", "g": "2c8438", "Y": "e8f468", "l": "ecf0a8", "y": "f0b828"}, [
        ["....Y..Y....yyy..",
         "..Y.GG.GY.G.y#yG.",
         "..GGGYGGGGGGyyyGG",
         ".GGYGGGGYGGGGGGGG",
         "GGGGGGGGGGGG#####",
         "GggggGGGGGgglllll",
         "gGGGGggGGGllllll.",
         ".ggggGG..gGG.....",
         "..GGGGGG..GGG...."],
        ["......Y..Y...yyy...",
         "....Y.GG.GY.Gy#yG..",
         "....GGGYGGGGGyyyGG.",
         "...GGYGGGGYGGGGGGGG",
         "..GGGGGGGGGGGG#####",
         ".GGggggGGGGGgglllll",
         "GGg....gggllllGGl..",
         "gG...........g.GGG.",
         "GG.................",
         "G.................."],
        ["....Y..Y..........",
         "..Y.GG.GY.G.yyyG..",
         "..GGGYGGGGGG###GG.",
         ".GGYGGGGYGGGGGGGG.",
         "GGGGGGGGGGGG#####.",
         "GggggGGGGGgllllll.",
         "gGGGGggGGGlllllll.",
         ".ggggGG..gGG......",
         "..GGGGGG..GGG....."],
        ["....Y..Y....yyy......",
         "..Y.GG.GY.G.y#yG.....",
         "..GGGYGGGGGGyyyGG....",
         ".GGYGGGGYGGGGGGGG....",
         "GGGGGGGGGGGG####rrrrr",
         "GggggGGGGGgglllll..rr",
         "gGGGGggGGGllllll.....",
         ".ggggGG..gGG.........",
         "..GGGGGG..GGG........"],
    ]),
    "jelly": ({"C": "e8b8ff", "c": "a860e8", "d": "6830a8", "t": "7cf0b0", "T": "d8ffd0"}, [
        ["....CCCCCC....",
         "..CCcTTccccc..",
         ".CccccccccTcc.",
         "cCcTccc#cc#ccc",
         "cccccccccccccc",
         "dTdTdTdTdTdTdd",
         "..t..t..t..t..",
         ".t..t....t..t.",
         ".T..T....T..T."],
        ["...CCCCCC...",
         "..CcTTcccc..",
         ".CcccccccTc.",
         ".CcTc#cc#cc.",
         ".cccccccccc.",
         ".dTdTdTdTdd.",
         "..t.t..t.t..",
         "..t.t..t.t..",
         "..T..tt..T..",
         ".....TT....."],
        ["....CCCC....",
         "...CcTTcc...",
         "..CcccccTc..",
         "..CTc#cc#c..",
         "..cccccccc..",
         "..cccccccc..",
         "..dTdTdTdd..",
         "...t.tt.t...",
         "...t.tt.t...",
         "...T.tt.T...",
         ".....TT....."],
        ["...CCCCCC...",
         "..CcTTcccc..",
         ".CcccccccTc.",
         ".CcTc#cc#cc.",
         ".cccccccccc.",
         ".dTdTdTdTdd.",
         "..t.t..t.t..",
         ".t..t..t..t.",
         ".T..T..T..T."],
    ]),
}


def critters():
    """Rows: leaf caterpillar, ant with a leaf, monkey, worm with a flower hat, spore frog, spore jelly.
    Frames and places as in life.critters(), so the game can swap the sheets."""
    sheet = blank(96, 96)
    for row, (name, (colours, frames)) in enumerate(CRITTERS.items()):
        wide = max(len(line) for frame in frames for line in frame)
        for column, rows in enumerate(frames):
            cell = blank(24, 16)
            width = max(map(len, rows))
            left = (24 - width) // 2 if name == "jelly" else max(1, (24 - wide) // 2)
            top = 2 + (11 - len(rows)) // 2 if name == "jelly" else 15 - len(rows)
            cell.alpha_composite(ascii_art(rows, INK | {"r": "e84830"} | colours), (left, top))
            sheet.alpha_composite(outline(cell, DARK), (column * 24, row * 16))
    return sheet


PICTURES = {
    "landmarks": (landmarks, "landmarks"), "ruins": (ruins, "ruins"), "floor": (floor_decor, "decor-floor"),
    "ceiling": (ceiling_decor, "decor-ceiling"), "moss": (cover, "moss"), "flow": (flow, "flow"),
    "pool": (pool, "pool"), "backdrop": (backdrop, "backdrop"), "critters": (critters, "critters"),
}

if __name__ == "__main__":
    for wanted in sys.argv[1:] or PICTURES:
        draw, name = PICTURES[wanted]
        save(draw(), f"{HERE}{name}.png")
