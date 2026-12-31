# Art guide

How the pictures in Pocket Miner are made, and how to add one. The list of pictures the game loads is `src/render/art.js`; keep that file and this page in step.

## The rules

- One art pixel is one image pixel. The game does the enlarging.
- A pixel is either solid or fully transparent. No soft edges, glows or blur.
- Use few colours: 8 to 24 for one figure. The title picture has 128.
- Light comes from the top left. Highlights sit there, shadows at the bottom right.
- Characters, props and ore have a dark outline. Rock, clouds and mountains do not.
- Creatures look natural and a little eerie, like the grub, the bats and the critters: no grins, no big cartoon eyes, no clothes on animals.
- Rock must stay calm, so that the miner and the ore stand out.
- Anything that repeats must join up without a seam. Avoid single striking details in it, because they show up as a grid.

## Folders

| Folder in `assets/` | What is in it |
| --- | --- |
| `sprites/miner/` | The miner, one sheet for each thing he does |
| `sprites/people/` | Those who speak: the shopkeeper, the agent, the Bailiff |
| `sprites/creatures/` | Bosses, grubs, Kevin, bats, Dolly, and what bites, steals, spits and haunts |
| `sprites/things/` | What lies, flies or stands in the mine: chests, nuggets, bombs, the sign |
| `sprites/shop/` | Large pictures and small icons of everything one can own |
| `tiles/` | Parts of the mine that are the same in every region |
| `tiles/grasslands/`, `desert/`, `frozen/`, `jungle/` | The same set of file names in each: rock, plants, ruins, landmarks, animals |
| `ui/` | The title picture, panels, lanterns, the counter |

Only what the game loads belongs in `assets/`. Sources for pictures are in `tools/art/source`. How the tunes made with this project's own tools came about is written in `tools/audio/loops`, beside two tunes that are not used; who made the others is in [CREDITS.md](../CREDITS.md).

## Sizes

Sizes are in pixels. Cells are read left to right, then top to bottom.

