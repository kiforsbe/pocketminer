# Example prompts

The best of the prompts in [prompts-used](prompts-used/INDEX.md), word for word, with why they worked and what the script did afterwards. The reference pictures of each are named in its file.

## 1. A small character with frames

[miner-walk.txt](prompts-used/miner-walk.txt)

**Why it worked:** It gives the size of a pixel twice, in the layout guide and in the reference. It also says for every frame which leg is in front, and that head and body are copies that only move down by one block.

**Afterwards:** `import-sheet.mjs` found the grid, lined the heads up and put every pose on the bottom row of a 32x40 cell. This became the master sheet for the miner.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands, do not edit files, do not use the CLI fallback. Then just say done.
Asset type: One image containing a sprite sheet for a game, 6 frames, 3 columns x 2 rows, read left to right, top to bottom.
Image 1: LAYOUT GUIDE. Six boxes, each exactly 32 x 32 art pixels; the small squares show the exact size of one art pixel.
Image 2: CHARACTER AND PIXEL-SIZE REFERENCE. This is genuine low-resolution pixel art enlarged: every block is ONE pixel. The miner is only about 31 pixels tall. Copy this character pixel for pixel and draw every frame with blocks of the same coarseness.
Primary request: a seamless 6-frame walk cycle of the miner from image 2, side view, facing right. Frame 6 flows back into frame 1.
Frames: 1 contact, near leg forward, far leg back, both heels apart. 2 down, weight on near leg, whole body one block lower. 3 passing, far leg swings past the straight near leg. 4 contact, far leg forward, near leg back. 5 down, weight on far leg, whole body one block lower. 6 passing, near leg swings past the straight far leg. Arms swing opposite to the legs. Far arm and far leg are a darker shade.
Constraints: head, helmet, lamp, face and torso are identical copies in every frame, only shifted down by one block in frames 2 and 5. Only arms and legs change. Same height, feet on the bottom edge of the box, head centred on the same vertical line. About 16 flat colours, each block one single flat colour, no shading inside a block, no half blocks, no thin lines, no anti-aliasing.
Background: solid flat magenta #FF00FF, no guide lines, no shadow, no text.
```

## 2. A second try after a too coarse first one

[shopkeeper-small.txt](prompts-used/shopkeeper-small.txt)

**Why it worked:** The first try, `nature-too-coarse.txt`, had four other things in the picture and a reference with large blocks. This one draws only the mole, shows him in small blocks, and says how large a block is: 1/180 of the width.

**Afterwards:** `snap-figures.py --pitch 12.4`. The second frame gave only the mouth. Eyes, nose and hand of the other frames were changed in `make-props.py`.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands, do not edit files, do not use the CLI fallback. Then just say done.
Asset type: One image containing a sprite sheet with 2 frames side by side, wide spacing, nothing touches its neighbour.
Image 1: CHARACTER, STYLE AND PIXEL-SIZE REFERENCE. Genuine pixel art enlarged: every block is ONE pixel. Draw THIS mole shopkeeper with SMALL blocks like these.
Primary request: the happy fat mole shopkeeper seen from the waist up, facing right: brown leather cap with two round goggles, grey-brown fur, closed smiling eyes, big round pink nose, bushy white moustache, cream shirt with rolled sleeves, dark red apron with two gold buttons, one hand raised in greeting, the other arm resting in front. Each frame about 74 small pixels wide and 66 tall, so every block is about 1/180 of the image width. Flat straight bottom edge where the counter will hide him. Frame 1: mouth CLOSED under the moustache. Frame 2: exactly the same picture, only the mouth is wide OPEN, talking. Everything else identical, pixel for pixel.
Constraints: 16-bit console pixel art, about 16 flat colours, dark outline, light from the top left, each block one single flat colour, no half blocks, no thin lines, no anti-aliasing, no blur, no glow, no text, no shadow on the ground, no motion lines, no dust.
Background: solid flat magenta #FF00FF everywhere around and between the pictures, no guide lines.
```

