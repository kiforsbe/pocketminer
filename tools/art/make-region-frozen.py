"""Everything inside the mine of the frozen peaks: ice, snow, a hot spring and its animals.

Run: python tools/art/make-region-frozen.py [landmarks] [ruins] [floor] [ceiling] [cover] [flow] [pool] [backdrop] [critters]
(nothing named: all). Writes assets/tiles/frozen. Layout: docs/art-guide.md, "Life in the regions".

Rock, wall and what grows above ground are not made here but in make-tiles.py and make-props.py.
"""
import sys

import numpy as np

from pixels import blank, dot, save
import region_kit as kit

DARK = "0c1024"
SPRING = ["0c5468", "14808c", "20b0ac", "54dccc", "c4fff0"]

# Without their outline; "#" is an eye or a mouth, W the white of an eye.
CRITTERS = {
    "snow grub": ({"C": "ffffff", "c": "d4e8f8", "d": "88acd4", "n": "6078b0", "r": "e84c48", "R": "ff8c78"}, [
        [".............WW.WW",
         ".CCC..CCC.rr.W#cW#",
         "CcccCCcccCRrCccccc",
         "ccdcccdcccrrccc##c",
         "nddd.dddd.rRddddd."],
        ["....CCCCC.......",
         "...CcccdcrWWcWW.",
         "..CccdcccRW#cW#c",
         "..ccdccccrcccccc",
         ".cccd.cccRcc##cc",
         ".cdd...dcr.dddd.",
         ".nd....ndR......"],
        ["...........WWW.WWW",
         "...........W#W.W#W",
         "...CCccCCcrWWWcWWW",
         ".CCccdccdcRccccccc",
         "nddddddddddrc###cd"],
        ["...........#W.W#...",
         "..CC...CC..WW.WW...",
         "dcccCCCcccrccccccc.",
         "ndddddddddRd#####dd"],
    ]),
    "ice mite": ({"b": "4c9ce4", "B": "a4dcfc", "w": "ffffff", "d": "2854a4", "l": "8898c8"}, [
        [".....w....w.....",
         "..w..Bb..bB..w..",
         "..Bb.bBBBBb.bB..",
         "w..bBBwBBbbbb..w",
         "Bbb.BwBBbWWbWWbB",
         "..bbBBBbbW#bW#b.",
         "w.bbBbbbbbbbbb.w",
         "Bbbdbbbbbb##bbbB",
         "...ddbbbbbbdd...",
         "...l.dddddd.l...",
         "..l..l....l..l.."],
        ["..w....w....w...",
         "..Bb..bBb..bB...",
         ".w.bbBBBBBbb..w.",
         ".BbbBBwBBbbbbbB.",
         "w..bBwBBbWWbWW.w",
         "BbbbBBBbbW#bW#bB",
         "...bBbbbbbbbbb..",
         ".wbdbbbbbb##bbw.",
         ".B.ddbbbbbbdd.B.",
         ".....dddddd.....",
         "...l..l..l..l..."],
        ["..w..w....w..w..",
         "..Bb.bBBBBb.bB..",
         "w..bBBwBBbbbb..w",
         "Bbb.BwBBbWWbWWbB",
         "..bbBBBbbW#bW#b.",
         "w.bbBbbbbbbbbb.w",
         "Bbbdbbbbbb##bbbB",
         "...ddbbbbbbdd...",
         "...lldddddddl..."],
        ["..l..l....l..l..",
         "...l.dddddd.l...",
         "...ddbbbbbbdd...",
         "Bbbdbbbbbb##bbbB",
         "w.bbBbbbbW#bW#.w",
         "..bbBBBbbWWbWWb.",
         "Bbb.BwBBbbbbbbbB",
         "w..bBBwBBbbbb..w",
         "..Bb.bBBBBb.bB..",
         "..w..w....w..w.."],
    ]),
    "white mouse": ({"m": "e4ecf8", "l": "ffffff", "s": "a4b4d4", "e": "f4a8b0", "t": "dc8894", "c": "ecbc3c", "C": "fce48c"}, [
        ["...........ee......",
         "..........eeeem....",
         "tt........eeemmmm..",
         "..tt..mmmmmeemm#mm.",
         "....tmmllllmmmmmmmt",
         "....smmmmmmmmmmlll.",
         "...sssssssssmm.....",
         "..tt...........tt.."],
        ["..........ee......",
         ".........eeeem....",
         "tt.......eeemmmm..",
         "..tt.mmmmmeemm#mm.",
         "....mmllllmmmmmmmt",
         "....smmmmmmmmmlll.",
         ".....ssssssmmm....",
         "......ttt..tt....."],
        [".......ee.m.....",
         "......eeeemm....",
         "......eeemmmm...",
         ".......mmmm#mm..",
         "......mmmmmmmmt.",
         ".....smmmmlll...",
         ".....smmmmmmmm..",
         "....smmmmmll....",
         "t...ssmmmmlll...",
         ".ttttsssmmmtt..."],
        [".......ee.m.....",
         "......eeeemm....",
         "......eeemmmm...",
         ".......mmmm#mm..",
         "......mmmmmmmmt.",
         ".....smmmmlllCc.",
         ".....smmmmmmCcc.",
         "....smmmmmlmccc.",
         "t...ssmmmmlll...",
         ".ttttsssmmmtt..."],
    ]),
    "ermine": ({"F": "ffffff", "f": "dce4f4", "s": "98a8cc", "e": "e8a4a8", "k": "2c2840", "S": "ffffff", "D": "b8d0ec", "d": "7c9ccc"}, [
        ["......ff..ff......",
         "......feFFef......",
         ".....FFFFFFFf.....",
         ".....F#FFF#Ff.....",
         "..S..FFFkFFFf.SS..",
         ".SSDSSSSSSSSSSDSS.",
         "SDDDDSSDDDSSDDDDDD"],
        ["......ff..ff......",
         "......feFFef......",
         ".....FFFFFFFf.....",
         ".....F#FFF#Ff.....",
         ".....FFFkFFFf.....",
         "......FF#FFf......",
         ".......FFFs.......",
         "......FFFFfs......",
         "......FFFFfs......",
         "..S..eFFFFfe..SS..",
         ".SSDSSSSSSSSSSDSS.",
         "SDDDDSSDDDSSDDDDDD"],
        ["................f.f..",
         "......FFFF.....FFFf..",
         "kk...FFFFFFf..FFF#FF.",
         ".kffFFFfffFFFFFFFFFFk",
         "...ffff...sFFFFFFff..",
         "...ss......fffffs....",
         "..ss.........s.ss...."],
        ["................f.f..",
         "...............FFFf..",
         "kk............FFF#FF.",
         ".kff.FFFFFFFFFFFFFFFk",
         "...fFFFFFFFFFFFFFff..",
         "....fffssssssffs.....",
         ".....ss.ss..ss.ss...."],
    ]),
    "salamander": ({"O": "48a0f4", "o": "2464c4", "y": "a8f4fc", "b": "b4d4f8", "r": "e85c84"}, [
        ["..............OOOO.",
         ".....y..y..y.OO#OOO",
         "...OOOyOOyOOyOOOOOO",
         "oooooooooooooooobbb",
         "....oobbbbbbbooo...",
         "...oo.........oo...",
         "..oo...........oo.."],
        ["..............OOOO.",
         "oo...y..y..y.OO#OOO",
         "ooooOOyOOyOOyOOOOOO",
         "..oooooooooooooobbb",
         ".....obbbbbbbooo...",
         "......oo....oo.....",
         ".......oo..oo......"],
        [".oo..........OOOO.",
         "oo...........O#OOO",
         "oo...y..y..yOOOOOO",
         "ooo.OOyOOyOOyOobbb",
         ".ooooooooooobbbo..",
         "....ooo.....ooo..."],
        [".oo..........OOOO.....",
         "oo...........O#OOO....",
         "oo...y..y..yOOOOOOrrrr",
         "ooo.OOyOOyOOyOobbb....",
         ".ooooooooooobbbo......",
         "....ooo.....ooo......."],
    ]),
    "snowflake": ({"C": "ffffff", "c": "a4ecfc", "d": "4cace4"}, [
        [".....c.C.c.....",
         "......cCc......",
         ".cc....C....cc.",
         "..Cc..CCC..cC..",
         ".cccCCCCCCCccc.",
         "....CC#C#CC....",
         "....CCCCCCC....",
         "....CC###CC....",
         ".cccCCCCCCCccc.",
         "..Cd..CCC..dC..",
         ".cd....C....dc.",
         "......dCd......",
         ".....d.C.d....."],
        ["....c.c.c......",
         ".....cCc...c...",
         "..c...C...cC.c.",
         ".cCc..CCCcCcc..",
         "...CCCCCCCC....",
         "...CCC#C#CCc...",
         ".ccCCCCCCCCCcc.",
         "...cCCC#CCC....",
         "....CCCCCCCC...",
         "..ccCcCCC..cCd.",
         ".d.Cd...C...d..",
         "...d...dCd.....",
         "......d.d.d...."],
        ["...c..c.c..c...",
         "...cC..C..Cc...",
         ".cc.Cc.C.cC.cc.",
         "...CcCCCCCcC...",
         ".c..CCCCCCC..c.",
         "..c.CC#C#CC.c..",
         ".CCCCCCCCCCCCC.",
         "..d.CC###CC.d..",
         ".d..CCCCCCC..d.",
         "...CdCCCCCdC...",
         ".dd.Cd.C.dC.dd.",
         "...dC..C..Cd...",
         "...d..d.d..d..."],
        ["......c.c.c....",
         "...c...cCc.....",
         ".c.Cc...C...c..",
         "..ccCcCCC..cCc.",
         "....CCCCCCCC...",
         "...cCC#C#CC....",
         ".ccCCCCCCCCCcc.",
         "....CCC#CCCc...",
         "...CCCCCCCC....",
         ".dCc..CCCcCcc..",
         "..d...C...dC.d.",
         ".....dCd...d...",
         "....d.d.d......"],
    ]),
}