| Picture | Size | Cells and notes |
| --- | --- | --- |
| `sprites/miner/walk` | 96x80 | 3x2 of 32x40, frame 2 (counted from 0) also stands still |
| `sprites/miner/dig-side`, `-up`, `-down` | 256x64 | 4x1 of 64x64: raised, coming down, hit, pulling back |
| `sprites/miner/climb` | 128x40 | 4x1 of 32x40, seen from behind |
| `sprites/miner/jump` | 64x40 | 2x1 of 32x40: rising, falling |
| `sprites/miner/*-bare` | same | The same frames without trousers |
| `sprites/miner/punch` | 256x64 | 4x1 of 64x64: fist back, further back, flying 1, flying 2 |
| `sprites/miner/flop` | 192x64 | 3x1 of 64x64: arms wide, falling 1, falling 2 |
| `sprites/miner/shout` | 192x64 | 3x1 of 64x64: deep breath, shouting 1, shouting 2 |
| `sprites/miner/drill-side`, `-up`, `-down` | 128x64 | 2x1 of 64x64, the bit turns between the two |
| `sprites/people/bailiff` | 40x56 | One picture |
| `sprites/miner/faint` | 192x40 | 4x1 of 48x40, on the last row: staggering, falling over backwards, lying still with his helmet beside him, the same with the lamp gone out |
| `sprites/creatures/grub` | 192x32 | 4x1 of 48x32 |
| `sprites/creatures/hat-slug` | 96x24 | 4x1 of 24x24, a cave slug: hanging from row 0, falling, clinging to a head, the same breathing in. The last two stand on the last row with a hollow underside |
| `sprites/creatures/pickpocket` | 256x24 | 8x1 of 32x24, a cave rat on the last row: running 1 to 4, the same with a pouch in its mouth |
| `sprites/creatures/rude-flower` | 128x40 | 4x1 of 32x40, a pitcher plant on the last row: hanging left, hanging right, throat full, spitting. Its open mouth is at the right edge of the plant, about 24 pixels above the ground |
| `sprites/creatures/not-a-chest` | 200x36 | 5x1 of 40x36: closed like `sprites/things/chest` (which begins at column 4, row 12) with a glint in the keyhole, peeking, wide open, hopping 5 pixels off the ground, shut on a bone |
| `sprites/creatures/previous-owner` | 160x48 | 4x1 of 40x48, a floating ghost whose tail ends about row 43: hiding his face 1, 2, reaching out 1, 2 |
| `sprites/things/finds` | 192x24 | 8x1 of 24x24, on the last row: coins, wallet, pocket watch, spoon, portrait of the Bailiff, false teeth, toy duck, sandwich |
| `sprites/things/hearts` | 64x14 | 4x1 of 16x14: full, empty, cracking, in two |
| `sprites/things/seed` | 20x10 | 2x1 of 10x10: flying, turned a little |
| `tiles/traps` | 288x32 | 9x1 of 32x32: boards over a hole whole, cracked and sagging, broken off (all in the top rows, full width); loose stone plate, pressed down; puffball ripe, burst; bear trap open, shut (all on the last row) |
| `sprites/people/shopkeeper-big`, `-huge` | 320x576, 480x864 | 2x4 in cells of 160x144 and 240x216: mouth closed, mouth open; rows smiling, nose twitch, eyes open, hand up |
| `sprites/people/agent` | 480x864 | 2x4 of 240x216: mouth closed, mouth open; rows smiling, winking, looking at you, coins in his eyes |
| `sprites/people/bailiff-stamp` | 720x216 | 3x1 of 240x216: stamp raised, coming down, pressed |
| `sprites/people/bailiff-bald`, `bailiff-hat` | 240x216, 108x68 | The last of those cells taken apart, for when he laughs his hat off. The hat belongs at column 58, row 14 |
| `sprites/shop/goods`, `goods-big` | 528x48, 1056x96 | The eleven upgrades in the order of `icons`, standing on the last row |
| `sprites/things/chest` | 128x24 | 4x1 of 32x24: wooden closed, open, golden closed, open |
| `sprites/creatures/boss` | 864x432 | 6x4 of 144x108: walk 1, walk 2, crouch, leap, dizzy, asleep; rows Gary, Dad, Mum, Grandma |
| `sprites/things/tooth` | 24x24 | Gold tooth, what perks cost |
| `sprites/things/diamond` | 24x24 | Diamond, what big skills cost |
| `sprites/shop/skills`, `skill-icons` | 320x64, 120x24 | 5x1: flop, punch, pick, shout, drill |
| `sprites/shop/relics`, `relic-icons` | 896x64, 336x24 | 14x1: canary, matches, magnet, echo, springs, cat, moustache, slippers, sneeze, espresso, kevin, clock, doorknob, lunchbox. New ones go to the right end |
| `sprites/shop/chest-big` | 640x144 | 4x1 of 160x144: closed, rattling, half open, wide open; the same from row 81 down |
| `sprites/creatures/kevin`, `kevin-pilot` | 128x32 | 4x1 of 32x32: fly 1, fly 2, biting, happy |
| `sprites/shop/fusions`, `fusion-icons` | 560x80, 168x24 | 7x1: Grandma's Revenge, Black Hole Cat, Meteor Boots, Kevin's Squadron, Midas Flu, the Bailiff's Day Off, Revolving Door |
| `sprites/shop/perks` | 720x80 | 9x1 of 80x80: biceps, charm, luggage, lift, tube, lawyer, keepsake, geology, fingers |
| `sprites/shop/perk-icons` | 168x24 | 7x1 of 24x24: biceps, charm, luggage, lift, tube, lawyer, then a deed |
| `sprites/shop/bombs-big`, `bomb-icons` | 480x96, 120x24 | 5x1: dynamite, Dolly, gum, melon, the Really Big One. The big ones stand on the last row |
| `sprites/things/bombs` | 96x120 | 4x5 of 24x24, on the last row; rows as above, row 1 is empty because Dolly has her own sheet. Columns: fuse burning 1, 2, 3, white and red flash. Gum in column 2 clings to a wall at the right edge of its cell, so it only burns in 0 and 1 |
| `sprites/things/melon-slice` | 48x12 | 4x1 of 12x12, a quarter turn clockwise each |
| `sprites/creatures/dolly` | 480x80 | 10x2 of 48x40, facing right, on the last row, head turned a little to us in every frame: walk 1 to 4, crouching, rising, falling, grazing, bleating, puffed up; row 1 the same with hot wool |
| `sprites/things/blast` | 384x64 | 6x1 of 64x64 around the middle of the cell: flash, burst, full size, breaking up, smoke ring, last puffs |
| `sprites/things/knob-sign` | 32x40 | One picture on the last row. The post is in columns 13 to 19, so x = 16 is the marked spot |
| `sprites/things/revolving-door` | 160x44 | 4x1 of 40x44, one loop, on the last row. The frame never changes; the opening is columns 7 to 32, rows 13 to 38 of a cell |
| `tiles/grasslands/critters` | 96x96 | 4x6 of 24x16, facing right. Rows: blob (crawl 1, 2, squashed, splat), beetle (run 1, 2, sitting, on its back), mouse (run 1, 2, sitting, with cheese), worm (peeking 1, 2, wiggling 1, 2), salamander (run 1, 2, sitting, tongue out), jelly (one pulse, floats in the middle of its cell) |
| `sprites/creatures/bat` | 192x48 | 6x2 of 32x24: asleep, one eye open, wings up, level, down, startled; row 0 brown, row 1 purple. Hanging ones begin at row 0 |
| `sprites/things/nuggets` | 96x48 | 8 ores across, 4 looks down, 12x12 each |
| `sprites/shop/icons` | 288x24 | 12x1 of 24x24: pick, coffee, bag, haggling, boots, ladder, goat, gloves, clock, lift, heart, then the coin |
| `tiles/grasslands/rock`, `tiles/grasslands/wall` | 128x512 | Four seamless 128x128 textures: topsoil, shale, basalt, abyss |
| `tiles/ore` | 252x144 | 14 columns of 18x18, 8 ores down (see below) |
| `tiles/cracks` | 48x16 | 3x1 of 16x16, light to heavy |
| `tiles/ladder` | 32x32 | Repeats downwards |
| `tiles/shaft` | 64x64 | Repeats downwards, posts are 8 wide |
| `tiles/lift` | 64x64 | See-through middle, the floor is rows 60 to 63 |
| `tiles/headframe` | 128x112 | The opening is columns 32 to 95, like the shaft |
| `tiles/grasslands/grass` | 64x16 | Repeats sideways. Blades are rows 0 to 2, turf hangs from row 3 |
| `tiles/grasslands/moss` | 128x36 | 4x3 of 32x12: green, lichen, glowing violet. Row 4 lies on the floor line. Looks join in any order |
| `tiles/rails` | 128x8 | 4x1 of 32x8: whole, whole, bent, with a gap. Join in any order, stand on row 7 |
| `tiles/grasslands/decor-floor` | 128x256 | 4x8 of 32x32, standing on the last row: moss, brown mushrooms, glowing mushrooms, ferns, stalagmites, crystals, bones and boot, rubble |
| `tiles/grasslands/decor-ceiling` | 128x160 | 4x5 of 32x32, hanging from row 0: roots, moss and vines, stalactites, cobwebs, glow-worm threads. Cobweb 0 is for a left corner, 1 for a right corner |
| `tiles/grasslands/ruins` | 576x64 | 6x1 of 96x64, on the last row: timber frame, broken frame, fallen rock, minecart, napping skeleton, sign |
| `tiles/jungle/decor-floor` | 128x256 | Like `tiles/grasslands/decor-floor`: ferns, red mushrooms, violet mushrooms (glow), orchids, knotted roots, green crystals (glow), bones with flowers, grinning plants |
| `tiles/jungle/decor-ceiling` | 128x160 | Like `tiles/grasslands/decor-ceiling`: thick roots, vines, vines with flowers, webs with dew (0 for a left corner, 1 for a right one), spores (glow) |
| `tiles/jungle/moss` | 128x36 | Like `tiles/grasslands/moss`: leafy moss, violet mycelium, teal fungus (glows) |
| `tiles/jungle/ruins` | 576x64 | 6x1 of 96x64, on the last row: pillar, broken pillar, stone frog, stone face, camp with hammock, temple lamp (light) |
| `tiles/jungle/landmarks` | 672x128 | 3x1 of 224x128, on the last row: shrine with golden idol, giant mushroom, root with eyes |
| `tiles/grasslands/landmarks` | 672x128 | The same cells: violet geode, derailed train, dwarf workshop |
| `tiles/jungle/flow`, `tiles/grasslands/flow` | 128x64 | 4x1 of 32x64, water and lava. Repeats downwards, moves 16 rows a frame, the edges stay |
| `tiles/jungle/pool`, `tiles/grasslands/pool` | 128x32 | 4x1 of 32x32, water with lily pads and lava with bubbles. Repeats sideways; the surface is about row 10, pads and bubbles reach row 7 |
| `tiles/jungle/backdrop`, `tiles/grasslands/backdrop` | 384x192 | Far cave, solid, repeats sideways only |
| `tiles/jungle/critters` | 96x96 | Like `tiles/grasslands/critters`: leaf caterpillar, ant with a leaf, monkey, worm with a flower hat, spore frog, spore jelly |
| `tiles/desert/decor-floor` | 128x256 | Like `tiles/grasslands/decor-floor`: dry grass, cactuses, cactuses in flower, ox skulls, urns, amber crystals (glow), bones in sand, heaps of sand |
| `tiles/desert/decor-ceiling` | 128x160 | Like `tiles/grasslands/decor-ceiling`: dry roots, chains, sandstone spikes, cobwebs (0 for a left corner, 1 for a right one), amber drops (glow) |
| `tiles/desert/moss` | 128x36 | Like `tiles/grasslands/moss`: blown sand, cracked ochre, ember dust (glows) |
| `tiles/desert/ruins` | 576x64 | 6x1 of 96x64, on the last row: column, broken column, arch in sand, jackal, mummy with a sandwich, torch (light) with a warning |
| `tiles/desert/landmarks` | 672x128 | 3x1 of 224x128, on the last row: tomb door with two torches (light), treasure niche with giant amber (glows), startled pharaoh |
| `tiles/desert/critters` | 96x96 | Like `tiles/grasslands/critters`: larva, scarab with its ball, fennec, sand worm, lizard, lamp ghost |
| `tiles/frozen/decor-floor` | 128x256 | Like `tiles/grasslands/decor-floor`: frost flowers, clear crystals (glow), heaps of snow, frozen ferns, stumps of ice, blue crystals (glow), things in ice, snowmen |
| `tiles/frozen/decor-ceiling` | 128x160 | Like `tiles/grasslands/decor-ceiling`: long icicles, frost beards, thin icicles, frozen webs (0 for a left corner, 1 for a right one), drops (glow) |
| `tiles/frozen/moss` | 128x36 | Like `tiles/grasslands/moss`: snow, rime, teal algae (glow) |
| `tiles/frozen/ruins` | 576x64 | 6x1 of 96x64, on the last row: sled, frozen crate, tent, explorer in ice, signpost, stove (light) |
| `tiles/frozen/landmarks` | 672x128 | 3x1 of 224x128, on the last row: mammoth in ice, hot spring with monkey and penguin, gate of ice |
| `tiles/frozen/critters` | 96x96 | Like `tiles/grasslands/critters`: snow grub, ice mite, white mouse, ermine in the snow, blue salamander, snowflake |
| `tiles/desert/flow`, `tiles/frozen/flow` | 128x64 | 4x1 of 32x64, sand and meltwater. Repeats downwards, everything moves 16 rows a frame, the ragged edges too |
| `tiles/desert/pool`, `tiles/frozen/pool` | 128x32 | 4x1 of 32x32, quicksand and warm spring. Repeats sideways; the surface is about row 10, bubbles and steam rise above it |
| `tiles/desert/backdrop`, `tiles/frozen/backdrop` | 384x192 | Far cave, solid, repeats sideways only |
| `tiles/grasslands/tree`, `pine`, `bush`, `hut` | 52x60, 35x62, 35x18, 83x63 | No empty margin, they stand on their last row |
| `tiles/for-sale` | 34x42 | The sign at the entrance, stands on its last row |
| `tiles/grasslands/mountains` | 256x80 | Repeats sideways |
| `tiles/cloud` | 80x32 | |
| `ui/title` | 768x432, fills a 16:9 picture exactly | Made from `tools/art/source/title.png` |
| `ui/panel` | 48x48 | Nine pieces of 16x16; the middle pieces repeat |
| `ui/counter` | 64x32 | Repeats sideways |
| `ui/lantern` | 16x32 | Hangs from row 0 |
| `ui/counter-big`, `ui/lantern-big` | 128x64, 32x64 | The same two, drawn larger |

