"""The five bombs: dynamite, Dolly the sheep, chewing gum, cluster melon and the Really Big One.

Run: python tools/art/make-bombs.py [big] [icons] [small] [slice] [dolly] [blast]     (nothing named: all)

The large pictures for the shop come from generated ones in tools/art/source: gum and
Dolly on flat green, because gum is as pink as magenta, the rest on magenta. Everything
seen in the mine is so small that every pixel counts, so it is written out here. Dolly is
put together from parts, like a puppet: that keeps her the same sheep in every frame.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import ascii_art, blank, dot, outline, rect, rgba, save

shop = import_module("make-shop")
people = import_module("make-people")
relics = import_module("make-relics")
SOURCE = Path(__file__).resolve().parent / "source"
INK = "1a0e12"  # the outline of everything small


# --- For the shop -------------------------------------------------------------

def on_ground(thing, cell):
    """A picture in the middle of its cell, standing on the last row."""
    image = blank(cell, cell)
    image.alpha_composite(thing, ((cell - thing.width) // 2, cell - thing.height))
    return image


def shrunk(pixels, solid, size, colours, purple=False):
    """A cut-out figure whose longest side becomes `size` real pixels."""
    scale = max(solid.shape) / size
    width, height = round(solid.shape[1] / scale), round(solid.shape[0] / scale)
    return people.no_specks(shop.snapped(pixels, solid, width, height, colours, purple))


def bombs_big():
    """Dynamite, Dolly, gum, melon, the big one; 96x96 each."""
    red = lambda left, right: shrunk(*shop.cut_out("bombs-big-1", (left, 0, right, 724)), 94, 36)
    green = lambda name, left, right: shrunk(*relics.on_green(name, left, right), 94, 40, purple=True)
    things = [red(0, 700), green("dolly-big", 0, 1254), green("bombs-big-2", 890, 1774), red(700, 1400), red(1400, 2172)]
    return relics.together([on_ground(thing, 96) for thing in things])


# --- Shared by everything small -----------------------------------------------

SPARK = {"r": "e8541c", "o": "ff9a1c", "y": "ffd83c", "W": "fffbe0"}
SPARKS = [  # the burning end of a fuse, three looks; its middle is the middle of the 5x5
    ["..o..", ".yWy.", "oWWWo", ".yWy.", "..o.."],
    ["o...o", ".yWy.", ".WWW.", ".yWy.", "o...o"],
    [".....", "..y..", ".yWyo", "..y..", ".o..."],
]


def outlined(rows, ink, colour=INK):
    """Written-out rows with an outline, one pixel larger on every side."""
    drawn = ascii_art(rows, ink)
    image = blank(drawn.width + 2, drawn.height + 2)
    image.alpha_composite(drawn, (1, 1))
    return outline(image, colour)


def spark(image, x, y, look):
    """A spark around the point (x, y). It has no outline: it is light."""
    image.alpha_composite(ascii_art(SPARKS[look % 3], SPARK), (x - 2, y - 2))


# --- Dolly --------------------------------------------------------------------

# She was generated once (source/dolly.png, 31x32 blocks) and is written out here in parts,
# without outlines. Put together at the places in dolly_frame() they give that picture again.
DOLLY_INK = "180a0c"
WOOL = {"C": "fde8cc", "c": "eec49c", "s": "d8a07c"}
HOT = {"C": "ffd85c", "c": "ff8a2c", "s": "e0401c"}  # just before the bang
FACE = {"f": "6c4438", "l": "8e6456", "n": "42241e", "h": "c09a8c", "W": "ffffff", "P": DOLLY_INK, "p": "ff7c8c", "q": "d84c5c",
        "g": "58a828", "G": "9cdc4c"}
STICK = {"R": "ff3830", "r": "d81818", "d": "980c10", "t": "f8d49c", "n": "42241e"}
STAR = {"y": "ffe814", "o": "ff9c10", "W": "fffbd0"}

BODY = [
    "...CCC.....CCCCCCC........",
    "..CCCCCCCCCCCCCCCCCCC.....",
    ".cCCcCCCCCCCCCCCCCCCCC....",
    "cCCCCcCCCCCCCCCCCCCCCCC...",
    "cCCcccCCCCCCCCCCCCCCCCCC..",
    "ccCCcCCCCCCCCCCCCCCCCCCC..",
    ".ccCCCCcCCCCCCCCCCCCCCCC..",
    ".ccCCCCCCCCCCCCCCCCCCCCCC.",
    "cccCCCCCCCCCCCCCCCCCCCCCC.",
    "cccCCcCCcCCCCCCCCCCCCCCCC.",
    "cccCCCcccCCCCCCCCCCCCCCCC.",
    "sccCCCcCCCCCcCCCcCCCCcCCC.",
    ".sccccsCCCCccCCCccCCCcCcc.",
    ".sccccsCCCcccssccccscccc..",
    "..sscc.cccccs.cccccs.cc...",
]
SQUASHED = [
    "....CCC.....CCCCCCCC........",
    "..CCCCCCCCCCCCCCCCCCCCC.....",
    ".cCCcCCCCCCCCCCCCCCCCCCCC...",
    "cCCCCcCCCCCCCCCCCCCCCCCCCC..",
    "cCCcccCCCCCCCCCCCCCCCCCCCCC.",
    ".ccCcCCCcCCCCCCCCCCCCCCCCCC.",
    "ccCCCCcccCCCCcCCCcCCCCcCCCCc",
    "sccCCCcCCCCCccCCCccCCCccCCcc",
    "sscccccsCCcccssccccscccccccs",
    ".ssscccssccccssscccsscccsss.",
    "...sss..sssss..ssss..ssss...",
]
BALLOON = [
    "...........CCCCCC...........",
    ".......CCCCCCCCCCCCC........",
    ".....CCCCCCCCCCCCCCCCC......",
    "...CCCCCCCCCCCCCCCCCCCC.....",
    "..CCCCcCCCCCCCCCCCCCCCCCC...",
    "..CCCCCccCCCCCCCCCCCCCCCC...",
    ".CCCCCCCCCCCCCCCCCCCCCCCCC..",
    ".CCCCCCCCCCCCCCCCCCCCCCCCCc.",
    "CCcCCCCCCCCCCCCCCCCCCCCCCCc.",
    "CCCcCCCCCCCCCCCCCCCCCCCCcCcc",
    "CCCccCCCCCCCCCCCCCCCCCCCcccc",
    "cCCCCCCCCCCCCCCCCCCCCCCCCccc",
    "cCCCCCCCCCCCCCCCCCCCCCCCCccc",
    "ccCCCcCCCCCCCCCCCCCCCCcCCccs",
    "ccCCCCccCCCCCCCCCCCCCccCcccs",
    ".ccCCCCCCCCCCCCCCCCCCCCcccs.",
    ".cccCCCCCcCCCCCCCcCCCCccccs.",
    "..cccCcCCccCCCCCCccCcccccs..",
    "..sccccccCCcccCCcccccccss...",
    "....sccccccccssccccccsss....",
    "......sscccccccccccss.......",
    ".........ssssssssss.........",
]
FRINGE = [
    "...CCC.CCC.",
    ".CCCCCCCCCC",
    ".CCCCCCCccC",
    "CCCCCCccccc",
]
HEADS = {
    "happy": [
        "fffffffff",
        "fffffWWWf",
        "fWWWfWWPf",
        "fWWPfWWWf",
        "fWWWfffff",
        "lffffnnff",
        "lffPfffPf",
        "llfPPPPPf",
        ".llPpppf.",
        "..lqppq..",
    ],
    "blink": [  # chewing, half asleep
        "fffffffff",
        "fffffffff",
        "fffffPPPf",
        "fPPPfWWWf",
        "fWWWffPff",
        "lfPffnnff",
        "lffffffff",
        "llfPPPPff",
        ".lllffPg.",
        "..lllgGg.",
    ],
    "worried": [
        "fffffWWWf",
        "fWWWfWWWW",
        "WWWWfWPWW",
        "WWPWfWWWf",
        "WWWWfffff",
        "lWWffnnff",
        "lffffffff",
        "llfPPPPff",
        ".lPqqqqP.",
        "..lllff..",
    ],
    "bleat": [
        "fffffffff",
        "fffffWWWf",
        "fWWWfWWPf",
        "fWWPfWWWf",
        "fWWWfnnff",
        "lfPPPPPPf",
        "lfPPPPPPf",
        "llPPppPPf",
        ".lPpppppf",
        ".llqppqf.",
        "...lll...",
    ],
    "crossed": [
        ".fffffffff.",
        ".fWWWfWWWf.",
        "fWWWWfWWWWf",
        "fWWPPfPPWWf",
        "ffWPPfPPWff",
        "fffffnfffff",
        "lllffffflll",
        "lllllPlllll",
        "llllPqPllll",
        ".lll.l.lll.",
    ],
}
LEFT_EAR = ["...lll", ".lllll", "lllllq", "lllqqq", ".lppq."]
RIGHT_EAR = ["ff..", "fll.", "qqll", "qpql", ".pq."]
LEFT_EAR_UP = [".ll...", "lqll..", "lpqll.", "lppqll", ".lpqll", "..lqll", "...lll"]
RIGHT_EAR_UP = ["..ll", ".lll", "llql", "lqpl", "lpq.", "lql.", "ll.."]
BOW = [
    ".RRR....RRr",
    "RRRRr..RRRRr",
    "RRRRrRrRRRrr",
    "ddddrRrdrrrd",
]
ROLL = [
    "ttRRRRRRRRRRRRRR",
    "ntrrrrrrrrrrrrrr",
    "ntrrrrrrrrrrrrrr",
    "ttdddddddddddddd",
]
TAIL = [
    "....RRr",
    "...RRRr",
    "...RRr.",
    "..RRRr.",
    "..RRr..",
    ".RRRr..",
    ".RRRr..",
    ".r..r..",
]
STARS = [  # inside their brown rim
    ["o..o.", ".yyyo", "oyWy.", ".yyyo", "o.o.."],
    ["..o..", ".yyy.", "oyWyo", ".yyy.", "..o.."],
    ["o.o.o", ".yyy.", "oyWyo", ".yyy.", "o.o.o"],
]


def part(image, rows, ink, x, y):
    """One part of Dolly with its outline, its outer corner at (x, y)."""
    image.alpha_composite(outlined(rows, ink, DOLLY_INK), (x, y))


def leg(image, x, bottom, far=False, slope=0, length=5):
    """A short leg with a pale hoof on row `bottom`. `slope`: it reaches forward (1) or back (-1)."""
    layer, wide = blank(*image.size), 2 if far else 3
    for up in range(length):
        colour = FACE["h"] if up == 0 else FACE["l"] if up == 1 else FACE["f"]
        left = x + slope * ((length - up) // 2)
        rect(layer, left, bottom - up, wide, 1, colour)
        if up == 0:
            dot(layer, left, bottom, FACE["l"])
    image.alpha_composite(outline(layer, DOLLY_INK))


def present(image, x, y, look):
    """Dynamite, bow and burning fuse; (x, y) is the corner of the whole present, spark included."""
    rope = blank(*image.size)
    for dx, dy in ((6, 10), (5, 10), (4, 10), (3, 9), (3, 8), (4, 7), (4, 6)):
        dot(rope, x + dx, y + dy, FACE["l" if dx == 3 else "f"])
    image.alpha_composite(outline(rope, DOLLY_INK))
    part(image, ROLL, STICK, x + 5, y + 8)
    part(image, TAIL, STICK, x + 8, y + 8)
    part(image, BOW, STICK, x + 8, y + 3)
    image.alpha_composite(outlined(STARS[look % 3], STAR, "7c3c10"), (x, y))


def head_of(image, wool, x, y, face="happy", ears_up=False):
    """Her head; (x, y) is the corner of the fringe. The far ear lies behind the face, the near one before it."""
    if face == "crossed":  # seen from the front, both ears hang to the side
        part(image, LEFT_EAR, FACE, x - 5, y + 6)
        part(image, [row[::-1] for row in LEFT_EAR], FACE, x + 11, y + 6)
        part(image, HEADS[face], FACE, x, y + 4)
        part(image, FRINGE, wool, x, y)
        return
    part(image, RIGHT_EAR_UP if ears_up else RIGHT_EAR, FACE, x + (10 if ears_up else 11), y + (-3 if ears_up else 6))
    part(image, HEADS[face], FACE, x + 2, y + 4)
    if ears_up:
        part(image, LEFT_EAR_UP, FACE, x - 4, y - 2)
    part(image, FRINGE, wool, x, y)
    if not ears_up:
        part(image, LEFT_EAR, FACE, x - 4, y + 7)


def dolly_frame(wool, look, legs, body=BODY, at=(8, 20), back=(8, 8), head=(23, 17), face="happy", ears_up=False):
    """One 48x40 picture. `at`, `back` and `head` say where body, present and head begin;
    `legs` are (x, lowest row, far, slope, length)."""
    image = blank(48, 40)
    for one in sorted(legs, key=lambda one: not one[2]):
        leg(image, *one)
    part(image, body, wool, *at)
    present(image, *back, look)
    head_of(image, wool, *head, face, ears_up)
    return image


def standing(*steps):
    """Near back, far back, near front, far front leg, each (steps to the right, pixels in the air)."""
    return [(x + dx, 38 - up, far, 0, 5) for (x, far), (dx, up) in zip(((13, False), (18, True), (24, False), (29, True)), steps)]


def dolly():
    """Walk 1 to 4, crouch, rise, fall, graze, bleat, about to burst; below, the same in hot wool."""
    rows = []
    for wool in (WOOL, HOT):
        up = dict(at=(8, 19), back=(8, 7), head=(23, 16))  # the body rises when the legs pass
        still = standing((0, 0), (0, 0), (0, 0), (0, 0))
        rows.append(relics.together([
            dolly_frame(wool, 0, standing((-2, 0), (2, 0), (1, 0), (1, 0))),
            dolly_frame(wool, 1, standing((0, 0), (0, 2), (0, 2), (0, 0)), **up),
            dolly_frame(wool, 2, standing((1, 0), (0, 0), (-2, 0), (2, 0))),
            dolly_frame(wool, 0, standing((0, 2), (0, 0), (0, 0), (0, 2)), **up),
            dolly_frame(wool, 1, standing((-1, 0), (0, 0), (0, 0), (1, 0)), SQUASHED, (7, 26), (8, 14), (23, 22)),
            dolly_frame(wool, 2, [(12, 36, False, -1, 6), (17, 35, True, -1, 6), (26, 38, False, 1, 7), (30, 36, True, 1, 7)],
                        at=(8, 17), back=(8, 5), head=(23, 12), ears_up=True),
            dolly_frame(wool, 0, [(14, 38, False, -1, 6), (18, 37, True, -1, 6), (24, 38, False, 0, 6), (29, 37, True, 0, 6)],
                        at=(8, 18), back=(8, 6), head=(23, 14), face="worried", ears_up=True),
            dolly_frame(wool, 1, still, head=(24, 24), face="blink"),
            dolly_frame(wool, 2, still, head=(23, 16), face="bleat"),
            dolly_frame(wool, 0, [(9, 38, False, -1, 5), (35, 38, False, 1, 5), (18, 38, True, 0, 3), (26, 38, True, 0, 3)],
                        BALLOON, (9, 14), (8, 3), (18, 19), "crossed"),
        ]))
    sheet = blank(480, 80)
    for i, row in enumerate(rows):
        sheet.paste(row, (0, i * 40))
    return sheet


# --- The other bombs, small ---------------------------------------------------

ROPE = {"b": "c89c6c", "B": "8c6444"}
RED = {"R": "ff5c44", "r": "dc2018", "q": "94101c", "c": "f4d8a0", "y": "ffc838", "Y": "ffe478", "P": INK, "C": "fff0cc"}
GUM = ["ffb8dc", "ff7cbc", "f0489c", "b82874"]
GREEN = ["b0e84c", "78c42c", "4c9c24", "347820"]
STRIPE = ["3c8c30", "1f6a28", "14501f", "0e3c1a"]
IRON_BALL = ["6c7488", "40465a", "2a2e3e", "1c1e2a"]
SKULL = {"C": "fff0cc", "c": "dcbc90", "P": "120a10", "M": "a85a20", "N": "e08c3c", "m": "6c3412"}


def ball(size, colours, stripes=None):
    """A round thing without outline, lit from the top left; `stripes` are the colours of
    melon stripes, which get narrower towards the sides."""
    image, middle = blank(size, size), (size - 1) / 2
    for y in range(size):
        for x in range(size):
            dx, dy = (x - middle) / (size / 2), (y - middle) / (size / 2)
            if dx * dx + dy * dy > 1:
                continue
            away = ((dx + 0.35) ** 2 + (dy + 0.4) ** 2) ** 0.5
            shade = 0 if away < 0.35 else 1 if away < 0.85 else 2 if away < 1.2 else 3
            around = np.arcsin(np.clip(dx / max(0.2, (1 - dy * dy) ** 0.5), -1, 1))
            dark = stripes and np.cos(around * 5 + 0.6 + 0.35 * (y // 2 % 2)) < -0.1
            dot(image, x, y, (stripes if dark else colours)[shade])
    return image


def framed(image, colour=INK):
    """The picture with an outline, one pixel larger on every side."""
    larger = blank(image.width + 2, image.height + 2)
    larger.alpha_composite(image, (1, 1))
    return outline(larger, colour)


def fuse(image, points, look):
    """A rope along `points` with an outline, and a spark on its last point."""
    rope = blank(*image.size)
    for i, (x, y) in enumerate(points):
        dot(rope, x, y, ROPE["bB"[i % 2]])
    below = outline(rope, INK)
    below.alpha_composite(image)
    below.alpha_composite(rope)
    spark(below, *points[-1], look)
    return below


def lying_dynamite(look):
    """One stick on the ground, 18 wide, with a fuse that curls up at the right."""
    image = blank(24, 24)
    stick = ["RyRCCCCCRRyR.", "RYRCPCPCRRYRc", "ryrCCCCCrryrc", "ryrPCCCPrryrc", "ryrCPPPCrryrc", "qyqcccccqqyq."]
    image.alpha_composite(outlined(stick, RED), (3, 16))
    return fuse(image, [(17, 19), (18, 18), (19, 17), (19, 16), (18, 15), (18, 14), (19, 13)], look)


def dynamite_icon(look=0):
    """A fat stick that leans to the right, with a small smile on its label."""
    straight = [
        "..qqqqqq..", ".qRRRRRRq.", "RRqqqqqqrq", "RRRRRrrrrq", "yYYyyyyyyo", "RCCCCCCCcq", "RCCPCCPCcq", "RCCPCCPCcq",
        "RCCCCCCCcq", "RCPCCCCPcq", "RCCPPPPCcq", "RCCCCCCCcq", "yYYyyyyyyo", "RRRrrrrrrq", ".rrrrrrqq."]
    tilted = ["." * ((len(straight) - 1 - y) // 4) + row for y, row in enumerate(straight)]
    image = blank(24, 24)
    image.alpha_composite(outlined(tilted, RED | {"o": "c87c10"}), (2, 7))
    return fuse(image, [(11, 9), (11, 8), (11, 7), (11, 6), (12, 5), (13, 4), (14, 3), (15, 3), (16, 3), (17, 3), (18, 3)], look)


def gum(size, look, drips, squashed=False):
    """Sticky and shiny, with drips. Squashed, it clings to a wall at the right edge of the cell."""
    image, body = blank(24, 24), ball(size, GUM)
    if squashed:  # the right side is flat and spreads up and down along the wall
        body = ascii_art([
            ".........a..", "........aab.", "....aaaaabb.", "...aabbbbbbb", "..aabbbbbbbc", ".aaWWbbbbbbc", ".aWWbbbbbbcc", ".abWbbbbbbcc", ".abbbbbbbbcc",
            ".bbbbbbbbccc", ".bbbbbbbcccd", "..bbbbccccdd", "...cccccccdd", ".....cc.ccdd", ".....c..cdd.", "........cd.."], dict(zip("abcd", GUM)) | {"W": "ffffff"})
        image.alpha_composite(framed(body), (10, 6))
        return fuse(image, [(16, 8), (15, 7), (14, 6), (13, 6), (12, 5)], look)
    shine = size // 4
    for x, y in ((0, 1), (1, 0), (1, 1), (2, 0), (0, 3)):
        dot(body, shine + x, shine + y, "ffffff")
    blob = blank(size, size + max(length for _, length in drips))
    blob.alpha_composite(body)
    for x, length in drips:
        rect(blob, x, size - 4, 2, 4 + length, GUM[2])
        rect(blob, x, size - 4, 1, 4 + length, GUM[1])
    thing = framed(blob)
    left, top = (24 - thing.width) // 2, 24 - thing.height
    image.alpha_composite(thing, (left, top))
    return fuse(image, [(11, top + 1), (11, top), (12, top - 1), (13, top - 2), (14, top - 2), (15, top - 3)], look)


WEDGE = [
    "........R",
    "......RRW",
    "....RRRRW",
    "..RRPRRRW",
    ".RRRRRPRW",
    "WRPRRRRW.",
    ".WWRRRWW.",
    "...WWWG..",
]


def melon(size, look):
    """Striped, with a red wedge cut into the lower right."""
    body = ball(size, GREEN, STRIPE)
    solid = np.array(body)[..., 3] > 0
    cut = blank(size, size)
    cut.alpha_composite(ascii_art(WEDGE, {"R": "f0342c", "P": "240c10", "W": "ffeec4", "G": GREEN[1]}), (size - 9 - (size > 15), size - 9 - (size > 15)))
    pixels = np.array(cut)
    pixels[~solid] = 0
    body.alpha_composite(Image.fromarray(pixels))
    image, thing = blank(24, 24), framed(body)
    top = 24 - thing.height
    image.alpha_composite(thing, ((24 - thing.width) // 2, top))
    return fuse(image, [(11, top + 1), (11, top), (11, top - 1), (12, top - 2), (13, top - 2), (14, top - 1), (15, top - 2), (16, top - 3)], look)


BONES = [  # skull, moustache and teeth, as wide as the ball
    ".....CCCCCC.....",
    "...CCCCCCCCCC...",
    "...CPPPCCPPPC...",
    "...CPPPCCPPPc...",
    "...CPPPCCPPPc...",
    "N..CCCCPPCCCc..N",
    "Nm..cCCPPCCc..mN",
    "NN.mNNNmmNNNm.NN",
    ".NNNMMMMMMMMNNN.",
    "..MMMMMmmMMMMM..",
    "...mmmCPPCmmm...",
    "....CCPCCPCC....",
    "....cCPCCPCc....",
    ".....cccccc.....",
]


def big_one(look):
    """It fills its cell: iron ball, skull, moustache."""
    image = blank(24, 24)
    image.alpha_composite(framed(ball(18, IRON_BALL)), (2, 4))
    for x, y in ((5, 8), (6, 7), (5, 9), (4, 10)):
        dot(image, x, y, "c4ccdc")
    image.alpha_composite(outlined(["aabb", "abbb"], {"a": "b8c0d0", "b": "747c90"}), (8, 2))
    image.alpha_composite(ascii_art(BONES, SKULL), (4, 7))
    return fuse(image, [(11, 3), (11, 2), (12, 1), (13, 1), (14, 1), (15, 2), (16, 2)], look)


def flashing(image):
    """White where it was light, red where it was dark; the outline stays."""
    pixels = np.array(image)
    light = pixels[..., :3].astype(int) @ [3, 6, 1] / 10
    inside = (pixels[..., 3] > 0) & (light > 26)
    for low, colour in ((0, "e02820"), (70, "ff6850"), (115, "ffc4b0"), (165, "ffffff")):
        pixels[inside & (light >= low)] = rgba(colour)
    return Image.fromarray(pixels)


def bombs():
    """In the mine: three frames of the burning fuse, then the flash. Dolly's row stays empty."""
    drips = [(1, 0), (5, 2), (10, 1)]
    looks = [lying_dynamite, None, lambda look: gum(13, look, drips, squashed=look == 2), lambda look: melon(14, look), big_one]
    sheet = blank(96, 120)
    for y, draw in enumerate(looks):
        if draw:
            for x, picture in enumerate([draw(0), draw(1), draw(2), flashing(draw(0))]):
                sheet.paste(picture, (x * 24, y * 24))
    return sheet