def floor():
    """Frost flowers, clear crystals, heaps of snow, ferns, stumps, blue crystals, things in ice, snowmen."""
    def softer_blue(i, thing):
        thing = kit.without_pink(i, thing)
        if not 20 <= i < 24:  # the glowing crystals came out in the pure blue of a screen
            return thing
        pixels = np.array(thing).astype(int)
        harsh = (pixels[..., 2] > 120) & (pixels[..., 1] < 150)
        plum = (np.minimum(pixels[..., 0], pixels[..., 2]) - pixels[..., 1] > 40) & (pixels[..., 3] > 0)
        pixels[plum, :3] = (0x10, 0x20, 0x6C)
        pixels[harsh, 0] += 24
        pixels[harsh, 1] += 62
        pixels[harsh, 2] = pixels[harsh, 2] * 9 // 10
        return kit.Image.fromarray(pixels.clip(0, 255).astype(np.uint8))
    return kit.decor([thing for i in (1, 2, 3, 4) for thing in kit.eight(f"frozen-floor-{i}")], 8.0, change=softer_blue)


def webs():
    """The common webs, frozen: pale threads with drops of ice at some of the knots."""
    image = kit.webs("b4e4f8", "5c94c8", "6c84b8")
    thread = np.array(image)[..., 3] > 0
    around = sum(np.roll(thread, (y, x), (0, 1)).astype(int) for y in (-1, 0, 1) for x in (-1, 0, 1))
    knots = np.argwhere(thread & (around >= 6))
    for y, x in knots[::3]:
        dot(image, int(x), int(y), "ffffff")
        if y + 1 < 32 and x % 2:
            dot(image, int(x), int(y) + 1, "7cc4ec")
    return image


