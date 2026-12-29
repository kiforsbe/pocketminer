"""The strange relics from golden chests, what they fuse into, the big chest that opens, and Kevin the flying grub.

Run: python tools/art/make-relics.py [relics] [icons] [fusions] [chest] [kevin]     (nothing named: all)

Nearly everything comes from generated pictures on flat magenta in tools/art/source; the
later ones, with violet magic in them, stand on flat green. Two icons are written out here.
New relics and fusions go to the right end of their sheet, so that the old cells never move.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import ascii_art, blank, dot, outline, rect, save

shop = import_module("make-shop")
people = import_module("make-people")
SOURCE = Path(__file__).resolve().parent / "source"
EYES, EYE_ROW = (21, 34), 19  # where the doorknob's eyes are in its cell
MAGENTA = (255, 0, 255)


def row(name, parts, cell, colours, size, block=0, change=None):
    """Figures of one picture, each in the middle of its cell. `parts` are the columns where
    a figure begins and ends. It gets `size` pixels large, or smaller when one block of the
    picture (`block`) is one of our pixels."""
    sheet = blank(cell * len(parts), cell)
    for i, (left, right) in enumerate(parts):
        pixels, solid = shop.cut_out(name, (left, 0, right, Image.open(SOURCE / f"{name}.png").height))
        if change:
            change(i, pixels, solid)
        scale = max(block, max(solid.shape) / size)
        width, height = round(solid.shape[1] / scale), round(solid.shape[0] / scale)
        thing = people.no_specks(shop.snapped(pixels, solid, width, height, colours))
        sheet.alpha_composite(thing, (i * cell + (cell - width) // 2, (cell - height) // 2))
    return sheet


def together(sheets):
    """Several rows of cells one after the other in one long row."""
    result = blank(sum(s.width for s in sheets), sheets[0].height)
    at = 0
    for sheet in sheets:
        result.paste(sheet, (at, 0))
        at += sheet.width
    return result


def on_green(name, left, right):
    """One figure from a picture with a green background: (pixels, solid) without its margin.

    Violet cannot be told from magenta, so pictures with violet in them stand on green. Only
    the seam next to the background loses its green tint; salad further in stays green.
    """
    pixels = np.array(Image.open(SOURCE / f"{name}.png").convert("RGB"))[:, left:right].astype(int)
    red, green, blue = (pixels[..., i] for i in range(3))
    solid = ~((green - np.maximum(red, blue) > 90) & (green > 150))
    seam = np.pad(~solid, 4, mode="edge")
    for _ in range(4):
        seam = seam | np.roll(seam, 1, 0) | np.roll(seam, -1, 0) | np.roll(seam, 1, 1) | np.roll(seam, -1, 1)
    seam = seam[4:-4, 4:-4]
    pixels[..., 1] = np.where(seam, np.minimum(green, np.maximum(red, blue)), green)
    # A little less red, or snapped() would take light violet for a magenta edge and bleach it.
    violet = (blue >= red) & (red - pixels[..., 1] > 20)
    pixels[..., 0] = np.where(violet, np.minimum(red, blue * 0.76), red)
    rows, columns = np.nonzero(solid.any(1))[0], np.nonzero(solid.any(0))[0]
    area = np.s_[rows[0]:rows[-1] + 1, columns[0]:columns[-1] + 1]
    return pixels[area].astype(np.uint8), solid[area]


def green_cell(name, left, right, cell, colours, size):
    """One figure from a green picture in the middle of its own cell, `size` pixels large."""
    pixels, solid = on_green(name, left, right)
    scale = max(solid.shape) / size
    width, height = round(solid.shape[1] / scale), round(solid.shape[0] / scale)
    thing = people.no_specks(shop.snapped(pixels, solid, width, height, colours, purple=True))
    sheet = blank(cell, cell)
    sheet.alpha_composite(thing, ((cell - width) // 2, (cell - height) // 2))
    return sheet


# --- Relics -------------------------------------------------------------------

def clear_glass(pixels, solid):
    """The generator let the magenta shine through the bottle. Now it is pale blue glass."""
    outside = np.pad(~solid, 1, constant_values=True)
    reached = np.zeros_like(outside)
    reached[0] = reached[-1] = reached[:, 0] = reached[:, -1] = True
    while True:  # flood in from the margin; what stays dry is inside the bottle
        grown = reached.copy()
        for axis in (0, 1):
            for step in (-1, 1):
                grown |= np.roll(reached, step, axis)
        grown &= outside | reached
        if (grown == reached).all():
            break
        reached = grown
    red, green, blue = (pixels[..., i].astype(int) for i in range(3))
    tinted = (np.minimum(red, blue) - green > 14) & (red + green + blue > 170) & ~reached[1:-1, 1:-1]
    light = np.clip((red + green + blue)[tinted] / 3 / 160, 0.6, 1.25)[:, None]
    pixels[tinted] = np.clip(np.array([132, 186, 206]) * light, 0, 255)
    solid[tinted] = True


def no_violet(pixels):
    """Pale blue drops and rings mixed with the magenta behind them: bright ones become pale
    blue again, dark ones outline. For pictures without any real violet."""
    red, green, blue = (pixels[..., i].astype(int) for i in range(3))
    violet = (blue - green > 30) & (red - green > -30) & (blue > red * 0.9)
    bright = red + green + blue > 420
    pixels[violet & bright] = (142, 214, 250)
    pixels[violet & ~bright] = (32, 14, 20)


def shifty(knob):
    """The pupils of the doorknob got lost when the picture became small. Without them he looks asleep."""
    for x in EYES:
        rect(knob, x, EYE_ROW, 6, 3, "fff4dc")
        rect(knob, x, EYE_ROW - 1, 7, 1, "2a0c08")  # the heavy lid
        rect(knob, x + 4, EYE_ROW, 2, 3, "140810")
        dot(knob, x + 4, EYE_ROW, "ffffff")
        rect(knob, x + 1, EYE_ROW + 3, 5, 1, "7a3a08")
        dot(knob, x, EYE_ROW + 2, "7a3a08")
    return knob


def relics():
    """Canary, matches, magnet, echo, springs, cat, moustache, slippers, sneeze, espresso, Kevin, clock, doorknob, lunchbox."""
    glass = lambda i, pixels, solid: clear_glass(pixels, solid) if i == 0 else None
    return together([
        row("relics-1", [(0, 520), (520, 1062), (1062, 1645), (1645, 2172)], 64, 30, 62, change=lambda i, pixels, solid: no_violet(pixels)),
        row("relics-2", [(0, 545), (545, 1075), (1075, 1615), (1615, 2172)], 64, 30, 62),
        row("relics-3", [(0, 518), (518, 1100), (1100, 1605), (1605, 2172)], 64, 30, 62, change=glass),
        shifty(green_cell("relics-4", 0, 860, 64, 30, 62)),
        green_cell("relics-4", 860, 1774, 64, 30, 62),
    ])


BRASS_INK = {"#": "1c0c06", "d": "a8640a", "m": "e09a18", "l": "ffd040", "s": "fff6bc"}
KNOB_PLATE = [
    "......llll......",
    ".....lsllmd.....",
    ".llllllmmmmmmmm.",
    "lsllmmmmmmmmmmmd",
    "lldddddmmdddddmd",
    ".l######m######.",
    ".lWWW##mmWWW##d.",
    ".lWWW##mmWWW##d.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmmmmmmmmmd.",
    ".lmmmmm##mmmmmd.",
    "llmmmm####mmmmmd",
    "lsmmmmm##mmmmmmd",
    "lmmmmm####mmmmdd",
    ".mmmdddddddddd..",
]
KNOB = [
    "...####...",
    "..#llll#..",
    ".#lsslmm#.",
    "#lsslmmmd#",
    "#lslmmmmd#",
    "#llmmmmdd#",
    ".#mmmmdd#.",
    "..#dddd#..",
    "...####...",
]
CURL = [
    "..VVV.",
    ".Vv.vv",
    ".v..vv",
    "...Vvp",
    "VVVvp.",
    "vvvp..",
]
LUNCHBOX = [
    "......llllmmmm......",
    "......m......d......",
    ".PPPPPPPPPPPPPPPPRR.",
    ".PrrrrrrrrrrrrrrrrR.",
    ".PrrrrrrrrrrrrrrrrR.",
    ".PrrrrrrrrrrrrrrrrR.",
    ".PrrrrrrrrrrrrrrrrR.",
    ".PrrrrrrrrrrrrrrrrR.",
    ".RrrrrrrrrrrrrrrrrR.",
    ".RRrrrrrrrrrrrrrrRR.",
    ".P################R.",
    ".PnnnnnnnnnvvnnnnnR.",
    "PRnnynnnnvVVVvnynnRR",
    "PnnyyynnvVvnnvnnnnnR",
    "PnnnynnnnvVVvnnnWnnR",
    "PnWnnnnnnnnnnnnnnnnR",
    "PPPPPPPPPPPPPPPPPPPR",
    "RRRlllRRRRRRRRlllRRr",
    "RRRmmdRRRRRRRRmmdRRr",
    "RRRRRRRRRRRRRRRRRRrr",
    ".rrrrrrrrrrrrrrrrrr.",
]
SANDWICH = [
    "...C....",
    "..CCb...",
    ".CCCbb..",
    "CCCCbbb.",
    "gyygRygg",
    "bbbbbbbb",
]
FALLING_NUGGET = [
    "..ll.",
    ".lssm",
    "llmmm",
    "lmmdd",
    ".ddd.",
]
MAGIC_INK = {"p": "5a1ea0", "v": "9434e0", "V": "cc7cff"}


def knob_icon():
    """The doorknob: plate, looking sideways, knob for a nose, and a curl of magic behind it."""
    image = blank(24, 24)
    curl = outline_of(CURL, MAGIC_INK)
    plate = outline_of(KNOB_PLATE, BRASS_INK | {"W": "ffffff"})
    image.alpha_composite(curl, (15, 9))
    image.alpha_composite(plate, (0, 0))
    image.alpha_composite(ascii_art(KNOB, BRASS_INK), (4, 8))
    return image


def lunchbox_icon():
    """The lunchbox: stars where its bottom should be, a sandwich and a nugget on their way in."""
    image = blank(24, 24)
    tin = {"P": "ff6a54", "R": "dc2018", "r": "8c0c14", "n": "141450", "y": "ffd84c", "W": "ffffff"}
    image.alpha_composite(outline_of(LUNCHBOX, BRASS_INK | MAGIC_INK | tin), (1, 0))
    image.alpha_composite(outline_of(SANDWICH, {"C": "ffe4b0", "b": "d08c40", "g": "58a828", "y": "ffd040", "R": "e83020"}), (3, 5))
    image.alpha_composite(outline_of(FALLING_NUGGET, BRASS_INK), (13, 5))
    return image


def outline_of(rows, ink):
    """Written-out rows with an outline, one pixel larger on every side."""
    drawn = ascii_art(rows, ink)
    image = blank(drawn.width + 2, drawn.height + 2)
    image.alpha_composite(drawn, (1, 1))
    return outline(image, BRASS_INK["#"])


def icons():
    """The same fourteen, drawn anew for 24x24."""
    violet = lambda i, pixels, solid: no_violet(pixels)
    return together([
        row("relic-icons-1", [(0, 362), (362, 710), (710, 1093), (1093, 1466), (1466, 1780), (1780, 2172)], 24, 16, 24, 14.9, violet),
        row("relic-icons-2", [(0, 374), (374, 745), (745, 1065), (1065, 1446), (1446, 1808), (1808, 2172)], 24, 16, 24, 14.6),
        knob_icon(), lunchbox_icon(),
    ])


# --- Fusions ------------------------------------------------------------------

def no_crumbs(image, least=6):
    """Sparks need at least `least` pixels to look like sparks; smaller bits are taken away."""
    pixels = np.array(image)
    left = pixels[..., 3] > 0
    for start in np.argwhere(left):
        if not left[tuple(start)]:
            continue
        piece, queue = [], [tuple(start)]
        left[tuple(start)] = False
        while queue:
            y, x = queue.pop()
            piece.append((y, x))
            for ny in range(max(0, y - 1), min(left.shape[0], y + 2)):
                for nx in range(max(0, x - 1), min(left.shape[1], x + 2)):
                    if left[ny, nx]:
                        left[ny, nx] = False
                        queue.append((ny, nx))
        if len(piece) < least:
            for spot in piece:
                pixels[spot] = 0
    return Image.fromarray(pixels)


def fusions():
    """Grandma's Revenge, Black Hole Cat, Meteor Boots, Kevin's Squadron, Midas Flu, the Bailiff's Day Off, Revolving Door."""
    return no_crumbs(together([
        row("fusions-1", [(0, 700), (700, 1405), (1405, 2172)], 80, 38, 79),
        row("fusions-2", [(0, 700), (700, 1435), (1435, 2172)], 80, 38, 79),
        green_cell("fusions-3", 0, 1254, 80, 38, 79),
    ]))


