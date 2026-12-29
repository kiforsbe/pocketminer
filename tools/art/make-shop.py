"""The treasure chests, and everything in the shop that is drawn large.

Run: python tools/art/make-shop.py [chest] [goods] [keeper] [lantern] [counter]     (nothing named: all)
After `goods` run python tools/art/make-monsters.py shop: it adds the eleventh thing, the heart.

The screen is 640x360 and enlarged as a whole, so everything has to be drawn at the
size it is shown. These replace pictures that the shop used to draw at double size.
The goods and the shopkeeper come from generated pictures on flat magenta in
tools/art/source. Everything else is drawn here.
"""
import sys
from importlib import import_module
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import IRON, WOOD, blank, dot, rect, rgba, save

SOURCE = Path(__file__).resolve().parent / "source"
background_mask = import_module("snap-figures").background_mask


# --- Chests in the mine -------------------------------------------------------

# Each look: outline, dark, middle, light, shine. A bit redder than the ladders' wood.
CHEST_WOOD = ["160a0a", "6b2c12", "a34e18", "cf7422", "f3a848"]
CHEST_GOLD = ["1c0c06", "8f4c0a", "d98e12", "fcc42c", "fff2a0"]
BRASS = ["1c0c06", "a8640a", "eea81c", "ffdc48", "fff6bc"]
GLOW = ["5a2408", "9a4a0c", "dc8a18", "ffc838", "ffe97c"]  # inside, from the top down
RUBY = ["5c0a1c", "b41830", "ee3c4c", "ffb4b0"]
LEFT, WIDE = 2, 28  # the chest inside its cell of 32


def band(image, x, top, bottom, look, gold):
    """An upright strap of 4 pixels, lit from the left, with a rivet near each end."""
    edge, dark, middle, light, shine = look
    for i, colour in enumerate((light, middle, middle if gold else dark, dark if gold else edge)):
        rect(image, x + i, top, 1, bottom - top + 1, colour)
    for y in {top + 1, bottom - 1}:
        dot(image, x + 1, y, shine)
        dot(image, x + 2, y, dark if gold else edge)


def chest_body(image, wood, metal, gold):
    """The box, rows 13 to 23. It is the same whether the chest is open or closed."""
    edge, dark, middle, light, shine = wood
    x = LEFT
    rect(image, x, 13, WIDE, 11, edge)
    rect(image, x + 1, 14, WIDE - 2, 1, shine)
    rect(image, x + 1, 15, WIDE - 2, 1, middle)
    rect(image, x + 1, 17, WIDE - 2, 6, middle)
    rect(image, x + 1, 17, WIDE - 2, 1, light)
    if gold:  # two sunk panels with a bright lower edge
        for px in (x + 6, x + 17):
            rect(image, px, 18, 5, 4, dark)
            rect(image, px + 1, 19, 4, 3, middle)
            rect(image, px + 1, 21, 4, 1, light)
            dot(image, px + 2, 19, shine)
    else:
        rect(image, x + 1, 20, WIDE - 2, 1, dark)  # the gap between two planks
        rect(image, x + 1, 21, WIDE - 2, 1, light)
        for gx, gy in ((10, 18), (11, 18), (17, 19), (18, 19), (12, 22), (16, 22), (17, 22)):
            dot(image, x + gx, gy, dark)
    for px in (x + 1, x + WIDE - 5):  # iron at both ends
        band(image, px, 17, 22, metal, gold)


