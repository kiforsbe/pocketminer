"""Shared by make-region-desert.py and make-region-frozen.py: cutting, placing and drawing.

A region has the same nine sheets everywhere, so the layout lives here and the scripts of
the regions only hold what differs: figures, colours and the few things drawn by hand.
Nothing here saves a file.
"""
from importlib import import_module

import numpy as np
from PIL import Image

from pixels import ascii_art, blank, dot, outline, rgba

life = import_module("make-life")
shop = import_module("make-shop")
figures, decor, line = life.figures, life.decor, life.line


def eight(name):
    """The eight small things of one picture. White bars above and below one of them are left out."""
    for join in (9, 14):  # with 14 loose parts stay together, but close neighbours may too
        found = [one for one in figures(name, join) if one[1].shape[1] < 1000]
        if len(found) == 8:
            return found
    raise ValueError(f"{name} has {len(found)} figures, not 8")


def stand(sheet, name, cell, size, colours, block=None, join=14, change=None, first=0):
    """Puts the figures of a generated picture side by side on the last row of their cells.

    `cell` is the number of the first cell, `size` one cell in pixels. `block` is how many
    picture pixels one art pixel has; a figure that would not fit gets just the size that does.
    `join` None means that the whole picture is one figure.
    """
    found = [shop.cut_out(name, None)] if join is None else figures(name, join)
    for i, (pixels, solid) in enumerate(found):
        scale = max(block or 0, solid.shape[0] / size[1], solid.shape[1] / size[0])
        height, width = (max(1, round(side / scale)) for side in solid.shape)
        thing = life.dark_rim(shop.snapped(pixels, solid, width, height, colours))
        if change:
            thing = change(first + i, thing)
        sheet.alpha_composite(thing, ((cell + i) * size[0] + (size[0] - thing.width) // 2, size[1] - thing.height))


def without_pink(i, thing):
    """Takes off the crumbs at an edge that kept the colour of the magenta background."""
    pixels = np.array(thing)
    red, green, blue = (pixels[..., n].astype(int) for n in range(3))
    pixels[(np.minimum(red, blue) - green > 14) & (blue > 100)] = 0
    return Image.fromarray(pixels)


def webs(bright, dim, spider):
    """The common cobwebs in the colours of a region."""
    pixels = np.array(life.cobwebs())
    for old, new in ((life.WEB, bright), (life.WEB_DIM, dim), ("1c1420", spider)):
        pixels[(pixels == rgba(old)).all(-1)] = rgba(new)
    return Image.fromarray(pixels)


def landmarks(region):
    """Three scenes of 224x128, each from its own picture."""
    sheet = blank(672, 128)
    for i in range(3):
        stand(sheet, f"{region}-landmark-{i + 1}", i, (224, 128), 48, join=None)
    return sheet


def ruins(region, change=None):
    """Six pieces of 96x64 from two pictures of three."""
    sheet = blank(576, 64)
    for i in range(2):
        stand(sheet, f"{region}-ruins-{i + 1}", i * 3, (96, 64), 30, change=change, first=i * 3)
    return sheet


def critters(kinds, dark, floats):
    """Six rows of four frames, 24x16 each, like the common critters.

    `kinds` maps a name to (colours, four frames of text). They stand on row 14, so the
    outline is on the last row; the one named `floats` is centred in every frame instead.
    """
    sheet = blank(96, 96)
    for row, (name, (colours, frames)) in enumerate(kinds.items()):
        wide = max(len(text) for frame in frames for text in frame)
        for column, rows in enumerate(frames):
            width = max(map(len, rows))
            if width > 22 or len(rows) > 14:
                raise ValueError(f"{name} {column} is {width}x{len(rows)}, the most is 22x14")
            left = (24 - width) // 2 if name == floats else (24 - wide) // 2
            top = (17 - len(rows)) // 2 if name == floats else 15 - len(rows)
            cell = blank(24, 16)
            cell.alpha_composite(ascii_art(rows, life.INK | colours), (left, top))
            sheet.alpha_composite(outline(cell, dark), (column * 24, row * 16))
    return sheet


def cover(kinds, seed):
    """Ground cover: rows by depth, four looks of 32x12, the floor's edge on row 4.

    `kinds` is a list of (five colours, how high, how deep, how pointed, share of sparks).
    Every look begins and ends with the same rows, so looks join in any order.
    """
    sheet = blank(128, 36)
    edge = life.MOSS_LINE
    for kind, ((under, dark, middle, light, tip), high, deep, pointed, sparks) in enumerate(kinds):
        for look in range(4):
            random = np.random.default_rng(seed + kind * 10 + look)
            cell, phase = blank(32, 12), random.uniform(0, 6, 3)
            for x in range(32):
                swell = np.sin(np.pi * x / 31) ** 0.6
                above = round(max(0, swell * high * (0.6 + 0.5 * np.sin(x * 0.38 + phase[2]))))
                hang = abs(np.sin(x * 0.62 + phase[0])) if pointed else 0.5 + 0.5 * np.sin(x * 0.5 + phase[1])
                below = 2 + round(swell * deep * (hang ** 2 if pointed else hang))
                top, bottom = edge - above, min(11, edge + below)
                for y in range(top, bottom):
                    colour = light if y <= top + (above > 1) else middle if y < edge + below * 0.5 else dark
                    if y > top and random.random() < 0.1:
                        colour = light if colour == middle else middle
                    dot(cell, x, y, colour)
                dot(cell, x, bottom, under)
                if 3 < x < 28 and random.random() < sparks:
                    dot(cell, x, edge + int(random.integers(-1, max(1, below - 1))), tip)
            for y, colour in ((edge, light), (edge + 1, middle), (edge + 2, under)):
                for x in (0, 31):
                    dot(cell, x, y, colour)
            sheet.paste(cell, (look * 32, kind * 12))
    return sheet


def ring_noise(random, length, width, smooth_down, smooth_across):
    """Soft noise from 0 to 1 that joins with itself above and below."""
    field = random.random((length, width))
    for _ in range(smooth_down):
        field = (np.roll(field, 1, 0) + field + np.roll(field, -1, 0)) / 3
    for _ in range(smooth_across):
        wide = np.pad(field, ((0, 0), (1, 1)), mode="edge")
        field = (wide[:, :-2] + wide[:, 1:-1] * 2 + wide[:, 2:]) / 4
    order = field.ravel().argsort().argsort()  # even spread, so shares of colours can be chosen
    return (order / (order.size - 1)).reshape(field.shape)


def flow(shades, shares, seed, smooth, thin, drops):
    """A fall: four frames of 32x64. Every frame moves it down by 16, so frame 4 is frame 0.

    `shades` from dark to light and `shares` where each ends (0 to 1). `thin` is how ragged
    the sides are, `drops` how many loose bits fly beside it.
    """
    random = np.random.default_rng(seed)
    noise = ring_noise(random, 64, 32, smooth, 1)
    # Some columns are always lighter: they read as threads that fall, not as boiling specks.
    noise = noise * 0.62 + np.resize(ring_noise(random, 32, 1, 1, 0)[:, 0], 32) * 0.38
    order = noise.ravel().argsort().argsort()
    noise = (order / (order.size - 1)).reshape(noise.shape)
    sides = [ring_noise(random, 64, 1, 4, 0)[:, 0] for _ in range(2)]
    loose = [(int(random.integers(0, 64)), int(random.integers(0, 4)) if n % 2 else int(random.integers(28, 32))) for n in range(drops)]
    picture = blank(32, 64)
    for y in range(64):
        left, right = 3 + round(sides[0][y] * thin), 28 - round(sides[1][y] * thin)
        for x in range(left, right + 1):
            value = noise[y, x]
            shade = next(i for i, end in enumerate(shares) if value <= end)
            if x in (left, right):  # darker sides make it round
                shade = 0
            elif x in (left + 1, right - 1):
                shade = min(shade, 1)
            dot(picture, x, y, shades[shade])
    for y, x in loose:
        dot(picture, x, y, shades[-2])
        dot(picture, x, (y + 1) % 64, shades[1])
    sheet = blank(128, 64)
    for frame in range(4):
        sheet.paste(Image.fromarray(np.roll(np.array(picture), frame * 16, 0)), (frame * 32, 0))
    return sheet


class Backdrop:
    """384x192 of far silhouettes; everything drawn over a side comes back on the other."""

    def __init__(self, ground):
        self.pixels = np.zeros((192, 384, 4), np.uint8)
        self.pixels[:] = rgba(ground)

    def column(self, x, top, bottom, colour):
        self.pixels[max(0, round(top)):max(0, round(bottom)), round(x) % 384] = rgba(colour)

    def ridge(self, colour, height, waves, seed, ceiling=False, steps=1):
        """A skyline of `height` with `waves` (times round, size), from the floor or the ceiling."""
        phases = np.random.default_rng(seed).uniform(0, 2 * np.pi, len(waves))
        for x in range(384):
            at = x // steps * steps
            size = height + sum(tall * np.sin(2 * np.pi * times * at / 384 + phase) for (times, tall), phase in zip(waves, phases))
            self.column(x, *((0, size) if ceiling else (192 - size, 192)), colour)

    def spike(self, colour, x, base, length, width, ceiling=False, sharp=1.3):
        """A pointed stone or icicle; `base` is the row it grows from."""
        for step in range(-width, width + 1):
            tall = length * (1 - abs(step) / (width + 1)) ** sharp
            self.column(x + step, *((base, base + tall) if ceiling else (base - tall, base)), colour)

    def shape(self, solid, colour, x, bottom):
        """A silhouette given as a table of true and false."""
        for y, column in np.argwhere(solid):
            top = bottom - len(solid) + y
            self.column(x + column, top, top + 1, colour)

    def picture(self):
        return Image.fromarray(self.pixels)