def fusion_icons():
    """The same seven, drawn anew for 24x24."""
    parts = [(0, 350), (350, 720), (720, 1070), (1070, 1420), (1420, 1820), (1820, 2172)]
    return no_crumbs(together([row("fusion-icons", parts, 24, 18, 24), green_cell("relic-icons-3", 1420, 2172, 24, 16, 24)]), 3)


# --- The big chest ------------------------------------------------------------

def bluer_gem(name, picture):
    """The violet gem is so close to magenta that it would be cut out. Less red saves it."""
    if name != "big-chest-3":
        return picture
    pixels = np.array(picture)
    area = pixels[540:680, 560:800]
    violet = np.minimum(area[..., 0], area[..., 2]).astype(int) - area[..., 1] > 20
    area[..., 0][violet] = np.clip(area[..., 0] * 0.6, area[..., 1], area[..., 1] + 70.0)[violet]
    return Image.fromarray(pixels)


def big_chest():
    """Closed, rattling, half open, wide open; 160x144 each, standing on the last row.

    From the rim down all four are the first picture, so the chest stands still.
    """
    size, cut = (160, 144), (7.0, 100, 1155)
    closed, *others = people.cells(["big-chest", "big-chest-1", "big-chest-2", "big-chest-3"], *cut, purple=True, cell=size, change=bluer_gem)
    rim = size[1] - round((1155 - 714) / 7.0)
    sheet = blank(size[0] * 4, size[1])
    sheet.paste(closed, (0, 0))
    for i, other in enumerate(others, 1):
        frame = other.copy()
        frame.paste(closed.crop((0, rim, *size)), (0, rim))
        sheet.paste(frame, (i * size[0], 0))
    return sheet


