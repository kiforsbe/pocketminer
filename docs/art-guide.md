# Art guide

How the pictures in Pocket Miner are made, and how to add one. The list of pictures the game loads is `src/render/art.js`; keep that file and this page in step.

## The rules

- One art pixel is one image pixel. The game does the enlarging.
- A pixel is either solid or fully transparent. No soft edges, glows or blur.
- Use few colours: 8 to 24 for one figure. The title picture has 128.
- Light comes from the top left. Highlights sit there, shadows at the bottom right.
- Characters, props and ore have a dark outline. Rock, clouds and mountains do not.
- Rock must stay calm, so that the miner and the ore stand out.
- Anything that repeats must join up without a seam. Avoid single striking details in it, because they show up as a grid.

## Sizes

Sizes are in pixels. Cells are read left to right, then top to bottom.

| Picture | Size | Cells and notes |
| --- | --- | --- |
| `sprites/miner-walk` | 96x80 | 3x2 of 32x40, frame 2 (counted from 0) also stands still |
| `sprites/miner-dig-side`, `-up`, `-down` | 256x64 | 4x1 of 64x64: raised, coming down, hit, pulling back |
| `sprites/miner-climb` | 128x40 | 4x1 of 32x40, seen from behind |
| `sprites/miner-jump` | 64x40 | 2x1 of 32x40: rising, falling |
| `sprites/miner-*-bare` | same | The same frames without trousers |
| `sprites/miner-punch` | 256x64 | 4x1 of 64x64: fist back, further back, flying 1, flying 2 |
| `sprites/miner-flop` | 192x64 | 3x1 of 64x64: arms wide, falling 1, falling 2 |
| `sprites/miner-shout` | 192x64 | 3x1 of 64x64: deep breath, shouting 1, shouting 2 |
| `sprites/miner-drill-side`, `-up`, `-down` | 128x64 | 2x1 of 64x64, the bit turns between the two |
| `sprites/bailiff` | 40x56 | One picture |
| `sprites/grub` | 192x32 | 4x1 of 48x32 |
| `sprites/shopkeeper` | 160x288 | 2x4 of 80x72: mouth closed, mouth open; rows smiling, nose twitch, eyes open, hand up |
| `sprites/shopkeeper-big`, `-huge` | 320x576, 480x864 | The same 2x4 in cells of 160x144 and 240x216 |
| `sprites/agent-big` | 480x864 | 2x4 of 240x216: mouth closed, mouth open; rows smiling, winking, looking at you, coins in his eyes |
| `sprites/bailiff-stamp-big` | 720x216 | 3x1 of 240x216: stamp raised, coming down, pressed |
| `sprites/goods`, `goods-big` | 480x48, 960x96 | The ten upgrades in the order of `icons`, standing on the last row |
| `sprites/chest` | 128x24 | 4x1 of 32x24: wooden closed, open, golden closed, open |
| `sprites/boss` | 864x432 | 6x4 of 144x108: walk 1, walk 2, crouch, leap, dizzy, asleep; rows Gary, Dad, Mum, Grandma |
| `sprites/tooth` | 24x24 | Gold tooth |
| `sprites/skills`, `skill-icons` | 320x64, 120x24 | 5x1: flop, punch, pick, shout, drill |
| `sprites/relics`, `relic-icons` | 896x64, 336x24 | 14x1: canary, matches, magnet, echo, springs, cat, moustache, slippers, sneeze, espresso, kevin, clock, doorknob, lunchbox. New ones go to the right end |
| `sprites/chest-big` | 640x144 | 4x1 of 160x144: closed, rattling, half open, wide open; the same from row 81 down |
| `sprites/kevin`, `kevin-pilot` | 128x32 | 4x1 of 32x32: fly 1, fly 2, biting, happy |
| `sprites/fusions`, `fusion-icons` | 560x80, 168x24 | 7x1: Grandma's Revenge, Black Hole Cat, Meteor Boots, Kevin's Squadron, Midas Flu, the Bailiff's Day Off, Revolving Door |
| `sprites/bombs-big`, `bomb-icons` | 480x96, 120x24 | 5x1: dynamite, Dolly, gum, melon, the Really Big One. The big ones stand on the last row |
| `sprites/bombs` | 96x120 | 4x5 of 24x24, on the last row; rows as above, row 1 is empty because Dolly has her own sheet. Columns: fuse burning 1, 2, 3, white and red flash. Gum in column 2 clings to a wall at the right edge of its cell, so it only burns in 0 and 1 |
| `sprites/melon-slice` | 48x12 | 4x1 of 12x12, a quarter turn clockwise each |
| `sprites/dolly` | 480x80 | 10x2 of 48x40, facing right, on the last row, head turned a little to us in every frame: walk 1 to 4, crouching, rising, falling, grazing, bleating, puffed up; row 1 the same with hot wool |
| `sprites/blast` | 384x64 | 6x1 of 64x64 around the middle of the cell: flash, burst, full size, breaking up, smoke ring, last puffs |
| `sprites/knob-sign` | 32x40 | One picture on the last row. The post is in columns 13 to 19, so x = 16 is the marked spot |
| `sprites/revolving-door` | 160x44 | 4x1 of 40x44, one loop, on the last row. The frame never changes; the opening is columns 7 to 32, rows 13 to 38 of a cell |
| `sprites/critters` | 96x96 | 4x6 of 24x16, facing right. Rows: blob (crawl 1, 2, squashed, splat), beetle (run 1, 2, sitting, on its back), mouse (run 1, 2, sitting, with cheese), worm (peeking 1, 2, wiggling 1, 2), salamander (run 1, 2, sitting, tongue out), jelly (one pulse, floats in the middle of its cell) |
| `sprites/bat` | 192x48 | 6x2 of 32x24: asleep, one eye open, wings up, level, down, startled; row 0 brown, row 1 purple. Hanging ones begin at row 0 |
| `sprites/nuggets` | 96x48 | 8 ores across, 4 looks down, 12x12 each |
| `sprites/icons` | 264x24 | 11x1 of 24x24: pick, coffee, bag, haggling, boots, ladder, goat, gloves, clock, lift, coin |
| `tiles/rock`, `tiles/wall` | 128x512 | Four seamless 128x128 textures: topsoil, shale, basalt, abyss |
| `tiles/ore` | 128x128 | 8 columns of 16x16, 8 ores down (see below) |
| `tiles/cracks` | 48x16 | 3x1 of 16x16, light to heavy |
| `tiles/ladder` | 32x32 | Repeats downwards |
| `tiles/shaft` | 64x64 | Repeats downwards, posts are 8 wide |
| `tiles/lift` | 64x64 | See-through middle, the floor is rows 60 to 63 |
| `tiles/headframe` | 128x112 | The opening is columns 32 to 95, like the shaft |
| `tiles/grass` | 64x16 | Repeats sideways. Blades are rows 0 to 2, turf hangs from row 3 |
| `tiles/moss` | 128x36 | 4x3 of 32x12: green, lichen, glowing violet. Row 4 lies on the floor line. Looks join in any order |
| `tiles/rails` | 128x8 | 4x1 of 32x8: whole, whole, bent, with a gap. Join in any order, stand on row 7 |
| `tiles/decor-floor` | 128x256 | 4x8 of 32x32, standing on the last row: moss, brown mushrooms, glowing mushrooms, ferns, stalagmites, crystals, bones and boot, rubble |
| `tiles/decor-ceiling` | 128x160 | 4x5 of 32x32, hanging from row 0: roots, moss and vines, stalactites, cobwebs, glow-worm threads. Cobweb 0 is for a left corner, 1 for a right corner |
| `tiles/ruins` | 576x64 | 6x1 of 96x64, on the last row: timber frame, broken frame, fallen rock, minecart, napping skeleton, sign |
| `tiles/jungle/decor-floor` | 128x256 | Like `tiles/decor-floor`: ferns, red mushrooms, violet mushrooms (glow), orchids, knotted roots, green crystals (glow), bones with flowers, grinning plants |
| `tiles/jungle/decor-ceiling` | 128x160 | Like `tiles/decor-ceiling`: thick roots, vines, vines with flowers, webs with dew (0 for a left corner, 1 for a right one), spores (glow) |
| `tiles/jungle/moss` | 128x36 | Like `tiles/moss`: leafy moss, violet mycelium, teal fungus (glows) |
| `tiles/jungle/ruins` | 576x64 | 6x1 of 96x64, on the last row: pillar, broken pillar, stone frog, stone face, camp with hammock, temple lamp (light) |
| `tiles/jungle/landmarks` | 672x128 | 3x1 of 224x128, on the last row: shrine with golden idol, giant mushroom, root with eyes |
| `tiles/grasslands/landmarks` | 672x128 | The same cells: violet geode, derailed train, dwarf workshop |
| `tiles/jungle/flow`, `tiles/grasslands/flow` | 128x64 | 4x1 of 32x64, water and lava. Repeats downwards, moves 16 rows a frame, the edges stay |
| `tiles/jungle/pool`, `tiles/grasslands/pool` | 128x32 | 4x1 of 32x32, water with lily pads and lava with bubbles. Repeats sideways; the surface is about row 10, pads and bubbles reach row 7 |
| `tiles/jungle/backdrop`, `tiles/grasslands/backdrop` | 384x192 | Far cave, solid, repeats sideways only |
| `tiles/jungle/critters` | 96x96 | Like `sprites/critters`: leaf caterpillar, ant with a leaf, monkey, worm with a flower hat, spore frog, spore jelly |
| `tiles/desert/decor-floor` | 128x256 | Like `tiles/decor-floor`: dry grass, cactuses, cactuses in flower, ox skulls, urns, amber crystals (glow), bones in sand, heaps of sand |
| `tiles/desert/decor-ceiling` | 128x160 | Like `tiles/decor-ceiling`: dry roots, chains, sandstone spikes, cobwebs (0 for a left corner, 1 for a right one), amber drops (glow) |
| `tiles/desert/moss` | 128x36 | Like `tiles/moss`: blown sand, cracked ochre, ember dust (glows) |
| `tiles/desert/ruins` | 576x64 | 6x1 of 96x64, on the last row: column, broken column, arch in sand, jackal, mummy with a sandwich, torch (light) with a warning |
| `tiles/desert/landmarks` | 672x128 | 3x1 of 224x128, on the last row: tomb door with two torches (light), treasure niche with giant amber (glows), startled pharaoh |
| `tiles/desert/critters` | 96x96 | Like `sprites/critters`: larva, scarab with its ball, fennec, sand worm, lizard, lamp ghost |
| `tiles/frozen/decor-floor` | 128x256 | Like `tiles/decor-floor`: frost flowers, clear crystals (glow), heaps of snow, frozen ferns, stumps of ice, blue crystals (glow), things in ice, snowmen |
| `tiles/frozen/decor-ceiling` | 128x160 | Like `tiles/decor-ceiling`: long icicles, frost beards, thin icicles, frozen webs (0 for a left corner, 1 for a right one), drops (glow) |
| `tiles/frozen/moss` | 128x36 | Like `tiles/moss`: snow, rime, teal algae (glow) |
| `tiles/frozen/ruins` | 576x64 | 6x1 of 96x64, on the last row: sled, frozen crate, tent, explorer in ice, signpost, stove (light) |
| `tiles/frozen/landmarks` | 672x128 | 3x1 of 224x128, on the last row: mammoth in ice, hot spring with monkey and penguin, gate of ice |
| `tiles/frozen/critters` | 96x96 | Like `sprites/critters`: snow grub, ice mite, white mouse, ermine in the snow, blue salamander, snowflake |
| `tiles/desert/flow`, `tiles/frozen/flow` | 128x64 | 4x1 of 32x64, sand and meltwater. Repeats downwards, everything moves 16 rows a frame, the ragged edges too |
| `tiles/desert/pool`, `tiles/frozen/pool` | 128x32 | 4x1 of 32x32, quicksand and warm spring. Repeats sideways; the surface is about row 10, bubbles and steam rise above it |
| `tiles/desert/backdrop`, `tiles/frozen/backdrop` | 384x192 | Far cave, solid, repeats sideways only |
| `tiles/tree`, `pine`, `bush`, `hut` | 52x60, 35x62, 35x18, 83x63 | No empty margin, they stand on their last row |
| `tiles/mountains` | 256x80 | Repeats sideways |
| `tiles/cloud` | 80x32 | |
| `title-pixel` | 768x432, fills a 16:9 picture exactly | Made from `tools/art/source/title.png` |
| `ui/panel` | 48x48 | Nine pieces of 16x16; the middle pieces repeat |
| `ui/counter` | 64x32 | Repeats sideways |
| `ui/lantern` | 16x32 | Hangs from row 0 |
| `ui/counter-big`, `ui/lantern-big` | 128x64, 32x64 | The same two, drawn larger |

