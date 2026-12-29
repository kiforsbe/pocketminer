"""Puts together scenery, the icons, the screen parts and the title.

Run: python tools/art/make-props.py        (then: python tools/art/make-monsters.py shop, which adds the heart to the icons)
Generated figures come from tools/art/source, already snapped to real pixels by
snap-figures.py. Everything else is drawn here.
"""
from pathlib import Path

import numpy as np
from PIL import Image

import horizons
from pixels import ASSETS, IRON, WOOD, ascii_art, beam, blank, bolt, dot, rect, rgba, save

SOURCE = Path(__file__).resolve().parent / "source"
NIGHT = "141226"  # inside panels, dark enough for text


def source(name):
    return Image.open(SOURCE / f"{name}.png").convert("RGBA")


# --- Shop and screens ---------------------------------------------------------

def icons():
    """The first ten upgrades in shop order, then the coin, each centred in 24x24."""
    names = ["pick", "mug", "bag", "coins", "boots", "ladder", "goat", "gloves", "clock", "lift", "coin"]
    sheet = blank(24 * len(names), 24)
    for i, name in enumerate(names):
        icon = source(f"icon-{name}")
        if name == "coins":  # what the speech bubble says: a better price
            percent = ascii_art(["#..#", "..#.", ".#..", "#..#"], {"#": "c2202c"})
            icon.alpha_composite(percent, (12, 3))
        if icon.width > 24 or icon.height > 24:
            raise ValueError(f"icon-{name} is too big for its cell")
        sheet.alpha_composite(icon, (i * 24 + (24 - icon.width) // 2, (24 - icon.height) // 2))
    return sheet


def deed_icons():
    """The six permanent upgrades in shop order, then a deed, each centred in 24x24."""
    names = ["biceps", "charm", "luggage", "lift", "tube", "lawyer", "deed"]
    sheet = blank(24 * len(names), 24)
    for i, name in enumerate(names):
        icon = source(f"deed-{name}")
        if name == "lift":  # two links less, so the cage fits
            icon = icon.crop((0, icon.height - 24, icon.width, icon.height))
        if name == "tube":  # one column of plain glass less
            slim = blank(24, icon.height)
            slim.paste(icon.crop((0, 0, 6, icon.height)), (0, 0))
            slim.paste(icon.crop((7, 0, 25, icon.height)), (6, 0))
            icon = slim
        if icon.width > 24 or icon.height > 24:
            raise ValueError(f"deed-{name} is too big for its cell")
        sheet.alpha_composite(icon, (i * 24 + (24 - icon.width) // 2, (24 - icon.height) // 2))
    return sheet


# --- Shop furniture -------------------------------------------------------------

def lantern():
    """Hangs from a short chain; row 0 touches whatever it hangs from."""
    image, lamp = blank(16, 32), source("icon-lantern")
    left = (16 - lamp.width) // 2
    for y in range(0, 10):
        middle = 7
        if y % 4 < 2:
            dot(image, middle, y, IRON[3]); dot(image, middle + 1, y, IRON[1])
        else:
            dot(image, middle - 1, y, IRON[2]); dot(image, middle + 2, y, IRON[1])
    image.alpha_composite(lamp, (left, 32 - lamp.height))
    return image


def panel():
    """Nine pieces of 16x16. The middle pieces repeat, so grain stops at their edges."""
    image = blank(48, 48, NIGHT)
    thick = 9
    for i in range(3):
        # The same plank three times is what makes the sides repeat every 16 pixels.
        for y, seed in ((0, 19), (48 - thick, 12)):
            beam(image, i * 16, y, 16, thick, seed=seed, vertical=False)
        for x, seed in ((0, 13), (48 - thick, 14)):
            beam(image, x, i * 16, thick, 16, seed=seed, vertical=True)
    rect(image, thick, thick, 48 - 2 * thick, 48 - 2 * thick, NIGHT)
    rect(image, thick, thick, 48 - 2 * thick, 2, "0b0a18")  # the frame's shadow
    rect(image, thick, thick, 2, 48 - 2 * thick, "0b0a18")
    edge, dark, middle, light, shine = IRON
    for x in (0, 48 - 12):
        for y in (0, 48 - 12):
            bolt(image, x, y, 12)
            for cx, cy, colour in ((4, 3, edge), (5, 3, edge), (6, 3, edge), (7, 3, edge), (3, 4, edge), (3, 5, edge), (3, 6, edge), (3, 7, edge), (8, 4, edge), (8, 5, edge), (8, 6, edge), (8, 7, edge), (4, 8, edge), (5, 8, edge), (6, 8, edge), (7, 8, edge)):
                dot(image, x + cx, y + cy, colour)
            rect(image, x + 4, y + 4, 4, 4, light)
            rect(image, x + 4, y + 4, 2, 2, shine)
            rect(image, x + 7, y + 5, 1, 3, dark)
            rect(image, x + 5, y + 7, 3, 1, dark)
            rect(image, x + 1, y + 10, 10, 1, dark)
            rect(image, x + 10, y + 1, 1, 10, dark)
    return image


def counter():
    """A thick top board over upright planks, repeating sideways."""
    image = blank(64, 32, WOOD[0])
    darker = ["1e0d0a", "4d2412", "7a4019", "98551f", "b86c2a"]
    for i in range(8):
        beam(image, i * 8, 9, 8, 24, darker, seed=30 + i, vertical=True)
        rect(image, i * 8 + 1, 9, 6, 3, darker[1])  # shadow under the board
        dot(image, i * 8 + 3, 28, IRON[3])
        dot(image, i * 8 + 4, 29, WOOD[0])
    for i in range(2):
        beam(image, i * 32, 0, 32, 10, seed=40 + i, vertical=False)
    return image


# --- Above ground -------------------------------------------------------------

def leaning_beam(image, top, bottom, width):
    """A post that leans: shaded like beam(), row by row."""
    edge, dark, middle, light, shine = WOOD
    (x0, y0), (x1, y1) = top, bottom
    for y in range(y0, y1 + 1):
        x = round(x0 + (x1 - x0) * (y - y0) / (y1 - y0))
        last = y in (y0, y1)
        for i in range(-1, width + 1):
            if last or i in (-1, width):
                colour = edge
            elif i == 0:
                colour = shine
            elif i < width * 0.45:
                colour = light
            elif i == width - 1:
                colour = dark
            else:
                colour = dark if (y * 7 + i * 13) % 29 == 0 else middle
            dot(image, x + i, y, colour)


def headframe():
    """The tower stands with its posts just outside the 64 pixels of the shaft."""
    image = blank(128, 112)
    leaning_beam(image, (15, 44), (3, 111), 8)
    leaning_beam(image, (105, 44), (117, 111), 8)
    # A trestle carries the wheel's axle; the wheel hides most of it.
    leaning_beam(image, (59, 18), (40, 44), 6)
    leaning_beam(image, (63, 18), (82, 44), 6)
    wheel = source("headframe").crop((32, 0, 69, 31))
    pixels = np.array(wheel)
    for y in range(pixels.shape[0]):  # keep the iron, drop the generated wood around it
        for x in range(pixels.shape[1]):
            r, g, b = map(int, pixels[y, x, :3])
            if r > b + 12 or np.hypot(x - 18, y - 17.5) > 18.2:
                pixels[y, x] = 0
    image.alpha_composite(Image.fromarray(pixels), (46, 5))
    for x, seed in ((21, 51), (96, 52)):
        beam(image, x, 24, 11, 88, seed=seed, vertical=True)
        rect(image, x, 24, 11, 1, WOOD[0])
        rect(image, x, 111, 11, 1, WOOD[0])
    # Braces under the beam, leaving the way to the lift open.
    leaning_beam(image, (44, 45), (32, 60), 6)
    leaning_beam(image, (78, 45), (90, 60), 6)
    beam(image, 12, 34, 104, 12, seed=53, vertical=False)
    for x in (12, 115):
        rect(image, x, 34, 1, 12, WOOD[0])
    for x in (21, 96):
        bolt(image, x, 34, 11)
    for x in (20, 95):
        beam(image, x, 20, 13, 6, seed=54, vertical=False)
        rect(image, x, 20, 1, 6, WOOD[0])
        rect(image, x + 12, 20, 1, 6, WOOD[0])
    return image


LETTERS = {
    "F": ["#####", "##...", "##...", "####.", "##...", "##...", "##..."],
    "O": [".###.", "##.##", "##.##", "##.##", "##.##", "##.##", ".###."],
    "R": ["####.", "##.##", "##.##", "####.", "##.##", "##.##", "##.##"],
    "S": [".####", "##...", "##...", ".###.", "...##", "...##", "####."],
    "A": [".###.", "##.##", "##.##", "#####", "##.##", "##.##", "##.##"],
    "L": ["##...", "##...", "##...", "##...", "##...", "##...", "#####"],
    "E": ["#####", "##...", "##...", "####.", "##...", "##...", "#####"],
}


def for_sale():
    """The sign at the mine entrance once the mortgage is paid: a painted board on two posts."""
    image = blank(34, 42)
    for x, seed in ((5, 61), (24, 62)):
        beam(image, x, 2, 5, 40, seed=seed, vertical=True)
        rect(image, x, 41, 5, 1, WOOD[0])
        rect(image, x, 1, 5, 1, WOOD[0])
    beam(image, 0, 5, 34, 24, seed=63, vertical=False)
    for x in (0, 33):
        rect(image, x, 5, 1, 24, WOOD[0])
    rect(image, 2, 7, 30, 20, WOOD[0])
    rect(image, 3, 8, 28, 18, "fdf0cc")
    rect(image, 3, 25, 28, 1, "dcbf8c")
    rect(image, 30, 8, 1, 18, "dcbf8c")
    rect(image, 5, 29, 5, 2, WOOD[1])   # the board's shadow on the posts
    rect(image, 24, 29, 5, 2, WOOD[1])
    for word, x, y in (("FOR", 8, 9), ("SALE", 5, 17)):
        for i, letter in enumerate(word):
            image.alpha_composite(ascii_art(LETTERS[letter], {"#": "b01d28"}), (x + i * 6, y))
    for x, y in ((1, 6), (32, 6), (1, 27), (32, 27)):
        dot(image, x, y, IRON[4])
    return image


def cloud():
    image = blank(80, 32)
    puffs = [(12, 24, 9), (24, 18, 11), (39, 13, 13), (54, 18, 11), (67, 24, 9), (32, 23, 9), (47, 23, 9)]
    for y in range(32):
        for x in range(80):
            inside = [(px, py, r) for px, py, r in puffs if np.hypot(x + 0.5 - px, y + 0.5 - py) < r]
            if not inside or y > 29 or (y == 29 and not 8 < x < 72):
                continue
            # The puff nearest the viewer gives the shade: white above, blue below.
            slope = min(((x - px) * 0.35 + (y - py)) / r for px, py, r in inside)
            colour = "ffffff" if slope < 0.05 else "e2f1ff" if slope < 0.42 else "b9dcfa"
            if y > 26:
                colour = "94c4f2" if y > 27 else "b9dcfa"
            dot(image, x, y, colour)
    return image


# --- Title --------------------------------------------------------------------

def painting(name):
    """A generated picture in real pixels: 768x432, 192 colours.

    The originals have no even grid (their steps are 3 to 5 pixels). An average would
    blur them, so every pixel becomes the colour of the patch under it that is closest
    to all the others: nearly always the commonest one, and never a stray speck.
    """
    width, height = 768, 432
    picture = Image.open(SOURCE / f"{name}.png").convert("RGB")
    flat = picture.quantize(192, Image.Quantize.MEDIANCUT, kmeans=2, dither=Image.Dither.NONE)
    palette = np.array(flat.getpalette()).reshape(-1, 3)
    numbers, colours = np.array(flat), palette.astype(float)
    across = np.linspace(0, picture.width, width + 1).round().astype(int)
    down = np.linspace(0, picture.height, height + 1).round().astype(int)
    chosen = np.zeros((height, width), int)
    for y in range(height):
        for x in range(width):
            patch = numbers[down[y]:down[y + 1], across[x]:across[x + 1]].ravel()
            distances = ((colours[patch][:, None] - colours[patch][None]) ** 2).sum(2).sum(1)
            chosen[y, x] = patch[distances.argmin()]
    return Image.fromarray(palette[chosen].astype(np.uint8)).convert("RGBA")


if __name__ == "__main__":
    save(icons(), "sprites/shop/icons.png")
    save(deed_icons(), "sprites/shop/perk-icons.png")
    save(for_sale(), "tiles/for-sale.png")
    for region, horizon in horizons.HORIZONS.items():
        for name in ("tree", "pine", "bush"):
            save(source(f"{region}-{name}"), f"tiles/{region}/{name}.png")
        save(horizon(), f"tiles/{region}/mountains.png")
    save(lantern(), "ui/lantern.png")
    save(panel(), "ui/panel.png")
    save(counter(), "ui/counter.png")
    save(headframe(), "tiles/headframe.png")
    save(source("hut"), "tiles/hut.png")
    for name in ("tree", "pine", "bush"):
        save(source(name), f"tiles/grasslands/{name}.png")
    save(horizons.grassland(), "tiles/grasslands/mountains.png")
    save(cloud(), "tiles/cloud.png")
    save(painting("title"), "ui/title.png")
    main_art = painting("main-art")  # for the README, twice as big so browsers do not blur it
    main_art.resize((1280, 720), Image.Resampling.NEAREST).save(ASSETS.parent / "docs" / "main-art.png")
