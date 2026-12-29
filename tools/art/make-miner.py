"""Draws the miner's dig, climb and jump sheets and all his trouserless twins.

Run: python tools/art/make-miner.py

The walk sheet is the master: his head and every colour are taken from it. Dig
frames are put together from that head, a body pose written as text below, arms
drawn from shoulder to hand, and the pick turned to one of eight directions.
Climb and jump start from generated figures in tools/art/source.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from pixels import ASSETS, ascii_art, blank, dot, rgba, save

SOURCE = Path(__file__).resolve().parent / "source"

# One letter per colour of miner-walk.png.
COLOURS = {
    "#": "030101", "s": "fcbf71", "t": "f89a47", "S": "d67821",              # outline, skin light to dark
    "r": "f44226", "R": "fa643a", "q": "d7241e", "Q": "b31c1e",              # shirt and helmet
    "B": "2a83e7", "b": "0e62da", "c": "0a4eba", "d": "093489", "e": "0c225b",  # trousers, light to dark
    "o": "d67821", "n": "bd5906", "w": "993d05", "H": "67241c", "h": "351411",  # boots, wood, hair
    "y": "fbd011", "W": "fefdfb", "g": "b9c1c2", "G": "718490", "v": "25356a",
}
LETTER = {rgba(colour)[:3]: letter for letter, colour in COLOURS.items() if letter != "S"}

# Bodies without head and arms. The last row is the sole. `hip` is the first row
# of the trousers below the belt and `leg` the first row where the legs part.
BODIES = {
    "stretch": {"hip": 6, "leg": 9, "rows": [
        "...#rrrrbrq#....",
        "...#rrrrbrrq#...",
        "...#qrrrbrrq#...",
        "...#qrrccbrq#...",
        "...#qrccyybq#...",
        "...#ccccyybb#...",
        "...#ccbbbbbb#...",
        "...#ccbbbbbb#...",
        "...#ccbbbbbb#...",
        "..##cccb#bbb#...",
        "..#cccc##bbB#...",
        "..#cccc##bbB##..",
        "..#cccd#.#bbB#..",
        "..#wnn##.#nnn##.",
        ".#wooon#.#nooon#",
        ".#wooon#.#woooo#",
        ".#######.#######",
    ]},
    "stance": {"hip": 5, "leg": 8, "rows": [
        "....#rrrrbrq#....",
        "....#rrrrbrrq#...",
        "....#qrrccbrq#...",
        "....#qrccyybq#...",
        "....#ccccyybb#...",
        "....#ccbbbbbb#...",
        "...##cbbbbbbb##..",
        "...#cccbbbbbbb#..",
        "..##cccc##bbbb#..",
        ".##cccc#.##bbB##.",
        ".#cccd##..#bbBB#.",
        ".#wnn##...#nnnn#.",
        "#wooon#...#nooon#",
        "#woooon#..#woooo#",
        "########..#######",
    ]},
    "lunge": {"hip": 4, "leg": 7, "rows": [
        ".........#rrrrrbrrq#..",
        "........#rrrrrccbrq#..",
        "........#qrrrccyybq#..",
        ".......#qqcccccyyb#...",
        "......##ccbbbbbbbb##..",
        ".....#ccbbbbbbbbbbb#..",
        "....#ccbbbbbbbbbbbB#..",
        "...#cccbbbb##ccbbbB#..",
        "..#cccbbb##..#cbbBB#..",
        ".#nccbb##....#cbbB#...",
        "#wonn##......#nooon##.",
        "#wooo#.......#wooooo#.",
        "######.......########.",
    ]},
    "crouch": {"hip": 3, "leg": 5, "rows": [
        "...#rrrrrbrrq#....",
        "...#qrrrccbrq#....",
        "...#qqcccyybb#....",
        "..##ccbbbyybb##...",
        ".#cccbbbbbbbbbB#..",
        "#cccccb####bbbB#..",
        "#cccc##...##bbB#..",
        "#wnn#......#nnn#..",
        "#wooon#....#nooon#",
        "#wooon#....#woooo#",
        "#######....#######",
    ]},
}

PICK_UP = [
    ".....######.....",
    "...##WWWWWW##...",
    "..#WWggggggWW#..",
    ".#WggGGooGGggW#.",
    "#Wg###onnw###gG#",
    "#g#..#onnw#..#G#",
    "##....#ow#....##",
] + ["......#ow#......"] * 11 + ["......####......"]
PICK_DIAGONAL = [  # head towards the top right
    ".####............",
    "#WWWg##..........",
    ".##ggWWg#........",
    "...##ggWWg#......",
    ".....#ggoWWg#....",
    "......#onngW#....",
    ".....#ono#ggW#...",
    "....#ono#.#gW#...",
    "...#ono#...#gg#..",
    "..#ono#....#gG#..",
    ".#ono#......#G#..",
    "#ono#........##..",
    "#oo#.............",
    ".##..............",
]


def pick(direction):
    """The pick pointing one way, and where its lower hand sits in that picture."""
    if direction in ("up", "right", "down", "left"):
        image, grip = ascii_art(PICK_UP, COLOURS), np.zeros((len(PICK_UP), 16), bool)
        grip[15, 7] = True
        turns = {"up": 0, "right": 3, "down": 2, "left": 1}[direction]
        pixels, grip = np.rot90(np.array(image), turns), np.rot90(grip, turns)
    else:
        image, grip = ascii_art(PICK_DIAGONAL, COLOURS), np.zeros((len(PICK_DIAGONAL), 17), bool)
        grip[11, 2] = True
        pixels = np.array(image)
        if "left" in direction:
            pixels, grip = pixels[:, ::-1], grip[:, ::-1]
        if "down" in direction:
            pixels, grip = pixels[::-1], grip[::-1]
    y, x = np.argwhere(grip)[0]
    return Image.fromarray(pixels.copy()), (int(x), int(y))


def head():
    """His head from the standing frame of the walk sheet (19x16), with the neck closed."""
    frame = Image.open(ASSETS / "sprites/miner/walk.png").convert("RGBA").crop((64, 0, 96, 40))
    return frame.crop((6, 7, 26, 23))


def arm(image, shoulder, hand, far=False):
    """Red sleeve, bare forearm and a round fist, all with one outline."""
    sleeve, skin, shade = ("Q", "t", "S") if far else ("r", "s", "t")
    (x0, y0), (x1, y1) = shoulder, hand
    steps = max(abs(x1 - x0), abs(y1 - y0), 1)
    marks = {}
    for i in range(steps + 1):
        x, y = round(x0 + (x1 - x0) * i / steps), round(y0 + (y1 - y0) * i / steps)
        for dx in range(3):
            for dy in range(3):
                marks[x - 1 + dx, y - 1 + dy] = sleeve if i < steps * 0.5 else (shade if dy == 2 else skin)
    for dx in range(-2, 2):  # fist, four by four without its corners
        for dy in range(-2, 2):
            if (dx, dy) not in ((-2, -2), (1, -2), (-2, 1), (1, 1)):
                marks[x1 + dx, y1 + dy] = shade if dy == 1 or dx == 1 else skin
    for x, y in list(marks):
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if (nx, ny) not in marks:
                dot(image, nx, ny, COLOURS["#"])
    for (x, y), letter in marks.items():
        dot(image, x, y, COLOURS[letter])


def dig_frame(body, body_x, head_x, direction, hands, shoulder, head_drop=0, behind=False, far_gap=6):
    """One 64x64 cell. Soles stand on row 51; hands[0] is the lower hand on the handle."""
    cell = blank(64, 64)
    rows = BODIES[body]["rows"]
    top = 52 - len(rows)
    tool, grip = pick(direction)
    lower, upper = hands
    far_shoulder = (shoulder[0] + far_gap, shoulder[1])
    if behind:  # raised over the shoulder: everything but the near arm is behind the head
        arm(cell, far_shoulder, upper, far=True)
        cell.alpha_composite(tool, (lower[0] - grip[0], lower[1] - grip[1]))
    cell.alpha_composite(ascii_art(rows, COLOURS), (body_x, top))
    if behind:
        arm(cell, shoulder, lower)
    cell.alpha_composite(head(), (head_x, top - 15 + head_drop))
    if not behind:
        cell.alpha_composite(tool, (lower[0] - grip[0], lower[1] - grip[1]))
        arm(cell, far_shoulder, upper, far=True)
        arm(cell, shoulder, lower)
    return cell


# body, body x, head x, pick direction, (lower hand, upper hand), near shoulder
DIGS = {
    "side": [
        dict(body="stance", body_x=24, head_x=21, direction="up-left", hands=((21, 26), (19, 24)), shoulder=(27, 39), behind=True),
        dict(body="stance", body_x=24, head_x=22, direction="up-right", hands=((40, 38), (43, 35)), shoulder=(30, 40)),
        dict(body="lunge", body_x=19, head_x=26, direction="right", hands=((40, 41), (44, 41)), shoulder=(31, 42)),
        dict(body="stance", body_x=24, head_x=21, direction="up-right", hands=((38, 45), (41, 42)), shoulder=(29, 40)),
    ],
    "up": [
        dict(body="crouch", body_x=23, head_x=22, direction="left", hands=((30, 46), (26, 46)), shoulder=(29, 43), far_gap=3),
        dict(body="stance", body_x=24, head_x=20, direction="up-right", hands=((39, 42), (42, 39)), shoulder=(29, 40)),
        dict(body="stretch", body_x=24, head_x=19, direction="up", hands=((41, 26), (41, 22)), shoulder=(34, 37), far_gap=1),
        dict(body="stance", body_x=24, head_x=20, direction="up-right", hands=((41, 38), (44, 35)), shoulder=(30, 40)),
    ],
    "down": [
        dict(body="stretch", body_x=24, head_x=22, direction="up-left", hands=((21, 23), (19, 21)), shoulder=(27, 37), behind=True),
        dict(body="stance", body_x=24, head_x=23, direction="right", hands=((39, 41), (43, 41)), shoulder=(30, 40)),
        dict(body="crouch", body_x=22, head_x=25, direction="down", hands=((45, 42), (45, 46)), shoulder=(33, 43), head_drop=1),
        dict(body="crouch", body_x=23, head_x=23, direction="down-right", hands=((40, 42), (43, 45)), shoulder=(30, 43)),
    ],
}


def recolour(image):
    """Moves every pixel of a generated figure to the nearest colour of the walk sheet."""
    palette = np.array(list(LETTER))
    pixels = np.array(image.convert("RGBA"))
    distance = ((pixels[..., None, :3].astype(int) - palette) ** 2 * [2, 3, 1]).sum(-1)
    pixels[..., :3] = palette[distance.argmin(-1)]
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels)


def generated(number, skip_rows=()):
    """A figure from tools/art/source in a 32x40 cell, on the bottom row, helmet in the middle."""
    figure = np.array(recolour(Image.open(SOURCE / f"miner-climbjump-{number}.png")))
    figure = np.delete(figure, skip_rows, 0)
    helmet = np.nonzero(figure[:9, :, 3].any(0))[0]
    height, width = figure.shape[:2]
    left = min(max(0, 16 - (helmet[0] + helmet[-1] + 1) // 2), 32 - width)
    cell = blank(32, 40)
    cell.alpha_composite(Image.fromarray(figure), (left, 40 - height))
    return cell


def other_side(frame, helmet_end=16):
    """Mirrors a climbing pose, but keeps the helmet as it is because of the light."""
    result = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    box = Image.fromarray(np.array(frame)[:helmet_end])
    result.paste(box, (0, 0))
    return result


def strip(frame, hip, leg, head_end, buckle="yGW"):
    """Takes his trousers: shirt above row `hip`, dotted pants down to `leg`, bare legs below.

    Only rows from `head_end` on are changed, so the blue helmet band stays blue.
    `buckle` lists the colours of the clasp; dig frames leave out the greys of the pick.
    """
    result = frame.copy()
    frame = recolour(frame)  # so every pixel has a letter
    for y in range(head_end, frame.height):
        for x in range(frame.width):
            pixel = frame.getpixel((x, y))
            letter = LETTER.get(pixel[:3], "?") if pixel[3] else "."
            blue = letter in "Bbcdev"
            if y < hip:
                if blue or letter in buckle:  # straps, bib and buckle
                    dot(result, x, y, COLOURS["r" if letter in "Bby" else "q"])
            elif blue and y < leg:
                dot(result, x, y, COLOURS["g" if letter in "dev" else "W"])
                if (x + 2 * (y - hip)) % 5 == 1 and (y - hip) % 2 == 1:
                    dot(result, x, y, COLOURS["q"])
            elif blue:
                dot(result, x, y, COLOURS[{"B": "s", "b": "s", "c": "t", "v": "t"}.get(letter, "S")])
            elif letter == "y" and y <= hip:
                dot(result, x, y, COLOURS["W"])
    return result


def sheet(cells, columns):
    width, height = cells[0].size
    image = blank(width * columns, height * (len(cells) // columns))
    for i, cell in enumerate(cells):
        image.paste(cell, (i % columns * width, i // columns * height))
    return image


if __name__ == "__main__":
    for name, poses in DIGS.items():
        frames = [dig_frame(**pose) for pose in poses]
        save(sheet(frames, 4), f"sprites/miner/dig-{name}.png")
        bare = []
        for frame, pose in zip(frames, poses):
            body = BODIES[pose["body"]]
            top = 52 - len(body["rows"])
            bare.append(strip(frame, top + body["hip"], top + body["leg"] + 1, top, buckle="y"))
        save(sheet(bare, 4), f"sprites/miner/dig-{name}-bare.png")

    # The generated climber is two rows taller than the walker: drop a row of helmet and one of hair.
    left_up, passing = generated(0, (4, 14)), generated(1, (4, 14))
    climb = [left_up, passing, other_side(left_up), other_side(passing)]
    save(sheet(climb, 4), "sprites/miner/climb.png")
    save(sheet([strip(f, 28, 32, 21) for f in climb], 4), "sprites/miner/climb-bare.png")
    jump = [generated(4), generated(5)]
    for y in (18, 19):  # the generator left one of his eyes too pale
        dot(jump[1], 19, y, COLOURS["#"])
    save(sheet(jump, 2), "sprites/miner/jump.png")
    save(sheet([strip(jump[0], 29, 33, 23), strip(jump[1], 30, 34, 23)], 2), "sprites/miner/jump-bare.png")

    walk = Image.open(ASSETS / "sprites/miner/walk.png").convert("RGBA")
    frames = [walk.crop((x * 32, y * 40, x * 32 + 32, y * 40 + 40)) for y in range(2) for x in range(3)]
    drops = [0, 1, 0, 0, 1, 0]  # frames 2 and 5 sit one row lower
    save(sheet([strip(f, 29 + d, 33 + d, 22 + d) for f, d in zip(frames, drops)], 3), "sprites/miner/walk-bare.png")