Ore rows are coal, copper, tin, iron, silver, gold, ruby, sapphire. Columns 0 to 3 are four full looks that can be mixed freely. Columns 4 to 7 are the rounded outer corners of a vein: top left, top right, bottom left, bottom right. A 32x32 block is made of four such 16x16 quarters.

## How the miner stands

- He faces right and is about 31 pixels tall and 18 to 20 wide. Keep it that way in every sheet.
- In 32x40 cells he stands on the bottom row, 39.
- In 64x64 dig cells the middle of his body is at x = 32 and his soles are on row 51. The 12 rows below are for the pick when he digs down.
- His head is the same in every walk and dig frame. Only the body, arms and pick change.

## Colours

| What | From dark to light |
| --- | --- |
| Topsoil | `56301f` `6f4027` `87512f` `a0673b` `bb834e` |
| Shale | `2c3858` `3b4a6e` `4c5d84` `61739a` `8092b6` |
| Basalt | `292237` `372e49` `463b5a` `594d6f` `72658a` |
| Abyss | `140d1e` `1d132b` `281a39` `35234a` `493062`, magma `4c121e` `7a261c` |
| Wood | `1e0d0a` `6b3212` `a55a1a` `d57f22` `f5ad48` |
| Iron | `0d0e1a` `3e4560` `717a96` `a5aec4` `e6ebf5` |
| Miner | outline `030101`, red `d7241e` `f44226`, blue `0a4eba` `0e62da`, skin `f89a47` `fcbf71`, boots `bd5906` `d67821` |
| Inside panels | `141226` |

