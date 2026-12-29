"""Life in the mine: small animals, bats, plants, moss, old rails and abandoned galleries.

Run: python tools/art/make-life.py [critters] [bat] [floor] [ceiling] [moss] [ruins] [rails]     (nothing named: all)

Plants and ruins come from generated pictures on flat magenta in tools/art/source. Animals
are so small that every pixel counts, and moss and rails must repeat: those are drawn here.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import ascii_art, blank, dot, outline, rect, rgba, save

shop = import_module("make-shop")
find_figures = import_module("snap-figures").figures
SOURCE = Path(__file__).resolve().parent / "source"
DARK = "120c14"  # the outline of everything small


def figures(name, join=9):
    """All figures of a picture from left to right, as (pixels, solid)."""
    pixels = np.array(Image.open(SOURCE / f"{name}.png").convert("RGBA"))
    solid = ~shop.background_mask(pixels, (255, 0, 255))
    return [(pixels[top:bottom, left:right, :3], solid[top:bottom, left:right]) for left, top, right, bottom in sorted(find_figures(solid, join))]



# --- Critters -----------------------------------------------------------------

# Too small for generated pictures: every pixel counts, so they are written out here
# without their outline. "#" is an eye, a mouth or a claw.
INK = {"#": "160e18", "W": "f8f4e6"}
CRITTERS = {
    "blob": ({"G": "b2dc74", "g": "7cb84c", "d": "4c8438"}, [
        ["..........WWgWW.",
         ".GGG..GGG.W#gW#g",
         "GggggGgggggggggg",
         "ggggdggggdgg##gg",
         "dddd.dddd.ddddd."],
        ["....GGGGG......",
         "...GGggggWWgWW.",
         "..GGgggggW#gW#g",
         "..Ggggggggggggg",
         ".gggggggggg##gg",
         ".ggdgggdgggdggd",
         ".ddd..ddd..ddd."],
        [".......WWW.WWW...",
         ".......W#W.W#W...",
         "...GGggWWWgWWWgg.",
         ".GGggggggggggggggg",
         "dddggggggg###ggddd"],
        ["........#W.#W......",
         "........WW.WW......",
         "..GG...gWWgWWg..gg.",
         "dggGGgggggggggGgggdd"],
    ]),
    "beetle": ({"b": "2c5cb4", "B": "5a94e0", "w": "c4e4fc", "d": "1c3470", "K": "3a3644", "o": "c4702c"}, [
        ["................o.o",
         "....bbbbb......o.o.",
         "..bBBbbbbbb...KKK..",
         ".bBwBbbbbbbbbKKWWK.",
         ".bBBbbbbbbbbbKKW#K.",
         ".ddddddddddddKKKK..",
         "..o...o.o....o.....",
         ".o...o...o....o...."],
        ["...............o.o.",
         "....bbbbb......oo..",
         "..bBBbbbbbb...KKK..",
         ".bBwBbbbbbbbbKKWWK.",
         ".bBBbbbbbbbbbKKW#K.",
         ".ddddddddddddKKKK..",
         "...o.o...o..o......",
         "...o..o.o...o......"],
        ["................o.o",
         "....bbbbb......o.o.",
         "..bBBbbbbbb...KKK..",
         ".bBwBbbbbbbbbKKWWK.",
         ".bBBbbbbbbbbbKKW#K.",
         ".ddddddddddddKKKK..",
         "..oo...oo...oo....."],
        ["..o...o...o........",
         "...o...o.o......o.o",
         "...o..o..o.....o.o.",
         "..dddddddddd..KKK..",
         ".bbbbbbbbbbbbKKWWK.",
         ".bbbbbbbwBbbbKK#WK.",
         "..bbbbbBBbbb..KKK..",
         "....bbbbbb........."],
    ]),
    "mouse": ({"m": "927a6c", "l": "c8b09a", "e": "d89c7c", "t": "94604e", "c": "ecbc3c", "C": "fce48c"}, [
        ["...........ee......",
         "..........eeeem....",
         "tt........eeemmmm..",
         "..tt..mmmmmeemm#mm.",
         "....tmmmmmmmmmmmmm#",
         "....mmmmmmmmmmmlll.",
         "...mmlllllllllm....",
         "..mm...........mm.."],
        ["..........ee......",
         ".........eeeem....",
         "tt.......eeemmmm..",
         "..tt.mmmmmeemm#mm.",
         "....mmmmmmmmmmmmm#",
         "....mmmmmmmmmmlll.",
         ".....mmlllllmmm...",
         "......mmm..mm....."],
        [".......ee.m.....",
         "......eeeemm....",
         "......eeemmmm...",
         ".......mmmm#mm..",
         "......mmmmmmmm#.",
         ".....mmmmmlll...",
         ".....mmmmmmmm...",
         "....mmmmmllm....",
         "t...mmmmmlll....",
         ".ttttmmmmmmmm..."],
        [".......ee.m.....",
         "......eeeemm....",
         "......eeemmmm...",
         ".......mmmm#mm..",
         "......mmmmmmmm#.",
         ".....mmmmmlllCc.",
         ".....mmmmmmmCcc.",
         "....mmmmmllmccc.",
         "t...mmmmmlll....",
         ".ttttmmmmmmmm..."],
    ]),
    "worm": ({"P": "dc9c80", "p": "b46c54", "D": "5e3a24", "s": "865638"}, [
        [".......PPP.......",
         "......Ppp#p......",
         "......pppppp.....",
         "..Ds..ppppp.ss...",
         ".DDsDDDDDDDDsDDD.",
         "DDDDDsDDDDDDDDsDD"],
        [".........PPP.....",
         "........Ppp#p....",
         "........pppppp...",
         ".......Pppp......",
         ".......Ppp.......",
         "..Ds..Pppp..ss...",
         ".DDsDDDDDDDDsDDD.",
         "DDDDDsDDDDDDDDsDD"],
        ["......PPP...........",
         ".....PpppP.....PPP..",
         "....Ppp.ppP...Ppp#p.",
         "...Ppp...ppP.Pppppp.",
         ".Pppp.....ppppppp..."],
        ["...............PPP..",
         "..............Ppp#p.",
         ".PP....PPP....pppppp",
         ".ppP..PpppP..Pppp...",
         "..ppppp...ppppp....."],
    ]),
    "salamander": ({"O": "f89838", "o": "dc6420", "y": "fce070", "b": "f4c480"}, [
        ["..............OOOO.",
         "......OyOOyO.OO#OOO",
         "...OOOOOyOOOOOOOOOO",
         "oooooooooooooooobbb",
         "....oobbbbbbbooo...",
         "...oo.........oo...",
         "..oo...........oo.."],
        ["..............OOOO.",
         "oo....OyOOyO.OO#OOO",
         "ooooOOOOyOOOOOOOOOO",
         "..oooooooooooooobbb",
         ".....obbbbbbbooo...",
         "......oo....oo.....",
         ".......oo..oo......"],
        [".oo..........OOOO.",
         "oo...........O#OOO",
         "oo...OyOOyOOOOOOOO",
         "ooo.OOOOyOOOOOobbb",
         ".ooooooooooobbbo..",
         "....ooo.....ooo..."],
        [".oo..........OOOO.....",
         "oo...........O#OOO....",
         "oo...OyOOyOOOOOOOOrrrr",
         "ooo.OOOOyOOOOOobbb....",
         ".ooooooooooobbbo......",
         "....ooo.....ooo......."],
    ]),
    "jelly": ({"C": "ccfcfc", "c": "64d4e4", "d": "3494b8", "t": "98ecf0"}, [
        ["....CCCCCC....",
         "..CCCccccccc..",
         ".CCccccccccccc",
         "cCcccccc#cc#cc",
         "cccccccccccccc",
         ".dddddddddddd.",
         ".t..tt..tt..t.",
         "t..t......t..t"],
        ["...CCCCCC...",
         "..CCcccccc..",
         ".CCcccccccc.",
         ".Ccccc#cc#c.",
         ".cccccccccc.",
         "..dddddddd..",
         "..t.t..t.t..",
         "..t.t..t.t..",
         "...t....t..."],
        ["...CCCC...",
         "..CCcccc..",
         ".CCcccccc.",
         ".Ccc#cc#c.",
         ".cccccccc.",
         ".cccccccc.",
         "..dddddd..",
         "..t.tt.t..",
         "..t.tt.t..",
         "..t.tt.t.."],
        ["...CCCCCC...",
         "..CCcccccc..",
         ".CCcccccccc.",
         ".Ccccc#cc#c.",
         ".cccccccccc.",
         "..dddddddd..",
         "..t.t..t.t..",
         ".t..t..t..t."],
    ]),
}


def critters():
    """Rows: blob, beetle, mouse, worm, salamander, jelly; four frames each in 24x16."""
    sheet = blank(96, 96)
    for row, (name, (colours, frames)) in enumerate(CRITTERS.items()):
        wide = max(len(line) for frame in frames for line in frame)
        for column, rows in enumerate(frames):
            cell = blank(24, 16)
            # One left edge for all frames, so nobody slides about. The jellyfish pulses round its middle.
            width = max(map(len, rows))
            left = (24 - width) // 2 if name == "jelly" else max(1, (24 - wide) // 2)
            top = 2 + (10 - len(rows)) // 2 if name == "jelly" else 15 - len(rows)
            cell.alpha_composite(ascii_art(rows, INK | {"r": "d83c34"} | colours), (left, top))
            sheet.alpha_composite(outline(cell, DARK), (column * 24, row * 16))
    return sheet


# --- Bats ---------------------------------------------------------------------

BAT_BROWN = {"b": "7e4c32", "B": "a86e44", "d": "4e2c1e", "s": "c08650", "l": "dcb07c", "r": "b43c34"}
BAT_PURPLE = {"b": "5a4894", "B": "7e6abc", "d": "34285e", "s": "8a74c4", "l": "a896d8", "r": "b43c5c", "W": "9cf8fc"}
BAT_ASLEEP = [
    "...d...d...",
    "...d...d...",
    "...bb.bb...",
    "..bbbdbbb..",
    ".bBbbdbbbb.",
    ".bBbbdbbbb.",
    "bBbbbdbbbbb",
    "bBbbdbbbbbb",
    "bBbbdbbbbbb",
    "bbbdbbbbbbd",
    "bbbdbbbbbbd",
    ".bbdbbbbbd.",
    ".ddddddddd.",
    "..bbbbbbb..",
    "..bb#W#bb..",
    "..bbbbbbb..",
    "..b##b##b..",
    "..bbbbbbb..",
    "..sb...bs..",
    "..s.....s..",
]
BAT_ONE_EYE = BAT_ASLEEP[:15] + ["..bbbbWWb..", "..b##bW#b..", "..bbbbbbb.."] + BAT_ASLEEP[18:]
BAT_BODY = [
    ".s.....s.",
    ".sb...bs.",
    ".sbbbbbs.",
    ".bBbbbbb.",
    "bBbbWWbWW",
    "bbbbW#bW#",
    "bbbbbbbbb",
    "bbbbb#W#b",
    "bblllllbb",
    ".blllllb.",
    "..bbbbb..",
    "..d...d..",
]
BAT_STARTLED = [
    ".s.....s.",
    ".s.....s.",
    ".sb...bs.",
    ".sbbbbbs.",
    "bWWWbWWWb",
    "bW#WbW#Wb",
    "bWWWbWWWb",
    "bbb###bbb",
    "bbb#r#bbb",
    ".bb###bb.",
    ".blllllb.",
    "..bbbbb..",
    "..d...d..",
]
# Left wings; the right one is the mirror image. The number is the row where they begin.
WING_UP = 3, [
    "d.........",
    "sd........",
    "ssd...d...",
    "dssd.dsd..",
    ".dssdssdd.",
    ".dsssdsssd",
    "..dssdsssb",
    "...ddssssb",
    ".....dsssb",
]
WING_LEVEL = 9, [
    "dd.......d",
    "dsbbbbbbbb",
    ".dssdssdss",
    ".dss.dsdss",
    "..d...d..d",
]
WING_DOWN = 10, [
    "......dddb",
    "....ddsssb",
    "...dssdssb",
    "..dsssdss.",
    "..dssddss.",
    ".dssd.dsd.",
    ".dsd..dd..",
    "dsd...d...",
    "dd........",
]


def bats():
    """Asleep, one eye open, wings up, level, down, startled; row 0 brown, row 1 purple. 32x24 each."""
    sheet = blank(192, 48)
    for row, colours in enumerate((BAT_BROWN, BAT_PURPLE)):
        ink = INK | colours
        for column, hanging in enumerate((BAT_ASLEEP, BAT_ONE_EYE)):
            cell = blank(32, 24)
            cell.alpha_composite(ascii_art(hanging, ink), (10, 1))
            cell = outline(cell, DARK)
            rect(cell, 13, 0, 1, 2, ink["d"])  # the feet reach the ceiling
            rect(cell, 17, 0, 1, 2, ink["d"])
            sheet.alpha_composite(cell, (column * 32, row * 24))
        for column, (body, left, right) in enumerate((
            (BAT_BODY, WING_UP, WING_UP), (BAT_BODY, WING_LEVEL, WING_LEVEL),
            (BAT_BODY, WING_DOWN, WING_DOWN), (BAT_STARTLED, WING_UP, WING_LEVEL),
        ), 2):
            cell = blank(32, 24)
            cell.alpha_composite(ascii_art(left[1], ink), (1, left[0]))
            cell.alpha_composite(ascii_art([line[::-1] for line in right[1]], ink), (20, right[0]))
            cell.alpha_composite(ascii_art(body, ink), (11, 17 - len(body)))
            sheet.alpha_composite(outline(cell, DARK), (column * 32, row * 24))
    return sheet


# --- Plants and stones --------------------------------------------------------

def dark_rim(image):
    """All outlines get the same colour: some come out navy, some brownish, some with a violet tint."""
    pixels = np.array(image)
    solid = np.pad(pixels[..., 3] > 0, 1)
    inner = (solid[:-2, 1:-1] & solid[2:, 1:-1] & solid[1:-1, :-2] & solid[1:-1, 2:])
    rim = solid[1:-1, 1:-1] & ~inner & (pixels[..., :3].astype(int).sum(-1) < 230)
    pixels[rim] = rgba(DARK)
    return Image.fromarray(pixels)


def decor(things, block, hanging=False, change=None):
    """One row of 32x32 cells for every four figures. They stand on the last row, or hang from row 0."""
    sheet = blank(128, 32 * (len(things) // 4))
    for i, (pixels, solid) in enumerate(things):
        scale = max(block, solid.shape[0] / 32, solid.shape[1] / 32)
        height, width = (round(size / scale) for size in solid.shape)
        thing = dark_rim(shop.snapped(pixels, solid, width, height, 14))
        if change:
            thing = change(i, thing)
        if hanging:  # without the line along the top it grows out of the ceiling
            thing = thing.crop((0, 1, width, height))
        sheet.alpha_composite(thing, (i % 4 * 32 + (32 - width) // 2, i // 4 * 32 + (0 if hanging else 32 - height)))
    return sheet


def floor_decor():
    """Moss, brown mushrooms, glowing mushrooms, ferns, stalagmites, crystals, bones and boot, rubble."""
    def violet(i, thing):
        if not 20 <= i < 24:  # the crystals came out as blue as sapphire ore
            return thing
        pixels = np.array(thing).astype(int)
        lit = pixels[..., :3].sum(-1) > 120
        pixels[..., 0][lit] += pixels[..., 2][lit] // 4
        pixels[..., 2][lit] = pixels[..., 2][lit] * 9 // 10
        return Image.fromarray(pixels.clip(0, 255).astype(np.uint8))
    return decor([thing for i in (1, 2, 3, 4) for thing in figures(f"decor-floor-{i}", 14)], 8.0, change=violet)


def line(image, x0, y0, x1, y1, colour):
    steps = max(abs(round(x1 - x0)), abs(round(y1 - y0)), 1)
    for i in range(steps + 1):
        dot(image, round(x0 + (x1 - x0) * i / steps), round(y0 + (y1 - y0) * i / steps), colour)


WEB, WEB_DIM = "a8aebc", "6c7286"


def corner_web(spokes, rings):
    """A web in the top left corner. `spokes` are (angle, length), `rings` distances from the corner."""
    image = blank(32, 32)
    ends = [(np.cos(np.radians(angle)), np.sin(np.radians(angle)), length) for angle, length in spokes]
    for ring in rings:
        for (ax, ay, alength), (bx, by, blength) in zip(ends, ends[1:]):
            if ring > min(alength, blength):
                continue
            middle = ((ax + bx) / 2 * ring * 0.86, (ay + by) / 2 * ring * 0.86)  # threads sag towards the corner
            line(image, ax * ring, ay * ring, *middle, WEB_DIM)
            line(image, *middle, bx * ring, by * ring, WEB_DIM)
    for x, y, length in ends:
        line(image, 0, 0, x * length, y * length, WEB)
    return image


def cobwebs():
    """For a left corner, for a right corner, sagging between two points, torn with a spider."""
    sheet = blank(128, 32)
    left = corner_web([(0, 27), (20, 25), (43, 24), (67, 23), (90, 25)], [7, 13, 19])
    right = corner_web([(0, 24), (24, 26), (47, 22), (70, 26), (90, 28)], [6, 12, 18, 23]).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    sheet.alpha_composite(left, (0, 0))
    sheet.alpha_composite(right, (32, 0))
    sagging = blank(32, 32)
    sag = lambda x, depth: depth * (1 - ((x - 15.5) / 15.5) ** 2)
    for depth, colour in ((6, WEB), (11, WEB_DIM), (16, WEB)):
        for x in range(31):
            line(sagging, x, sag(x, depth), x + 1, sag(x + 1, depth), colour)
    for x in (6, 11, 16, 21, 26):
        line(sagging, x, sag(x, 6), x + (x - 16) // 8, sag(x, 16), WEB_DIM)
    sheet.alpha_composite(sagging, (64, 0))
    torn = corner_web([(8, 25), (34, 17), (62, 15), (88, 12)], [6, 11])
    line(torn, 0, 0, 27, 0, WEB)
    line(torn, 22, 0, 22, 20, WEB_DIM)
    spider = ascii_art(["#..#..#", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "#.....#"], {"#": "1c1420"})
    torn.alpha_composite(spider, (19, 19))
    dot(torn, 21, 23, "e85040")
    dot(torn, 23, 23, "e85040")
    sheet.alpha_composite(torn, (96, 0))
    return sheet


def glow_worms():
    """Threads thin as hair with beads of light; the last bead is the brightest."""
    sheet = blank(128, 32)
    random = np.random.default_rng(4)
    for look, places in enumerate(((5, 12, 18, 26), (3, 9, 16, 22, 28), (8, 15, 23), (4, 11, 17, 21, 27))):
        for n, x in enumerate(places):
            length = int(random.integers(9, 28)) if n % 2 else int(random.integers(17, 29))
            for y in range(length):
                dot(sheet, look * 32 + x, y, "2c5468" if y % 3 else "3f7488")
            for y in range(4 + int(random.integers(0, 3)), length - 3, 5):
                dot(sheet, look * 32 + x, y, "7ce8dc")
                dot(sheet, look * 32 + x, y + 1, "3aa8a8")
            rect(sheet, look * 32 + x - 1, length - 1, 3, 2, "3aa8a8")
            rect(sheet, look * 32 + x, length - 2, 1, 4, "7ce8dc")
            rect(sheet, look * 32 + x, length - 1, 1, 2, "e4fff4")
    return sheet


def ceiling_decor():
    """Roots, hanging moss and vines, stalactites, cobwebs, glow-worm threads."""
    sheet = blank(128, 160)
    sheet.paste(decor(figures("decor-ceiling-1", 14), 8.0, hanging=True), (0, 0))
    sheet.paste(decor(figures("decor-ceiling-2", 14)[:4], 8.0, hanging=True), (0, 64))
    sheet.paste(cobwebs(), (0, 96))
    sheet.paste(glow_worms(), (0, 128))
    return sheet


# --- Moss on floor edges ------------------------------------------------------

# Under the moss, dark, middle, light, tips.
MOSSES = [
    ["1c2612", "34501e", "527a2a", "78a23c", "a4c860"],
    ["1a2430", "34485a", "54707e", "7c9aa2", "acc4c4"],
    ["1c1034", "40247c", "6c44c0", "a078f0", "dcc0ff"],
]
MOSS_LINE = 4  # the row of the floor's edge


def moss():
    """Rows: green, blue-grey lichen, glowing violet. Every look begins and ends with the same
    two thin rows, so looks join in any order and a single one fades out at both ends."""
    sheet = blank(128, 36)
    for kind, (under, dark, middle, light, tip) in enumerate(MOSSES):
        for look in range(4):
            random = np.random.default_rng(kind * 10 + look + 3)
            cell = blank(32, 12)
            phase = random.uniform(0, 6, 3)
            for x in range(32):
                swell = np.sin(np.pi * x / 31) ** 0.7
                wave = np.sin(x * 0.9 + phase[0]) + 0.7 * np.sin(x * 0.43 + phase[1])
                above = round(max(0, swell * (1.2 + 0.7 * np.sin(x * 0.5 + phase[2]))))
                below = 2 + round(max(0, swell * (2.0 + 1.5 * wave)))
                top, bottom = MOSS_LINE - above, min(11, MOSS_LINE + below)
                for y in range(top, bottom):
                    colour = light if y == top else middle if y < MOSS_LINE + below * 0.55 else dark
                    if y > top and random.random() < 0.16:
                        colour = light if y < MOSS_LINE + 2 else middle
                    dot(cell, x, y, colour)
                dot(cell, x, bottom, under)
                if 3 < x < 28 and random.random() < 0.3:  # a blade
                    for y in range(max(0, top - int(random.integers(1, 3))), top):
                        dot(cell, x, y, tip if kind != 1 else light)
            if kind == 2:  # drops of light
                for x in random.choice(np.arange(5, 27), 4, replace=False):
                    dot(cell, int(x), MOSS_LINE + int(random.integers(0, 3)), tip)
            for y, colour in ((MOSS_LINE, light), (MOSS_LINE + 1, middle), (MOSS_LINE + 2, under)):
                for x in (0, 31):
                    dot(cell, x, y, colour)
            sheet.paste(cell, (look * 32, kind * 12))
    return sheet


# --- Rails --------------------------------------------------------------------

RUST = ["15101a", "4c3030", "7c4c38", "a07860", "c8b4a0"]
OLD_WOOD = ["150d10", "3a2620", "54382a", "6e4c36", "8a6448"]


def rails():
    """Whole, whole, bent, with a gap. All begin and end alike, so they join in any order."""
    sheet = blank(128, 8)
    edge, dark, middle, light, shine = OLD_WOOD
    for look in range(4):
        cell = blank(32, 8)
        for n, x in enumerate((3, 19)):
            slip = 1 if look == 3 and n else 0  # one sleeper lies loose
            rect(cell, x, 4 + slip, 10, 4 - slip, edge)
            rect(cell, x + 1, 5 + slip, 8, 2 - slip, middle)
            rect(cell, x + 1, 5 + slip, 8, 1, light if (look + n) % 2 else shine)
            dot(cell, x + 3 + look, 6, dark)
            dot(cell, x + 6, 6, dark)
        for x in range(32):
            if look == 3 and 12 <= x <= 19:
                continue
            lift = round(2 * np.sin(np.pi * (x - 6) / 19)) if look == 2 and 6 <= x <= 25 else 0
            if look == 3 and x in (10, 11):
                lift = x - 9  # the broken end points up
            y = 2 - min(2, lift)
            rect(cell, x, y, 1, 3, RUST[0])
            end = x in (0, 31)  # always the same colours where two looks meet
            dot(cell, x, y, RUST[4] if x % 11 < 6 and not end else RUST[3])
            dot(cell, x, y + 1, RUST[2] if (x * 7 + look) % 5 or end else RUST[1])
        if look == 3:
            rect(cell, 12, 0, 1, 3, RUST[0])
            rect(cell, 19, 2, 1, 3, RUST[0])
        for x in (5, 9, 21, 25):  # spikes
            if look != 2 or x in (5, 25):
                dot(cell, x, 4, RUST[3])
        sheet.paste(cell, (look * 32, 0))
    return sheet


# --- Abandoned galleries ------------------------------------------------------

LETTERS = {
    "K": ["#..#", "#.#.", "##..", "##..", "#.#.", "#..#"], "E": ["####", "#...", "###.", "#...", "#...", "####"],
    "P": ["###.", "#..#", "#..#", "###.", "#...", "#..."], "O": [".##.", "#..#", "#..#", "#..#", "#..#", ".##."],
    "U": ["#..#", "#..#", "#..#", "#..#", "#..#", ".##."], "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#.."],
}


def write(image, words, x, y, colour):
    for letter in words:
        glyph = ascii_art(LETTERS[letter], {"#": colour})
        image.alpha_composite(glyph, (x, y))
        x += glyph.width + 2


def dusty(image):
    """Old and forgotten: less colour and darker than what the miner builds."""
    pixels = np.array(image).astype(float)
    grey = pixels[..., :3] @ np.array([0.3, 0.59, 0.11])
    pixels[..., :3] = (pixels[..., :3] * 0.7 + grey[..., None] * 0.3) * 0.86
    return Image.fromarray(pixels.round().astype(np.uint8))


def ruins():
    """Whole frame, broken frame, fallen rock, minecart, napping skeleton, sign; 96x64, on the last row."""
    frames, rest = figures("ruins-1", 14), figures("ruins-2", 14)
    things = [(*frames[0], 478 / 64), (*frames[1], 477 / 64), (*frames[2], 7.7), (*rest[0], 9.6), (*figures("skeleton", 14)[0], 15.3), (*rest[2], 491 / 64)]
    sheet = blank(576, 64)
    for i, (pixels, solid, block) in enumerate(things):
        height, width = (round(size / block) for size in solid.shape)
        thing = dusty(shop.snapped(pixels, solid, width, height, 26))
        if i == 5:
            write(thing, "KEEP", 32, 17, "3c1c14")
            write(thing, "OUT", 35, 25, "3c1c14")
        sheet.alpha_composite(dark_rim(thing), (i * 96 + (96 - width) // 2, 64 - height))
    return sheet


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["critters", "bat", "floor", "ceiling", "moss", "ruins", "rails"]
    if "critters" in wanted:
        save(critters(), "tiles/grasslands/critters.png")
    if "bat" in wanted:
        save(bats(), "sprites/creatures/bat.png")
    if "floor" in wanted:
        save(floor_decor(), "tiles/grasslands/decor-floor.png")
    if "ceiling" in wanted:
        save(ceiling_decor(), "tiles/grasslands/decor-ceiling.png")
    if "moss" in wanted:
        save(moss(), "tiles/grasslands/moss.png")
    if "rails" in wanted:
        save(rails(), "tiles/rails.png")
    if "ruins" in wanted:
        save(ruins(), "tiles/grasslands/ruins.png")
