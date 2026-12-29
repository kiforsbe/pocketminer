"""Everything inside the mine of the desert: tomb, treasure, bones, sand and its animals.

Run: python tools/art/make-region-desert.py [landmarks] [ruins] [floor] [ceiling] [cover] [flow] [pool] [backdrop] [critters]
(nothing named: all). Writes assets/tiles/desert. Layout: docs/art-guide.md, "Life in the regions".

Rock, wall and what grows above ground are not made here but in make-tiles.py and make-props.py.
"""
import sys

import numpy as np

from pixels import blank, dot, rect, save
import region_kit as kit

DARK = "160c0a"
SAND = ["4a2c18", "8a5a2c", "c08a42", "e2b45e", "fce296"]

# Without their outline; "#" is an eye or a mouth, W the white of an eye.
CRITTERS = {
    "larva": ({"C": "fcecc0", "c": "ecc88c", "d": "b4844c", "o": "d86a24", "O": "f49a48"}, [
        ["..........OOO..",
         ".CCC..CCC.OW#o.",
         "CcccCCcccCOOOoo",
         "ccdcccdcccdoo##",
         "dddd.dddd.dooo."],
        ["....CCCCC....",
         "...CcccdcOOO.",
         "..CccdcccOW#o",
         "..ccdccccOOOo",
         ".cccd.ccddo##",
         ".cdd...dd.oo.",
         ".dd....dd...."],
        ["..........WW.WW.",
         "..........W#OW#.",
         "...CCccCCcOOOOo.",
         ".CCccdccdcOo##oo",
         "ddddddddddddoood"],
        ["..........W#.W#..",
         "..CC...CC.WW.WWo.",
         "dcccCCCcccOOOOOoo",
         "dddddddddddo###od"],
    ]),
    "scarab": ({"b": "128c84", "B": "38c8ac", "w": "ccfce4", "d": "0c4a50", "g": "f0b430", "G": "fce480", "K": "20343c", "o": "a4701c", "s": "94602c", "S": "c48c48", "t": "683c1c"}, [
        ["..............SSss..",
         "....bbbbb....SSssst.",
         "..bBBgbbbbgg.Ssssst.",
         ".bBwBgbbbbgKKsssstt.",
         ".bBBbgbbbbgW#sstst..",
         ".dddddddddgKKtttt...",
         "..o...o.o...o.......",
         ".o...o...o...o......"],
        ["..............SSss..",
         "....bbbbb....SssSst.",
         "..bBBgbbbbgg.ssssst.",
         ".bBwBgbbbbgKKsstsst.",
         ".bBBbgbbbbgW#ssstt..",
         ".dddddddddgKKtttt...",
         "...o.o...o..o.......",
         "...o..o.o....o......"],
        [".............SSss...",
         "....bbbbb...SSssst..",
         "..bBBgbbbbggSsssst..",
         ".bBwBgbbbbgKKssstt..",
         ".bBBbgbbbbgW#stst...",
         ".dddddddddgKKttt....",
         "..oo...oo..oo......."],
        ["..o...o...o.........",
         "...o...o.o....SSss..",
         "...o..o..o...SSssst.",
         "..ddddddddgg.Ssssst.",
         ".bbbbgbbbbgKKsssstt.",
         ".bbbbgbwBbgW#sstst..",
         "..bbbgBBbbgKKtttt...",
         "....bbbbbb.........."],
    ]),
    "fennec": ({"m": "e0a058", "M": "f4c480", "l": "fcecc8", "e": "f0b4a0", "t": "b87434", "c": "ecbc3c", "C": "fce48c"}, [
        ["..........m....m..",
         "..........mm..mm..",
         "..........mem.me..",
         "tt........memmem..",
         "ltt.......mmmmmmm.",
         ".ltt.mmmmmmm#mm#l.",
         "..ttMMMMMMmmmmllll#",
         "....mmmmmmmmmmlll.",
         "...mmlllllllmm....",
         "..tt..........tt.."],
        [".........m....m...",
         ".........mm..mm...",
         "tt.......mem.me...",
         "ltt......memmem...",
         ".ltt.....mmmmmmm..",
         "..ttmmmmmmm#mm#l..",
         "...MMMMMMmmmmllll#",
         "...mmmmmmmmmmlll..",
         "....mmlllllmm.....",
         ".....tt....tt....."],
        [".....m.....m...",
         ".....mm...mm...",
         ".....mem.mem...",
         ".....meemeem...",
         "......mmmmmm...",
         "......m#mm#mm..",
         "......mmllll#..",
         ".....mmmlll....",
         ".....mmmmmm....",
         "....mmmmllm....",
         "ltt.mmmmlllm...",
         ".lttmmmmmmtt..."],
        ["....m.......m..",
         "....mmm...mmm..",
         ".....eem.mee...",
         "......memem....",
         "......mmmmmm...",
         "......m#mm#mm..",
         "......mmllll#..",
         ".....mmmllCc...",
         ".....mmmmCccc..",
         "....mmmmllcc...",
         "ltt.mmmmlllm...",
         ".lttmmmmmmtt..."],
    ]),
    "sandworm": ({"P": "e88c5c", "p": "b85a3c", "d": "843824", "r": "5c1018", "T": "fcf4dc", "S": "fce296", "s": "e2b45e", "D": "b07c3c"}, [
        ["......PPPPP......",
         ".....PP#PP#p.....",
         ".....PpTrTrp.....",
         "..S..pprrrpp.S...",
         ".SssSssssssssssS.",
         "ssDssssDssssDssss"],
        [".......PTPTP......",
         "......TrrrrrT.....",
         "......PrrrrrP.....",
         "......TPTPTPp.....",
         ".......#pp#p......",
         ".......Ppppd......",
         ".......pdddd......",
         ".......Ppppd......",
         "..S....pdddd.S....",
         ".SssSsPpppdsssSS..",
         "ssDssssDssssDssss."],
        ["......PPP............",
         ".....PpdpP......PPT..",
         "....Ppd.dpP...PP#pr..",
         "...Ppd...dpPPPpdppr..",
         ".Pppd.....dppdppd.T.."],
        ["................PPT..",
         "..PP....PPP....P#pr..",
         ".PpdP..PpdpP..Pppdr..",
         "PpddpPPpd.dpPPpdd.T..",
         "pd..dppd...dppd......"],
    ]),
    "lizard": ({"O": "a8c848", "o": "6c942c", "y": "fce070", "b": "f0e4a0", "f": "e4582c", "F": "fc9c40", "r": "d83c34"}, [
        ["............ff......",
         "...........fFfOOO...",
         "......yOOyOFFfO#OO..",
         "...OOOOOyOOOfOOOOOO.",
         "oooooooooooooooobbb.",
         "....oobbbbbbbooo....",
         "...oo.........oo....",
         "..oo...........oo..."],
        ["............ff......",
         "...........fFfOOO...",
         "oo....yOOyOFFfO#OO..",
         "ooooOOOOyOOOfOOOOOO.",
         "..oooooooooooooobbb.",
         ".....obbbbbbbooo....",
         "......oo....oo......",
         ".......oo..oo......."],
        ["............ff......",
         ".oo........fFfOOO...",
         "oo.........FFfO#OO..",
         "oo...yOOyOOOfOOOOOO.",
         "ooo.OOOOyOOOOOoobbb.",
         ".ooooooooooobbbo....",
         "....ooo.....ooo....."],
        [".........fff.........",
         ".oo.....fFFFfOOO.....",
         "oo......fFyFfO#OO....",
         "oo...yOOfFFFfOOOOrrrr",
         "ooo.OOOOyfffOoobbb...",
         ".ooooooooooobbbo.....",
         "....ooo.....ooo......"],
    ]),
    "lamp ghost": ({"C": "e4fcfc", "c": "8ce4e8", "t": "44a4bc", "g": "e8a42c", "G": "fce27c", "d": "94581c"}, [
        ["......CCCC....",
         ".....CCcccc...",
         ".....Cc#c#c...",
         ".....ccccccc..",
         "......cc#cc.c.",
         ".......cct....",
         "......ct......",
         "....gg.t...dd.",
         "g..GGGgggg.g.d",
         "gggGggggggggd.",
         "..ddggggggd...",
         "....dddddd...."],
        [".......CCCC...",
         "......CCcccc..",
         "......Cc#c#c..",
         ".....cccccccc.",
         "....c..c##c...",
         ".......cct....",
         ".......ct.....",
         "....gg.t...dd.",
         "g..GGGgggg.g.d",
         "gggGggggggggd.",
         "..ddggggggd...",
         "....dddddd...."],
        ["......CCCC....",
         ".....CCcccc...",
         ".....Cc#c#c...",
         "....cccccccc..",
         "....c.c##c.c..",
         "......cct.....",
         ".......ct.....",
         "....gg.t...dd.",
         "g..GGGgggg.g.d",
         "gggGggggggggd.",
         "..ddggggggd...",
         "....dddddd...."],
        [".....CCCC.....",
         "....CCcccc....",
         "....Cc#c#c....",
         "....ccccccc...",
         ".....cc#cc.c..",
         "......cct.....",
         "......ct......",
         "....gg.t...dd.",
         "g..GGGgggg.g.d",
         "gggGggggggggd.",
         "..ddggggggd...",
         "....dddddd...."],
    ]),
}