Ore rows are coal, copper, tin, iron, silver, gold, ruby, sapphire. Each cell holds one lump in its middle: four big ones, four middling, four small and two crumbs. The game lays them close together behind the wall and shows them where stones are missing (`openStones` and `oreLumps` in `src/render/edges.js`). It gives them 20% of the colour of the rock, all but coal, and lets the wall throw a shadow on them.

`tiles/grasslands/stones` and those of the other regions hold the shape of every single stone in `rock`, and `src/render/stones.js` tells where each one is. `make-tiles.py` writes both. **They must fit `rock.png`:** whoever changes a rock texture by hand has to keep its stones where they are.

## Regions

Each of the four regions has a folder in `tiles` with the same sixteen files in the same layout. The code only knows places in a sheet, so row 5 of `decor-floor` always is what glows, whether it shows crystals or amber. The first three pictures in `ruins` stand every few blocks and at cave-ins, the last three are special finds, and the very last one may give light. Everything outside these folders is shared.

| Region | Layers from the top down | `tree`, `pine`, `bush` |
| --- | --- | --- |
| Desert | Sandstone slabs with beds of sand; ochre blocks with holes; striped red rock; maroon with embers | Dead tree 48x52, cactus 40x56, dry grass 36x19 |
| Frozen | Field stones under snow; ice; bent slate; near-black with cyan glints | Icy tree 58x55, snowy fir 35x60, snowy bush 35x19 |
| Jungle | Mossy earth with roots; old green-grey blocks; teal pillars; violet with spores | Palm 57x61, giant mushroom 43x52, hibiscus 42x25 |