def light_threads(i, thing):
    """The drops hang on threads that were drawn black, which nobody sees in the dark."""
    if i < 4:
        return thing
    pixels = np.array(thing)
    solid = np.pad(pixels[..., 3] > 0, 1)
    alone = solid[1:-1, 1:-1] & ~solid[1:-1, :-2] & ~solid[1:-1, 2:] & (pixels[..., :3].astype(int).sum(-1) < 200)
    pixels[alone] = (0x4C, 0x94, 0xC0, 255)
    return kit.Image.fromarray(pixels)


def ceiling():
    """Long icicles, frost beards, thin icicles, frozen webs, glowing drops."""
    sheet = blank(128, 160)
    hanging = lambda name, change=None: kit.decor(kit.eight(name), 8.0, hanging=True, change=change)
    sheet.paste(hanging("frozen-ceiling-1"), (0, 0))
    second = hanging("frozen-ceiling-2", light_threads)
    sheet.paste(second.crop((0, 0, 128, 32)), (0, 64))
    sheet.paste(webs(), (0, 96))
    sheet.paste(second.crop((0, 32, 128, 64)), (0, 128))
    return sheet


def cover():
    """Snow, rime, warm glowing algae."""
    return kit.cover([
        (["34507c", "7ca0cc", "bcd8f0", "ffffff", "ffffff"], 3.6, 4, False, 0),
        (["1c3a5c", "3c7ca8", "74b4d8", "b8e4f8", "ffffff"], 0.8, 6, True, 0.3),
        (["06282c", "0c6460", "18a48c", "44e8b8", "e4fff0"], 1.8, 5, False, 0.6),
    ], 70)