## 3. Existing things with twice the detail

[goods-big-1.txt](prompts-used/goods-big-1.txt)

**Why it worked:** Three things instead of five, so each gets more room. "94 blocks instead of 47" is clear, and each item has its own list of new details, so the extra pixels are used for something.

**Afterwards:** `goods_big()` in `make-shop.py` fits each thing into 94 pixels, with 32 colours each. Outlines stay one pixel thin.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands or edit files.
Asset type: one landscape image with THREE separate item sprites for a game shop in one row, all equally large, wide equal gaps between them, each as large as possible.
Image 1: SUBJECTS. Redraw exactly these items: same objects, same poses, same colours, same order. But draw them in pixel art that is TWICE AS FINE: each item is now 94 blocks tall or wide instead of 47, so there is room for much more detail.
Image 2: PIXEL FINENESS AND STYLE REFERENCE from the same game, true pixels enlarged. Match these small blocks, thin outlines and rich small details. Do not draw the grub.
Items, left to right: pickaxe with leather-wrapped grip (wood grain, hammer marks and bright edge on the steel); blue enamel mug of coffee with cream rim, a coffee drip and three curls of cream-coloured steam (chips and reflections in the enamel); stuffed leather backpack with bedroll, red strap, gold buckle and side pockets (stitching, creases, worn edges).
Outlines are one small block thick, near-black. Curves are smooth stair-steps of small blocks. Four to six shades per material, clean clusters, light from the top left, no stray single specks. All stand on the same ground line. About 40 flat colours.
Constraints: no anti-aliasing, no blur, no glow, no other text, no shadow on the ground.
Background: flat solid magenta #FF00FF everywhere.
```

## 4. A big person

[shopkeeper-huge.txt](prompts-used/shopkeeper-huge.txt)

**Why it worked:** It is a redraw and not a new idea: pose, outline and place stay, only the fineness changes. A separate reference shows how fine.

**Afterwards:** `make-people.py` cut it to a 240x216 cell with 40 colours and removed single stray pixels.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands or edit files.
Asset type: one single character sprite for a game shop, waist up, filling the picture.
Image 1: CHARACTER, POSE, COLOUR AND FRAMING REFERENCE. Redraw exactly this mole shopkeeper: same pose, same silhouette, same place in the picture, same closed smiling eyes and closed mouth. But draw him in pixel art that is TWICE AS FINE: he is now about 240 blocks wide instead of 134, so every block of the reference is replaced by several smaller ones and there is room for much more detail.
Image 2: PIXEL FINENESS AND STYLE REFERENCE from the same game, true pixels enlarged. Match these small blocks, thin outlines and small details. Do not draw the grub.
More detail: single tufts and strands of fur, fine strands in moustache and eyebrows, stitching, creases and worn leather on the cap, rivets and glass reflections on the goggles, fabric folds in the cream sleeves, seams and pocket on the red dungarees, embossed brass buttons, lines and pads of the open hand.
Outlines are one or two small blocks thick, near-black. Curves are smooth stair-steps of small blocks. Four to six shades per material, clean clusters, light from the top left, no stray specks. The bottom is cut off flat by a straight horizontal edge.
Constraints: about 40 flat colours, no anti-aliasing, no blur, no text, no shadow, nothing else in the picture.
Background: flat solid magenta #FF00FF everywhere.
```

## 5. One change to a finished picture

[shopkeeper-huge-mouth.txt](prompts-used/shopkeeper-huge-mouth.txt)

**Why it worked:** It names exactly one change, with its place and its size in image pixels, and repeats that nothing else may change.

**Afterwards:** The picture still differed slightly everywhere, as always. `with_part()` took only the rectangle of the mouth, so nothing trembles.