Rules for rock in a new region:

- A layer needs its own kind of stone, not only its own colour: change the shape (`wide`, `count`, `round`, `wave`) and add a `detail` from `tools/art/stones.py`.
- Keep the middle tone away from every ore. The hard pairs are iron on red rock, silver and tin on pale rock, gold on sand, and coal on black. `check-art.py` measures them.
- Neighbouring layers differ in hue and in brightness, and the last layer is the darkest.
- The back wall is much darker (brightness 15 to 45 of 255; the miner is about 80) and never glows.
- A pale stone in a dark or shiny rock shows up as a grid. Use `calm`.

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
| Desert | sand `aa7f4e` `bd9460` `cfa974`, ochre `745720` `8c6b2b` `a58239`, red `471824` `5a212b` `6f2d33`, maroon `290e13` `38141a` `4a1c20`, embers `80280e` `cc5f1a` |
| Frozen | stone `465980` `566b93` `687ea6`, ice `2b7694` `3a8ca8` `56a7bf`, slate `273356` `334168` `42527c`, black `0b131b` `101c26` `182833`, glints `1f6f86` `7fe9f5` |
| Jungle | earth `543a22` `684a2c` `7e5e3a`, moss `5f8f2a` `8fb83a`, green-grey `4a584b` `5c6b5b` `71806d`, teal `164349` `20555a` `2f6b6e`, violet `22113c` `2f1a50` `402668` |
| Wood | `1e0d0a` `6b3212` `a55a1a` `d57f22` `f5ad48` |
| Iron | `0d0e1a` `3e4560` `717a96` `a5aec4` `e6ebf5` |
| Miner | outline `030101`, red `d7241e` `f44226`, blue `0a4eba` `0e62da`, skin `f89a47` `fcbf71`, boots `bd5906` `d67821` |
| Inside panels | `141226` |

