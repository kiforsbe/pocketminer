"""Draws the far horizon of every region: 256x80, repeating sideways.

Every picture is built from the back to the front, and far things are paler and
bluer. Whatever runs over the right edge comes back in on the left.
make-props.py saves the pictures.
"""
import numpy as np

from pixels import blank, dot

WIDTH, HEIGHT = 256, 80


def waves(x, parts):
    """A sum of whole waves, which meets itself at the seam. Parts: (count, size, start)."""
    return sum(size * np.sin(2 * np.pi * count * x / WIDTH + start) for count, size, start in parts)


def peak_range(image, random, peaks, speeds=(0.5, 1, 1.5, 2.2), gullies=True):
    """Pointed mountains, sunlit from the left. Peaks: (middle, top row, colours)."""
    for peak, top, colours in peaks:
        ridge, side = 0.0, np.zeros(HEIGHT, int)
        for y in range(top, HEIGHT):  # the crest wanders down the middle of the mountain
            ridge += random.choice([-1, 0, 0, 1, 1]) * 0.8
            side[y] = round(ridge)
        left_edge = right_edge = 0.0
        for y in range(top, HEIGHT):
            left_edge += random.choice(speeds)
            right_edge += random.choice(speeds)
            for x in range(-round(left_edge), round(right_edge) + 1):
                lit = x < side[y]
                shades = colours["lit" if lit else "shade"]
                depth = (y - top + (x * 5 + y * 3) % 7 - 3) / colours.get("step", 24)
                # A few slanted gullies break up the big faces.
                wander = round(2 * np.sin(y * 0.45 + peak) + np.sin(y * 1.3))
                gully = gullies and (x + (y - top) * (0.8 if lit else -0.8) + wander + peak) % 23 < 2.6 and y > top + 7 and (y + peak + x // 9 * 5) % 17 < 11
                shades = colours["shade"] if lit and gully else colours["lit"] if gully and y % 11 < 6 else shades
                dot(image, (peak + x) % WIDTH, y, shades[min(len(shades) - 1, max(0, int(depth)))])


def hills(image, rows):
    """Low hills in front. Rows: ((dark, light), height of the line, waves)."""
    for shades, base, parts in rows:
        for x in range(WIDTH):
            top = base + waves(x, parts)
            for y in range(round(top), HEIGHT):
                dot(image, x, y, shades[1] if y < top + 2 or (x // 3 + y // 2 * 5) % 11 == 0 else shades[0])


def grassland():
    """Two ranges with green hills in front."""
    image, random = blank(WIDTH, HEIGHT), np.random.default_rng(5)
    far = {"lit": ["8fa0cf", "7e90c4"], "shade": ["6076b0", "5468a4"]}
    near = {"lit": ["c79b86", "a97f7c", "7f7391"], "shade": ["7a5f74", "5d5479", "4a4f80"]}
    peak_range(image, random, [(20, 30, far), (92, 22, far), (160, 34, far), (222, 24, far), (52, 12, near), (128, 30, near), (190, 6, near), (246, 36, near)])
    hills(image, [
        (("2f7d3a", "4a9e3c"), 66, ((3, 3.0, 0.5), (7, 1.5, 2.0), (19, 1.0, 1.0))),
        (("1f6330", "2f7d2f"), 73, ((2, 2.5, 3.0), (9, 1.3, 0.4), (23, 1.0, 2.0))),
    ])
    return image


# --- Desert -------------------------------------------------------------------

def mesa(image, random, middle, top, half, colours):
    """A flat-topped rock: level stripes, a steep cliff, then a slope of rubble."""
    left = right = half
    split = half * 0.35  # where the sunlit side ends
    cracks = {int(x): int(random.integers(0, 9)) for x in np.cumsum(random.choice([4, 6, 7, 9, 12], 12)) - half - 6}
    for y in range(top, HEIGHT):
        down = y - top
        cliff = (HEIGHT - 8 - top) * 0.6
        grow = random.choice([0, 0, 0, 1] if down < cliff else [1, 1, 2])
        left += grow
        right += random.choice([0, 0, 0, 1] if down < cliff else [1, 1, 2])
        split += random.choice([-1, 0, 0, 1])
        for x in range(-left, right + 1):
            lit = x < split
            band = colours["bands"][(down // 3 + (down // 7)) % len(colours["bands"])]
            colour = band[0] if lit else band[1]
            if down < 2:
                colour = colours["top"] if lit else band[0]
            # Upright cracks in the cliff only.
            elif down < cliff and x in cracks and (down + cracks[x]) % 13 < 8:
                colour = band[1] if lit else colours["crack"]
            elif down >= cliff and np.sin(x * 0.8 + y * 0.3) * np.sin(y * 1.7 + x * 0.25) > 0.55:  # rubble
                colour = band[1] if lit else colours["crack"]
            dot(image, (middle + x) % WIDTH, y, colour)


def dune(image, middle, top, left_slope, right_slope, colours):
    """A sand dune: a long sunlit side, a short dark one, and a crest that curls down between them."""
    light, lit, warm, shade, deep = colours
    for y in range(top, HEIGHT):
        down = y - top
        left, right = down * left_slope + down ** 1.35 * 0.35, down * right_slope + down ** 1.3 * 0.3
        crest = 5 * np.sin(down * 0.16) + down * 0.35
        for x in range(-round(left), round(right) + 1):
            if x < crest:
                colour = light if x > crest - 2 or x < -left + 2 else warm if round(y * 1.0 + 1.6 * np.sin(x * 0.13) + x * 0.12) % 6 == 0 and (x // 6 + y // 3) % 3 else lit
            else:
                colour = deep if (x - crest) > (right - crest) * 0.6 and (x + y) % 2 else shade
            dot(image, (middle + x) % WIDTH, y, colour)


def desert():
    """Far table mountains, red mesas, and dunes in front."""
    image, random = blank(WIDTH, HEIGHT), np.random.default_rng(15)
    far = {"top": "d3b3c4", "crack": "8d7da6", "bands": [("c3a3bb", "a08cb0"), ("b997b4", "9784ab")]}
    near = {"top": "f0b27c", "crack": "7a3f48", "bands": [("e0905c", "a85a50"), ("cf7a50", "95504c"), ("d98658", "a0564e"), ("bb6a4c", "874a4c")]}
    for middle, top, half in ((28, 30, 15), (118, 24, 22), (170, 34, 9)):
        mesa(image, random, middle, top, half, far)
    for middle, top, half in ((66, 14, 17), (92, 32, 6), (214, 20, 24)):
        mesa(image, random, middle, top, half, near)
    back = ["f8dca0", "ecc27c", "deb06a", "b98560", "a5745a"]
    front = ["ffe9b0", "f3cd84", "e4b86c", "c48f58", "b07d50"]
    for middle, top, left, right in ((10, 52, 1.6, 1.0), (140, 48, 1.9, 1.2)):
        dune(image, middle, top, left, right, back)
    for middle, top, left, right in ((78, 58, 2.2, 1.3), (200, 56, 2.4, 1.4), (250, 62, 2.0, 1.6)):
        dune(image, middle, top, left, right, front)
    for x in range(WIDTH):  # flat sand closes the gaps between the dunes
        for y in range(round(75 + waves(x, ((3, 1.2, 1.0), (8, 0.8, 0.0)))), HEIGHT):
            dot(image, x, y, "f3cd84" if (x + y * 3) % 13 else "e4b86c")
    return image


# --- Frozen peaks -------------------------------------------------------------

def firs(image, places, colours):
    """Tiny snowy firs. Places: (middle, ground row, height)."""
    dark, snow = colours
    for middle, ground, height in places:
        for i in range(height):
            half = 0 if i > height - 3 else i // 3 + (i % 3 == 2)  # three branches and a stem
            for x in range(-half, half + 1):
                dot(image, (middle + x) % WIDTH, ground - height + i, snow if (x <= 0 and i % 3 == 2 and i < height - 2) or i == 0 else dark)


def frozen():
    """Sharp white peaks over blue ones, snow fields with firs in front."""
    image, random = blank(WIDTH, HEIGHT), np.random.default_rng(29)
    far = {"lit": ["c9dcf4", "b2caec"], "shade": ["8fabdc", "829fd4"]}
    near = {"lit": ["ffffff", "e4effb", "bcd2ee"], "shade": ["8aa6d6", "6d8ac2", "5873b0"], "step": 20}
    steep = (0.3, 0.6, 1, 1.6)
    peak_range(image, random, [(8, 26, far), (78, 18, far), (146, 24, far), (232, 16, far)], steep)
    peak_range(image, random, [(40, 8, near), (106, 26, near), (178, 3, near), (208, 28, near), (254, 34, near)], steep)
    firs(image, [(x, 71, 9 + x * 7 % 5) for x in (6, 15, 60, 69, 76, 126, 135, 188, 196, 241)], ("4d74a4", "d6e6f8"))
    hills(image, [(("cfe0f4", "f4faff"), 68, ((3, 2.5, 1.5), (7, 1.2, 0.0)))])
    firs(image, [(x, 77, 11 + x * 5 % 6) for x in (28, 37, 92, 101, 109, 160, 168, 220, 229)], ("2c5277", "f4faff"))
    hills(image, [(("e6f0fb", "ffffff"), 75, ((2, 1.8, 2.5), (9, 0.9, 1.0)))])
    return image


# --- Fungal jungle ------------------------------------------------------------

def canopy(image, random, base, parts, colours, size):
    """A forest seen from far away: round tree tops, each lit from the top left."""
    dark, middle, light = colours
    for row in range(5):
        for x in range(0, WIDTH, size):
            cx = x + int(random.integers(0, size))
            cy = base + waves(cx, parts) + row * size * 0.8 + random.uniform(-1.5, 1.5)
            radius = size * random.uniform(0.65, 1.0)
            for dy in range(-size, size + 1):
                for dx in range(-size, size + 1):
                    if np.hypot(dx, dy * 1.2) < radius:
                        slope = (dx * 0.7 + dy) / radius
                        dot(image, (cx + dx) % WIDTH, round(cy + dy), light if slope < -0.55 else middle if slope < 0.2 else dark)
    for x in range(WIDTH):
        for y in range(HEIGHT - 1, round(base + waves(x, parts) + size), -1):
            if not image.getpixel((x, y))[3]:
                dot(image, x, y, dark)


def mist(image, height, thick, parts, colour):
    """A bank of mist: solid in the middle, broken up in a pattern above and below."""
    for x in range(WIDTH):
        middle = height + waves(x, parts)
        reach = thick * (0.65 + 0.35 * np.sin(2 * np.pi * 2 * x / WIDTH + height))
        for y in range(HEIGHT):
            away = abs(y - middle) / max(1, reach)
            if away < 0.45 or (away < 0.8 and (x + y) % 2 == 0) or (away < 1.1 and x % 4 == y % 2 * 2 and y % 2 == 0):
                if image.getpixel((x, y))[3]:
                    dot(image, x, y, colour)


def jungle():
    """Steep green towers of rock standing in mist, over a sea of tree tops."""
    image, random = blank(WIDTH, HEIGHT), np.random.default_rng(38)
    far, near = ("8cc4c4", "78b2b8", "68a2ac"), ("5fae8c", "47967c", "357f70")
    for towers, colours in ((((22, 24, 17), (98, 16, 20), (164, 28, 16), (236, 20, 18)), far), (((58, 12, 21), (134, 30, 18), (198, 8, 23), (252, 36, 14)), near)):
        for middle, top, half in towers:
            for y in range(top, HEIGHT):
                share = min(1, (y - top + 0.6) / (half * 1.7))
                wide = half * np.sin(np.arccos(1 - share)) ** 0.9 + (y - top) * 0.12
                left, right = (round(wide + 1.3 * np.sin(y * speed + middle)) for speed in (0.7, 0.9))
                for x in range(-left, right + 1):
                    slope = x / max(1, wide) + 0.25 * np.sin(y * 0.5 + x * 0.6 + middle)
                    leaf = np.sin(x * 0.9 + y * 0.45) * np.sin(y * 1.1 - x * 0.35 + middle) > 0.45  # clumps of leaves
                    dot(image, (middle + x) % WIDTH, y, colours[max(0, min(2, (0 if slope < -0.25 else 1 if slope < 0.45 else 2) + (1 if leaf else 0)))])
        if colours is far:
            mist(image, 60, 9, ((2, 3, 1.0), (5, 1, 0.0)), "c4e6e2")
    mist(image, 56, 8, ((3, 3, 2.0), (4, 1.5, 1.0)), "b4dfd2")
    canopy(image, random, 62, ((3, 2.0, 0.5), (5, 1.5, 1.0)), ("1f6b4a", "2f8a4e", "5cb458"), 7)
    mist(image, 70, 3, ((2, 2, 4.0), (7, 1, 1.0)), "8fd0b0")
    canopy(image, random, 73, ((2, 1.5, 2.0), (7, 1.0, 0.0)), ("124a30", "1d6b38", "3f9a3c"), 8)
    return image


HORIZONS = {"desert": desert, "frozen": frozen, "jungle": jungle}
