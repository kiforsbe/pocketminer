"""Checks every picture named in src/render/art.js and every one below assets/tiles:
size, clean alpha, cells, soles, and whether the ores stand out on the rock of the other regions.

Run: python tools/art/check-art.py [preview.png]
With a file name it also draws all pictures four times enlarged for a look.
"""
import re
import sys

import numpy as np
from PIL import Image

from pixels import ASSETS

# Size of the whole picture, then of one cell for poses that must fit in their cell.
EXPECTED = {
    "miner-walk": (96, 80, 32, 40), "miner-dig-side": (256, 64, 64, 64), "miner-dig-up": (256, 64, 64, 64),
    "miner-dig-down": (256, 64, 64, 64), "miner-climb": (128, 40, 32, 40), "miner-jump": (64, 40, 32, 40),
    "bailiff": (40, 56), "grub": (192, 32), "shopkeeper": (160, 288, 80, 72), "nuggets": (96, 48), "icons": (288, 24),
    "rock": (128, 512), "wall": (128, 512), "ore": (252, 144), "cracks": (48, 16), "ladder": (32, 32),
    "shaft": (64, 64), "lift": (64, 64), "headframe": (128, 112), "grass": (64, 16), "mountains": (256, 80),
    "cloud": (80, 32), "title": (768, 432), "panel": (48, 48), "counter": (64, 32), "lantern": (16, 32),
    "goods": (528, 48), "goods-big": (1056, 96), "chest": (128, 24), "tooth": (24, 24), "diamond": (24, 24), "skills": (320, 64), "skill-icons": (120, 24),
    "shopkeeper-big": (320, 576, 160, 144), "shopkeeper-huge": (480, 864, 240, 216), "agent": (480, 864, 240, 216),
    "bailiff-bald": (240, 216), "bailiff-hat": (108, 68),
    "bailiff-stamp": (720, 216, 240, 216), "boss": (864, 432, 144, 108), "counter-big": (128, 64), "lantern-big": (32, 64),
    "miner-punch": (256, 64, 64, 64), "miner-flop": (192, 64, 64, 64), "miner-shout": (192, 64, 64, 64),
    "relics": (896, 64, 64, 64), "relic-icons": (336, 24), "chest-big": (640, 144, 160, 144), "kevin": (128, 32, 32, 32),
    "kevin-pilot": (128, 32, 32, 32), "critters": (96, 96, 24, 16), "bat": (192, 48), "fusions": (560, 80),
    "knob-sign": (32, 40), "revolving-door": (160, 44),
    "moss": (128, 36), "rails": (128, 8), "decor-floor": (128, 256), "decor-ceiling": (128, 160), "ruins": (576, 64), "fusion-icons": (168, 24),
    "bombs-big": (480, 96, 96, 96), "bomb-icons": (120, 24), "bombs": (96, 120), "melon-slice": (48, 12),
    "dolly": (480, 80, 48, 40), "blast": (384, 64, 64, 64),
    "landmarks": (672, 128), "flow": (128, 64), "pool": (128, 32), "backdrop": (384, 192),  # for each region
    "miner-drill-side": (128, 64, 64, 64), "miner-drill-up": (128, 64, 64, 64), "miner-drill-down": (128, 64, 64, 64),
    "hat-slug": (96, 24), "pickpocket": (256, 24, 32, 24), "rude-flower": (128, 40, 32, 40), "not-a-chest": (200, 36, 40, 36),
    "previous-owner": (160, 48, 40, 48), "miner-faint": (192, 40, 48, 40), "finds": (192, 24, 24, 24), "hearts": (64, 14),
    "seed": (20, 10), "traps": (288, 32),
    "perk-icons": (168, 24), "perks": (720, 80), "for-sale": (34, 42),
}
REGIONS = ("desert", "frozen", "jungle")
# Every region has its own copy of these, in the same layout as the grasslands.
PER_REGION = ("rock", "wall", "grass", "tree", "pine", "bush", "mountains")
LARGEST_PLANT = (60, 64)  # the game centres plants, but the yard has no room for bigger ones
SOLES = {"miner-dig-side": 51, "miner-dig-up": 51, "miner-dig-down": 51, "miner-walk": 39, "miner-climb": 39, "miner-jump": 39}