For the regions only the three middle tones are listed; ore, mortar and the rest are at the top of their sections in `tools/art/make-tiles.py`. Wood and iron are in `tools/art/pixels.py`.

## Changing a picture

Most pictures are drawn by scripts that always give the same result. They need Python with Pillow and numpy.

| Script | Draws |
| --- | --- |
| `tools/art/make-tiles.py` | Rock, wall and grass of every region, ore, nuggets, cracks, ladder, shaft, lift. The stones themselves come from `stones.py` |
| `tools/art/make-miner.py` | Dig, climb, jump and all `-bare` sheets |
| `tools/art/make-props.py` | Icons, deed icons, sign, plants, screen parts, title. The horizons come from `horizons.py` |
| `tools/art/make-shop.py` | Chests, goods, `shopkeeper-big`, big lantern and counter |
| `tools/art/make-people.py` | `shopkeeper-huge`, `agent-big`, `bailiff-stamp-big` |
| `tools/art/make-skills.py` | Bosses, tooth, skill emblems, the miner's punch, flop, shout and drill sheets |
| `tools/art/make-perks.py` | The emblems of the perks, and the diamond |
| `tools/art/make-relics.py` | Relics, fusions and their icons, the big chest, Kevin |
| `tools/art/make-bombs.py` | The five bombs, large and small, Dolly the sheep, melon slices, the blast |
| `tools/art/make-monsters.py` | Cave slug, rat, pitcher plant, mimic, ghost, traps, finds, hearts, seed and the fainting miner. `shop` adds the heart to goods and icons: run it after `make-shop.py goods` or `make-props.py`, which leave it out |
| `tools/art/make-doors.py` | The doorknob's signpost, the turning door |
| `tools/art/make-life.py` | Critters, bats, cave plants, moss, rails, ruins |
| `tools/art/make-region-jungle.py` | Everything below ground that only the jungle has |
| `tools/art/make-region-grasslands.py` | Landmarks, lava and far background of the grasslands |
| `tools/art/make-region-desert.py`, `make-region-frozen.py` | Everything below ground that only the desert and the frozen peaks have. Shared parts are in `region_kit.py` |

Change the script and run it. A picture edited by hand is overwritten the next time its script runs, so remove its `save` line if you want to keep hand edits. `miner-walk`, `bailiff` and `grub` have no script.

After changing `sprites/miner/walk.png`, run `make-miner.py`: heads and colours come from it.

## Making a new picture

- **Tiles and simple props:** draw them in a script.
- **Characters and detailed props:** generate a picture and turn it into real pixels. [tools/art/README.md](../tools/art/README.md) explains how.

Two things about generated figures: they often change size between sheets, so reuse the head from the walk sheet; and the smallest details of a figure decide how coarse it gets, so show the generator a reference with small blocks.

## Checking it

1. Run `python tools/art/check-art.py preview.png`. It checks sizes, transparency, cells, soles and how well ores stand out in each region, and draws everything four times enlarged.
2. Look at the preview, and at repeating pictures next to themselves.
3. Look at it in the game, in the dark as well as in the light.

## Adding it to the game

1. Save it below `assets/`.
2. Add a name and path to `PICTURES` in `src/render/art.js`, with its layout in a comment.
3. Add its size to `EXPECTED` in `tools/art/check-art.py` and to the table above.
4. Draw it with `art.images.<name>`, after asking `art.ready("<name>")`.