def dolly_icon():
    """The same Dolly in 24x24: her own head, with body and present made smaller."""
    image = blank(24, 24)
    for x, far in ((7, True), (17, True), (3, False), (13, False)):
        leg(image, x, 22, far, length=3)
    part(image, [row[:9] + row[-11:] for row in BODY[:2] + BODY[5:]], WOOL, 0, 7)
    for x, y in ((3, 7), (2, 6), (2, 5)):
        dot(image, x, y, FACE["f"])
    part(image, ["ttRRRRRR", "ntrrrrrr", "ttdddddd"], STICK, 3, 5)
    part(image, ["RRR.RRR", "RRrRrRr", ".dd.dd."], STICK, 6, 1)
    part(image, ["RR", "Rr", "Rr", ".r"], STICK, 6, 5)
    spark(image, 2, 3, 0)
    head_of(image, WOOL, 6, 6)
    return image


def icons():
    """The five for the display, 24x24 each."""
    return relics.together([dynamite_icon(), dolly_icon(), gum(15, 0, [(1, 0), (6, 2), (11, 1)]), melon(17, 0), big_one(0)])


SLICE = [
    "RRRRRRRRRR",
    "GRRPRRPRRG",
    "GWRRRRRRWG",
    ".GWRPRRWG.",
    "..GWWWWG..",
    "...GGGG...",
]


