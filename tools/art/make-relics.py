"""The strange relics from golden chests, what they fuse into, the big chest that opens, and Kevin the flying grub.

Run: python tools/art/make-relics.py [relics] [icons] [fusions] [chest] [kevin]     (nothing named: all)

Everything comes from generated pictures on flat magenta in tools/art/source.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import blank, save

shop = import_module("make-shop")
people = import_module("make-people")
SOURCE = Path(__file__).resolve().parent / "source"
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


def relics():
    """Canary, matches, magnet, echo, springs, cat, moustache, slippers, sneeze, espresso, Kevin, clock."""
    glass = lambda i, pixels, solid: clear_glass(pixels, solid) if i == 0 else None
    return together([
        row("relics-1", [(0, 520), (520, 1062), (1062, 1645), (1645, 2172)], 64, 30, 62, change=lambda i, pixels, solid: no_violet(pixels)),
        row("relics-2", [(0, 545), (545, 1075), (1075, 1615), (1615, 2172)], 64, 30, 62),
        row("relics-3", [(0, 518), (518, 1100), (1100, 1605), (1605, 2172)], 64, 30, 62, change=glass),
    ])


def icons():
    """The same twelve, drawn anew for 24x24."""
    violet = lambda i, pixels, solid: no_violet(pixels)
    return together([
        row("relic-icons-1", [(0, 362), (362, 710), (710, 1093), (1093, 1466), (1466, 1780), (1780, 2172)], 24, 16, 24, 14.9, violet),
        row("relic-icons-2", [(0, 374), (374, 745), (745, 1065), (1065, 1446), (1446, 1808), (1808, 2172)], 24, 16, 24, 14.6),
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
    """Grandma's Revenge, Black Hole Cat, Meteor Boots, Kevin's Squadron, Midas Flu, the Bailiff's Day Off."""
    return no_crumbs(together([
        row("fusions-1", [(0, 700), (700, 1405), (1405, 2172)], 80, 38, 79),
        row("fusions-2", [(0, 700), (700, 1435), (1435, 2172)], 80, 38, 79),
    ]))


def fusion_icons():
    """The same six, drawn anew for 24x24."""
    parts = [(0, 350), (350, 720), (720, 1070), (1070, 1420), (1420, 1820), (1820, 2172)]
    return no_crumbs(row("fusion-icons", parts, 24, 18, 24), 3)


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
        save(relics(), "sprites/relics.png")
    if "icons" in wanted:
        save(icons(), "sprites/relic-icons.png")
    if "fusions" in wanted:
        save(fusions(), "sprites/fusions.png")
        save(fusion_icons(), "sprites/fusion-icons.png")
    if "chest" in wanted:
        save(big_chest(), "sprites/chest-big.png")
    if "kevin" in wanted:
        save(kevin(), "sprites/kevin.png")
        save(kevin("kevin-pilot"), "sprites/kevin-pilot.png")