def landmarks():
    """Tomb door, treasure niche, startled pharaoh."""
    sheet = kit.landmarks("desert")
    for y in range(36, 120):  # the gap between the doors fell between two pixels and came out in dashes
        if sum(sheet.getpixel((111, y))[:3]) < 150:
            sheet.putpixel((111, y), sheet.getpixel((110, y)))
        dot(sheet, 112, y, DARK)
    return sheet


def floor():
    """Grass, cactus, cactus in flower, ox skulls, urns, amber, bones in sand, heaps of sand."""
    return kit.decor([thing for i in (1, 2, 3, 4) for thing in kit.eight(f"desert-floor-{i}")], 8.0, change=kit.without_pink)


def ceiling():
    """Dry roots, chains, sandstone spikes, cobwebs, amber drops."""
    sheet = blank(128, 160)
    hanging = lambda name: kit.decor(kit.eight(name), 8.0, hanging=True)
    sheet.paste(hanging("desert-ceiling-1"), (0, 0))
    second = hanging("desert-ceiling-2")
    sheet.paste(second.crop((0, 0, 128, 32)), (0, 64))
    sheet.paste(kit.webs("b8a882", "786a50", "5c3a24"), (0, 96))
    sheet.paste(second.crop((0, 32, 128, 64)), (0, 128))
    return sheet


