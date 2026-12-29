"""What the Dodgy Doorknob and the Revolving Door put into the mine: a signpost and a door that turns.

Run: python tools/art/make-doors.py [sign] [door]     (nothing named: both)

Both are drawn here, without generated pictures: the sign has letters, and only the wings
and the glow of the door may differ between its frames.
"""
import sys
from importlib import import_module

import numpy as np

from pixels import WOOD, ascii_art, blank, dot, outline, rect, save

DARK = "160a0a"
BRASS = import_module("make-shop").BRASS

# --- The sign -----------------------------------------------------------------

LETTERS = {
    "H": ["#..#", "#..#", "####", "#..#", "#..#", "#..#"],
    "E": ["####", "#...", "###.", "#...", "#...", "####"],
    "R": ["###.", "#..#", "#..#", "###.", "#.#.", "#..#"],
}
SIGN_KNOB = [
    "..####..",
    ".#llmm#.",
    "#lsslmm#",
    "#lslmmd#",
    "#llmmmd#",
    "#lmmmdd#",
    ".#mddd#.",
    "..####..",
]
STEP = 5  # the board drops one pixel for every letter, so no letter is torn apart


def knob_sign():
    """32x40, standing on the last row: a crooked board with HERE and a real doorknob."""
    edge, dark, middle, light, shine = WOOD
    board = blank(28, 19)
    rect(board, 0, 0, 28, 19, "c06a1e")
    rect(board, 0, 0, 28, 1, shine)
    rect(board, 0, 1, 28, 1, light)
    rect(board, 0, 9, 28, 1, dark)  # two planks
    rect(board, 0, 10, 28, 1, light)
    rect(board, 0, 18, 28, 1, dark)
    for x, y, width in ((2, 12, 5), (20, 13, 6), (3, 15, 4), (22, 16, 4), (1, 7, 2)):
        rect(board, x, y, width, 1, dark)
    for x, y in ((0, 0), (27, 0), (27, 1), (0, 18), (0, 17), (27, 18), (0, 9), (27, 9)):
        dot(board, x, y, None)  # worn corners
    for i, letter in enumerate("HERE"):
        board.alpha_composite(ascii_art(LETTERS[letter], {"#": edge}), (4 + i * STEP, 2))

    image = blank(32, 40)
    rect(image, 14, 1, 5, 38, middle)
    for x, colour in ((14, light), (15, light), (18, dark)):
        rect(image, x, 1, 1, 38, colour)
    for x, y, height in ((16, 27, 5), (17, 32, 4), (16, 35, 2)):
        rect(image, x, y, 1, height, dark)
    rect(image, 14, 1, 5, 1, shine)
    image = outline(image, edge)
    slanted = blank(32, 40)
    for x in range(28):
        slanted.alpha_composite(board.crop((x, 0, x + 1, 19)), (2 + x, 3 + (x + 1) // STEP))
    image.alpha_composite(outline(slanted, edge))
    image.alpha_composite(ascii_art(SIGN_KNOB, dict(zip("#dmls", BRASS))), (12, 15))
    # A heap of stones keeps it upright, more or less.
    stones = ascii_art(["....ll.......", "..llmmm.lll..", ".lmmmmdlmmmd.", "lmmmddlmmmmdd"], {"l": "a5aec4", "m": "717a96", "d": "3e4560"})
    heap = blank(32, 40)
    heap.alpha_composite(stones, (10, 36))
    image.alpha_composite(outline(heap, "0d0e1a"))
    return image


# --- The door -----------------------------------------------------------------

# The hole of the portal from the depth to the middle, and the same colours seen through glass.
PORTAL = ["1e0a4a", "44149a", "7a28dc", "b45cff", "ecc4ff"]
GLASS = ["2c2470", "4a40b4", "7a64e8", "a890ff", "ecdcff"]
SHINE = "a4d0fc"
LEFT, RIGHT, TOP, FOOT = 7, 32, 13, 38  # the opening between the posts
AXIS = 19.5
REACH = 12  # how far a wing reaches sideways


def portal(frame):
    """Which of the five shades each pixel of the opening has: a spiral with two arms that
    turns by half a round in the four frames, after which it looks the same again."""
    y, x = np.mgrid[TOP:FOOT + 1, LEFT:RIGHT + 1]
    across, down = x - AXIS, y - (TOP + FOOT) / 2
    far = np.hypot(across, down * 0.9)
    arm = (np.arctan2(down, across) / np.pi + far / 7.5 - frame / 4) % 1
    shade = np.where(arm < 0.45, 2, np.where(arm < 0.62, 1, 0))
    shade[(arm > 0.12) & (arm < 0.3) & (far < 10)] = 3
    shade[far < 3.2] = 3
    shade[far < 2] = 4
    return shade


def wing(image, shade, angle):
    """One glass wing from the axis outwards. Seen from slightly above, so an outer edge that
    is nearer to us stands lower."""
    out, near = np.cos(angle) * REACH, np.sin(angle)
    end = round(AXIS + out)
    inner = round(AXIS + (0.6 if out > 0 else -0.6))
    step = 1 if end >= inner else -1
    span = max(1, abs(end - inner))
    for x in range(inner, end + step, step):
        part = abs(x - inner) / span
        top = TOP + 3 + round(part * near * 3)
        foot = FOOT - 3 + round(part * near * 3)
        for y in range(top, foot + 1):
            if x == end:  # the outer frame, lit when it is close to us
                colour = BRASS[3] if near > 0 else BRASS[1]
            elif y == top or y == foot:
                colour = BRASS[3] if near > 0 else BRASS[1]
            elif y in (top + 1, foot - 1) and near > 0:
                colour = BRASS[1]
            else:
                colour = GLASS[shade[y - TOP, x - LEFT]]
                if near > 0 and span > 3 and x - inner + y - top in (6, 7, 19):  # slanting shine, on the near wings only
                    colour = SHINE
            dot(image, x, y, colour)
    if near > 0:  # a dark line behind the nearest edges, and a doorknob
        for y in range(TOP + 4 + round(near * 3), FOOT - 3 + round(near * 3)):
            if span > 1:
                dot(image, end - step, y, BRASS[1])
        if span > 5:
            rect(image, end - 2 * step - (step > 0), 27, 2, 2, BRASS[3])
            dot(image, end - 2 * step - (step > 0), 27, BRASS[4])


def door_frame():
    """Dome, posts and base without the opening. The same picture in every frame."""
    edge, dark, middle, light, shine = BRASS
    image = blank(40, 44)
    for row, half in enumerate((7, 11, 14, 16, 17)):  # the dome
        y = 4 + row
        for x in range(20 - half, 20 + half):
            rib = (x - AXIS) / half  # ribs run together at the top
            stripe = int(np.floor((rib + 1) * 4.5)) % 2
            colour = (shine if row < 3 else light) if stripe and rib < -0.1 else light if stripe else dark if rib > 0.5 else middle
            dot(image, x, y, colour)
    for y, x, width, colour in ((1, 18, 4, light), (2, 17, 6, light), (3, 18, 4, middle)):
        rect(image, x, y, width, 1, colour)
    rect(image, 18, 1, 2, 2, shine)
    rect(image, 21, 3, 1, 1, dark)
    rect(image, 1, 9, 38, 3, middle)  # the cornice
    rect(image, 1, 9, 38, 1, shine)
    rect(image, 1, 10, 38, 1, light)
    rect(image, 1, 11, 38, 1, dark)
    for x in range(4, 37, 4):
        dot(image, x, 10, dark)
    for x in (2, 33):  # posts
        for i, colour in enumerate((light, shine, middle, middle, dark)):
            rect(image, x + i, 13, 1, 27, colour)
        for y in (14, 36):  # rings
            rect(image, x, y, 5, 1, dark)
            rect(image, x, y + 1, 5, 1, light)
    rect(image, 1, 40, 38, 3, middle)  # the base
    rect(image, 1, 40, 38, 1, light)
    rect(image, 1, 42, 38, 1, dark)
    for x, y, width, colour in ((12, 40, 16, "f4404c"), (11, 41, 18, "cc1c34"), (10, 42, 20, "8c0c24")):
        rect(image, x, y, width, 1, colour)  # red carpet
        dot(image, x + 1, y, light)
        dot(image, x + width - 2, y, light)
    return image


def revolving_door():
    """160x44: four frames of 40x44, standing on the last row. Four wings, so a quarter turn is a whole loop."""
    sheet = blank(160, 44)
    case = outline(door_frame(), DARK)
    rect(case, 7, 12, 26, 1, DARK)
    for frame in range(4):
        image = case.copy()
        shade = portal(frame)
        for (y, x), value in np.ndenumerate(shade):
            dot(image, LEFT + x, TOP + y, PORTAL[value])
        turns = [np.radians(11.25 + 22.5 * frame + 90 * i) for i in range(4)]
        for angle in sorted(turns, key=np.sin):
            if np.sin(angle) > 0:
                axis(image)
            wing(image, shade, angle)
        rect(image, LEFT, TOP, 1, FOOT - TOP + 1, DARK)
        rect(image, RIGHT, TOP, 1, FOOT - TOP + 1, DARK)
        rect(image, LEFT, FOOT + 1, RIGHT - LEFT + 1, 1, DARK)
        sheet.paste(image, (frame * 40, 0))
    return sheet


def axis(image):
    rect(image, 19, TOP, 1, FOOT - TOP + 1, BRASS[4])
    rect(image, 20, TOP, 1, FOOT - TOP + 1, BRASS[1])


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["sign", "door"]
    if "sign" in wanted:
        save(knob_sign(), "sprites/things/knob-sign.png")
    if "door" in wanted:
        save(revolving_door(), "sprites/things/revolving-door.png")
