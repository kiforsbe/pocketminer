"""Makes a reference picture for the generator: true pixels, enlarged, on flat magenta.

python reference.py <in.png> <out.png> [--crop x,y,w,h] [--scale 8] [--margin 4]

The generator copies the size of the blocks it is shown, so the scale decides how coarse
the answer gets. Rule of thumb: the picture that comes back is about 1500 to 2200 wide, so
for a figure of N blocks across that should fill it, use a scale of about 1500 / N.
--crop is in pixels of the input (one cell of a sheet, for example). --margin adds empty
pixels around it before enlarging. Transparent parts become magenta, the key colour.
"""
import argparse

from PIL import Image

KEY = (255, 0, 255, 255)


def main():
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("source")
    options.add_argument("target")
    options.add_argument("--crop")
    options.add_argument("--scale", type=int, default=8)
    options.add_argument("--margin", type=int, default=4)
    chosen = options.parse_args()
    picture = Image.open(chosen.source).convert("RGBA")
    if chosen.crop:
        x, y, width, height = map(int, chosen.crop.split(","))
        picture = picture.crop((x, y, x + width, y + height))
    edge = chosen.margin
    result = Image.new("RGBA", (picture.width + 2 * edge, picture.height + 2 * edge), KEY)
    result.alpha_composite(picture, (edge, edge))
    result = result.resize((result.width * chosen.scale, result.height * chosen.scale), Image.Resampling.NEAREST)
    result.convert("RGB").save(chosen.target)
    print(f"{chosen.target}: {result.width}x{result.height}, {chosen.scale} picture pixels per art pixel")


if __name__ == "__main__":
    main()
