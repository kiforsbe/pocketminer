# Prompt template

Replace everything in `<...>` and delete lines you do not need. Save it as a text file and run `scripts/generate.py`.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands or edit files.
Asset type: <one landscape image with THREE separate item sprites for a game in one row, all equally large, wide equal gaps between them, nothing touching>.
Image 1: <PIXEL SIZE AND STYLE REFERENCE. Genuine low-resolution pixel art enlarged: every block is ONE pixel. Draw with blocks of exactly this coarseness and this outline style. Do not draw its subject.>
Image 2: <CHARACTER REFERENCE. Copy this character exactly: ...>
Primary request: <subject, view, direction, materials, colours, expression>.
<Frames: 1 ..., 2 ..., 3 ... What is identical in all of them.>
<Each figure> is <W> blocks wide and <H> blocks high on a perfectly even square pixel grid. All stand on the same ground line.
Outlines are one block thick, near-black. <Three to five> shades per material, clean clusters, light from the top left, no stray specks. About <28> flat colours.
Constraints: one flat colour per block, no half blocks, no anti-aliasing, no blur, no glow, no text, no shadow on the ground<, no motion lines, no dust>.
Background: flat solid magenta #FF00FF everywhere, so no pink or magenta in the <figure>.
```

## The slots

| Slot | What to write | Why |
| --- | --- | --- |
| Opening line | Leave it as it is | One picture for each run, and Codex does nothing else |
| Asset type | How many pictures, in what layout, how far apart | Wide gaps are needed to cut the figures out |
| Image 1, 2 ... | What each reference is for, and what must *not* be copied from it | Without "do not draw the miner" he appears in the picture |
| Subject | One sentence with the one funny or special thing about it | Bold, simple shapes survive at small sizes |
| View | "seen from the side, facing right", "straight from the front", "waist up" | The game expects everything to face right |
| Size | In **blocks**, not pixels: "28 blocks wide and 20 high" | Together with the reference this sets the coarseness. Always check it in the result |
| Colours | Name them for each part, and give the total | Stops new colours from creeping in |
| Light and outline | Top left; one block, near-black | Same as everything else in the game |
| Background | Magenta `#FF00FF` | Easy to remove. Do not use it behind purple or pink figures without `purple=True` in `snapped()`. A real transparent background also worked once (`grub.txt`), but is less certain |
| Frames | A numbered list with one clear pose each | "Walking" alone gives six similar pictures |
| Keep identical | Head, body size, ground line, direction | Reduces jitter. The script removes the rest |
| Avoid | Only things that really turned up before | Long lists of forbidden things weaken the request |

Colour counts that worked: 12 to 16 for small sprites, 20 to 28 for goods and bosses, 40 for the big people.

## Variants

### One object

```text
Asset type: one single <hanging miner's lantern> sprite for a game<, WITHOUT any chain above it>.
Image 1: SUBJECT, SHAPE AND COLOUR REFERENCE. Redraw this <lantern> in much finer pixel art with twice as many pixels in each direction.
Image 2: PIXEL DENSITY AND STYLE REFERENCE, genuine 16-bit pixel art enlarged. Match its shading, thin outlines and detail. Do not draw <the stall>.
The <lantern> is <26> blocks wide and <44> blocks high, filling most of the picture.
```

A single small thing fills the picture with very large blocks. Then `snap-figures.py` needs `--pitch`.

### Sheet of objects

```text
Asset type: one landscape image with <FOUR> separate <items> in one row, all equally large, wide equal gaps between them, nothing touching.
Primary request, left to right: 1 <...>; 2 <...>; 3 <...>; 4 <...>.
Bold, comic, instantly readable silhouettes. Each object fills a square of <62 by 62> blocks (one block is about <8> image pixels).
```

Three to six in a row works well. Fewer things give more pixels to each. For tiny icons write: "Every icon is 22 by 22 large square blocks, no more: bold simple shapes, readable when tiny", and give an existing icon row as Image 1.

### Character with frames

For small figures, one sheet:

```text
Asset type: One image containing a sprite sheet for a game, <4> frames in one row, read left to right, equal wide spacing.
Image 1: CHARACTER AND PIXEL-SIZE REFERENCE. Genuine low-resolution pixel art enlarged: every block is ONE pixel. Copy this character exactly and draw every frame with blocks of the same coarseness.
Frames: 1 <pose>. 2 <pose>. 3 <pose>. 4 <pose>.
Constraints: head, face and torso are identical copies in every frame. Same height, feet on the same ground line, head centred on the same vertical line.
```

For relatives of a finished creature, use its sheet as "LAYOUT, POSE, SIZE AND STYLE TEMPLATE" and describe only what differs.

For big figures, draw one picture and then one edit for each change:

```text
Use the built-in image_gen tool exactly once, as an EDIT of Image 1. Do not run shell commands or edit files.
Image 1: a finished pixel-art game character. Return exactly the same picture, same size, same position, same pixels, same flat magenta #FF00FF background, with ONE change: <what changes, where it is, how many image pixels large, what stays joined to what>.
Same small pixel blocks, same colours and shading, thin near-black outlines, no anti-aliasing, no text. Everything else does not change at all.
```

### Tile texture

Draw it in a script (`tools/art/make-tiles.py`). The generated tile set did not import well: edges must match exactly, and a generator cannot promise that. Use a generated scene only as a mood picture for colours and the shape of the stones. If you try anyway, ask for one texture and not a tile set:

```text
Asset type: one square seamless texture for a game, <128 by 128> blocks, no objects.
Primary request: <rounded cobbles with dark mortar, three to five shades per stone>, evenly lit and calm. No large or unique details, because they show up as a grid when it repeats.
```

This last variant has not been tried. Everything else on this page comes from prompts that were used.

### Full scene

```text
Asset type: widescreen <title screen> for the game "<NAME>", landscape 16:9, 1664x936 or the closest wide size.
Image 1: <THE CURRENT PICTURE. Keep its identity: ... Make it clearly BETTER: stronger composition, more depth, richer light.>
Image 2: THE CAST of the game, for their looks: <one short description each>.
Style: masterful late 16-bit console pixel art (1994-1996), fine even square pixels as if painted at 640x360, crisp dark outlines, ordered dithering only in the sky, limited rich palette, light from the top left. No blur, no smooth gradients, no photo look, no 3D look.
Text: only the logo, spelled exactly <NAME>. No other words, no buttons, no interface, no border, no watermark.
Composition: <what is where, in thirds of the picture>. <Lower left quarter>: calm and dark without details, because <the menu> goes there.
```

Make two versions at once with different compositions and choose. A scene has no even grid, so it must go through `painting()`.
