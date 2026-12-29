"""Gary's family, the gold tooth, the big skills and the miner using them.

Run: python tools/art/make-skills.py [boss] [emblems] [miner]     (nothing named: all)

Bosses and emblems come from generated pictures on flat magenta in tools/art/source.
The miner is put together from the same head, bodies and arms as his dig sheets.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import ascii_art, blank, dot, rect, save

shop = import_module("make-shop")
miner = import_module("make-miner")
SOURCE = Path(__file__).resolve().parent / "source"


# --- Bosses -------------------------------------------------------------------

BLOCK = 3.72  # pixels of the generated sheets for one of ours; makes Gary 114 wide
CELL = (144, 108)


def bosses():
    """4 rows of 6 cells of 144x108, everybody on the last row, facing right.

    Columns: walk 1, walk 2, crouch, leap, dizzy, asleep. Rows: Gary, Dad, Mum, Grandma.
    The four sheets have their poses in the same places, so all are cut the same way.
    """
    sheet = blank(CELL[0] * 6, CELL[1] * 4)
    wide, high = round(CELL[0] * BLOCK), round(CELL[1] * BLOCK)
    for row, name in enumerate(("gary", "dad", "mum", "gran")):
        picture = Image.open(SOURCE / f"boss-{name}.png").convert("RGB")
        cells = []
        for pose in range(6):
            left, top = pose % 3 * 512, pose // 3 * 512
            part = np.array(picture.crop((left, top, left + 512, top + 512)))
            empty = shop.background_mask(opaque(part), (255, 0, 255))
            bottom = np.nonzero((~empty).any(1))[0][-1] + 1
            cell = Image.new("RGB", (wide, high), (255, 0, 255))
            cell.paste(Image.fromarray(part), ((wide - 512) // 2, high - bottom))
            cells.append(np.array(cell))
        strip = np.hstack(cells)
        solid = ~shop.background_mask(opaque(strip), (255, 0, 255))
        sheet.paste(shop.snapped(strip, solid, CELL[0] * 6, CELL[1], 28), (0, row * CELL[1]))
    return sheet


def opaque(pixels):
    return np.dstack([pixels, np.full(pixels.shape[:2], 255, np.uint8)])


# --- Emblems and icons --------------------------------------------------------

def row_of(name, parts, cell, colours):
    """Figures of one generated picture, each in the middle of its square cell."""
    sheet = blank(cell * len(parts), cell)
    for i, (left, right, block) in enumerate(parts):
        pixels, solid = shop.cut_out(name, (left, 0, right, 724))
        height, width = solid.shape
        width, height = min(cell, round(width / block)), min(cell, round(height / block))
        thing = shop.snapped(pixels, solid, width, height, colours)
        sheet.alpha_composite(thing, (i * cell + (cell - width) // 2, (cell - height) // 2))
    return sheet


# Flop, punch, pick, shout, drill: where each stands in the picture, and its block size.
EMBLEMS = [(0, 445, 6.8), (445, 865, 6.2), (865, 1295, 6.4), (1295, 1735, 6.6), (1735, 2172, 6.6)]
SMALL = [(0, 378, 14.4), (378, 730, 14.4), (730, 1075, 14.4), (1075, 1470, 15.4), (1470, 1825, 14.4)]
TOOTH = [(1825, 2172, 13.4)]


# --- The miner using his skills -------------------------------------------------

COLOURS = miner.COLOURS | {
    "f": "f26a12", "F": "ffa51e", "Y": "ffe25a",  # fire, outside to inside
    "k": "1f2433", "K": "4a5168", "a": "c4820a", "A": "ffe88a",  # drill: grip and paint
}

# Lying in the air, head to the right. The second one kicks with the other leg.
FLYING = [
    [
        "..................#####....",
        "....##############rrrrq##..",
        ".###BBBBBBBBBBB#rrrrrrrrq#.",
        "#oo#bbbbbbbbbbbbbrrrrrrrq#.",
        "#oonbbbbbbbbbbbyybrrrrrq#..",
        "#oon#cccccccccbyybrrrqq#...",
        "#nn######cccccccccqqq##....",
        ".####oo##bbbbccc######.....",
        "...#oonbbbbcc###...........",
        "...#oonccc###..............",
        "...#nn####.................",
        "...####....................",
    ],
    [
        ".###.......................",
        "#oo##.............#####....",
        "#oonB#############rrrrq##..",
        "#oonbbBBBBBBBBB#rrrrrrrrq#.",
        "#nn#bbbbbbbbbbbbbrrrrrrrq#.",
        ".####ccbbbbbbbbyybrrrrrq#..",
        "...###cccccccccyybrrrqq#...",
        "..#oo###cccccccccccqq##....",
        "..#oonbbbbbbccc#######.....",
        "..#oonccccccc##............",
        "..#nn########..............",
        "..####.....................",
    ],
]


def head_with(rows, first):
    """His head with the face redrawn from row `first` on."""
    head = blank(20, 20)
    head.alpha_composite(miner.head().crop((0, 0, 20, first)))
    head.alpha_composite(ascii_art(rows, COLOURS), (0, first))
    return head


PUFFED = head_with([
    "##hothssssssssss##..",
    "..#nssssssssssSss#..",
    "...#ssssss##ssssS#..",
    "...#ttssssssssSSt#..",
    "....##ttttttttt##...",
    "......#########.....",
], 11)
SHOUTING = [
    head_with([
        "##hothhs#########...",
        "..#nsts#WWWWWWW##...",
        "...##ts#hhhhhhh#....",
        "....#ts#hhhhhhh#....",
        "....##s#hhqqqqh#....",
        ".....#t#hqrrrq#.....",
        ".....##t######......",
        ".......######.......",
    ], 11),
    head_with([
        "##hothh##########...",
        "..#nst#WWWWWWWWW#...",
        "...##t#hhhhhhhhh#...",
        "....#t#hhhhhhhhh#...",
        "....#t#hhhqqqqhh#...",
        "....##t#hqrrrrq#....",
        ".....##t#qrrrq#.....",
        "......#########.....",
    ], 11),
]


def fire(cell, x, y, size, seed, trail=0):
    """Hard-edged flames round a fist at x, y. With `trail` they stream away to the left."""
    random = np.random.default_rng(seed)
    turns = np.linspace(-np.pi, np.pi, 11)
    tongues = random.uniform(0.7, 1.25, 11)
    tongues[-1] = tongues[0]
    layers = (("#", 1.0, 1), ("q", 1.0, 0), ("f", 0.86, 0), ("F", 0.66, 0), ("Y", 0.48, 0))
    for letter, part, extra in layers:
        for py in range(64):
            for px in range(64):
                dx, dy = px - x + 0.5, py - y + 0.5
                if trail and dx < 0:  # stretched backwards, wavy and thinner towards the end
                    dy = dy * (1 - dx / trail * 0.55) + np.sin(dx * 0.75 + seed) * min(1.6, -dx * 0.12)
                    dx = dx * size / trail
                reach = size * part * np.interp(np.arctan2(dy, dx), turns, tongues if not trail else tongues * 0.12 + 0.88)
                if np.hypot(dx, dy) <= reach + extra:
                    dot(cell, px, py, COLOURS[letter])


def big_fist(cell, x, y):
    """Six by six: a fist that means it."""
    cell.alpha_composite(ascii_art([
        ".######.",
        "#ssssss#",
        "#sss####",
        "#ssssss#",
        "#tss####",
        "#ttssst#",
        "#tttttt#",
        ".######.",
    ], COLOURS), (x - 4, y - 4))


def standing(body, body_x, head, head_x, far, near, shoulder, far_gap=6, head_y=0):
    """Body, far arm, near arm and any head; soles on row 51. An arm is where its hand is, or None."""
    cell = blank(64, 64)
    rows = miner.BODIES[body]["rows"]
    top = 52 - len(rows)
    if far:
        miner.arm(cell, (shoulder[0] + far_gap, shoulder[1]), far, far=True)
    cell.alpha_composite(ascii_art(rows, COLOURS), (body_x, top))
    cell.alpha_composite(head, (head_x, top - 15 + head_y))
    if near:
        miner.arm(cell, shoulder, near)
    return cell


def punch():
    """Fist back, further back, then flying behind it."""
    head = miner.head()
    cells = []
    for body, body_x, head_x, shoulder, guard, fist, size in (
        ("stance", 24, 22, (29, 40), (43, 41), (18, 42), 7),
        ("crouch", 24, 23, (30, 44), (44, 43), (15, 44), 10),
    ):
        cell = blank(64, 64)
        fire(cell, *fist, size, seed=size)
        cell.alpha_composite(standing(body, body_x, head, head_x, guard, fist, shoulder))
        big_fist(cell, *fist)
        cells.append(cell)
    for i, rows in enumerate(FLYING):
        cell = blank(64, 64)
        fire(cell, 53, 37, 8, seed=3 + i * 2, trail=22)
        cell.alpha_composite(ascii_art(rows, COLOURS), (7, 34 - i))
        cell.alpha_composite(head, (25, 20))
        miner.arm(cell, (31, 39), (50, 37))
        big_fist(cell, 53, 37)
        cells.append(cell)
    return miner.sheet(cells, 4)


def flop():
    """Arms wide at the top of the hop, then down belly first, flapping."""
    top = standing("stance", 24, miner.head(), 22, (47, 31), (18, 31), (29, 40))
    cells = [top]
    for i, rows in enumerate(FLYING):
        cell = blank(64, 64)
        miner.arm(cell, (33, 40), (52, 32 + 5 * i), far=True)
        cell.alpha_composite(ascii_art(rows, COLOURS), (10, 40 - i))
        cell.alpha_composite(SHOUTING[0] if i else miner.head(), (29, 25))
        miner.arm(cell, (31, 45), (22, 33) if i else (17, 37))
        cells.append(cell)
    return miner.sheet(cells, 3)


def shout():
    """A deep breath, then the mouth takes over the face."""
    cells = [standing("stance", 24, PUFFED, 21, (42, 46), (24, 47), (29, 40), head_y=-1)]
    for i, head in enumerate(SHOUTING):
        cells.append(standing("stance", 24, head, 23 + i, (45, 45 - i), (21, 45 - i), (29, 41)))
    return miner.sheet(cells, 3)


DRILL = [
    "..#########.",
    ".#AAAAAAAA##",
    "#yyyyyyyyy#K",
    "#yyk#k#kyy#K",
    "#yyk#k#kyy#g",
    "#yyyyyyyyy#K",
    "#aaaaaaaaa#K",
    ".##########k",
    "..#KKk#..###",
    "..#KKk#.....",
    "..#KKk#.....",
    "..#####.....",
]


def drill(turn):
    """The hand drill pointing right; `turn` moves the spiral on. 27x12, the bit's middle on row 4."""
    image = blank(27, 12)
    long = 14
    half = [max(0, round(4.6 * (1 - i / long))) for i in range(long)]
    for i, h in enumerate(half):
        rect(image, 12 + i, 4 - min(4, h + 1), 1, min(4, h + 1) + h + 2, COLOURS["#"])
    dot(image, 26, 4, COLOURS["#"])
    for i, h in enumerate(half):
        for dy in range(-min(h, 3), h + 1):
            letter = "kWgG"[(i + (dy + 4) // 2 + turn * 2) % 4]  # slanted grooves, steel between them
            dot(image, 12 + i, 4 + dy, COLOURS[letter])
    image.alpha_composite(ascii_art(DRILL, COLOURS))
    return image


def drilling(direction):
    cells = []
    for turn in (0, 1):
        tool = drill(turn)
        if direction == "side":
            body = standing("stance", 22, miner.head(), 19 + turn, None, None, (28, 40))
            at = (36 + turn, 37)
            hands = (40 + turn, 47), (46 + turn, 37)
            shoulder = (28, 42)
        elif direction == "up":  # the grip points towards him
            tool = tool.transpose(Image.Transpose.ROTATE_90).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            body = standing("stance", 23, miner.head(), 19, None, None, (29, 40))
            at = (37, 11 - turn)
            hands = (39, 35 - turn), (46, 31 - turn)
            shoulder = (29, 40)
        else:
            tool = tool.transpose(Image.Transpose.ROTATE_270)
            body = standing("crouch", 20, miner.head(), 20, None, None, (29, 43), head_y=turn)
            at = (37, 36 + turn)
            hands = (39, 41 + turn), (47, 42 + turn)
            shoulder = (29, 43)
        far = blank(64, 64)  # the far arm goes behind the drill, in front of his body
        miner.arm(far, (shoulder[0] + 5, shoulder[1]), hands[1], far=True)
        body.alpha_composite(far)
        body.alpha_composite(tool, at)
        miner.arm(body, shoulder, hands[0])
        cells.append(body)
    return miner.sheet(cells, 2)


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["boss", "emblems", "miner"]
    if "boss" in wanted:
        save(bosses(), "sprites/creatures/boss.png")
    if "emblems" in wanted:
        save(row_of("icons-small", TOOTH, 24, 10), "sprites/things/tooth.png")
        save(row_of("skills", EMBLEMS, 64, 26), "sprites/shop/skills.png")
        save(row_of("icons-small", SMALL, 24, 16), "sprites/shop/skill-icons.png")
    if "miner" in wanted:
        save(punch(), "sprites/miner/punch.png")
        save(flop(), "sprites/miner/flop.png")
        save(shout(), "sprites/miner/shout.png")
        for direction in ("side", "up", "down"):
            save(drilling(direction), f"sprites/miner/drill-{direction}.png")
