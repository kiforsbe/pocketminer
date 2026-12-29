"""Makes the seamless rock textures of every region: 128x128, joined on all sides.

A texture is a wall of stones, described by a plain dictionary ("layer"):
  mortar  two colours between the stones, in shadow and lit
  stone   five stone colours from dark to light
  wide    how much wider than tall the stones are
  count   how many stones there are
  round   how rounded they are (2 = round, 5 and more = square)
  seed    fixes every random choice, so the result is always the same
and optionally:
  wallDark  how far the back wall sinks into the dark (0 to 1); pale rock needs more
  wave    pixels by which the rows of stones bend up and down
  gap     width of the joints
  calm    no pale stones: in a dark or shiny rock they would show up as a grid
  magma, routes, glow   glowing seams: three colours, where they run, how rarely they are bright
  detail  a list of (function, settings) from the bottom half of this file.
          They give each kind of rock its own character.

This file only makes pictures. The layers themselves are listed in make-tiles.py.
"""
import heapq

import numpy as np
from PIL import Image

from pixels import blank, rgba

SIZE = 128  # one rock texture; it repeats in both directions


def wrapped(delta):
    """Distance on a surface whose edges are joined, which is what hides the seam."""
    return (delta + SIZE / 2) % SIZE - SIZE / 2


def bent_grid(layer):
    """The middle of every pixel. A whole number of waves bends the rows and still joins up."""
    ys, xs = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    if "wave" in layer:
        ys = ys + layer["wave"] * (np.sin(xs * 2 * np.pi / SIZE) + 0.5 * np.sin(xs * 6 * np.pi / SIZE + 1))
    return ys, xs


def cobbles(layer):
    """Returns the stone number of every pixel (-1 = mortar) and the stone centres."""
    random = np.random.default_rng(layer["seed"])
    count, wide, power = layer["count"], layer["wide"], layer["round"]
    ys, xs = bent_grid(layer)
    points = random.random((count, 2)) * SIZE
    weight = random.choice([0.72, 0.9, 1.0, 1.15, 1.3], count)
    for step in range(7):
        dx = np.abs(wrapped(xs[..., None] - points[:, 0])) / wide ** 0.5
        dy = np.abs(wrapped(ys[..., None] - points[:, 1])) * wide ** 0.5
        distance = (dx ** power + dy ** power) ** (1 / power) / weight
        order = np.argsort(distance, axis=-1)
        nearest = order[..., 0]
        if step == 6:
            break
        # Move every stone to the middle of its area, so sizes even out.
        for i in range(count):
            mine = nearest == i
            if mine.any():
                points[i, 0] = (points[i, 0] + wrapped(xs[mine] - points[i, 0]).mean()) % SIZE
                points[i, 1] = (points[i, 1] + wrapped(ys[mine] - points[i, 1]).mean()) % SIZE
    first = np.take_along_axis(distance, order[..., :1], -1)[..., 0]
    second = np.take_along_axis(distance, order[..., 1:2], -1)[..., 0]
    third = np.take_along_axis(distance, order[..., 2:3], -1)[..., 0]
    # Mortar is where two stones are equally near, and wider where three meet.
    gap = second - first
    mortar = (gap < layer.get("gap", 1.15)) | ((third - first) < (1.7 if "magma" in layer else 2.6 * layer.get("gap", 1.15) / 1.15))
    return np.where(mortar, -1, nearest), points


def joint_route(joints, start, end, random):
    """The easiest way along the joints from one point to another, as (x, y) pixels."""
    spots = [(int(x), int(y)) for y, x in np.argwhere(joints)]
    nearest = lambda goal: min(spots, key=lambda p: wrapped(p[0] - goal[0]) ** 2 + wrapped(p[1] - goal[1]) ** 2)
    first, last = nearest(start), nearest(end)
    effort = random.uniform(1, 4, joints.shape)
    best, came_from, queue = {first: 0}, {}, [(0, first)]
    while queue:
        cost, (x, y) = heapq.heappop(queue)
        if (x, y) == last:
            break
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            following = ((x + dx) % SIZE, (y + dy) % SIZE)
            total = cost + effort[following[1], following[0]]
            if joints[following[1], following[0]] and total < best.get(following, np.inf):
                best[following], came_from[following] = total, (x, y)
                heapq.heappush(queue, (total, following))
    route = [last]
    while route[-1] in came_from:
        route.append(came_from[route[-1]])
    return route[::-1]


