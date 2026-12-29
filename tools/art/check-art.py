"""Checks every picture named in src/render/art.js: size, clean alpha, cells, soles.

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
    "bailiff": (40, 56), "grub": (192, 32), "shopkeeper": (160, 288, 80, 72), "nuggets": (96, 48), "icons": (264, 24),
    "rock": (128, 512), "wall": (128, 512), "ore": (128, 128), "cracks": (48, 16), "ladder": (32, 32),
    "shaft": (64, 64), "lift": (64, 64), "headframe": (128, 112), "grass": (64, 16), "mountains": (256, 80),
    "cloud": (80, 32), "title-pixel": (768, 432), "panel": (48, 48), "counter": (64, 32), "lantern": (16, 32),
    "goods": (480, 48), "goods-big": (960, 96), "chest": (128, 24), "tooth": (24, 24), "skills": (320, 64), "skill-icons": (120, 24),
    "shopkeeper-big": (320, 576, 160, 144), "shopkeeper-huge": (480, 864, 240, 216), "agent-big": (480, 864, 240, 216),
    "bailiff-stamp-big": (720, 216, 240, 216), "boss": (864, 432, 144, 108), "counter-big": (128, 64), "lantern-big": (32, 64),
    "miner-punch": (256, 64, 64, 64), "miner-flop": (192, 64, 64, 64), "miner-shout": (192, 64, 64, 64),
    "relics": (896, 64, 64, 64), "relic-icons": (336, 24), "chest-big": (640, 144, 160, 144), "kevin": (128, 32, 32, 32),
    "kevin-pilot": (128, 32, 32, 32), "critters": (96, 96, 24, 16), "bat": (192, 48), "fusions": (560, 80),
    "knob-sign": (32, 40), "revolving-door": (160, 44),
    "moss": (128, 36), "rails": (128, 8), "decor-floor": (128, 256), "decor-ceiling": (128, 160), "ruins": (576, 64), "fusion-icons": (168, 24),
    "bombs-big": (480, 96, 96, 96), "bomb-icons": (120, 24), "bombs": (96, 120), "melon-slice": (48, 12),
    "dolly": (480, 80, 48, 40), "blast": (384, 64, 64, 64),
    "landmarks": (672, 128), "flow": (128, 64), "pool": (128, 32), "backdrop": (384, 192),  # for each region
    "miner-drill-side": (128, 64, 64, 64), "miner-drill-up": (128, 64, 64, 64), "miner-drill-down": (128, 64, 64, 64),
}
SOLES = {"miner-dig-side": 51, "miner-dig-up": 51, "miner-dig-down": 51, "miner-walk": 39, "miner-climb": 39, "miner-jump": 39}


def problems(name, pixels):
    key = name.removesuffix("-bare")
    expected, alpha = EXPECTED.get(key), pixels[..., 3]
    if not set(np.unique(alpha)) <= {0, 255}:
        yield "has half-transparent pixels"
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


def main():
    listing = (ASSETS.parent / "src/render/art.js").read_text(encoding="utf-8")
    failed, pictures = False, []
    for path in re.findall(r'"assets/([^"]+\.png)"', listing):
        file = ASSETS / path
        found = [] if file.exists() else ["is missing"]
        if file.exists():
            image = Image.open(file).convert("RGBA")
            pictures.append(image)
            found = list(problems(file.stem, np.array(image)))
            print(f"{path}: {image.width}x{image.height}, {len(image.getcolors(99999))} colours")
        for problem in found:
            failed = True
            print(f"  PROBLEM: {path} {problem}")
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