def lock(image, gold):
    """In the middle, over the rim: a brass plate with a keyhole, or a ruby."""
    edge, dark, middle, light, shine = BRASS
    x, y = LEFT + 10, 11
    rect(image, x + 1, y, 6, 10, edge)
    rect(image, x, y + 1, 8, 8, edge)
    rect(image, x + 1, y + 1, 6, 8, middle)
    rect(image, x + 1, y + 1, 6, 1, shine)
    rect(image, x + 1, y + 1, 1, 7, light)
    rect(image, x + 2, y + 8, 5, 1, dark)
    rect(image, x + 6, y + 3, 1, 6, dark)
    if gold:
        deep, red, bright, glint = RUBY
        rect(image, x + 2, y + 2, 4, 6, deep)
        rect(image, x + 2, y + 3, 4, 4, red)
        rect(image, x + 3, y + 2, 2, 6, red)
        rect(image, x + 2, y + 3, 2, 3, bright)
        dot(image, x + 3, y + 2, bright)
        rect(image, x + 2, y + 3, 2, 1, glint)
        rect(image, x + 4, y + 6, 2, 1, deep)
        for cx, cy in ((x + 2, y + 2), (x + 5, y + 2), (x + 2, y + 7), (x + 5, y + 7)):
            dot(image, cx, cy, dark)
    else:
        rect(image, x + 3, y + 3, 2, 4, edge)
        rect(image, x + 2, y + 3, 4, 2, edge)


def rounded(image, top, insets, colours, edge):
    """Rows that get wider downwards: `insets` pixels are missing on both sides."""
    for i, (inset, colour) in enumerate(zip(insets, colours)):
        rect(image, LEFT + inset, top + i, WIDE - 2 * inset, 1, edge)
        if i:
            # The outline runs up to where the row above starts, so it stays closed.
            rim = max(1, insets[i - 1] - inset)
            rect(image, LEFT + inset + rim, top + i, WIDE - 2 * (inset + rim), 1, colour)


