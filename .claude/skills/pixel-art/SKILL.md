---
name: pixel-art
description: Use when making or changing pixel art for Pocket Miner or in its 16-bit style - sprites, characters, animation frames, bosses, icons, shop goods, tiles, scenery, title pictures - or when generated pixel art comes out blurry, uneven, too coarse, jittery or with pink edges.
---

# Pixel art for Pocket Miner

An image generator only imitates pixel art. So every picture is made in two halves: the generator draws the idea, and a script turns it into real pixels. Tiles and very small or exact things skip the generator and are drawn by a script.

Paths below start at the root of the repository, except `scripts/` and `references/`, which are in this folder.

## Firm rules

- **One art pixel is one picture pixel**, everywhere. The size of a pixel is set by the 31 px miner and the 32x32 tiles.
- **A thing may be any size.** 32x32 limits the pixel, not the object: bosses and shop people fill many tiles.
- **Never enlarge or scale unevenly.** If something must be bigger, draw it again with more pixels.
- **Hard alpha:** solid or fully clear, no glow, no blur.
- **Dark outline**, one pixel, on characters, props and ore. Not on rock, clouds and mountains.
- **Few colours:** 8 to 24 for a small figure, up to 40 for the big people. Light from the top left.
- **No jitter:** all frames share one body. Only the part that moves may differ.
- The scripts overwrite their pictures. Ask before running one on a picture the owner has edited by hand.

Sizes, cells, palettes and where the feet stand: [docs/art-guide.md](../../../docs/art-guide.md). Read it before you choose a size.

## Which way to make it

| Picture | Way |
| --- | --- |
| Rock, walls, ore, anything that repeats | Script, like `make-tiles.py`. Generated tiles never join up. |
| Very small or exact things (32x24 chest, ladder, panel) | Script, with the helpers in `pixels.py` |
| New miner poses | Script: walk-sheet head + written body + drawn arms, like `make-miner.py` and `make-skills.py` |
| Creatures, people, goods, icons, plants | Generate, then snap |
| Title and other full scenes | Generate, then `painting()` in `make-props.py` |

## Workflow

Work in a scratch folder outside the repository. Python needs Pillow and numpy.

**1. Make references.** The generator copies the block size it is shown, so this decides how coarse the answer gets.

```powershell
python .claude/skills/pixel-art/scripts/reference.py assets/sprites/shop/icons.png work/ref.png --crop 0,0,144,24 --scale 10
```

Use one picture for the block size and, if needed, a second one for the character. Say in the prompt what each is for and what must not be copied from it.

**2. Write the prompt** from [references/prompt-template.md](references/prompt-template.md). Good ones to start from: [references/example-prompts.md](references/example-prompts.md).

**3. Generate.** Needs a Codex CLI that is logged in. One picture takes about a minute; run at most two or three at once.

```powershell
python .claude/skills/pixel-art/scripts/generate.py work/prompt.txt -i work/ref.png -o work/thing-1.png
```

**4. Pick.** Look at the picture and zoom in on one part. Judge the shape and idea first, then count blocks: is the figure about as many blocks wide as you asked? If not, change the reference or the size sentence and try once more. After two tries, take another way.

**5. Snap to real pixels.** Pick the tool by the kind of picture:

| Picture | Tool |
| --- | --- |
| Small animation, equal cells | `node tools/art/import-sheet.mjs in.png out.png 4x1 48x32 24 ff00ff` (first `npm install --prefix tools/art`) |
| Separate things with clear, even blocks | `python tools/art/snap-figures.py in.png out-folder --colours 20` |
| An exact size, or fine blocks | `cut_out()` and `snapped()` in `make-shop.py` |
| One figure with edited copies | `cells()` and `with_part()` in `make-people.py` |
| Full scene | `painting()` in `make-props.py` |

They reduce the colours first and then take one existing colour per pixel. An ordinary resize blends colours, so do not use it.

**6. Clean and assemble in a script.** Copy the generated picture to `tools/art/source/` and add a function to the `make-*.py` it belongs to, so the picture can always be made again. For talking, winking or waving, generate the figure once, then ask for *edits* of that picture, and paste only the changed rectangle onto the first one.

**7. Check.**

```powershell
python .claude/skills/pixel-art/scripts/look.py assets/sprites/people/shopkeeper-huge.png work/look.png --cell 240x216
python tools/art/check-art.py work/all.png
```

`look.py` shows the sheet on brown, blue, black and sky, and prints what differs between frames. `check-art.py` checks everything listed in `src/render/art.js`. Open both pictures and look at them.

**8. See it in the game**, in the dark mine and in the light, next to the miner. Then follow "Adding it to the game" in the art guide.

**9. Save the prompt** in `references/prompts-used/` with the same header as the others, and add it to [INDEX.md](references/prompts-used/INDEX.md). Failed prompts are worth keeping too. Do not save the `.log` files: they hold local paths.

## How to judge a result

- **At real size:** can you tell what it is in one second? If not, the shape is wrong, and no cleaning helps.
- **Next to the miner:** are its pixels as big as his, and its outline as thin?
- **Enlarged:** no stray single pixels, no half blocks, no pink or grey rim, clean groups of colour.
- **On dark rock:** does the outline still separate it?
- **As animation:** does only the intended part move? Do the feet stay on one row?
- **Repeating pictures, four side by side:** does any detail show up as a grid?

## What went wrong before

| What you see | Cause | What helped |
| --- | --- | --- |
| Far too coarse | The reference had large blocks | A finer reference: a crop in real pixels, enlarged less |
| More blocks than asked for (chest: 44 instead of 28) | Small sizes are ignored | A 22-block icon as reference and "every icon is 22 by 22 large square blocks, no more", or draw it by script |
| Mush after snapping | The figure has more blocks than the target size | Never squeeze. Use a bigger cell or generate again |
| Every block became 2x2 pixels | `snap-figures.py` only searches blocks up to 26 px and found half of one | Measure one block and pass `--pitch 33.9` |
| Not enough detail for a bigger version | An enlarged small picture has no more detail | "Same figure, but TWICE AS FINE: 240 blocks wide instead of 134", with the first result as Image 1 |
| The miner changes size between sheets | Every sheet is drawn anew | Use the head and colours of `miner-walk.png` in every sheet |
| The whole figure trembles when he talks | An edit is never exactly the same picture | Paste only the changed rectangle; snap all versions side by side so they share colours |
| Pink edges, pink glass | The magenta background mixes in | `snapped()` removes it; see also `clear_glass()` and `no_violet()` in `make-relics.py` |
| Purple coat or dark red turned black | The magenta clean-up was too strong | `purple=True` in `snapped()`; say "no pink or magenta in the figure" |
| A dull figure in a sheet | One palette for the whole sheet | One palette for each figure |
| "Blocked by the safety system" | The word choice looked violent (a man swinging a pickaxe down) | Do not try to get around it. Draw it by script |
| Codex made no picture from a relative path | It looked in another folder | `generate.py` always passes full paths |

## Files here

- `scripts/generate.py`, `reference.py`, `look.py`: each explains itself with `--help`
- [references/prompt-template.md](references/prompt-template.md): the template and five variants
- [references/example-prompts.md](references/example-prompts.md): the best prompts and why they worked
- [references/prompts-used/INDEX.md](references/prompts-used/INDEX.md): all prompts, word for word

Everything that turns pictures into game art stays in `tools/art`, so there is only one version of it.
