"""Puts together scenery, the shopkeeper, the icons, the screen parts and the title.

Run: python tools/art/make-props.py
Generated figures come from tools/art/source, already snapped to real pixels by
snap-figures.py. Everything else is drawn here.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import ASSETS, IRON, WOOD, ascii_art, beam, blank, bolt, dot, rect, rgba, save

SOURCE = Path(__file__).resolve().parent / "source"
NIGHT = "141226"  # inside panels, dark enough for text


def source(name):
    return Image.open(SOURCE / f"{name}.png").convert("RGBA")


# --- Shop and screens ---------------------------------------------------------

def icons():
    """The ten upgrades in shop order, then the coin, each centred in 24x24."""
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


def shopkeeper():
    """Columns: mouth closed, mouth open. Rows: smiling, nose twitch, eyes open, hand up.

    Every cell is the same picture with one small part changed, so he never jitters.
    """
    closed, opened = source("shopkeeper-closed"), source("shopkeeper-open")
    mouth = (22, 28, 43, 38)
    talking = closed.copy()
    talking.paste(opened.crop(mouth), mouth[:2])
    sheet = blank(160, 288)
    for column, frame in enumerate((closed, talking)):
        smiling = blank(80, 72)
        smiling.alpha_composite(frame, ((80 - frame.width) // 2, 72 - frame.height))
        for row, change in enumerate((None, twitch_nose, open_eyes, raise_hand)):
            cell = smiling.copy()
            if change:
                change(cell)
            sheet.alpha_composite(cell, (column * 80, row * 72))
    return sheet


def move_up(cell, box, pixels):
    """Moves a part up; what it leaves behind stays, so no hole appears."""
    part = cell.crop(box)
    cell.alpha_composite(part, (box[0], box[1] - pixels))


def twitch_nose(cell):
    move_up(cell, (45, 34, 57, 42), 1)


def open_eyes(cell):
    skin = cell.getpixel((29, 41))
    for x, y, width in ((31, 34, 7), (42, 33, 4)):
        for dy in range(6):
            for dx in range(width):
                if sum(cell.getpixel((x + dx, y + dy))[:3]) < 150:  # only the dark lines of the smile
                    cell.putpixel((x + dx, y + dy), skin)
    for x, y in ((33, 35), (43, 34)):
        rect(cell, x, y, 3, 4, "140a12")
        dot(cell, x + 1, y, "fff4d6")


def raise_hand(cell):
    """Lifts hand and sleeve; the lowest rows stay, so the arm still reaches the counter."""
    arm = cell.crop((58, 43, 74, 72))
    cell.paste(blank(16, 26), (58, 43))
    cell.alpha_composite(arm.crop((0, 0, 16, 26)), (58, 40))
    cell.paste(arm.crop((0, 23, 9, 29)), (58, 66))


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


def mountains():
    """Two ranges, sunlit from the left, with green hills in front. Repeats sideways."""
    width, height = 256, 80
    image = blank(width, height)
    random = np.random.default_rng(5)
    far = {"lit": ["8fa0cf", "7e90c4"], "shade": ["6076b0", "5468a4"]}
    near = {"lit": ["c79b86", "a97f7c", "7f7391"], "shade": ["7a5f74", "5d5479", "4a4f80"]}
    peaks = [(20, 30, far), (92, 22, far), (160, 34, far), (222, 24, far), (52, 12, near), (128, 30, near), (190, 6, near), (246, 36, near)]
    for peak, top, colours in peaks:
        ridge, side = 0.0, np.zeros(height, int)
        for y in range(top, height):  # the crest wanders down the middle of the mountain
            ridge += random.choice([-1, 0, 0, 1, 1]) * 0.8
            side[y] = round(ridge)
        left_edge = right_edge = 0.0
        for y in range(top, height):
            left_edge += random.choice([0.5, 1, 1.5, 2.2])
            right_edge += random.choice([0.5, 1, 1.5, 2.2])
            for x in range(-round(left_edge), round(right_edge) + 1):
                lit = x < side[y]
                shades = colours["lit" if lit else "shade"]
                depth = (y - top + (x * 5 + y * 3) % 7 - 3) / 24
                # A few slanted gullies break up the big faces.
                wander = round(2 * np.sin(y * 0.45 + peak) + np.sin(y * 1.3))
                gully = (x + (y - top) * (0.8 if lit else -0.8) + wander + peak) % 23 < 2.6 and y > top + 7 and (y + peak + x // 9 * 5) % 17 < 11
                shades = colours["shade"] if lit and gully else colours["lit"] if gully and y % 11 < 6 else shades
                dot(image, (peak + x) % width, y, shades[min(len(shades) - 1, max(0, int(depth)))])
    # Hills: sums of whole waves meet themselves at the seam.
    for shades, base, waves in ((("2f7d3a", "4a9e3c"), 66, ((3, 3.0, 0.5), (7, 1.5, 2.0), (19, 1.0, 1.0))), (("1f6330", "2f7d2f"), 73, ((2, 2.5, 3.0), (9, 1.3, 0.4), (23, 1.0, 2.0)))):
        for x in range(width):
            top = base + sum(size * np.sin(2 * np.pi * count * x / width + start) for count, size, start in waves)
            for y in range(round(top), height):
                dot(image, x, y, shades[1] if y < top + 2 or (x // 3 + y // 2 * 5) % 11 == 0 else shades[0])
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
    save(icons(), "sprites/icons.png")
    save(shopkeeper(), "sprites/shopkeeper.png")
    save(lantern(), "ui/lantern.png")
    save(panel(), "ui/panel.png")
    save(counter(), "ui/counter.png")
    save(headframe(), "tiles/headframe.png")
    for name in ("hut", "tree", "pine", "bush"):
        save(source(name), f"tiles/{name}.png")
    save(mountains(), "tiles/mountains.png")
    save(cloud(), "tiles/cloud.png")
    save(painting("title"), "title-pixel.png")
    main_art = painting("main-art")  # for the README, twice as big so browsers do not blur it
    main_art.resize((1280, 720), Image.Resampling.NEAREST).save(ASSETS.parent / "docs" / "main-art.png")