# --- Kevin --------------------------------------------------------------------

def kevin(name="kevin"):
    """Also his twin "kevin-pilot" with goggles and scarf. Fly 1, fly 2, biting, happy; 32x32 each, facing right, always at the same height."""
    sheet, block, bottom = blank(128, 32), 12.6, 563
    for i, left in enumerate((89, 630, 1175, 1716)):
        area = (left - round(block), bottom - round(30 * block), left - round(block) + round(32 * block), bottom + round(2 * block))
        part = np.array(Image.open(SOURCE / f"{name}.png").convert("RGBA").crop(area))
        solid = ~shop.background_mask(part, MAGENTA)
        sheet.paste(shop.snapped(part[..., :3], solid, 32, 32, 16 if name == "kevin" else 20), (i * 32, 0))
    return sheet


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["relics", "icons", "fusions", "chest", "kevin"]
    if "relics" in wanted:
        save(relics(), "sprites/shop/relics.png")
    if "icons" in wanted:
        save(icons(), "sprites/shop/relic-icons.png")
    if "fusions" in wanted:
        save(fusions(), "sprites/shop/fusions.png")
        save(fusion_icons(), "sprites/shop/fusion-icons.png")
    if "chest" in wanted:
        save(big_chest(), "sprites/shop/chest-big.png")
    if "kevin" in wanted:
        save(kevin(), "sprites/creatures/kevin.png")
        save(kevin("kevin-pilot"), "sprites/creatures/kevin-pilot.png")