MAGMA_ROUTES = (((14, 22), (70, 58)), ((104, 74), (88, 122)), ((38, 98), (52, 112)))


def rock(layer):
    """One texture as a picture."""
    stones, points = cobbles(layer)
    random = np.random.default_rng(layer["seed"] + 1)
    count = len(points)
    tone = random.choice([1, 1, 2, 2, 2, 2, 3], count)  # most stones share the middle tone
    if layer.get("calm"):
        tone = np.minimum(tone, 2)
    pixels = np.zeros((SIZE, SIZE, 4), np.uint8)
    solid = stones >= 0
    near = lambda dx, dy: np.roll(stones, (-dy, -dx), (0, 1))  # the pixel at an offset, wrapping round
    ys, xs = bent_grid(layer)
    shade = tone[stones].astype(int)
    # A slow slope across each stone makes it bulge: lighter top left, darker bottom right.
    across = wrapped(xs - points[stones, 0]) + 1.3 * wrapped(ys - points[stones, 1])
    shade += (across < -5.5).astype(int) - (across > 6.0).astype(int)
    above, left = near(0, -1) != stones, near(-1, 0) != stones
    below, right = near(0, 1) != stones, near(1, 0) != stones
    lit = above | (left & (across < 0))
    shade[lit & ~below & ~right] += 1
    shade[below | (right & ~above)] -= 1
    # A few short chips keep big stones from looking like plastic.
    for _ in range(count):
        x, y = random.integers(0, SIZE, 2)
        for i in range(int(random.integers(2, 4))):
            shade[(y + (i == 2)) % SIZE, (x + i) % SIZE] -= 1
    surface = {"stones": stones, "points": points, "solid": solid, "near": near, "shade": shade, "pixels": pixels, "xs": xs, "ys": ys}
    details = [(change, settings, np.random.default_rng(layer["seed"] + 100 + i)) for i, (change, settings) in enumerate(layer.get("detail", []))]
    for change, settings, dice in details:
        if change in RELIEF:  # these only make the stone lighter or darker
            change(surface, dice, **settings)
    shade = np.clip(shade, 0, 4)
    for level, colour in enumerate(layer["stone"]):
        pixels[solid & (shade == level)] = rgba(colour)
    # Mortar right below a stone lies in its shadow.
    shadow = near(0, -1) >= 0
    pixels[~solid] = rgba(layer["mortar"][1])
    pixels[~solid & shadow] = rgba(layer["mortar"][0])
    if "magma" in layer:
        # Faint seams that follow the joints on long, bending routes. Few and
        # uneven, because anything striking shows up as a grid every 128 pixels.
        faint, warm, bright = layer["magma"]
        for start, end in layer.get("routes", MAGMA_ROUTES):
            route = joint_route(~solid, start, end, random)
            for step, (x, y) in enumerate(route):
                fade = min(step, len(route) - 1 - step)  # cold at both ends
                hot = fade > 8 and (step // 6) % layer.get("glow", 4) == 1
                pixels[y, x] = rgba(bright if hot else warm if fade > 3 else faint)
    for change, settings, dice in details:
        if change not in RELIEF:
            change(surface, dice, **settings)
    return Image.fromarray(pixels)


def mix(colour, other, amount):
    a, b = rgba(colour), rgba(other)
    return "".join(f"{round(p + (q - p) * amount):02x}" for p, q in zip(a[:3], b[:3]))


def wall_layer(layer):
    """The same kind of rock for the back of a cave: darker, cooler and flatter."""
    tint = "0b0b1c"
    stone = [mix(c, layer["stone"][1], 0.55) for c in layer["stone"]]
    return {
        **{k: v for k, v in layer.items() if k != "magma"},
        "stone": [mix(c, tint, layer.get("wallDark", 0.66)) for c in stone],
        "mortar": [mix(c, tint, 0.72) for c in layer["mortar"]],
        "seed": layer["seed"] + 500,
        # Glowing things would look like ore in a cave, so the back wall has none.
        **({"detail": [(change, darker(settings, tint)) for change, settings in layer["detail"] if change not in GLOWING]} if "detail" in layer else {}),
    }


def darker(settings, tint):
    """The settings of a detail with its colours sunk into the dark like the rest of the wall."""
    return {key: [mix(colour, tint, 0.84) for colour in value] if key == "colours" else value for key, value in settings.items()}


def stack(pictures):
    sheet = blank(SIZE, SIZE * len(pictures))
    for i, picture in enumerate(pictures):
        sheet.paste(picture, (0, i * SIZE))
    return sheet


# --- Details that change the relief of the stone --------------------------------

def beds(surface, dice, lines=9, strength=1, broken=0.3):
    """Thin level lines right across the stones: rock that was laid down in layers."""
    shade, ys = surface["shade"], surface["ys"]
    for _ in range(lines):
        height, start = dice.random() * SIZE, dice.random() * 6.28
        for x in range(SIZE):
            wander = 1.6 * np.sin(x * 2 * np.pi * 2 / SIZE + start) + np.sin(x * 2 * np.pi * 5 / SIZE + start * 2)
            if (np.sin(x * 2 * np.pi * 3 / SIZE + start * 3) + 1) / 2 < broken:
                continue
            y = int(height + wander) % SIZE
            shade[y, x] -= strength
            shade[(y + 1) % SIZE, x] += strength


def pits(surface, dice, amount=60):
    """Small holes worn by the wind: dark inside, lit on the lower rim."""
    shade, solid = surface["shade"], surface["solid"]
    for _ in range(amount):
        x, y = dice.integers(0, SIZE, 2)
        width, height = dice.choice([2, 3, 3, 4]), dice.choice([1, 2, 2])
        area = np.ix_(np.arange(y - 1, y + height + 2) % SIZE, np.arange(x - 1, x + width + 1) % SIZE)
        if not solid[area].all():
            continue  # only in the middle of a stone, or the edge looks chewed
        for i in range(width):
            for j in range(height):
                if not (height > 1 and i in (0, width - 1) and j == (0 if i else height - 1)):
                    shade[(y + j) % SIZE, (x + i) % SIZE] = 0
            shade[(y + height) % SIZE, (x + i) % SIZE] += 1


def polish(surface, dice, share=0.6):
    """Slanted bands of light across a stone, as on glass or ice."""
    stones, points, shade, solid = (surface[key] for key in ("stones", "points", "shade", "solid"))
    count = len(points)
    shift, shiny = dice.integers(-4, 4, count)[stones], (dice.random(count) < share)[stones]
    slant = wrapped(surface["xs"] - points[stones, 0]) + wrapped(surface["ys"] - points[stones, 1]) - shift
    shade[solid & shiny & (np.abs(slant) < 1.6)] += 2
    shade[solid & shiny & (np.abs(slant - 5) < 0.9)] += 1


# --- Details painted over the stone ---------------------------------------------

def caps(surface, dice, colours, share=0.6, deep=3):
    """Snow or moss on top of the stones. Colours: light, middle, dark lower edge."""
    stones, solid, pixels = surface["stones"], surface["solid"], surface["pixels"]
    covered = np.where(dice.random(len(surface["points"])) < share, dice.integers(1, deep + 1, len(surface["points"])), 0)
    ripple = np.round(np.sin(np.arange(SIZE) * 2 * np.pi * 9 / SIZE) + np.sin(np.arange(SIZE) * 2 * np.pi * 14 / SIZE + 2)).astype(int)
    depth = np.zeros((SIZE, SIZE), int)  # how many pixels of the same stone lie above
    for step in range(1, 8):
        same = np.ones((SIZE, SIZE), bool)
        for up in range(1, step + 1):
            same &= np.roll(stones, up, 0) == stones
        depth[same] = step
    thick = np.where(covered[stones] > 0, covered[stones] + ripple[None, :], 0)
    on = solid & (depth < thick)
    light, middle, dark = colours
    pixels[on] = rgba(middle)
    # On a slanted left or right edge every pixel is a top one; only level tops catch the light.
    level = (np.roll(stones, 1, 1) == stones) & (np.roll(stones, -1, 1) == stones)
    on &= level | (depth > 0)
    pixels[on & (depth == 0)] = rgba(light)
    pixels[on & (depth == thick - 1) & (depth > 0)] = rgba(dark)


def sand(surface, dice, colours, ribbons):
    """Wavy beds of loose sand between the stones: (height, thickness) each, light to dark."""
    pixels = surface["pixels"]
    light, middle, dark, edge = colours
    for number, (height, thick) in enumerate(ribbons):
        for x in range(SIZE):
            turn = x * 2 * np.pi / SIZE
            top = height + 3 * np.sin(turn * 2 + number * 2) + 1.4 * np.sin(turn * 5 + number)
            bottom = top + thick + 2.2 * np.sin(turn * 3 + number * 3 + 1)
            for y in range(round(top), round(bottom) + 1):
                # Ripples inside follow the upper side.
                line = round(y - top + 1.2 * np.sin(turn * 7 + number)) % 6
                colour = light if y == round(top) else edge if y == round(bottom) else dark if line == 5 and (x // 5 + number) % 4 else middle
                if colour == middle and dice.random() < 0.05:
                    colour = light if dice.random() < 0.5 else dark
                pixels[y % SIZE, x] = rgba(colour)


def roots(surface, dice, colours, strands):
    """Roots that wind down through the earth and get thinner. Colours: light, middle, outline.

    Strands: (x, y, length, thickness, lean), lean being pixels sideways per pixel down.
    """
    pixels = surface["pixels"]
    light, middle, edge = colours
    body = {}  # pixel -> colour, laid down after the outline so that crossings stay clean
    for x, y, length, thick, lean in strands:
        turn = dice.random() * 6.28
        for i in range(length):
            wander = 3.2 * np.sin(i * 0.17 + turn) + 1.3 * np.sin(i * 0.41 + turn * 2)
            wide = max(1, round(thick * (1 - i / length) + 0.4))
            left = round(x + lean * i + wander - wide / 2)
            for dx in range(wide):
                body[(left + dx) % SIZE, (y + i) % SIZE] = light if dx == 0 and wide > 1 else middle
            if i % 13 == 9 and wide > 1:  # a hair root
                side = 1 if i % 2 else -1
                for step in range(1, 5):
                    body[(left + (wide if side > 0 else 0) + side * step) % SIZE, (y + i + step // 2) % SIZE] = middle
    for x, y in body:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            pixels[(y + dy) % SIZE, (x + dx) % SIZE] = rgba(edge)
    for (x, y), colour in body.items():
        pixels[y, x] = rgba(colour)


def lichen(surface, dice, colours, amount=26):
    """Flat round spots of moss in two greens, a few pixels wide, only on stone."""
    pixels, solid = surface["pixels"], surface["solid"]
    for _ in range(amount):
        x, y, size = dice.integers(0, SIZE), dice.integers(0, SIZE), dice.uniform(1.2, 3.2)
        for dy in range(-3, 4):
            for dx in range(-4, 5):
                at = (y + dy) % SIZE, (x + dx) % SIZE
                if solid[at] and np.hypot(dx * 0.8, dy) < size + dice.uniform(-0.6, 0.3):
                    pixels[at] = rgba(colours[0] if dx + dy < 0 else colours[1])


def glints(surface, dice, colours, amount=14, stars=3):
    """Tiny crystals in the rock. Colours: faint, bright. Few, or they look like ore."""
    pixels, solid = surface["pixels"], surface["solid"]
    faint, bright = colours
    for number in range(amount):
        x, y = dice.integers(0, SIZE, 2)
        if number < stars:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                pixels[(y + dy) % SIZE, (x + dx) % SIZE] = rgba(faint)
            pixels[y, x] = rgba(bright)
        elif solid[y, x]:
            pixels[y, x] = rgba(bright if number % 4 == 0 else faint)
            pixels[(y + 1) % SIZE, (x - 1) % SIZE] = rgba(faint)


def spores(surface, dice, colours, groups=9):
    """Loose groups of glowing dots along the joints. Colours: faint, bright."""
    pixels = surface["pixels"]
    spots = np.argwhere(~surface["solid"])
    for y, x in spots[dice.integers(0, len(spots), groups)]:
        for number in range(int(dice.integers(3, 6))):
            dx, dy = (0, 0) if number == 0 else dice.integers(-6, 7, 2)
            pixels[(y + dy) % SIZE, (x + dx) % SIZE] = rgba(colours[1] if number == 0 else colours[0])
        pixels[(y + 1) % SIZE, x] = rgba(colours[0])


RELIEF = {beds, pits, polish}
GLOWING = {glints, spores}