def cover():
    """Blown sand, cracked ochre, glowing ember dust."""
    return kit.cover([
        (SAND, 3.2, 3, False, 0.3),
        (["2c1a10", "6a4218", "a06a20", "cc9030", "ecbc58"], 0.6, 5, True, 0.12),
        (["2a0c10", "7c2410", "cc4c14", "f88c28", "fff0a0"], 1.4, 4, True, 0.55),
    ], 40)


def pool():
    """Quicksand: slow rings, a bubble that rises and bursts. Joins sideways; the last rows are plain."""
    sheet = blank(128, 32)
    edge, dark, middle, light, shine = SAND
    for frame in range(4):
        turn = frame / 4 * 2 * np.pi
        cell = blank(32, 32)
        for x in range(32):
            angle = 2 * np.pi * x / 32
            top = 10 + round(0.9 * np.sin(angle + turn) + 0.4 * np.sin(2 * angle - turn))
            for y in range(top, 32):
                depth = y - top
                ripple = np.sin(depth * 1.15 - 0.6 * np.sin(angle + turn) - 0.5 * np.sin(2 * angle + turn))
                if depth == 0:
                    colour = shine
                elif depth < 3:
                    colour = light
                elif depth < 14:
                    colour = light if ripple > 0.86 and depth < 9 else dark if ripple < -0.88 else middle
                else:
                    colour = dark if depth < 19 or ripple > 0.5 else "6a4220"
                dot(cell, x, y, colour)
        # Bubble: a bulge, higher, burst, ring.
        x, y = 20, 10
        if frame == 0:
            rect(cell, x - 2, y - 1, 5, 1, light)
            rect(cell, x - 1, y - 2, 3, 1, shine)
        elif frame == 1:
            rect(cell, x - 3, y - 1, 7, 2, light)
            rect(cell, x - 2, y - 3, 5, 2, light)
            rect(cell, x - 1, y - 4, 3, 1, shine)
            rect(cell, x + 3, y - 1, 1, 2, middle)
            dot(cell, x - 1, y - 2, shine)
        elif frame == 2:
            for dx, dy in ((-4, -3), (-2, -5), (1, -6), (3, -4), (5, -2)):
                dot(cell, x + dx, y + dy, light)
            rect(cell, x - 2, y, 5, 2, dark)
        else:
            rect(cell, x - 4, y + 1, 9, 1, dark)
            rect(cell, x - 2, y + 1, 5, 1, middle)
        sheet.paste(cell, (frame * 32, 0))
    return sheet