```text
Use the built-in image_gen tool exactly once, as an EDIT of Image 1. Do not run shell commands or edit files.
Image 1: a finished pixel-art game character. Return exactly the same picture, same size, same position, same pixels, same flat magenta #FF00FF background, with ONE change: his mouth is now wide open in the middle of a cheerful word: below the moustache, where the small smile was, there is a rounded dark red-brown opening about 140 image pixels wide and 80 high with a thin near-black outline, a pink-red tongue at the bottom and a hint of upper teeth under the moustache.
Same small pixel blocks, same colours and shading, thin near-black outlines, no anti-aliasing, no text. Everything else does not change at all.
```

## 6. A relative of a finished creature

[boss-dad.txt](prompts-used/boss-dad.txt)

**Why it worked:** The sheet of Gary is the template for layout, poses and size, so the prompt only has to describe the character. "No pink or magenta in the creature" protects it from the background clean-up.

**Afterwards:** `bosses()` in `make-skills.py` cuts all four family sheets in the same way, because the poses are in the same places.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands or edit files.
Asset type: one landscape 3:2 image, a game sprite sheet of ONE boss creature in 6 poses, 3 columns and 2 rows.
Image 1: LAYOUT, POSE, SIZE AND STYLE TEMPLATE: Gary, a giant fat grub. Make the same sheet for a member of his family: the same 6 poses at the same places and the same size, the same body build, the same pixel block size, thin near-black outline, two big shiny GOLD TEETH and little feet, always facing right.
Primary request: GARY'S DAD: blue-grey skin (slate blue, clearly bluish), a flat tweed cap in brown and ochre pulled low between the antennae, a huge bushy dark-grey walrus moustache above the gold teeth, thick eyebrows, dark orange antenna balls and feet. Grumpy retired-miner look.
The extras stay on in every pose and move with the head: walking, humped walking, crouching flat, leaping with the mouth wide open, dizzy (spiral eye, tongue out, three yellow stars above), asleep (eyes closed, snore bubble).
Nothing may stick out further than the head and antennae of the template do. About 24 flat colours, clean clusters, light from the top left, perfectly even square pixel grid. No anti-aliasing, no text, no letters, no shadow on the ground, no grid lines.
Background: flat solid magenta #FF00FF everywhere, so no pink or magenta in the creature.
```

## 7. Tiny icons

[skill-icons-and-tooth.txt](prompts-used/skill-icons-and-tooth.txt)

**Why it worked:** One reference for the coarse blocks, one for the subjects with "simplify them strongly". It repeats that 22 blocks is all there is.

**Afterwards:** `make-skills.py` made 24x24 cells of them. The flop icon is still a bit busy: a whole figure is a lot for 22 blocks.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands or edit files.
Asset type: one landscape image with SIX separate tiny game icons in one row, all equally large, wide equal gaps between them.
Image 1: PIXEL SIZE AND STYLE REFERENCE. Genuine very low-resolution pixel art enlarged: every icon is only 22 blocks wide, each block is ONE pixel. Draw with blocks of exactly this coarseness and this outline style. Do not draw these subjects.
Image 2: SUBJECTS for icons 1 to 5; simplify them strongly.
Primary request, left to right: 1 the miner with red helmet belly-flopping, arms spread, over a cracked grey rock; 2 a clenched fist flying right with orange-yellow flames behind; 3 a big pickaxe with steel head, gold fitting and red gem, diagonal; 4 a red and brass megaphone pointing right with two pale-blue sound arcs; 5 a yellow hand drill pointing right with a big steel spiral bit; 6 one shiny GOLD TOOTH, a molar with two roots, bright highlight at the top left.
Every icon is 22 by 22 large square blocks, no more: bold simple shapes, readable when tiny. One-block near-black outline. About 16 flat colours. No half blocks, no anti-aliasing, no text, no shadow.
Background: flat solid magenta #FF00FF everywhere.
```

## 8. New funny objects in a row

[relics-1.txt](prompts-used/relics-1.txt)

**Why it worked:** Every object has one clear joke, and "instantly readable silhouettes" keeps it simple. Flames and sound rings are asked for as solid blocks, so they survive without soft edges.