Ore and mortar colours are at the top of their sections in `tools/art/make-tiles.py`. Wood and iron are in `tools/art/pixels.py`.

## Changing a picture

Most pictures are drawn by scripts that always give the same result. They need Python with Pillow and numpy.

| Script | Draws |
| --- | --- |
| `tools/art/make-tiles.py` | Rock, wall, ore, nuggets, cracks, ladder, shaft, lift, grass |
| `tools/art/make-miner.py` | Dig, climb, jump and all `-bare` sheets |
| `tools/art/make-props.py` | Icons, shopkeeper, screen parts, scenery, title |
| `tools/art/make-shop.py` | Chests, goods, `shopkeeper-big`, big lantern and counter |
| `tools/art/make-people.py` | `shopkeeper-huge`, `agent-big`, `bailiff-stamp-big` |
| `tools/art/make-skills.py` | Bosses, tooth, skill emblems, the miner's punch, flop, shout and drill sheets |
| `tools/art/make-relics.py` | Relics, fusions and their icons, the big chest, Kevin |
| `tools/art/make-bombs.py` | The five bombs, large and small, Dolly the sheep, melon slices, the blast |
| `tools/art/make-doors.py` | The doorknob's signpost, the turning door |
| `tools/art/make-life.py` | Critters, bats, cave plants, moss, rails, ruins |
| `tools/art/make-region-jungle.py` | Everything below ground that only the jungle has |
| `tools/art/make-region-grasslands.py` | Landmarks, lava and far background of the grasslands |
| `tools/art/make-region-desert.py`, `make-region-frozen.py` | Everything below ground that only the desert and the frozen peaks have. Shared parts are in `region_kit.py` |

Change the script and run it. A picture edited by hand is overwritten the next time its script runs, so remove its `save` line if you want to keep hand edits. `miner-walk`, `bailiff` and `grub` have no script.

After changing `miner-walk.png`, run `make-miner.py`: heads and colours come from it.

## Making a new picture

- **Tiles and simple props:** draw them in a script.
- **Characters and detailed props:** generate a picture and turn it into real pixels. [tools/art/README.md](../tools/art/README.md) explains how.

Two things about generated figures: they often change size between sheets, so reuse the head from the walk sheet; and the smallest details of a figure decide how coarse it gets, so show the generator a reference with small blocks.

## Checking it

1. Run `python tools/art/check-art.py preview.png`. It checks sizes, transparency, cells and soles, and draws everything four times enlarged.
2. Look at the preview, and at repeating pictures next to themselves.
3. Look at it in the game, in the dark as well as in the light.

## Adding it to the game

1. Save it below `assets/`.
2. Add a name and path to `PICTURES` in `src/render/art.js`, with its layout in a comment.
3. Add its size to `EXPECTED` in `tools/art/check-art.py` and to the table above.
4. Draw it with `art.images.<name>`, after asking `art.ready("<name>")`.