def pool():
    """A warm spring with steam. Joins sideways; the last rows are plain dark water."""
    sheet = blank(128, 32)
    deep, dark, middle, light, shine = SPRING
    for frame in range(4):
        turn = frame / 4 * 2 * np.pi
        cell = blank(32, 32)
        for x in range(32):
            angle = 2 * np.pi * x / 32
            top = 10 + round(0.8 * np.sin(2 * angle + turn) + 0.5 * np.sin(angle - turn))
            for y in range(top, 32):
                depth = y - top
                wave = np.sin(2 * angle + turn + depth * 0.9) + 0.6 * np.sin(3 * angle - turn + depth * 0.5)
                if depth == 0:
                    colour = shine
                elif depth == 1:
                    colour = light
                elif depth < 8:
                    colour = light if wave > 1.3 else middle
                elif depth < 14:
                    colour = middle if wave > 0.9 else dark
                else:
                    colour = dark if wave > 1.2 and depth < 18 else deep
                dot(cell, x, y, colour)
        for at, late in ((8, 0), (24, 2)):  # steam: a thin ribbon that sways and tears further up
            for y in range(10):
                x = at + round(1.8 * np.sin(y * 0.75 + turn + late))
                if (y + frame * 2 + late) % 8 < (3 if y < 4 else 6):
                    dot(cell, x, y, "a4dce4" if y < 3 else "e8ffff")
                    if y > 3:
                        dot(cell, x + 1, y, "a4dce4")
        for n, (x, y) in enumerate(((5, 26), (16, 22), (28, 28))):  # bubbles rise by a quarter of their way
            rise = (frame + n) % 4
            dot(cell, x + rise % 2, y - rise * 3, light)
        sheet.paste(cell, (frame * 32, 0))
    return sheet