def backdrop():
    """A sunken city far away: columns, stepped pyramids and jackals between dunes."""
    far, middle, near = "1a0f16", "24141a", "301a1c"
    view = kit.Backdrop("100a12")
    view.ridge(far, 26, [(2, 9), (5, 4)], 1, ceiling=True, steps=3)
    for centre, tall in ((70, 104), (128, 66), (292, 88)):  # stepped pyramids
        for x in range(-tall, tall + 1):
            view.column(centre + x, 192 - (tall - abs(x) // 8 * 8) - 18, 192, far)
    for x, tall in ((6, 128), (36, 142), (196, 150), (226, 150), (340, 144), (366, 144)):  # columns
        for dx in range(12):
            view.column(x + dx, 192 - tall, 192, middle)
        for grow, row in ((4, 0), (3, 3), (2, 6), (1, 9)):
            for dx in range(-grow, 12 + grow):
                view.column(x + dx, 192 - tall + row, 192 - tall + row + 3, middle)
        for dx in (2, 5, 8):  # flutes
            view.column(x + dx, 192 - tall + 16, 192, far)
    for left, wide, top in ((190, 54, 32), (334, 50, 38)):  # beams across two of them
        for dx in range(wide):
            view.column(left + dx, top + (3 if dx % 13 == 5 else 0), top + 12, middle)
    view.ridge(middle, 34, [(1, 8), (3, 7), (7, 2)], 5)
    statue = np.array(kit.ruins("desert").crop((288, 0, 384, 64)))[..., 3] > 0  # the jackal of the ruins, only its outline
    statue = statue[:, statue.any(0)]
    view.shape(statue, near, 96, 176)
    view.shape(statue[:, ::-1], near, 262, 174)
    view.ridge(near, 20, [(2, 7), (3, 5), (9, 1)], 9)
    view.ridge(near, 10, [(3, 4), (7, 3), (19, 2)], 12, ceiling=True, steps=2)
    for x, tall, wide in ((24, 34, 6), (58, 20, 4), (112, 46, 7), (170, 26, 5), (246, 40, 7), (300, 22, 4), (322, 36, 6)):
        view.spike(near, x, 0, tall + 10, wide, ceiling=True)
    return view.picture()


MAKERS = {
    "landmarks": landmarks, "ruins": lambda: kit.ruins("desert"), "floor": floor, "ceiling": ceiling, "cover": cover,
    "flow": lambda: kit.flow(["9a6428", "c48c3c", "e4b450", "fcd878", "fff4c0"], (0.12, 0.42, 0.76, 0.94, 1), 5, 3, 5, 9),
    "pool": pool, "backdrop": backdrop, "critters": lambda: kit.critters(CRITTERS, DARK, "lamp ghost"),
}
FILES = {"floor": "decor-floor", "ceiling": "decor-ceiling", "cover": "moss"}

if __name__ == "__main__":
    for name in sys.argv[1:] or MAKERS:
        save(MAKERS[name](), f"tiles/desert/{FILES.get(name, name)}.png")