def problems(name, pixels):
    key = name.removesuffix("-bare")
    expected, alpha = EXPECTED.get(key), pixels[..., 3]
    if not set(np.unique(alpha)) <= {0, 255}:
        yield "has half-transparent pixels"
    if key in ("tree", "pine", "bush"):
        if pixels.shape[1] > LARGEST_PLANT[0] or pixels.shape[0] > LARGEST_PLANT[1]:
            yield "is too big for the yard"
        if not alpha[-1].any():
            yield "does not stand on its last row"
    if not expected:
        return
    if pixels.shape[1::-1] != expected[:2]:
        yield f"is {pixels.shape[1]}x{pixels.shape[0]}, expected {expected[0]}x{expected[1]}"
        return
    if len(expected) < 4:
        return
    width, height = expected[2:]
    for y in range(0, expected[1], height):
        for x in range(0, expected[0], width):
            cell, where = alpha[y:y + height, x:x + width] > 0, f"cell {x // width},{y // height}"
            if not cell.any():
                yield f"{where} is empty"
                continue
            if cell[0].any() or (key.startswith("miner-dig") and (cell[:, 0].any() or cell[:, -1].any() or cell[-1].any())):
                yield f"{where} touches its border"
            if key in SOLES:
                # The body fills the columns around the middle; a pick lies further out.
                body = cell[:, width // 2 - 10:width // 2 + 3]
                lowest = np.nonzero(body.any(1))[0][-1]
                if lowest != SOLES[key]:
                    yield f"{where} stands on row {lowest}, expected {SOLES[key]}"


def brightness(pixels):
    return pixels[..., :3] @ np.array([0.299, 0.587, 0.114])


def faint_ores(folder):
    """Ores that hardly differ from a layer of rock. A difference in brightness or in colour will do.

    The grasslands are left out: their coal on shale (6 here) is the weakest pair there is,
    and only its outline and shine show it. Nothing new may come near that.
    """
    rock = np.array(Image.open(ASSETS / "tiles" / folder / "rock.png").convert("RGBA")).astype(float)
    ore = np.array(Image.open(ASSETS / "tiles/ore.png").convert("RGBA")).astype(float)
    for layer in range(4):
        stone = rock[layer * 128:layer * 128 + 128].reshape(-1, 4)[:, :3]
        for row in range(8):
            lump = ore[row * 18:row * 18 + 18].reshape(-1, 4)
            lump = lump[lump[:, 3] > 0][:, :3]
            inner = lump[brightness(lump) > np.percentile(brightness(lump), 30)]  # without the outline
            light = abs(brightness(inner).mean() - brightness(stone).mean())
            colour = np.linalg.norm(inner.mean(0) - stone.mean(0))
            if max(light, colour / 2) < 14:
                yield f"layer {layer}: ore {row} is hard to see (brightness {light:.0f}, colour {colour:.0f})"


def main():
    listing = (ASSETS.parent / "src/render/art.js").read_text(encoding="utf-8")
    failed, pictures = False, []
    paths = re.findall(r'"assets/([^"]+\.png)"', listing)
    paths += [f"tiles/{region}/{name}.png" for region in REGIONS for name in PER_REGION]
    for path in dict.fromkeys(paths):
        file = ASSETS / path
        found = [] if file.exists() else ["is missing"]
        if file.exists():
            image = Image.open(file).convert("RGBA")
            pictures.append(image)
            found = list(problems(f"miner-{file.stem}" if file.parent.name == "miner" else file.stem, np.array(image)))
            print(f"{path}: {image.width}x{image.height}, {len(image.getcolors(99999))} colours")
        for problem in found:
            failed = True
            print(f"  PROBLEM: {path} {problem}")
    for folder in REGIONS:
        for problem in faint_ores(folder):
            failed = True
            print(f"  PROBLEM: tiles/{folder}: {problem}")
    if len(sys.argv) > 1:
        sheet = Image.new("RGBA", (532, sum(p.height + 4 for p in pictures) + 4), (84, 76, 100, 255))
        y = 4
        for picture in pictures:
            sheet.alpha_composite(picture, (4, y))
            y += picture.height + 4
        sheet.resize((sheet.width * 4, sheet.height * 4), Image.Resampling.NEAREST).save(sys.argv[1])
    print("Something is wrong, see above." if failed else "All pictures are in order.")
    sys.exit(failed)


if __name__ == "__main__":
    main()