def mammoth(size):
    """The outline of a mammoth looking left, about 60 x 48 at size 1, as true and false."""
    y, x = np.mgrid[0:round(52 * size), 0:round(66 * size)] / size
    blob = lambda cx, cy, rx, ry: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    solid = blob(40, 24, 20, 13) | blob(32, 17, 13, 9) | blob(18, 17, 10, 11) | blob(18, 8, 6, 5)  # body, hump, head, top of the head
    for left, right in ((22, 29), (31, 36), (44, 49), (51, 58)):
        solid |= (x >= left) & (x <= right) & (y > 26)
    solid |= (y > 28) & (y < 35 + 3 * np.sin(x * 1.3)) & (x > 21) & (x < 59)  # the fur hangs in tufts
    solid |= (abs(x - (9 + 1.5 * np.sin(y / 5))) < 2.6) & (y > 16) & (y < 42)  # trunk
    solid |= (abs(np.hypot(x - 10, y - 24) - 11) < 1.5) & (y > 26) & (x < 19)  # tusk
    solid |= (abs(x - 60 - (y - 20) / 8) < 1) & (y > 18) & (y < 36)  # tail
    return solid


def backdrop():
    """A hall of ice: pillars that grew together, far peaks and a herd that stopped walking long ago."""
    far, middle, near = "0c1830", "112440", "17324e"
    view = kit.Backdrop("070d1e")
    random = np.random.default_rng(8)
    view.ridge(far, 24, [(2, 8), (5, 5)], 2, ceiling=True, steps=2)
    for x, tall, wide in ((40, 118, 44), (92, 86, 34), (150, 132, 48), (214, 92, 36), (276, 124, 46), (340, 98, 40)):  # peaks of ice
        for step in range(-wide, wide + 1):
            view.column(x + step, 192 - tall * (1 - abs(step) / wide) - (4 if step % 9 < 4 else 0), 192, far)
    for x, wide in ((8, 9), (122, 11), (238, 10), (316, 8)):  # pillars, thin in the middle
        for step in range(-wide * 3, wide * 3 + 1):
            open_ = max(0, (abs(step) - wide * 0.5) / (wide * 2.5)) ** 0.45 * 90 if abs(step) > wide * 0.5 else 0
            if open_ == 0:
                view.column(x + step, 0, 192, middle)
            else:
                view.column(x + step, 0, 92 - open_, middle)
                view.column(x + step, 104 + open_ * 0.9, 192, middle)
    view.ridge(middle, 28, [(2, 6), (3, 5), (11, 2)], 4)
    view.shape(mammoth(1), near, 42, 178)
    view.shape(mammoth(0.6), near, 176, 176)
    view.ridge(near, 18, [(2, 5), (5, 3), (13, 2)], 6)
    view.ridge(near, 7, [(3, 3), (8, 2)], 3, ceiling=True)
    at = 0
    while at < 380:
        long = int(random.integers(16, 62))
        view.spike(near, at, 0, long, 2 + long // 9, ceiling=True, sharp=1.1)
        at += int(random.integers(9, 22))
    for x, tall in ((130, 26), (138, 40), (147, 22), (290, 30), (299, 46), (308, 24), (366, 34), (374, 22)):  # crystals
        view.spike(near, x, 180, tall, 5, sharp=0.8)
    return view.picture()


MAKERS = {
    "landmarks": lambda: kit.landmarks("frozen"), "ruins": lambda: kit.ruins("frozen"), "floor": floor, "ceiling": ceiling, "cover": cover,
    "flow": lambda: kit.flow(["1c6cac", "38a0dc", "74d0f4", "b8f0fc", "ffffff"], (0.14, 0.44, 0.72, 0.9, 1), 9, 9, 4, 7),
    "pool": pool, "backdrop": backdrop, "critters": lambda: kit.critters(CRITTERS, DARK, "snowflake"),
}
FILES = {"floor": "decor-floor", "ceiling": "decor-ceiling", "cover": "moss"}

if __name__ == "__main__":
    for name in sys.argv[1:] or MAKERS:
        save(MAKERS[name](), f"tiles/frozen/{FILES.get(name, name)}.png")
