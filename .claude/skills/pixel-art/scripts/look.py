"""Shows a finished sheet enlarged on several backgrounds, and finds jitter between frames.

python look.py <sheet.png> <out.png> [--cell 64x64] [--scale 4]

Every row of the sheet is drawn on brown topsoil, blue shale, near-black abyss and daylight
sky: a figure must read on all four. With --cell it also prints which part of each frame
differs from the first frame in its row. In a talking or waving figure only the part that
moves may be named; if the whole figure is, the frames were cut from different pictures.
Use tools/art/check-art.py as well: that one checks sizes and soles against the game.
"""
import argparse

import numpy as np
from PIL import Image

BACKGROUNDS = ["87512f", "4c5d84", "1d132b", "7cc4f0"]


def main():
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("sheet")
    options.add_argument("target")
    options.add_argument("--cell")
    options.add_argument("--scale", type=int, default=4)
    chosen = options.parse_args()
    sheet = Image.open(chosen.sheet).convert("RGBA")
    pixels = np.array(sheet)
    alpha = pixels[..., 3]
    solid = alpha > 0
    colours = len(np.unique(pixels[solid][:, :3], axis=0))
    print(f"{sheet.width}x{sheet.height}, {colours} colours, {int(((alpha > 0) & (alpha < 255)).sum())} half-transparent pixels")
    rgb = pixels[..., :3].astype(int)
    pink = solid & (np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1] > 90)
    print(f"{int(pink.sum())} pixels close to the magenta key")

    if chosen.cell:
        width, height = map(int, chosen.cell.split("x"))
        if sheet.width % width or sheet.height % height:
            raise SystemExit(f"The sheet does not divide into cells of {width}x{height}")
        for y in range(0, sheet.height, height):
            first = pixels[y:y + height, :width]
            for x in range(width, sheet.width, width):
                rows, columns = np.nonzero((pixels[y:y + height, x:x + width] != first).any(-1))
                changed = f"x {columns.min()}-{columns.max()}, y {rows.min()}-{rows.max()}" if len(rows) else "nothing"
                print(f"row {y // height} frame {x // width}: differs from frame 0 in {changed}")

    # Wide sheets are stacked one background below the other, tall ones side by side.
    wide = sheet.width >= sheet.height
    result = Image.new("RGBA", (sheet.width * (1 if wide else 4), sheet.height * (4 if wide else 1)))
    for i, colour in enumerate(BACKGROUNDS):
        part = Image.new("RGBA", sheet.size, f"#{colour}")
        part.alpha_composite(sheet)
        result.paste(part, (0, i * sheet.height) if wide else (i * sheet.width, 0))
    result.resize((result.width * chosen.scale, result.height * chosen.scale), Image.Resampling.NEAREST).save(chosen.target)


if __name__ == "__main__":
    main()
