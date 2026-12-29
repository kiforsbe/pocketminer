"""Small helpers shared by the Python art scripts in this folder.

A picture is a Pillow RGBA image where every pixel is solid or fully clear.
Colours are written as "rrggbb"; None means transparent.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = Path(__file__).resolve().parents[2] / "assets"

# Wood and iron are shared by everything built by people, so it all matches.
# Order: outline, dark, middle, light, highlight.
WOOD = ["1e0d0a", "6b3212", "a55a1a", "d57f22", "f5ad48"]
DARK_WOOD = ["140a10", "2b1a1c", "3b2422", "4c2f28", "603c2e"]
IRON = ["0d0e1a", "3e4560", "717a96", "a5aec4", "e6ebf5"]


def rgba(colour):
    if colour is None:
        return (0, 0, 0, 0)
    return tuple(int(colour[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def blank(width, height, colour=None):
    return Image.new("RGBA", (width, height), rgba(colour))


def rect(image, x, y, width, height, colour):
    """Fills a rectangle; parts outside the picture are ignored."""
    image.paste(rgba(colour), (x, y, x + width, y + height))


def dot(image, x, y, colour):
    if 0 <= x < image.width and 0 <= y < image.height:
        image.putpixel((x, y), rgba(colour))


def ascii_art(rows, colours):
    """Turns text rows into a picture. Characters not in `colours` are clear."""
    image = blank(max(map(len, rows)), len(rows))
    for y, row in enumerate(rows):
        for x, char in enumerate(row):
            if char in colours:
                dot(image, x, y, colours[char])
    return image


def beam(image, x, y, width, height, wood=WOOD, seed=1, vertical=None, outline=True):
    """A plank or post with grain: light on the top and left, dark below and right."""
    random = np.random.default_rng(seed)
    if vertical is None:
        vertical = height > width
    edge, dark, middle, light, shine = wood
    rect(image, x, y, width, height, edge if outline else middle)
    # Along a repeating direction the outline is left off, so pieces join up.
    if vertical:
        left, top, wide, tall = x + 1, y, width - 2, height
    else:
        left, top, wide, tall = x, y + 1, width, height - 2
    rect(image, left, top, wide, tall, middle)
    if vertical:
        rect(image, left, top, 1, tall, shine)
        rect(image, left + 1, top, max(1, wide // 3), tall, light)
        rect(image, left + wide - 1, top, 1, tall, dark)
        for _ in range(max(1, wide * tall // 40)):
            length = int(random.integers(3, 8))
            gx, gy = left + int(random.integers(1, max(2, wide - 1))), top + int(random.integers(0, max(1, tall - length)))
            rect(image, gx, gy, 1, length, dark if gx > left + wide // 3 else middle)
    else:
        rect(image, left, top, wide, 1, shine)
        rect(image, left, top + 1, wide, max(1, tall // 3), light)
        rect(image, left, top + tall - 1, wide, 1, dark)
        for _ in range(max(1, wide * tall // 40)):
            length = int(random.integers(3, 8))
            gx, gy = left + int(random.integers(0, max(1, wide - length))), top + int(random.integers(1, max(2, tall - 1)))
            rect(image, gx, gy, length, 1, dark if gy > top + tall // 3 else middle)


def bolt(image, x, y, size=6):
    """A square iron plate with a round bolt in the middle."""
    edge, dark, middle, light, shine = IRON
    rect(image, x, y, size, size, edge)
    rect(image, x + 1, y + 1, size - 2, size - 2, middle)
    rect(image, x + 1, y + 1, size - 2, 1, light)
    rect(image, x + 1, y + 1, 1, size - 2, light)
    centre = size // 2 - 1
    rect(image, x + centre, y + centre, 2, 2, edge)
    dot(image, x + centre, y + centre, shine)


def outline(image, colour):
    """Adds a one-pixel outline around everything solid, inside the picture."""
    solid = np.array(image)[..., 3] > 0
    grown = solid.copy()
    grown[1:] |= solid[:-1]
    grown[:-1] |= solid[1:]
    grown[:, 1:] |= solid[:, :-1]
    grown[:, :-1] |= solid[:, 1:]
    pixels = np.array(image)
    pixels[grown & ~solid] = rgba(colour)
    return Image.fromarray(pixels)


def save(image, name):
    """Saves below assets/ after checking that no pixel is half transparent."""
    pixels = np.array(image)
    alpha = set(np.unique(pixels[..., 3]))
    if not alpha <= {0, 255}:
        raise ValueError(f"{name} has half-transparent pixels")
    pixels[pixels[..., 3] == 0] = 0
    path = ASSETS / name
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(pixels).save(path, optimize=True)
    print(f"{name}: {image.width}x{image.height}")
