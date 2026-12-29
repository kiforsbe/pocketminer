"""What bites, steals, spits, haunts and trips below ground, the lost things worth picking up, the hearts, and the miner fainting.

Run: python tools/art/make-monsters.py [mimic] [thief] [flower] [slug] [ghost] [traps] [finds] [hearts] [faint] [seed] [shop]
(nothing named: all but `shop`)

Rat, flower, ghost, finds, puffball, bear trap and the big heart come from generated
pictures in tools/art/source. The chest that is not a chest is put together from the real
one in make-shop.py, and the fainting miner from the head and arms in make-miner.py, so
that they always match. Boards, stone plate, slug, hearts and seed are drawn here.

The tone is that of the older creatures (grub, bat, critters): natural and a little eerie,
no grins, no big cartoon eyes, no clothes on animals.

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
MOUTH = {"#": INK, "k": "1c060a", "K": "3a0c14", "r": "5c141c", "W": "f4e8c8", "w": "b89c74", "e": "ffc838", "E": "a85a10",
         "b": "e8dcc0", "B": "a8947c"}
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


def fang(image, x, y, length, down):
    """A tooth four wide at its root on row y; it points down or up and has a dark right side."""
    for i in range(length):
        across = (0, 1, 2, 3) if i < length * 0.4 else (1, 2) if i < length - 1 else (1,)
        for dx in across:
            dot(image, x + dx, y + (i if down else -i), MOUTH["w" if dx == across[-1] and i < length - 1 else "W"])


def mimic(gap, tilt=0, lift=0, teeth=0, eyes=(), lost=()):
    """One cell. The lid is `gap` pixels up at the left and `tilt` more at the right, so he bites to the right.

    `lift`: how far he is off the ground. `teeth`: how long the upper ones are. `eyes` are the
    left ends of two glints, `lost` is (rows, x, y) hanging out of the mouth; all in pixels of the closed chest.
    """
    lid, box = chest_parts()
    image, left, top = blank(40, 36), AT[0], AT[1] - lift
    first, last = shop.LEFT, shop.LEFT + shop.WIDE - 1
    rise = [gap + (x - first) * tilt // shop.WIDE for x in range(32)]
    for x in range(first, last + 1):  # the dark throat, open to the right
        for y in range(SEAM - rise[x], SEAM + 1):
            depth = SEAM - y
            dot(image, left + x, top + y, INK if x in (first, last) else MOUTH["r" if depth < rise[x] // 5 else "K" if depth < rise[x] // 2 else "k"])
    if teeth:
        for x in range(first + 2, last - 2, 5):
            fang(image, left + x, top + SEAM + 1 - rise[x + 1], teeth, down=True)
        for x in range(first + 5, last - 3, 5):
            fang(image, left + x - 1, top + SEAM - 1, teeth - 1, down=False)
    for x, y in eyes:
        image.alpha_composite(ascii_art(["eE"], MOUTH), (left + x, top + y))
    for x in range(first, last + 1):
        image.alpha_composite(lid.crop((x, 0, x + 1, lid.height)), (left + x, top + 4 - rise[x]))
    image.alpha_composite(box, (left, top + 11))
    if lost:
        rows, x, y = lost
        image.alpha_composite(ascii_art(rows, MOUTH), (left + x, top + y))
    return image


BONE = [  # what is left of the last customer
    ".......##.",
    "######bbb#",
    "bbbbbbbbb#",
    "BBBBBBBb#.",
    "######bbb#",
    ".....#BBB#",
    "......###.",
]


def not_a_chest():
    """Pretending (one glint in the keyhole), peeking, wide open, hopping, snapped shut on a bone."""
    pretending = mimic(0)
    dot(pretending, AT[0] + 15, AT[1] + 14, MOUTH["e"])
    dot(pretending, AT[0] + 16, AT[1] + 14, MOUTH["E"])
    return relics.together([
        pretending,
        mimic(5, eyes=((9, SEAM - 3), (21, SEAM - 3))),
        mimic(11, 4, teeth=5, eyes=((12, SEAM - 6), (18, SEAM - 7))),
        mimic(6, 5, lift=5, teeth=4, eyes=((12, SEAM - 4), (18, SEAM - 5))),
        mimic(3, eyes=((9, SEAM - 1), (20, SEAM - 1)), lost=(BONE, 26, SEAM - 4)),
    ])


# --- From generated pictures ------------------------------------------------------

def figure(name, box, block, colours):
    """One figure of a generated picture where `block` of its pixels are one of ours."""
    pixels, solid = shop.cut_out(name, box)
    size = round(solid.shape[1] / block), round(solid.shape[0] / block)
    return people.no_specks(shop.snapped(pixels, solid, *size, colours))


def placed(thing, width, height, x, bottom):
    """The thing in its own cell, its left edge at x, its lowest row on `bottom`."""
    cell = blank(width, height)
    cell.alpha_composite(thing, (x, bottom + 1 - thing.height))
    return cell


def without_columns(image, columns):
    return Image.fromarray(np.delete(np.array(image), columns, 1))


# In the picture: left edge, right edge of each running pose; columns of the tail that are left out.
RAT = [(0, 500, (3, 4, 5, 6)), (500, 1030, (3, 4)), (1030, 1510, ()), (1510, 2087, (3, 4))]


def pickpocket():
    """A cave rat running in four steps, then the same four with a pouch in its mouth."""
    cells = []
    for top, nose in ((0, 30), (400, 31)):
        for left, right, tail in RAT:
            rat = without_columns(figure("pickpocket", (left, top, right, top + 354), 11.6, 14), tail)
            cells.append(placed(rat, 32, 24, max(0, nose + 1 - rat.width), 23))
    return relics.together(cells)


STEM = 5  # rows added to the stem, so that the mouth is about 24 pixels above the ground


def rude_flower():
    """A pitcher plant: hanging left, hanging right, throat full, spitting."""
    cells = []
    for left, right in ((0, 560), (560, 1100), (1100, 1640), (1640, 2172)):
        plant = figure("rude-flower", (left, 0, right, 724), 15.1, 20)
        for x in range(plant.width):  # thorns that took on some of the magenta behind them
            for y in range(plant.height):
                red, green, blue, solid = plant.getpixel((x, y))
                if solid and red > 150 and blue > 110:
                    dot(plant, x, y, "e0d4a8" if red > 215 else "a89468")
        leaves = plant.height - 11
        taller = blank(plant.width, plant.height + STEM)
        taller.paste(plant.crop((0, 0, plant.width, leaves)), (0, 0))
        stem = plant.crop((0, leaves - 1, 9, leaves))
        for y in range(STEM):
            taller.paste(stem, (0, leaves + y))
        for x in range(9, plant.width):  # the full throat hangs down to here and is closed below
            if plant.getpixel((x, leaves - 1))[3]:
                dot(taller, x, leaves, "0c0a08")
                dot(taller, x, leaves + STEM, None)
        taller.paste(plant.crop((0, leaves, plant.width, plant.height)), (0, leaves + STEM))
        cells.append(placed(taller, 32, 40, 2, 39))
    return relics.together(cells)


def previous_owner():
    """A dead miner: face in his hands (two frames), reaching out (two frames)."""
    cells = []
    for i, (left, right) in enumerate(((0, 540), (540, 1070), (1070, 1610), (1610, 2171))):
        ghost = figure("previous-owner", (left, 0, right, 724), 14.05, 16)
        cells.append(placed(ghost, 40, 48, 3, 43 + i % 2))
    return relics.together(cells)


def finds():
    """Coins, wallet, watch, spoon, the Bailiff's portrait, false teeth, toy duck, sandwich."""
    cells = []
    for i in range(8):
        left, top = i % 4 * 443, i // 4 * 443
        thing = figure("finds", (left, top, left + 443, top + 443), 17.15, 12)
        cells.append(placed(thing, 24, 24, (24 - thing.width) // 2, 23))
    return relics.together(cells)


# --- The cave slug ------------------------------------------------------------------

SLUG = {"#": "140c0c", "d": "3c2a20", "m": "5e4630", "l": "846640", "h": "e8dcb4", "f": "c89454", "F": "8c5c34", "x": "443020"}


def slug_body(spine, spots=(), shine=(), feelers=()):
    """A soft body along `spine`: points (x, y, radius, direction of the foot in degrees, 90 is down).

    Lit from the top left, with the pale foot on one side, an outline and two feelers.
    """
    image, smooth = blank(24, 24), []
    for one, two in zip(spine, spine[1:]):
        smooth += [[a + (b - a) * i / 8 for a, b in zip(one, two)] for i in range(8)]
    smooth.append(spine[-1])
    for y in range(24):
        for x in range(24):
            away, (px, py, radius, foot) = min(((np.hypot(x - p[0], y - p[1]) / p[2], p) for p in smooth), key=lambda pair: pair[0])
            if away > 1:
                continue
            dx, dy = (x - px) / radius, (y - py) / radius
            under = dx * np.cos(np.radians(foot)) + dy * np.sin(np.radians(foot))
            light = -0.55 * dx - 0.8 * dy
            colour = ("f" if light > -0.75 else "F") if under > 0.6 else "l" if light > 0.4 else "m" if light > -0.35 else "d"
            dot(image, x, y, SLUG[colour])
    for places, letter in ((spots, "x"), (shine, "h")):
        for x, y in places:
            dot(image, x, y, SLUG[letter])
    for points in feelers:
        for x, y in points:
            dot(image, x, y, SLUG["l"])
    image = outline(image, SLUG["#"])
    for points in feelers:
        dot(image, *points[-1], SLUG["#"])
    return image


def clinging(up):
    """The slug on a head; its hollow underside hugs a round helmet. `up` is 1 when it breathes in."""
    return slug_body([(3.5 + up, 21.5, 1.4, 90), (7, 18.5 - up, 2.8, 90), (11.5, 17.2 - up, 3.6, 90), (16, 18 - up, 3.2, 90), (19.5 - up, 20.2, 2.2, 90)],
                     ((8, 19 - up), (12, 18 - up), (13, 18 - up), (16, 19 - up), (10, 16 - up)), ((9, 15 - up), (10, 15 - up), (8, 16 - up)),
                     (((20 - up, 18), (21 - up, 17), (21 - up, 16)), ((18 - up, 17), (18 - up, 16), (19 - up, 15))))


def hat_slug():
    """Hanging by its tail, falling, clinging to a head, the same breathing in."""
    return relics.together([
        slug_body([(9.5, -1, 4.2, 180), (9.5, 2.5, 1.9, 180), (9.5, 7, 2.6, 180), (9.5, 12, 3.8, 170), (10.5, 16.5, 4.4, 130), (14, 18.8, 3.2, 90), (16.8, 18.2, 2.2, 70)],
                  ((10, 8), (11, 11), (12, 12), (10, 14), (13, 16), (11, 17)), ((8, 10), (8, 11), (8, 13)),
                  (((18, 16), (19, 15), (19, 14)), ((16, 15), (16, 14), (17, 13)))),
        slug_body([(3.5, 5.5, 1.3, 200), (4.5, 9.5, 2.2, 170), (7.5, 14, 3.2, 130), (12, 15.8, 3.6, 95), (16.5, 14, 3, 60), (19, 11, 2.1, 40)],
                  ((6, 12), (9, 14), (12, 15), (13, 15), (16, 13)), ((8, 12), (9, 12), (4, 9)),
                  (((19, 8), (20, 7), (20, 6)), ((17, 9), (16, 8), (16, 7)))),
        clinging(0), clinging(1),
    ])


# --- Traps ----------------------------------------------------------------------------

OLD_WOOD = ["17100e", "42342c", "65544a", "857262", "a8947e"]
STONE = ["14121c", "34323e", "54525e", "74727c", "98969c"]


def boards(state):
    """A rotten cover over a hole, in the top rows: 0 whole, 1 cracked and sagging, 2 only stubs."""
    edge, dark, middle, light, shine = OLD_WOOD
    flat = blank(32, 14)
    rect(flat, 0, 6, 32, 3, edge)  # a crossbar behind, seen below the boards
    rect(flat, 0, 6, 32, 2, dark)
    for x, width, seed in ((0, 11, 3), (11, 9, 8), (21, 11, 5)):  # a gap is left at 20
        random = np.random.default_rng(seed)
        rect(flat, x, 1, width, 6, edge)
        rect(flat, x, 2, width - 1, 4, middle)
        rect(flat, x, 2, width - 1, 1, shine)
        rect(flat, x, 3, width - 1, 1, light)
        for _ in range(3):
            gx, gy = x + int(random.integers(0, width - 4)), int(random.integers(3, 6))
            rect(flat, gx, gy, int(random.integers(2, 5)), 1, dark)
    rect(flat, 20, 1, 1, 6, None)
    for x, y in ((7, 1), (8, 1), (27, 1), (28, 1)):  # chewed by the damp
        dot(flat, x, y, None)
        dot(flat, x, y + 1, edge)
    for x, y in ((3, 4), (24, 4)):
        dot(flat, x, y, edge)
        dot(flat, x, y - 1, "9c5a34")
    for x, y in ((16, 2), (16, 1), (16, 0), (17, 0)):  # the bent nail
        dot(flat, x, y, "a87850" if y else "c8a07c")
    image = blank(32, 32)
    if state == 0:
        image.paste(flat, (0, 0))
        return image
    if state == 1:
        for x in range(32):
            image.alpha_composite(flat.crop((x, 0, x + 1, 14)), (x, round(3.4 * (1 - abs(x - 14.5) / 17))))
        for y, x in enumerate((15, 14, 14, 15, 13, 14), 4):  # the crack
            dot(image, x, y, edge)
            dot(image, x + 1, y, None if y in (4, 5, 8, 9) else edge)
        return image
    left, right = (7, 9, 6, 8, 5, 7, 4, 5, 3), (27, 25, 28, 26, 27, 24, 27, 28, 29)
    for y in range(9):
        for x in range(32):
            if x < left[y] or x > right[y]:
                image.putpixel((x, y), flat.getpixel((x, y)))
        for x in (left[y] - 1, right[y] + 1):  # splintered ends keep a dark edge
            if image.getpixel((x, y))[3]:
                dot(image, x, y, edge)
    return image


def plate(height):
    """A flat stone, a little too neat, with one crack; `height` rows of it show above the ground."""
    edge, dark, middle, light, shine = STONE
    image, top = blank(32, 32), 32 - height
    rect(image, 4, top, 24, 1, edge)
    rect(image, 3, top + 1, 26, height - 1, edge)
    rect(image, 4, top + 1, 24, 1, shine if height > 3 else light)
    if height > 3:
        rect(image, 4, top + 2, 24, height - 3, middle)
        rect(image, 4, top + 2, 23, 1, light)
        rect(image, 5, 30, 23, 1, dark)
        rect(image, 27, top + 2, 1, height - 3, dark)
    for i, x in enumerate((18, 17, 18, 17)[:height - 2]):
        dot(image, x, top + 1 + i, edge)
    return image


def traps():
    """Boards whole, sagging, gone; plate raised, pressed; puffball ripe, burst; bear trap open, shut."""
    cells = [boards(0), boards(1), boards(2), plate(6), plate(3)]
    for left, right in ((0, 500), (500, 1050), (1050, 1610), (1610, 2172)):
        thing = figure("traps", (left, 0, right, 724), 17.2, 14)
        cells.append(placed(thing, 32, 32, (32 - thing.width) // 2, 31))
    return relics.together(cells)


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


def broken(apart, drop, chips=0):
    """The heart in two halves, each `apart` pixels from the crack, the right one `drop` lower.
    `chips`: so many pixels are missing along the crack of each half."""
    whole = np.array(ascii_art(HEART, FULL))
    image = blank(16, 14)
    for side, (dx, dy) in enumerate(((-apart, 0), (apart, drop))):
        half = whole.copy()
        for y in range(14):
            cut = CRACK.get(y, 8)
            if side:
                half[y, :cut + chips] = 0
            else:
                half[y, cut - chips:] = 0
        moved = blank(16, 14)
        moved.paste(outline(Image.fromarray(half), FULL["#"]), (dx, dy))
        image.alpha_composite(moved)
    return image


def hearts():
    """Full, empty, cracking, in two."""
    return relics.together([ascii_art(HEART, FULL), ascii_art(HEART, EMPTY), broken(0, 0), broken(1, 2, chips=1)])


SEED_INK = {"#": "140a08", "k": "4a3428", "c": "f4e0b4", "b": "a88458"}


def seed():
    """A striped seed flying to the right: lying, then turned by an eighth."""
    flat = ["..........", "..........", "..#####...", ".#cccc###.", "#kkkkkkkc#", "#bcccccc##", ".#kkkkk#..", "..#####...", "..........", ".........."]
    slanted = ["..........", ".....####.", "...##ckc#.", "..#ckkck#.", ".#ckkcck#.", ".#kkcck#..", ".#kbck#...", ".#bck#....", "..###.....", ".........."]
    return relics.together([ascii_art(rows, SEED_INK) for rows in (flat, slanted)])


# --- The miner faints -------------------------------------------------------------

C = miner.COLOURS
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
    "..#nstsss####ssS#...",
    "...##ttsssssssS#....",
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


def knocked_out(head, x, y):
    """Closed eyes: two short lines on a head whose eyes are gone."""
    for left in (x, x + 5):
        rect(head, left, y, 3, 1, C["#"])
    return head


def dazed():
    """The head of the walk sheet, helmet on, eyes closed, the smile gone."""
    head = miner.head()
    for x, y, width, height in ((8, 9, 7, 2), (9, 12, 6, 1), (9, 13, 5, 1)):
        rect(head, x, y, width, height, C["s"])
    rect(head, 10, 12, 4, 1, C["#"])
    return knocked_out(head, 8, 10)


def helmet(lit=True):
    """Only the helmet of the walk sheet, closed below."""
    image = blank(20, 9)
    image.paste(miner.head().crop((0, 0, 20, 8)), (0, 0))
    image.alpha_composite(ascii_art(["..#####..........#.."], C), (0, 8))
    if not lit:
        off = {rgba(C[on]): rgba(C[dark]) for on, dark in (("y", "G"), ("W", "g"))}
        for x in range(20):
            for y in range(9):
                pixel = image.getpixel((x, y))
                image.putpixel((x, y), off.get(pixel, pixel))
    return image


def lying(lit):
    """Flat on his back, helmet beside him."""
    image = blank(48, 40)
    image.alpha_composite(helmet(lit), (0, 31))
    image.alpha_composite(ascii_art(LYING, C), (28, 30))
    head = knocked_out(ascii_art(BARE_HEAD, C), 8, 8).transpose(Image.Transpose.ROTATE_90)
    image.alpha_composite(head, (15, 20))
    miner.arm(image, (33, 34), (39, 37))
    return image


def faint():
    """Staggering, falling over backwards, lying still, the same with the lamp gone out."""
    dizzy = blank(48, 40)
    miner.arm(dizzy, (27, 28), (36, 32), far=True)
    dizzy.alpha_composite(ascii_art(miner.BODIES["stance"]["rows"], C), (15, 25))
    dizzy.alpha_composite(dazed(), (11, 11))
    miner.arm(dizzy, (20, 29), (12, 35))

    falling = blank(48, 40)
    body = ascii_art(miner.BODIES["stretch"]["rows"], C)
    lean = lambda y: 25 - max(0, round((13 - y) * 0.8))  # the boots stay, everything above leans back
    miner.arm(falling, (lean(1) + 9, 25), (34, 19), far=True)
    for y in range(body.height):
        falling.alpha_composite(body.crop((0, y, body.width, y + 1)), (lean(y), 23 + y))
    falling.alpha_composite(knocked_out(ascii_art(BARE_HEAD, C), 8, 8), (7, 11))
    miner.arm(falling, (lean(2) + 4, 27), (6, 32))
    falling.alpha_composite(helmet(), (1, 1))
    return relics.together([dizzy, falling, lying(True), lying(False)])


# --- The extra heart in the shop ----------------------------------------------------------

HEART_ICON = [
    "...#####....#####...",
    "..#lllrr#..#rrrrr#..",
    ".#lWWlrrr##rrrrrrr#.",
    "#lWWlrrrrrrrrrrbbrr#",
    "#lWlrrrrrrrrrbbBbrq#",
    "#llrrrrrrrrbbBcbrrq#",
    "#lrrrrrrrrrbBcbrrrq#",
    "#rrrrrrrrrrrbbrrrqq#",
    "#rrrrrrrrrrrrrrrrqq#",
    ".#rrrrrrrrrrrrrrqq#.",
    ".#rrrrrrrrrrrrrrqq#.",
    "..#rrrrrrrrrrrrqq#..",
    "...#rrrrrrrrrrqq#...",
    "....#rrrrrrrrqq#....",
    ".....#rrrrrrqq#.....",
    "......#rrrrqq#......",
    ".......#rrqq#.......",
    "........#qq#........",
    ".........##.........",
]


def shop_heart(size, colours):
    """The heart with a small plaster, `size` pixels wide, from the generated picture."""
    pixels, solid = relics.on_green("heart-big", 0, 1254)
    return people.no_specks(shop.snapped(pixels, solid, size, round(size * solid.shape[0] / solid.shape[1]), colours))


def add_to_shop():
    """Puts the heart into goods-big and goods (right end) and icons (before the coin)."""
    icon = blank(24, 24)
    icon.alpha_composite(ascii_art(HEART_ICON, FULL | {"b": "e8b87c", "B": "f8dcb0", "c": "c08850"}), (2, 3))
    for name, cell, old_cells, heart in (("goods-big", 96, 10, placed(shop_heart(82, 28), 96, 96, 7, 95)),
                                         ("goods", 48, 10, placed(shop_heart(44, 20), 48, 48, 2, 47)), ("icons", 24, 11, icon)):
        old = Image.open(ASSETS / f"sprites/shop/{name}.png").convert("RGBA")
        if old.width != old_cells * cell:
            print(f"{name}: has the heart already, nothing done")
            continue
        new = blank(old.width + cell, cell)
        before = old.width - (cell if name == "icons" else 0)  # the coin stays last
        new.paste(old.crop((0, 0, before, cell)), (0, 0))
        new.paste(heart, (before, 0))
        new.paste(old.crop((before, 0, old.width, cell)), (before + cell, 0))
        save(new, f"sprites/shop/{name}.png")


DRAW = {
    "thief": (pickpocket, "sprites/creatures/pickpocket.png"),
    "flower": (rude_flower, "sprites/creatures/rude-flower.png"),
    "slug": (hat_slug, "sprites/creatures/hat-slug.png"),
    "ghost": (previous_owner, "sprites/creatures/previous-owner.png"),
    "traps": (traps, "tiles/traps.png"),
    "finds": (finds, "sprites/things/finds.png"),
    "mimic": (not_a_chest, "sprites/creatures/not-a-chest.png"),
    "hearts": (hearts, "sprites/things/hearts.png"),
    "faint": (faint, "sprites/miner/faint.png"),
    "seed": (seed, "sprites/things/seed.png"),
}

if __name__ == "__main__":
    for name in sys.argv[1:] or DRAW:
        if name == "shop":
            add_to_shop()
        else:
            draw, path = DRAW[name]
            save(draw(), path)
