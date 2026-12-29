# Making sprites with Codex

Image generators only imitate pixel art: the blocks are uneven and full of extra colours. These scripts turn a generated sheet into real pixel art, where one art pixel is one image pixel and every pixel is either solid or fully transparent.

Run once: `npm install --prefix tools/art`

## 1. Generate

Give Codex a picture that already is low-resolution pixel art, enlarged. `pixel-reference.png` works. Without it the blocks are too uneven to recover.

```powershell
Get-Content prompt.txt | codex exec -m gpt-6.3-astra --skip-git-repo-check -s read-only -C . -i tools/art/pixel-reference.png -
```

The image lands in `~/.codex/generated_images/<session id>/`. Prompt that works:

```text
Use the built-in image_gen tool exactly once. Do not run shell commands or edit files.
Asset type: One image containing a sprite sheet for a game, <4> frames in <one row>, read left to right.
Image 1: PIXEL-SIZE REFERENCE ONLY. Genuine low-resolution pixel art enlarged: every block is ONE pixel.
Draw with blocks of exactly this coarseness and this outline style. Do not draw the miner.
Primary request: <subject, side view, facing right, size in art pixels>. Frames: 1 <pose>, 2 <pose>, ...
Head and face identical in every frame, feet on the same ground line, equal spacing between frames.
Constraints: about 12 flat colours, one flat colour per block, no half blocks, no anti-aliasing, no text, no shadow.
Background: genuinely transparent PNG with a real alpha channel. Not a checkerboard, not white, not a colour.
```

For the miner, call the reference `CHARACTER AND PIXEL-SIZE REFERENCE` and ask for the same character. For a sheet with several rows, add a layout guide as another image:
`node tools/art/guide-frames.mjs guide.png <columns> <rows> <cell width> <cell height> <scale>`

## 2. Import

```powershell
node tools/art/import-sheet.mjs grub.png grub-sheet.png 4x1 48x32
```

Arguments: input, output, columns x rows, cell size, then optionally the number of colours (24) and a key colour such as `ff00ff`. Use a key colour only for an image without transparency.

The importer never stretches a pose. It lines the heads up, stands every pose on the bottom row, and stops with a message if a pose does not fit or no steady pixel grid is found. In both cases, use a larger cell or generate again.

### Separate figures

Icons, props and single figures don't sit in equal cells. Ask for a flat magenta `#FF00FF` background and use:

```powershell
python tools/art/snap-figures.py icons.png out-folder --colours 20
```

It cuts out every figure, finds the size of its blocks and saves `0.png`, `1.png` and so on. If a figure looks mushy, zoom in on the original, measure one block and pass it with `--pitch 12.4`. Block sizes follow the reference picture and the size you ask for in blocks, so for a big bust show the finished shopkeeper as pixel-size reference (`-i` may be used twice) and say how many blocks wide the figure is. Ask for all frames side by side in one picture, then let the script keep one body and take only the moving part from the others.

Snapped figures that the scripts use are kept in `tools/art/source`.

## 3. Check

Play the frames in order at game size, and fix stray pixels by hand.

Whole scenes and tile sets do not import well. Use generated scenes as mood pictures. Terrain needs the 47-tile blob set, whose edges must match exactly, so it should be assembled from one seamless texture instead of generated tile by tile.

Sizes, palettes and the scripts that draw the rest are described in [docs/art-guide.md](../../docs/art-guide.md).

The grid is found by [@xprite/pixelate](https://www.npmjs.com/package/@xprite/pixelate) (MIT).
