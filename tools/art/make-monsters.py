"""What bites, steals, spits, haunts and trips below ground, the lost things worth picking up, the hearts, and the miner fainting.

Run: python tools/art/make-monsters.py [mimic] [thief] [flower] [slug] [ghost] [traps] [finds] [hearts] [faint] [seed] [shop]
(nothing named: all but `shop`)

Slug, rat, flower, ghost, finds, puffball, bear trap and the big heart come from generated
pictures in tools/art/source. The chest that is not a chest is put together from the real
one in make-shop.py, and the fainting miner from the head and arms in make-miner.py, so
that they always match. Boards, hearts and seed are written out here.

`shop` puts the extra heart into three sheets that other scripts drew. It only moves whole
cells and never draws over an old one, and it does nothing to a sheet that has the heart.
Running make-shop.py goods or make-props.py takes the heart out again: run `shop` afterwards.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import ASSETS, ascii_art, blank, dot, outline, rect, rgba, save

shop = import_module("make-shop")
people = import_module("make-people")
relics = import_module("make-relics")
miner = import_module("make-miner")


# --- The chest that is not a chest ----------------------------------------------

INK = shop.CHEST_WOOD[0]
MOUTH = {"#": INK, "k": "2c0812", "K": "5c1020", "W": "ffffff", "w": "e8d8b8", "T": "ff7c8c", "t": "e04860", "d": "a02440", "P": "0c0608"}
SEAM = 13  # the row of the chest where lid and box meet
AT = (4, 12)  # the 32x24 chest in its 40x36 cell


def chest_parts():
    """The closed chest of things/chest.png in two pieces: lid (10 rows, its lower edge closed) and box with lock."""
    whole = shop.chest(gold=False, opened=False)
    lid = whole.crop((0, 4, 32, SEAM + 1))
    for y in range(7, lid.height):  # the lock stays on the box, so the wood behind it is filled in
        rect(lid, 12, y, 8, 1, INK if y == 9 else shop.CHEST_WOOD[2 if y == 7 else 1])
    box = whole.crop((0, 11, 32, 24))
    rect(box, 0, 0, 12, 2, None)
    rect(box, 20, 0, 12, 2, None)
    return lid, box


def mimic(gap, tilt=0, lift=0, teeth=0, inside=(), over=()):
    """One cell. The lid is `gap` pixels up at the left and `tilt` more at the right, so he bites to the right.

    `lift`: how far he is off the ground. `teeth`: how long they are. `inside` are (rows, x, y)
    drawn in the mouth, `over` the same drawn last; places are in pixels of the closed chest.
    """
    lid, box = chest_parts()
    image, left, top = blank(40, 36), AT[0], AT[1] - lift
    first, last = shop.LEFT, shop.LEFT + shop.WIDE - 1
    rise = [gap + (x - first) * tilt // shop.WIDE for x in range(32)]
    for x in range(first, last + 1):  # the dark mouth, open to the right
        for y in range(SEAM - rise[x], SEAM + 1):
            dot(image, left + x, top + y, INK if x in (first, last) else MOUTH["K" if y > SEAM - gap // 3 else "k"])
    for rows, x, y in inside:
        image.alpha_composite(ascii_art(rows, MOUTH), (left + x, top + y))
    for x in range(first + 2, last - 3, 4):  # upper and lower teeth, half a tooth apart
        for row in range(teeth):
            narrow = row * 3 // (teeth * 2)
            for dx in range(narrow, 3 - narrow):
                colour = MOUTH["w" if dx == 2 - narrow and not narrow else "W"]
                dot(image, left + x + dx, top + SEAM - rise[x + 1] + row + 1, colour)
                dot(image, left + x + 2 + dx, top + SEAM - 1 - row, colour)
    for x in range(first, last + 1):
        image.alpha_composite(lid.crop((x, 0, x + 1, lid.height)), (left + x, top + 4 - rise[x]))
    image.alpha_composite(box, (left, top + 11))
    for rows, x, y in over:
        image.alpha_composite(ascii_art(rows, MOUTH | {k: v for k, v in miner.COLOURS.items() if k in "onsy"}), (left + x, top + y))
    return image


EYE = [".WWW.", "WWWWW", "WWWPP", "WWWPP", ".WWW."]
HAPPY = [".WWW.", "WW.WW", "W...W"]
TONGUE = [
    "..#####...",
    ".#TTTTT#..",
    "#TTTtTTT#.",
    "#TTTtTTTT#",
    ".####tTTT#",
    "....#tTTT#",
    "....#tTTT#",
    "....#ttTT#",
    ".....#ttd#",
    "......###.",
]
FLAPPING = [
    "..####..##.",
    ".#TTTT##TT#",
    "#TTttTTTTt#",
    "#ttt#TTtt#.",
    ".###.####..",
]
BOOT = [  # what is left of the last customer
    "######....",
    "ooooo#....",
    "nooo#.....",
    "#ooo#.....",
    "#oooo###..",
    "#ooooooo#.",
    "#nnnnnnno#",
    "##########",
]


def not_a_chest():
    """Pretending, peeking, wide open, hopping, snapped shut on a boot."""
    return relics.together([
        mimic(0, over=[(["TTT", "tTt", ".t."], 22, SEAM)]),
        mimic(7, inside=[(EYE, 7, SEAM - 6), (EYE, 21, SEAM - 6)]),
        mimic(10, 5, teeth=4, inside=[(EYE, 8, SEAM - 9), (EYE, 19, SEAM - 11)], over=[(TONGUE, 19, SEAM - 1)]),
        mimic(5, 5, lift=5, teeth=3, over=[(FLAPPING, 22, SEAM - 3)]),
        mimic(5, inside=[(HAPPY, 5, SEAM - 4), (HAPPY, 21, SEAM - 4)], over=[(BOOT, 26, SEAM - 4)]),
    ])


# --- Hearts and seed ------------------------------------------------------------

HEART = [
    "................",
    "..####....####..",
    ".#llrr#..#rrrr#.",
    "#lWWrrr##rrrrrq#",
    "#lWrrrrrrrrrrrq#",
    "#lrrrrrrrrrrrrq#",
    "#rrrrrrrrrrrrqq#",
    ".#rrrrrrrrrrrq#.",
    "..#rrrrrrrrrq#..",
    "...#rrrrrrqq#...",
    "....#rrrrqq#....",
    ".....#rrqq#.....",
    "......#qq#......",
    ".......##.......",
]
FULL = {"#": "1a0408", "l": "ff8078", "W": "fff0e8", "r": "ee2434", "q": "a80e24"}
EMPTY = {"#": "1a0408", "l": "241820", "W": "241820", "r": "38262e", "q": "4c343c"}  # a hollow: light on the lower edge
CRACK = {2: 7, 3: 7, 4: 8, 5: 9, 6: 8, 7: 7, 8: 6, 9: 7, 10: 8, 11: 8, 12: 7}  # row: first column of the right half


def broken(apart, drop):
    """The heart in two halves, each `apart` pixels from the crack, the right one `drop` lower."""
    whole = np.array(ascii_art(HEART, FULL))
    image = blank(16, 14)
    for side, (dx, dy) in enumerate(((-apart, 0), (apart, drop))):
        half = whole.copy()
        for y in range(14):
            cut = CRACK.get(y, 8)
            if side:
                half[y, :cut] = 0
            else:
                half[y, cut:] = 0
        moved = blank(16, 14)
        moved.paste(outline(Image.fromarray(half), FULL["#"]), (dx, dy))
        image.alpha_composite(moved)
    return image


def hearts():
    """Full, empty, cracking, in two."""
    return relics.together([ascii_art(HEART, FULL), ascii_art(HEART, EMPTY), broken(0, 0), broken(2, 1)])


SEED_INK = {"#": "140a08", "k": "4a3428", "c": "f4e0b4", "b": "a88458"}


def seed():
    """A striped seed flying to the right: lying, then turned by an eighth."""
    flat = ["..........", "..........", "..#####...", ".#cccc###.", "#kkkkkkkc#", "#bcccccc##", ".#kkkkk#..", "..#####...", "..........", ".........."]
    slanted = ["..........", ".....####.", "...##ckc#.", "..#ckkck#.", ".#ckkcck#.", ".#kkcck#..", ".#kbck#...", ".#bck#....", "..###.....", ".........."]
    return relics.together([ascii_art(rows, SEED_INK) for rows in (flat, slanted)])


# --- The miner faints -------------------------------------------------------------

C = miner.COLOURS | {"T": "ff7c8c", "u": "d23c54"}
SPIRAL = ["#####", "WWWW#", "###W#", "#WWW#", "#####"]  # the light part makes it readable on his skin
BARE_HEAD = [  # the head of the walk sheet without its helmet
    ".....########.......",
    "...##HHHHHHHH##.....",
    "..#HHHHHHHHHHHH#....",
    ".#HHHHHHHHHHHHHH#...",
    ".#HHHHHHHHsHHsHs#...",
    "#HHHHHHHssssssss#...",
    "#HHhhhtssssssssss#..",
    "#hhhhhtssssssssss#..",
    "#hh#hHsssssssssss#..",
    "##hothssssssssssS#..",
    "..#nstsssssssssss#..",
    "..#nstss######sS#...",
    "...##ttssQqqq#S#....",
    "....###tsssssS#.....",
    ".......#######......",
]
LYING = [  # chest and toes up; the head goes to the left end
    "................###.",
    "................#oo#",
    "..#####.........#oo#",
    ".#rrrrr########.#oo#",
    "#rrrrrbBBBBBBBB##oo#",
    "#rrrrbyBbbbbbbbb#oo#",
    "#rrrrbyybbbbbbbb#on#",
    "#qrrrrbbbbbbbbbb#on#",
    "#qqrrrrcccccccccnnn#",
    "####################",
]


def spirals(head, x, y):
    """Two spinning eyes on a head."""
    for i in range(2):
        head.alpha_composite(ascii_art(SPIRAL, C), (x + i * 6, y))
    return head


def helmet():
    """Only the helmet of the walk sheet, closed below."""
    image = blank(20, 9)
    image.paste(miner.head().crop((0, 0, 20, 8)), (0, 0))
    image.alpha_composite(ascii_art(["..#####..........#.."], C), (0, 8))
    return image


def star(image, x, y):
    image.alpha_composite(ascii_art([".y.", "yWy", ".y."], C), (x - 1, y - 1))


def lying(tongue, stars):
    """Flat on his back, helmet beside him."""
    image = blank(48, 40)
    image.alpha_composite(helmet(), (0, 31))
    image.alpha_composite(ascii_art(LYING, C), (28, 30))
    head = spirals(ascii_art(BARE_HEAD, C), 7, 5).transpose(Image.Transpose.ROTATE_90)
    image.alpha_composite(head, (15, 20))
    if tongue:
        image.alpha_composite(ascii_art([".###..", "#TTT#.", "#TuTT#", "#Tu#T#", "#Tu##.", ".#u#..", "..#..."], C), (25, 19))
    miner.arm(image, (33, 34), (39, 37))
    for x, y in stars:
        star(image, x, y)
    return image


def faint():
    """Staggering, toppling over backwards, flat on his back, the same with his tongue out."""
    dizzy = blank(48, 40)
    miner.arm(dizzy, (27, 28), (39, 22), far=True)
    dizzy.alpha_composite(ascii_art(miner.BODIES["stance"]["rows"], C), (15, 25))
    dizzy.alpha_composite(spirals(miner.head(), 7, 7), (11, 10))
    miner.arm(dizzy, (20, 29), (9, 33))
    for x, y in ((8, 11), (19, 6), (34, 9)):
        star(dizzy, x, y)

    falling = blank(48, 40)
    body = ascii_art(miner.BODIES["stretch"]["rows"], C)
    lean = lambda y: 25 - max(0, round((13 - y) * 0.8))  # the boots stay, everything above leans back
    miner.arm(falling, (lean(1) + 9, 25), (34, 17), far=True)
    for y in range(body.height):
        falling.alpha_composite(body.crop((0, y, body.width, y + 1)), (lean(y), 23 + y))
    falling.alpha_composite(spirals(ascii_art(BARE_HEAD, C), 7, 5), (7, 11))
    miner.arm(falling, (lean(2) + 4, 27), (6, 32))
    falling.alpha_composite(helmet(), (1, 0))
    return relics.together([dizzy, falling, lying(False, ((8, 24), (20, 14), (35, 21))), lying(True, ((11, 20), (22, 11), (38, 24)))])


DRAW = {
    "mimic": (not_a_chest, "sprites/creatures/not-a-chest.png"),
    "hearts": (hearts, "sprites/things/hearts.png"),
    "faint": (faint, "sprites/miner/faint.png"),
    "seed": (seed, "sprites/things/seed.png"),
}

if __name__ == "__main__":
    for name in sys.argv[1:] or DRAW:
        draw, path = DRAW[name]
        save(draw(), path)
