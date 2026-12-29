"""Cuts every figure out of a generated picture and snaps it to real pixels.

python tools/art/snap-figures.py <in.png> <out folder> [--colours 20] [--pitch 12.5] [--bg ff00ff] [--box x,y,w,h]

import-sheet.mjs is made for animation sheets with equal cells. This one is for
pictures with several separate things on one flat background (icons, props,
trees). Figures are saved as 0.png, 1.png, ... row by row, without any margin.
Without --pitch the block size is measured; pass it when the sizes printed look
wrong. --box limits the work to one part of the picture.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image


def background_mask(pixels, colour):
    """True where the picture shows the flat background or is transparent."""
    rgb = pixels[..., :3].astype(int)
    if tuple(colour) == (255, 0, 255):
        # Blended edges are partly magenta too: red and blue both far above green.
        tint = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
        close = tint > 90
    else:
        close = np.abs(rgb - np.array(colour)).max(-1) < 40
    return close | (pixels[..., 3] < 128)


def figures(solid, join=9):
    """Bounding boxes of separate things. Parts closer than `join` pixels belong together."""
    small = solid[: solid.shape[0] // join * join, : solid.shape[1] // join * join]
    small = small.reshape(small.shape[0] // join, join, -1, join).any((1, 3))
    seen, boxes = np.zeros_like(small), []
    for start in zip(*np.nonzero(small)):
        if seen[start]:
            continue
        seen[start] = True
        queue, cells = [start], []
        while queue:
            y, x = queue.pop()
            cells.append((y, x))
            for ny in range(max(0, y - 1), min(small.shape[0], y + 2)):
                for nx in range(max(0, x - 1), min(small.shape[1], x + 2)):
                    if small[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        queue.append((ny, nx))
        ys, xs = zip(*cells)
        top, left = min(ys) * join, min(xs) * join
        part = solid[top:(max(ys) + 1) * join, left:(max(xs) + 1) * join]
        rows, columns = np.nonzero(part.any(1))[0], np.nonzero(part.any(0))[0]
        box = (left + columns[0], top + rows[0], left + columns[-1] + 1, top + rows[-1] + 1)
        if (box[2] - box[0]) * (box[3] - box[1]) > 1500:
            boxes.append(box)
    return boxes


def edges(pixels, axis):
    """How much the picture changes at each line across the given axis."""
    change = np.abs(np.diff(pixels.astype(int), axis=axis)).sum(-1)
    strength = np.minimum(change, 200).sum(1 - axis).astype(float)
    return np.concatenate([[0], strength])


def measure_pitch(lines):
    """The block size whose evenly spaced lines explain most of the edges."""
    near = lines + np.append(lines[1:], 0) + np.append(0, lines[:-1])  # edges wander by a pixel
    best = (-1, 0)
    for pitch in np.arange(5, 26, 0.05):
        for phase in np.arange(0, pitch, 0.5):
            at = np.round(np.arange(phase, len(lines), pitch)).astype(int)
            at = at[at < len(lines)]
            # Take off what a grid this fine would catch by pure chance.
            score = near[at].sum() / lines.sum() - 3 / pitch
            best = max(best, (score, pitch))
    return best[1]


def cuts(lines, pitch):
    """Cut positions about one pitch apart, each moved to the nearest real edge."""
    length = len(lines)
    lines = np.append(lines, 0)
    slack = max(1, round(pitch * 0.18))
    best = {0: (0.0, None)}
    count = max(1, round(length / pitch))
    history = []
    scale = lines.max() or 1
    for step in range(1, count + 1):
        following = {}
        for position, (score, _) in best.items():
            for size in range(max(2, round(pitch) - slack), round(pitch) + slack + 1):
                to = position + size
                if to > length + slack:
                    continue
                gain = lines[min(to, length)] / scale - 0.04 * abs(size - pitch)
                if to not in following or score + gain > following[to][0]:
                    following[to] = (score + gain, position)
        history.append(following)
        best = following
    position = min(best, key=lambda to: (abs(to - length) * 0.5 - best[to][0]))
    result = [position]
    for following in reversed(history):
        position = following[position][1]
        result.append(position)
    return [min(length, at) for at in reversed(result)]


def snap(pixels, empty, pitch, colours):
    """One output pixel per block: the median colour of the block's middle."""
    marked = pixels[..., :3].copy()
    marked[empty] = (255, 0, 255)
    xs, ys = cuts(edges(marked, 1), pitch), cuts(edges(marked, 0), pitch)
    result = np.zeros((len(ys) - 1, len(xs) - 1, 4), np.uint8)
    for y in range(len(ys) - 1):
        for x in range(len(xs) - 1):
            inset_y, inset_x = (ys[y + 1] - ys[y]) // 4, (xs[x + 1] - xs[x]) // 4
            area = np.s_[ys[y] + inset_y:max(ys[y] + inset_y + 1, ys[y + 1] - inset_y), xs[x] + inset_x:max(xs[x] + inset_x + 1, xs[x + 1] - inset_x)]
            hidden = empty[area]
            if hidden.size and hidden.mean() < 0.5:
                block = pixels[area][~hidden][:, :3]
                result[y, x] = (*np.median(block, 0).astype(int), 255)
    solid = result[..., 3] > 0
    flat = Image.fromarray(result[solid][None, :, :3])
    flat = flat.quantize(colours, Image.Quantize.MAXCOVERAGE, kmeans=3, dither=Image.Dither.NONE).convert("RGB")
    result[solid, :3] = np.array(flat)[0]
    return Image.fromarray(result)


def main():
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("source")
    options.add_argument("folder", type=Path)
    options.add_argument("--colours", type=int, default=20)
    options.add_argument("--pitch", type=float)
    options.add_argument("--bg", default="ff00ff")
    options.add_argument("--box")
    chosen = options.parse_args()
    pixels = np.array(Image.open(chosen.source).convert("RGBA"))
    if chosen.box:
        x, y, width, height = map(int, chosen.box.split(","))
        pixels = pixels[y:y + height, x:x + width]
    empty = background_mask(pixels, [int(chosen.bg[i:i + 2], 16) for i in (0, 2, 4)])
    boxes = figures(~empty)
    # Reading order: things whose heights overlap form one row.
    rows = []
    for box in sorted(boxes, key=lambda b: b[3]):
        row = next((r for r in rows if box[1] < (r[0][1] + r[0][3]) / 2 < box[3]), None)
        row.append(box) if row else rows.append([box])
    ordered = [box for row in rows for box in sorted(row)]
    chosen.folder.mkdir(parents=True, exist_ok=True)
    pitch = chosen.pitch
    if not pitch:
        found = [measure_pitch(edges(pixels[b[1]:b[3], b[0]:b[2]], axis)) for b in ordered for axis in (0, 1)]
        pitch = float(np.median(found))
        print("block sizes found:", " ".join(f"{p:.2f}" for p in found))
    print(f"using {pitch:.2f}")
    for number, (left, top, right, bottom) in enumerate(ordered):
        area = np.s_[top:bottom, left:right]
        picture = snap(pixels[area], empty[area], pitch, chosen.colours)
        picture.save(chosen.folder / f"{number}.png")
        print(f"{number}.png {picture.width}x{picture.height} from {left},{top}")


if __name__ == "__main__":
    main()