def chest(gold, opened):
    image = blank(32, 24)
    wood, metal = (CHEST_GOLD, CHEST_GOLD) if gold else (CHEST_WOOD, IRON)
    edge, dark, middle, light, shine = wood
    straps = (LEFT + 5, LEFT + WIDE - 9)
    if not opened:  # a barrel lid, rows 4 to 12
        rows = [edge, shine, light, light, dark, light, middle, middle, dark]
        rounded(image, 4, [5, 3, 2, 1, 1, 0, 0, 0, 0], rows, edge)
        for x in straps:
            band(image, x, 5, 12, metal, gold)
        rect(image, LEFT + 3, 7, 2, 1, shine)  # the light catches the shoulder
    else:  # the lid stands up behind: its rim frames the glow, rows 0 to 12
        rows = [edge, shine, light, middle] + [middle] * 9
        rounded(image, 0, [5, 3, 2, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1], rows, edge)
        for x in straps:
            band(image, x, 1, 3, metal, gold)
        rect(image, LEFT + 1, 5, 1, 5, light)
        rect(image, LEFT + WIDE - 2, 5, 1, 5, dark)
        rect(image, LEFT + 3, 4, WIDE - 6, 9, edge)
        rect(image, LEFT + 2, 5, WIDE - 4, 8, edge)
        for y in range(5, 13):
            rect(image, LEFT + 3, y, WIDE - 6, 1, GLOW[min(4, (y - 4) * 4 // 5)])
        # The heap, from back to front: round coins with a bright top and a dark foot.
        for x, y in ((9, 8), (5, 9), (14, 9), (1, 10), (9, 10), (18, 10)):
            x += LEFT + 2
            rect(image, x - 1, y + 1, 7, 2, BRASS[1])
            rect(image, x, y, 5, 1, BRASS[1])
            rect(image, x + 1, y, 3, 1, BRASS[4])
            rect(image, x, y + 1, 5, 1, BRASS[3])
            rect(image, x, y + 2, 5, 1, BRASS[1])
            rect(image, x + 1, y + 2, 2, 1, BRASS[2])
        if gold:
            for x, y, deep, bright in ((6, 8, "0c5a34", "3cd878"), (12, 7, "123a9c", "4c9cff"), (18, 8, "5a1c94", "c070f8")):
                x += LEFT
                rect(image, x, y + 1, 4, 2, deep)
                rect(image, x + 1, y, 2, 4, deep)
                rect(image, x, y + 1, 3, 1, bright)
                dot(image, x + 1, y, bright)
                dot(image, x + 1, y + 1, "f4fbff")
    chest_body(image, wood, metal, gold)
    lock(image, gold)
    return image


def chests():
    """Wooden closed, wooden open, golden closed, golden open; each stands on row 23."""
    sheet = blank(128, 24)
    for i, (gold, opened) in enumerate(((False, False), (False, True), (True, False), (True, True))):
        sheet.alpha_composite(chest(gold, opened), (i * 32, 0))
    return sheet


# --- Generated pictures into real pixels --------------------------------------

OUTLINE = "140a10"


def cut_out(name, box):
    """One figure of a generated picture without its empty margin, and where it is solid."""
    pixels = np.array(Image.open(SOURCE / f"{name}.png").convert("RGBA").crop(box))
    solid = ~background_mask(pixels, (255, 0, 255))
    rows, columns = np.nonzero(solid.any(1))[0], np.nonzero(solid.any(0))[0]
    area = np.s_[rows[0]:rows[-1] + 1, columns[0]:columns[-1] + 1]
    return pixels[area][..., :3], solid[area]


def snapped(pixels, solid, width, height, colours, purple=False):
    """Exactly width x height real pixels with few colours and hard edges.

    Works like painting() in make-props.py: the steps of the generated picture are not
    quite even, so every pixel takes the colour of the patch under it that is closest to
    all the others. Nearly always that is the commonest one, and never a blend.
    `purple`: the figure wears purple, so only a very strong magenta tint is taken off.
    """
    flat = Image.fromarray(pixels[solid][None])  # the background must not use up colours
    flat = flat.quantize(colours, Image.Quantize.MAXCOVERAGE, kmeans=3, dither=Image.Dither.NONE)
    palette = np.array(flat.getpalette()).reshape(-1, 3)[:colours].astype(int)
    # Edges blended with the magenta behind them: dark ones are outline, light ones lose the tint.
    # (Real purple has much more blue than red and dark red much more red than blue.)
    for colour in palette:
        limit = colour.max() * 0.5 if purple else 12
        if min(colour[0], colour[2]) - colour[1] > limit and colour[2] * 0.8 < colour[0] < colour[2] * 1.7:
            if colour.sum() < 200:
                colour[:] = rgba(OUTLINE)[:3]
            else:
                colour[1] = min(colour[0], colour[2])
    numbers = np.zeros(solid.shape, int)
    numbers[solid] = np.array(flat)[0]
    distance = ((palette[:, None].astype(float) - palette[None]) ** 2).sum(2)
    across = np.linspace(0, solid.shape[1], width + 1).round().astype(int)
    down = np.linspace(0, solid.shape[0], height + 1).round().astype(int)
    result = np.zeros((height, width, 4), np.uint8)
    for y in range(height):
        for x in range(width):
            area = np.s_[down[y]:down[y + 1], across[x]:across[x + 1]]
            if solid[area].mean() >= 0.5:
                patch = numbers[area][solid[area]]
                best = distance[patch][:, patch].sum(1).argmin()
                result[y, x] = (*palette[patch[best]], 255)
    return Image.fromarray(result)


# --- Goods on the shelf -------------------------------------------------------

# In shop order: source picture, the part of it, size in real pixels. One block of the
# generated pictures is about 8 of their pixels, so these sizes keep blocks whole
# where the figure allows it.
GOODS = [
    ("shop-goods-a", (0, 0, 460, 724), (46, 46)),  # pickaxe
    ("shop-goods-a", (460, 0, 860, 724), (36, 47)),  # coffee
    ("shop-goods-a", (860, 0, 1310, 724), (48, 47)),  # backpack
    ("shop-goods-a", (1310, 0, 1700, 724), (41, 46)),  # coins and %
    ("shop-goods-a", (1700, 0, 2172, 724), (48, 46)),  # winged boots
    ("shop-goods-b", (0, 0, 415, 724), (31, 47)),  # ladder
    ("shop-goods-b", (415, 0, 866, 724), (41, 47)),  # goat
    ("shop-goods-b", (866, 0, 1315, 724), (46, 47)),  # gloves
    ("shop-goods-b", (1315, 0, 1745, 724), (38, 48)),  # clock
    ("shop-goods-b", (1745, 0, 2172, 724), (30, 48)),  # lift cage
]


def goods():
    """Ten things that stand on the last row of their 48x48 cell."""
    sheet = blank(48 * len(GOODS), 48)
    for i, (name, box, (width, height)) in enumerate(GOODS):
        thing = snapped(*cut_out(name, box), width, height, 24)
        sheet.alpha_composite(thing, (i * 48 + (48 - width) // 2, 48 - height))
    return few_colours(sheet, 80)  # each thing has at most 24 of them


# The same ten from finer pictures: source and the part of it.
GOODS_BIG = [
    ("shop-goods-big-1", (0, 0, 730, 734)), ("shop-goods-big-1", (730, 0, 1385, 734)), ("shop-goods-big-1", (1385, 0, 2143, 734)),
    ("shop-goods-big-2", (0, 0, 750, 948)), ("shop-goods-big-2", (750, 0, 1659, 948)),
    ("shop-goods-big-3", (0, 0, 590, 824)), ("shop-goods-big-3", (590, 0, 1246, 824)), ("shop-goods-big-3", (1246, 0, 1909, 824)),
    ("shop-goods-big-4", (0, 0, 775, 1024)), ("shop-goods-big-4", (775, 0, 1536, 1024)),
]


def goods_big():
    """Ten things that stand on the last row of their 96x96 cell and nearly fill it."""
    sheet = blank(96 * len(GOODS_BIG), 96)
    for i, (name, box) in enumerate(GOODS_BIG):
        pixels, solid = cut_out(name, box)
        scale = 94 / max(solid.shape)
        width, height = round(solid.shape[1] * scale), round(solid.shape[0] * scale)
        sheet.alpha_composite(snapped(pixels, solid, width, height, 32), (i * 96 + (96 - width) // 2, 96 - height))
    return sheet


def few_colours(image, colours):
    """One palette for a whole sheet."""
    pixels = np.array(image)
    solid = pixels[..., 3] > 0
    flat = Image.fromarray(pixels[solid][None][..., :3])
    flat = flat.quantize(colours, Image.Quantize.MAXCOVERAGE, kmeans=3, dither=Image.Dither.NONE).convert("RGB")
    pixels[solid, :3] = np.array(flat)[0]
    return Image.fromarray(pixels)


# --- Shopkeeper ---------------------------------------------------------------

# All places below are in pixels of the mole's own picture, 134x107.
MOLE = (134, 107)
MOLE_AT = (12, 37)  # in the 160x144 cell: his hat has 37 rows of air, he stands on the last row


def shopkeeper():
    """Columns: mouth closed, mouth open. Rows: smiling, nose twitch, eyes open, hand up.

    Every cell is the same picture with one small part changed, so he never jitters.
    """
    # The second picture is the first one with only the mouth redrawn, so the same cut
    # fits both. Snapping them side by side gives them the same colours.
    box = (102, 313, 1191, 1182)
    pictures = [np.array(Image.open(SOURCE / f"{name}.png").convert("RGB").crop(box)) for name in ("shop-keeper", "shop-keeper-open")]
    both = np.hstack(pictures)
    alpha = np.full(both.shape[:2] + (1,), 255, np.uint8)
    solid = ~background_mask(np.concatenate([both, alpha], 2), (255, 0, 255))
    pair = snapped(both, solid, MOLE[0] * 2, MOLE[1], 32)
    closed = pair.crop((0, 0, *MOLE))
    no_grey_specks(closed)
    mouth = (60, 55, 81, 69)
    talking = closed.copy()
    talking.paste(pair.crop((MOLE[0] + mouth[0], mouth[1], MOLE[0] + mouth[2], mouth[3])), mouth[:2])
    no_grey_specks(talking)
    sheet = blank(320, 576)
    for column, frame in enumerate((closed, talking)):
        for row, change in enumerate((None, twitch_nose, open_eyes, raise_hand)):
            mole = frame.copy()
            if change:
                change(mole)
            sheet.alpha_composite(mole, (column * 160 + MOLE_AT[0], row * 144 + MOLE_AT[1]))
    return sheet


def no_grey_specks(mole):
    """Half-blended edges sometimes come out in the grey of the goggles' glass. Outside the
    goggles they take the commonest colour next to them."""
    before = mole.copy()
    grey = lambda c: c[3] and c[2] >= c[0] - 6 and sum(c[:3]) > 200
    for y in range(MOLE[1]):
        for x in range(MOLE[0]):
            glass = (36 <= x <= 52 and 3 <= y <= 19) or (62 <= x <= 77 and 1 <= y <= 14)
            if not glass and grey(before.getpixel((x, y))):
                near = [before.getpixel((x + dx, y + dy)) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if 0 <= x + dx < MOLE[0] and 0 <= y + dy < MOLE[1]]
                near = [c for c in near if c[3] and not grey(c)]
                if near:
                    mole.putpixel((x, y), max(near, key=near.count))


def twitch_nose(mole):
    """The nose goes up by two pixels; what was below it fills the space."""
    pixels = np.array(mole)
    nose = np.zeros(pixels.shape[:2], bool)
    middle_x, middle_y = 87.5, 37.5
    for y in range(29, 47):
        for x in range(76, 99):
            nose[y, x] = ((x - middle_x) / 10.4) ** 4 + ((y - middle_y) / 7.9) ** 4 <= 1 and pixels[y, x, 3] > 0
    result = pixels.copy()
    for x in np.nonzero(nose.any(0))[0]:
        last = np.nonzero(nose[:, x])[0][-1]
        result[last - 1:last + 1, x] = pixels[last + 1, x]
    ys, xs = np.nonzero(nose)
    result[ys - 2, xs] = pixels[ys, xs]
    mole.paste(Image.fromarray(result))


def open_eyes(mole):
    """Round dark eyes with a glint where the smiling lines were."""
    skin = mole.getpixel((58, 38))
    for x, y, width, height in ((49, 31, 16, 10), (72, 28, 6, 7)):
        for dy in range(height):
            for dx in range(width):
                if sum(mole.getpixel((x + dx, y + dy))[:3]) < 260:  # only the dark lines
                    mole.putpixel((x + dx, y + dy), skin)
    for x, y, width, height in ((54, 31, 6, 9), (73, 29, 5, 7)):
        rect(mole, x + 1, y, width - 2, height, OUTLINE)
        rect(mole, x, y + 1, width, height - 2, OUTLINE)
        rect(mole, x + 1, y + 1, 2, 2, "fff4d6")
        dot(mole, x + width - 2, y + height - 3, "6b3a34")


def raise_hand(mole):
    """The hand goes up by six pixels. The elbow stays, so the sleeve between them gets longer."""
    up, stretch_from, elbow, left = 6, 76, 93, 98
    body_ends = lambda y: np.interp(y, (60, 85, 88, 97), (98, 98, 101, 105))
    pixels = np.array(mole)
    arm = np.zeros(pixels.shape[:2], bool)
    for y in range(50, elbow):
        for x in range(left, MOLE[0]):
            arm[y, x] = x >= body_ends(y) and pixels[y, x, 3] > 0 and not (y < 62 and x < 104)
    result = pixels.copy()
    result[arm] = 0
    moved = np.zeros_like(arm)
    for y in range(50 - up, elbow):
        old = y + up if y < stretch_from - up else round(np.interp(y, (stretch_from - up, elbow), (stretch_from, elbow)))
        for x in np.nonzero(arm[old])[0]:
            if x >= body_ends(y):
                result[y, x], moved[y, x] = pixels[old, x], True
    # Where the arm came loose from the shoulder it needs an outline of its own.
    clear = result[..., 3] == 0
    beside = np.zeros_like(clear)
    beside[:, 1:] |= clear[:, :-1]
    beside[:, :-1] |= clear[:, 1:]
    beside[1:] |= clear[:-1]
    beside[:-1] |= clear[1:]
    result[moved & beside] = rgba(OUTLINE)
    mole.paste(Image.fromarray(result))


# --- Lantern and counter ------------------------------------------------------

def lantern():
    """Hangs from a short chain; row 0 touches whatever it hangs from."""
    image = blank(32, 64)
    edge, dark, middle, light, shine = IRON
    # Links seen from the side and from the front in turn; the last one holds the ring.
    for y, front in ((-3, True), (2, False), (6, True), (11, False)):
        if front:
            rect(image, 13, y + 1, 6, 5, edge)
            rect(image, 14, y, 4, 7, edge)
            rect(image, 14, y + 1, 4, 5, middle)
            rect(image, 14, y + 1, 1, 4, light)
            rect(image, 14, y + 1, 2, 1, shine)
            rect(image, 17, y + 2, 1, 4, dark)
            rect(image, 15, y + 2, 2, 3, None)
        else:
            rect(image, 14, y, 4, 6, edge)
            rect(image, 15, y, 1, 6, light)
            rect(image, 16, y, 1, 6, dark)
            dot(image, 15, y + 1, shine)
    lamp = snapped(*cut_out("shop-lantern", (0, 0, 1024, 1536)), 32, 52, 24)
    image.alpha_composite(lamp, (0, 12))
    return image


def wood(image, x, y, width, height, look, seed, upright):
    """A board with fine grain. `look` runs from outline to shine. Light from the top left.

    Everything wraps around sideways, so boards that lie down join up with themselves.
    """
    random = np.random.default_rng(seed)
    edge, dark, deep, middle, light, shine = look
    long, across = (height, width) if upright else (width, height)

    def put(along, over, colour):
        if upright:
            if along < long:
                dot(image, x + over, y + along, colour)
        else:
            dot(image, x + along % long, y + over, colour)

    tones = [edge, shine] + [light] * (across // 4) + [middle] * across
    for over in range(across):
        colour = edge if over == across - 1 else dark if over == across - 2 else deep if over == across - 3 else tones[over]
        for along in range(long):
            put(along, over, colour)
    # Grain: long thin lines, some with a light line beside them, that step aside once.
    for _ in range(long * across // 70):
        over, along, length = int(random.integers(2, across - 4)), int(random.integers(0, long)), int(random.integers(6, 20))
        step = int(random.integers(2, length))
        sunny = over < 2 + across // 4
        for i in range(length):
            at = min(across - 4, over + (i >= step))
            put(along + i, at, middle if sunny else deep)
            if not sunny and 2 < i < length - 2 and length > 12:
                put(along + i, at + 1, light if at + 1 < across // 2 else middle)
    return image


def nail(image, x, y):
    rect(image, x, y, 3, 3, IRON[1])
    rect(image, x, y, 2, 2, IRON[3])
    dot(image, x, y, IRON[4])
    rect(image, x + 1, y + 3, 3, 1, "2a120b")
    rect(image, x + 3, y + 1, 1, 3, "2a120b")


def counter():
    """A thick top board over upright planks, repeating sideways."""
    front = ["1e0d0a", "4d2412", "63300f", "7f431a", "98551f", "b86c2a"]
    top = [WOOD[0], WOOD[1], "8a4616", WOOD[2], WOOD[3], WOOD[4]]
    image = blank(128, 64, WOOD[0])
    for i in range(8):
        wood(image, i * 16, 18, 16, 46, front, 60 + i, upright=True)
        rect(image, i * 16 + 1, 20, 14, 3, front[1])  # shadow under the board
        rect(image, i * 16 + 1, 23, 14, 1, front[2])
        nail(image, i * 16 + 6, 55)
    wood(image, 0, 0, 128, 20, top, 71, upright=False)
    return image


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["chest", "goods", "keeper", "lantern", "counter"]
    if "chest" in wanted:
        save(chests(), "sprites/things/chest.png")
    if "goods" in wanted:
        save(goods(), "sprites/shop/goods.png")
        save(goods_big(), "sprites/shop/goods-big.png")
    if "keeper" in wanted:
        save(shopkeeper(), "sprites/people/shopkeeper-big.png")
    if "lantern" in wanted:
        save(lantern(), "ui/lantern-big.png")
    if "counter" in wanted:
        save(counter(), "ui/counter-big.png")