def melon_slice():
    """One slice, a quarter turn further in each frame, its spark always behind it."""
    piece = outlined(SLICE, {"R": "f0342c", "P": "240c10", "W": "ffeec4", "G": GREEN[2]})
    upright = blank(12, 12)
    upright.alpha_composite(piece, (0, 4))
    upright.alpha_composite(ascii_art(["..y..", "oyWyo", "..y.."], SPARK), (4, 1))
    turns = [None, Image.Transpose.ROTATE_270, Image.Transpose.ROTATE_180, Image.Transpose.ROTATE_90]
    return relics.together([upright if turn is None else upright.transpose(turn) for turn in turns])


# --- The bang -----------------------------------------------------------------

def blast():
    """Flash, burst, full size, breaking up, smoke ring, last puffs; 64x64 each around the same middle."""
    block, sheet = 6.75, blank(384, 64)  # one block of the generated picture
    picture = Image.open(SOURCE / "blast.png").convert("RGB")
    for i in range(6):
        left, top = i % 3 * 512, i // 3 * 512
        pixels = np.array(picture.crop((left, top, left + 512, top + 512))).astype(int)
        red, green, blue = (pixels[..., c] for c in range(3))
        solid = ~((green - np.maximum(red, blue) > 60) & (green > 120))
        pixels[..., 1] = np.minimum(green, np.maximum(red, blue))  # nothing in a blast is green
        rows, columns = np.nonzero(solid.any(1))[0], np.nonzero(solid.any(0))[0]
        area = np.s_[rows[0]:rows[-1] + 1, columns[0]:columns[-1] + 1]
        width, height = (min(64, round(solid[area].shape[axis] / block)) for axis in (1, 0))
        frame = shop.snapped(pixels[area].astype(np.uint8), solid[area], width, height, 20)
        sheet.alpha_composite(relics.no_crumbs(people.no_specks(frame), 9), (i * 64 + (64 - width) // 2, (64 - height) // 2))
    return sheet


DRAW = {"big": (bombs_big, "sprites/shop/bombs-big.png"), "icons": (icons, "sprites/shop/bomb-icons.png"), "small": (bombs, "sprites/things/bombs.png"),
        "slice": (melon_slice, "sprites/things/melon-slice.png"), "dolly": (dolly, "sprites/creatures/dolly.png"),
        "blast": (blast, "sprites/things/blast.png")}

if __name__ == "__main__":
    for name in sys.argv[1:] or DRAW:
        draw, path = DRAW[name]
        save(draw(), path)