**Afterwards:** `relics()` in `make-relics.py`, 64x64 cells. Violet edges on the pale blue rings were cleaned by `no_violet()`.

```text
Use the built-in image_gen tool exactly once. Do not run shell commands or edit files.
Asset type: one landscape image with FOUR separate funny magic relics for a game in one row, all equally large, wide equal gaps between them, nothing touching.
Image 1: PIXEL DENSITY AND STYLE REFERENCE from the same game. Match its thin near-black outlines, rich colours, shading and block size. Do not draw these subjects.
Primary request, left to right: 1 a terrified yellow canary with huge eyes, sweating, squeezed into a tiny brass birdcage with a ring on top; 2 a worn red-and-cream open box of oversized matches with thick red-headed matches sticking out, one of them lit with a big flame; 3 a big red horseshoe magnet with steel tips, with a cute smiling orange-fruit fridge magnet stuck to it; 4 a pickaxe whose head is a huge silver tuning fork with two prongs, wooden handle, pale-blue sound rings at both sides of the prongs.
Bold, comic, instantly readable silhouettes. Each object fills a square of 62 by 62 blocks on a perfectly even square pixel grid (one block is about 8 image pixels). Outlines one block thick. Three to five shades per material, clean clusters, light from the top left, no stray specks. About 28 flat colours in total. Steam, sparks, rings and flames are solid flat blocks with hard edges, close to their object.
Constraints: no anti-aliasing, no blur, no glow, no letters or digits, no shadow on the ground.
Background: flat solid magenta #FF00FF everywhere, so no pink or magenta in the objects.
```

## 9. A full scene

[title-a.txt](prompts-used/title-a.txt)

**Why it worked:** It says what to keep from the old picture and what to improve, limits the text to the logo, and keeps a calm corner for the menu. Two versions with different compositions were made at once.

**Afterwards:** `painting()` in `make-props.py`: 768x432 pixels, 192 colours, always an existing colour and never a blend.

```text
Use the built-in image_gen tool exactly once to create ONE image. Do not run shell commands, do not edit files, do not use the CLI fallback. After it is created just say done.
Asset type: widescreen title screen for the game "POCKET MINER", landscape 16:9, 1664x936 or the closest wide size.
Image 1: THE CURRENT TITLE SCREEN. Keep its identity: the same big chunky golden logo POCKET MINER with the mine cart full of gold as the second N, pickaxe on the left and shovel on the right, the same cheerful miner with red helmet and lamp, blue dungarees, timber mine entrance in a hill of rounded cobblestones, lanterns, sack, bright blue sky. Make it clearly BETTER: stronger composition, more depth, richer light, more charm and humour, cleaner shapes.
Image 2: THE CAST of the game, for their looks: the miner; the Bailiff, a teal ghost in a dark bowler hat and coat with monocle and briefcase; a cream coloured grub with red antennae and a gold nugget in its mouth; the mole shopkeeper with goggles and white moustache.
Style: masterful late 16-bit console pixel art (1994-1996), fine even square pixels as if painted at 640x360, crisp dark outlines, ordered dithering only in the sky, limited rich palette, warm lantern light against cool blue shadows, light from the top left. No blur, no smooth gradients, no photo look, no 3D look.
Text: only the logo, spelled exactly POCKET MINER. No other words, no buttons, no interface, no border, no watermark.
Composition: logo large across the upper middle, fully inside the picture with a margin, about 60 percent of the width. The miner stands proud in the lit entrance slightly right of the middle, one boot on a pile of gold, pickaxe over the shoulder, grinning. Behind him in the dark tunnel, unnoticed, the glowing Bailiff leans in and points at his pocket watch. The grub nibbles the gold heap at the lower right. The mole waves from a tiny wooden shop stall at the far right. Lower left quarter: calm dark cobblestone ground without details, because the menu buttons go there. Distant mountains, waterfall and pine trees at the sides, golden morning light.
```
