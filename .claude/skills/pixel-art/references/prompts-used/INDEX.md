# The prompts that were used

One file for every picture that was generated, in the order of the work. Above the line `---` stand the results, the reference pictures and the outcome. Below it is the prompt, word for word as Codex received it, so `scripts/generate.py` can run a file as it is. "source/" means `tools/art/source/`.

Prompts that failed are kept too: they show what not to ask for. The reference pictures themselves are not stored; `scripts/reference.py` makes new ones from the finished sprites.

## Concept pictures (mood only, never cut into sprites unless noted)

| Prompt | Result | What happened |
| --- | --- | --- |
| [concept-mine](concept-mine.txt) | no game file; the approved look of the mine | Kept as the style reference for all later concepts. The only run with model gpt-6.1-terra. |
| [concept-desert](concept-desert.txt) | no game file | Mood picture for the desert region. |
| [concept-frozen-jungle](concept-frozen-jungle.txt) | no game file | Mood picture for the frozen and jungle regions. |
| [concept-escape](concept-escape.txt) | no game file | Mood picture for the Bailiff chase. |
| [concept-cast](concept-cast.txt) | assets/sprites/people/bailiff.png (figure 6, cut out by hand and reduced to 56 high) | Line-up of eight characters. Also the character reference for miner-poses-rejected.txt. |
| [concept-power](concept-power.txt) | no game file | Mood picture for the late game. |
| [concept-store](concept-store.txt) | no game file; a crop of its mole is the reference of shopkeeper-small.txt | Where the mole shopkeeper was born. |

## First sprites

| Prompt | Result | What happened |
| --- | --- | --- |
| [miner-poses-rejected](miner-poses-rejected.txt) | tools/art/pixel-reference.png (one walking pose, snapped and enlarged) | Too much in one sheet; not used as frames. One pose became the pixel-size reference. |
| [terrain-tiles-rejected](terrain-tiles-rejected.txt) | none | Did not import well: the edges of all 47 tiles must match exactly. Rock is drawn by make-tiles.py instead. |
| [miner-walk](miner-walk.txt) | assets/sprites/miner/walk.png | The master sheet: head and colours of all other miner sheets come from it. |
| [grub](grub.txt) | assets/sprites/creatures/grub.png | Real transparency worked here. |
| [miner-dig-side](miner-dig-side.txt) | none directly; assets/sprites/miner/dig-side.png is built by make-miner.py | Not cut into frames: generated figures change size between sheets, so the script builds every frame around the head of the walk sheet. |
| [miner-dig-up](miner-dig-up.txt) | none directly; assets/sprites/miner/dig-up.png is built by make-miner.py | As miner-dig-side. |
| [miner-dig-down-refused](miner-dig-down-refused.txt) | none; assets/sprites/miner/dig-down.png is drawn by make-miner.py | REFUSED by the image filter ("violence"). Not retried. |
| [miner-climb-jump](miner-climb-jump.txt) | assets/sprites/miner/climb.png, miner-jump.png (source/miner-climbjump-0..5.png) | Used. |
| [icons](icons.txt) | assets/sprites/shop/icons.png, the lamp in ui/lantern.png (source/icon-*.png) | Used. |
| [buildings](buildings.txt) | assets/tiles/hut.png; the iron wheel in headframe.png (source/hut.png, headframe.png) | The hut and the wheel were used. Tower and lift are drawn by script, because they must fit the 64 px shaft exactly. |
| [nature-too-coarse](nature-too-coarse.txt) | none | Trees and mole came out too coarse: the reference had large blocks. Replaced by the next two. |
| [trees](trees.txt) | assets/tiles/grasslands/tree.png, pine.png, bush.png | Second try with a finer reference: used. |
| [shopkeeper-small](shopkeeper-small.txt) | assets/sprites/people/shopkeeper-small.png, removed later (source/shopkeeper-closed.png, shopkeeper-open.png) | Second try with a finer reference: used. Only the mouth is taken from frame 2. |

## Title

| Prompt | Result | What happened |
| --- | --- | --- |
| [title-a](title-a.txt) | assets/ui/title.png (source/title.png) | Chosen as title. |
| [title-b](title-b.txt) | docs/main-art.png (source/main-art.png) | Same prompt with another composition; became the main art. |

## Regions, estate agent, deeds (made on branch prototype/escape; small sizes)

| Prompt | Result | What happened |
| --- | --- | --- |
| [agent-small-too-big](agent-small-too-big.txt) | none | Blocks too small and figure too wide. Replaced by the next one. |
| [agent-small](agent-small.txt) | assets/sprites/people/agent-small.png, removed later (source/agent-closed.png, agent-open.png) | Same prompt plus an IMPORTANT SIZE paragraph: used. Still 85x74 instead of 64x58, so agent() shortens his neck and pulls the arm in. |
| [deed-icons](deed-icons.txt) | assets/sprites/deed-icons.png (source/deed-*.png) | Used. |
| [bailiff-stamp-small-too-coarse](bailiff-stamp-small-too-coarse.txt) | none | The large blocks of the reference made him too coarse. Replaced by the next one. |
| [bailiff-stamp-small](bailiff-stamp-small.txt) | assets/sprites/people/bailiff-stamp-small.png, removed later (source/bailiff-stamp-0..2.png) | Two references, one for block size and one for the character: used. |
| [plants-desert](plants-desert.txt) | assets/tiles/desert/ (source/desert-*.png) | Used. |
| [plants-frozen](plants-frozen.txt) | assets/tiles/frozen/ (source/frozen-*.png) | Used. |
| [plants-jungle](plants-jungle.txt) | assets/tiles/jungle/ (source/jungle-*.png) | Used. |

## Shop

| Prompt | Result | What happened |
| --- | --- | --- |
| [chests-not-used](chests-not-used.txt) | none; a crop is the reference of chest-big-closed.txt | Pretty, but about 44 blocks wide instead of 28. The small chests are drawn by chest() in make-shop.py. |
| [shopkeeper-big](shopkeeper-big.txt) | assets/sprites/people/shopkeeper-big.png (source/shop-keeper.png) | Used. |
| [shopkeeper-big-mouth](shopkeeper-big-mouth.txt) | the mouth in shopkeeper-big.png (source/shop-keeper-open.png) | Used. |
| [goods-a](goods-a.txt) | assets/sprites/shop/goods.png 1 to 5 (source/shop-goods-a.png) | Used. |
| [goods-b](goods-b.txt) | assets/sprites/shop/goods.png 6 to 10 (source/shop-goods-b.png) | Used. |
| [lantern](lantern.txt) | assets/ui/lantern-big.png (source/shop-lantern.png) | Used. |
| [goods-big-1](goods-big-1.txt) | assets/sprites/shop/goods-big.png 1 to 3 (source/shop-goods-big-1.png) | Used. |
| [goods-big-2](goods-big-2.txt) | assets/sprites/shop/goods-big.png 4 and 5 (source/shop-goods-big-2.png) | Used. |
| [goods-big-3](goods-big-3.txt) | assets/sprites/shop/goods-big.png 6 to 8 (source/shop-goods-big-3.png) | Used. |
| [goods-big-4](goods-big-4.txt) | assets/sprites/shop/goods-big.png 9 and 10 (source/shop-goods-big-4.png) | Used. |

## People at full size

| Prompt | Result | What happened |
| --- | --- | --- |
| [shopkeeper-huge](shopkeeper-huge.txt) | assets/sprites/people/shopkeeper-huge.png (source/big-keeper.png) | Used. |
| [shopkeeper-huge-mouth](shopkeeper-huge-mouth.txt) | his open mouth (source/big-keeper-open.png) | Used. |
| [shopkeeper-huge-eyes](shopkeeper-huge-eyes.txt) | his open eyes (source/big-keeper-look.png) | Used. |
| [shopkeeper-huge-hand](shopkeeper-huge-hand.txt) | his raised hand (source/big-keeper-hand.png) | Used. |
| [agent-big-first](agent-big-first.txt) | none; reference of agent-big.txt | A step in between: 154 blocks wide, then drawn again twice as fine. |
| [agent-big](agent-big.txt) | assets/sprites/people/agent.png (source/big-agent.png) | Used. |
| [agent-big-mouth](agent-big-mouth.txt) | his talking mouth (source/big-agent-open.png) | Used. |
| [agent-big-wink](agent-big-wink.txt) | his wink (source/big-agent-wink.png) | Used. |
| [agent-big-eyes](agent-big-eyes.txt) | his open eyes (source/big-agent-look.png) | Used. |
| [agent-big-coins](agent-big-coins.txt) | coins in his eyes and the raised hand (source/big-agent-coins.png) | Used. |
| [bailiff-stamp-big](bailiff-stamp-big.txt) | assets/sprites/people/bailiff-stamp.png frame 1 (source/big-bailiff.png) | Used. |
| [bailiff-stamp-big-halfway](bailiff-stamp-big-halfway.txt) | frame 2 (source/big-bailiff-halfway.png) | Used. |
| [bailiff-stamp-big-pressed](bailiff-stamp-big-pressed.txt) | frame 3 (source/big-bailiff-pressed.png) | Used. The stamp came out slightly smaller than in the other frames. |

## Bosses and big skills

| Prompt | Result | What happened |
| --- | --- | --- |
| [boss-gary](boss-gary.txt) | assets/sprites/creatures/boss.png row 1 (source/boss-gary.png) | Used. |
| [boss-dad](boss-dad.txt) | assets/sprites/creatures/boss.png row 2 (source/boss-dad.png) | Used. |
| [boss-mum](boss-mum.txt) | assets/sprites/creatures/boss.png row 3 (source/boss-mum.png) | Used. |
| [boss-gran](boss-gran.txt) | assets/sprites/creatures/boss.png row 4 (source/boss-gran.png) | Used. |
| [skills](skills.txt) | assets/sprites/shop/skills.png (source/skills.png) | Used. |
| [skill-icons-and-tooth](skill-icons-and-tooth.txt) | assets/sprites/shop/skill-icons.png, tooth.png (source/icons-small.png) | Used. |

## Relics and the big chest

| Prompt | Result | What happened |
| --- | --- | --- |
| [relics-1](relics-1.txt) | assets/sprites/shop/relics.png 1 to 4 (source/relics-1.png) | Used. |
| [relics-2](relics-2.txt) | assets/sprites/shop/relics.png 5 to 8 (source/relics-2.png) | Used. |
| [relics-3](relics-3.txt) | assets/sprites/shop/relics.png 9 to 12 (source/relics-3.png) | Used. Magenta shone through the glass bottle; clear_glass() turns it pale blue. |
| [relic-icons-1](relic-icons-1.txt) | assets/sprites/shop/relic-icons.png 1 to 6 (source/relic-icons-1.png) | Used. |
| [relic-icons-2](relic-icons-2.txt) | assets/sprites/shop/relic-icons.png 7 to 12 (source/relic-icons-2.png) | Used. |
| [chest-big-closed](chest-big-closed.txt) | assets/sprites/shop/chest-big.png frame 1 (source/big-chest.png) | Used. |
| [chest-big-rattling](chest-big-rattling.txt) | assets/sprites/shop/chest-big.png frame 2 (source/big-chest-1.png) | Used. |
| [chest-big-half-open](chest-big-half-open.txt) | assets/sprites/shop/chest-big.png frame 3 (source/big-chest-2.png) | Used. |
| [chest-big-wide-open](chest-big-wide-open.txt) | assets/sprites/shop/chest-big.png frame 4 (source/big-chest-3.png) | Used. |
| [kevin](kevin.txt) | assets/sprites/creatures/kevin.png (source/kevin.png) | Used. |

## Fusions

| Prompt | Result | What happened |
| --- | --- | --- |
| [fusions-1](fusions-1.txt) | assets/sprites/shop/fusions.png 1 to 3 (source/fusions-1.png) | Used. |
| [fusions-2](fusions-2.txt) | assets/sprites/shop/fusions.png 4 to 6 (source/fusions-2.png) | Used. |
| [fusion-icons](fusion-icons.txt) | assets/sprites/shop/fusion-icons.png (source/fusion-icons.png) | Used. |
| [kevin-pilot](kevin-pilot.txt) | assets/sprites/creatures/kevin-pilot.png (source/kevin-pilot.png) | Used. An edit of the finished sheet, so all four frames fit the old cut. |
| [perks-1](perks-1.txt) | assets/sprites/shop/perks.png 1 to 3 (source/perks-1.png) | Used. The first try, with a reference in fine blocks. |
| [perks-2](perks-2.txt) | assets/sprites/shop/perks.png 4 to 6 (source/perks-2.png) | Used. The blocks came out finer than the 62 asked for, so the cells became 80 instead of 64. |
| [perks-3](perks-3.txt) | assets/sprites/shop/perks.png 7 and 9 (source/perks-3.png) | Used, without the diploma in the middle. |
| [perks-4](perks-4.txt) | assets/sprites/shop/perks.png 8 (source/perks-4.png) | Used. |
| [diamond](diamond.txt) | assets/sprites/things/diamond.png (source/diamond.png) | Used, at the first try. |
| [geode](geode.txt) | no game file | Not used: the owner wanted a gemstone. |

## Life in the mine

| Prompt | Result | What happened |
| --- | --- | --- |
| [critters-1](critters-1.txt) | none; model for blob and beetle in assets/tiles/grasslands/critters.png | About 30 blocks wide instead of 18: mush at 24x16. Drawn anew as text rows with these as models. |
| [critters-2](critters-2.txt) | none; model for mouse and worm in assets/tiles/grasslands/critters.png | As critters-1. |
| [critters-3](critters-3.txt) | none; model for salamander and jellyfish in assets/tiles/grasslands/critters.png | As critters-1. |
| [bat](bat.txt) | none; model for assets/sprites/creatures/bat.png | Lovely, but about 48 blocks wide instead of 30. Drawn anew as text rows. |
| [decor-floor-1](decor-floor-1.txt) | assets/tiles/grasslands/decor-floor.png rows 1 and 2 (source/decor-floor-1.png) | Used. |
| [decor-floor-2](decor-floor-2.txt) | assets/tiles/grasslands/decor-floor.png rows 3 and 4 (source/decor-floor-2.png) | Used. |
| [decor-floor-3](decor-floor-3.txt) | assets/tiles/grasslands/decor-floor.png rows 5 and 6 (source/decor-floor-3.png) | Used. The crystals came out plain blue; the script makes them violet. |
| [decor-floor-4](decor-floor-4.txt) | assets/tiles/grasslands/decor-floor.png rows 7 and 8 (source/decor-floor-4.png) | Used. |
| [decor-ceiling-1](decor-ceiling-1.txt) | assets/tiles/grasslands/decor-ceiling.png rows 1 and 2 (source/decor-ceiling-1.png) | Used. |
| [decor-ceiling-2](decor-ceiling-2.txt) | assets/tiles/grasslands/decor-ceiling.png row 3 (source/decor-ceiling-2.png) | Stalactites used. The cobwebs are drawn by script, because they must fit into corners. |
| [ruins-1](ruins-1.txt) | assets/tiles/grasslands/ruins.png 1 to 3 (source/ruins-1.png) | Used. |
| [ruins-2](ruins-2.txt) | assets/tiles/grasslands/ruins.png 4 and 6 (source/ruins-2.png) | Minecart and sign used. The skeleton was twice as big as the miner; see skeleton-small. |
| [skeleton-small](skeleton-small.txt) | assets/tiles/grasslands/ruins.png 5 (source/skeleton.png) | Used. The miner as scale reference and 'only 44 large square blocks wide' gave the right size at once. |

## Missing or not used

**Prompts that could not be found.** They are older than this way of working and nobody saved them:

- the first title picture (`assets/title.png`, now replaced), and the old game's `pause.png`, `gameover.png` and `victory.png`
- the old `assets/tiles/terrain-atlas.png`, which the owner edited by hand; whether parts of it were generated is not recorded

**Written but never sent.** Six edit prompts for the agent and the Bailiff at 160x144. The wanted size changed before they ran, and they were rewritten as the agent-big and bailiff-stamp-big edits above.

**Never had a prompt**, because a script draws them: rock, wall, ore, nuggets, cracks, ladder, shaft, grass, horizons, clouds, panel, counters, small chests, the "for sale" sign, and the miner's punch, flop, shout, drill and trouserless sheets. So is the lift, and the headframe except for its wheel.

## Doorknob, lunchbox and revolving door

These stand on green instead of magenta, because they have violet magic in them. `on_green()` in `make-relics.py` cuts them out. The signpost and the turning door in the mine are drawn by `make-doors.py`.

| Prompt | Result | What happened |
| --- | --- | --- |
| [relics-4](relics-4.txt) | assets/sprites/shop/relics.png 13 and 14 (source/relics-4.png) | Used. Finer than the 62 blocks asked for, but it survived snapping; only the pupils were lost, shifty() draws them again. |
| [fusions-3](fusions-3.txt) | assets/sprites/shop/fusions.png 7 (source/fusions-3.png) | Used. Finer than asked for, yet clean after snapping. |
| [relic-icons-3](relic-icons-3.txt) | assets/sprites/shop/fusion-icons.png 7 (source/relic-icons-3.png) | Only the third figure is used. Doorknob and lunchbox lost their eyes and stars at 24x24, so they are written out in make-relics.py. |

## Bombs

The small bombs, their icons, the melon slices and Dolly in the mine are written out in `make-bombs.py`.

| Prompt | Result | What happened |
| --- | --- | --- |
| [bombs-big-1](bombs-big-1.txt) | assets/sprites/shop/bombs-big.png 1, 4 and 5 (source/bombs-big-1.png) | Used, at the first try. |
| [bombs-big-2](bombs-big-2.txt) | assets/sprites/shop/bombs-big.png 3 (source/bombs-big-2.png) | Gum used, at the first try. On green, because gum is as pink as magenta. Its Dolly was replaced by dolly-big. |
| [dolly-design](dolly-design.txt) | no game file | Not used. A pure side view with thin legs was not the wanted style. |
| [bomb-icons-1](bomb-icons-1.txt) | no game file | Not used: about 29 blocks instead of 22, the faces turned to mush at 24x24. |
| [bomb-icons-2](bomb-icons-2.txt) | the design of dolly.png and dolly-big.png (source/dolly.png) | Too fine for an icon, but its sheep became the approved look of Dolly: 31x32 blocks fit the mine exactly. The script builds her from parts after it. |
| [blast-too-coarse](blast-too-coarse.txt) | no game file; Image 1 of blast.txt | Right look, but only 40 blocks wide instead of 62. |
| [blast](blast.txt) | assets/sprites/things/blast.png (source/blast.png) | Used. Showing the coarse one again with a finer reference gave the right size. |
| [dolly-big](dolly-big.txt) | assets/sprites/shop/bombs-big.png 2 (source/dolly-big.png) | Used. "Three times as fine, 94 blocks instead of 31" worked at once. |

## Jungle and grasslands below ground

All of these worked at the first try with a crop of `ruins.png` (big) or `icons.png` (small) as Image 1. Violet things stand on green. Ground cover, webs, spores, water, lava, far backgrounds and animals are drawn by `make-region-jungle.py` and `make-region-grasslands.py`.

| Prompt | Result | What happened |
| --- | --- | --- |
| [jungle-landmark-1](jungle-landmark-1.txt) | assets/tiles/jungle/landmarks.png 1 (source/jungle-landmark-1.png) | Used, at the first try. |
| [jungle-landmark-2](jungle-landmark-2.txt) | assets/tiles/jungle/landmarks.png 2 (source/jungle-landmark-2.png) | Used, at the first try. |
| [jungle-landmark-3](jungle-landmark-3.txt) | assets/tiles/jungle/landmarks.png 3 (source/jungle-landmark-3.png) | Used, at the first try. |
| [grasslands-landmark-1](grasslands-landmark-1.txt) | assets/tiles/grasslands/landmarks.png 1 (source/grasslands-landmark-1.png) | Used, at the first try. On green, because the crystals are violet. |
| [grasslands-landmark-2](grasslands-landmark-2.txt) | assets/tiles/grasslands/landmarks.png 2 (source/grasslands-landmark-2.png) | Used, at the first try. |
| [grasslands-landmark-3](grasslands-landmark-3.txt) | assets/tiles/grasslands/landmarks.png 3 (source/grasslands-landmark-3.png) | Used. The washing line came out as dark as an outline; bright_line() gives it the colour of rope. |
| [jungle-ruins-1](jungle-ruins-1.txt) | assets/tiles/jungle/ruins.png 1 to 3 (source/jungle-ruins-1.png) | Used, at the first try. |
| [jungle-ruins-2](jungle-ruins-2.txt) | assets/tiles/jungle/ruins.png 4 to 6 (source/jungle-ruins-2.png) | Used. Two small sleeping signs over the hammock were not asked for and stayed. |
| [jungle-floor-1](jungle-floor-1.txt) | assets/tiles/jungle/decor-floor.png rows 1 and 2 (source/jungle-floor-1.png) | Used. Gaps of only 2 or 3 blocks: figures() must join parts by 6 pixels, not 14. |
| [jungle-floor-2](jungle-floor-2.txt) | assets/tiles/jungle/decor-floor.png rows 4 and 5 (source/jungle-floor-2.png) | Used. Narrow gaps as in jungle-floor-1. |
| [jungle-floor-3](jungle-floor-3.txt) | assets/tiles/jungle/decor-floor.png rows 6 and 7 (source/jungle-floor-3.png) | Used. Came with white bars at the top and bottom, which figures() leaves out; emerald() calms the pure green. |
| [jungle-floor-4](jungle-floor-4.txt) | assets/tiles/jungle/decor-floor.png row 8 (source/jungle-floor-4.png) | Used, at the first try. |
| [jungle-floor-5](jungle-floor-5.txt) | assets/tiles/jungle/decor-floor.png row 3 (source/jungle-floor-5.png) | Used, at the first try. On green, because the mushrooms are violet. |
| [jungle-ceiling-1](jungle-ceiling-1.txt) | assets/tiles/jungle/decor-ceiling.png rows 1 and 2 (source/jungle-ceiling-1.png) | Used, at the first try. |
| [jungle-ceiling-2](jungle-ceiling-2.txt) | assets/tiles/jungle/decor-ceiling.png row 3 (source/jungle-ceiling-2.png) | Used, at the first try. |

## Desert and frozen peaks below ground

Image 1 was two pieces of `ruins.png` with the miner (big) or `icons.png` (small). Ground cover, cobwebs, falls, pools, far backgrounds and animals are drawn by `make-region-desert.py` and `make-region-frozen.py`.

| Prompt | Result | What happened |
| --- | --- | --- |
| [desert-floor-1](desert-floor-1.txt) | assets/tiles/desert/decor-floor.png rows 1 and 2 (source/desert-floor-1.png) | Used, at the first try. Came with white bars above and below, which eight() leaves out. |
| [desert-floor-2](desert-floor-2.txt) | assets/tiles/desert/decor-floor.png rows 3 and 4 (source/desert-floor-2.png) | Used, at the first try. Narrow gaps: figures() must join parts by 9 pixels, not 14. without_pink() cleans the sand. |
| [desert-floor-3](desert-floor-3.txt) | assets/tiles/desert/decor-floor.png rows 5 and 6 (source/desert-floor-3.png) | Used, at the first try. |
| [desert-floor-4](desert-floor-4.txt) | assets/tiles/desert/decor-floor.png rows 7 and 8 (source/desert-floor-4.png) | Used, at the first try. |
| [desert-ceiling-1](desert-ceiling-1.txt) | assets/tiles/desert/decor-ceiling.png rows 1 and 2 (source/desert-ceiling-1.png) | Used, at the first try. |
| [desert-ceiling-2](desert-ceiling-2.txt) | assets/tiles/desert/decor-ceiling.png rows 3 and 5 (source/desert-ceiling-2.png) | Used, at the first try. |
| [desert-ruins-1](desert-ruins-1.txt) | assets/tiles/desert/ruins.png 1 to 3 (source/desert-ruins-1.png) | Used, at the first try. |
| [desert-ruins-2](desert-ruins-2.txt) | assets/tiles/desert/ruins.png 4 to 6 (source/desert-ruins-2.png) | Used, at the first try. |
| [desert-landmark-1](desert-landmark-1.txt) | assets/tiles/desert/landmarks.png 1 (source/desert-landmark-1.png) | Used, at the first try. The gap between the doors fell between two pixels; landmarks() redraws it. |
| [desert-landmark-2](desert-landmark-2.txt) | assets/tiles/desert/landmarks.png 2 (source/desert-landmark-2.png) | Used, at the first try. |
| [desert-landmark-3](desert-landmark-3.txt) | assets/tiles/desert/landmarks.png 3 (source/desert-landmark-3.png) | Used, at the first try. Finer blocks than asked for, but it still snaps well. |
| [frozen-floor-1](frozen-floor-1.txt) | assets/tiles/frozen/decor-floor.png rows 1 and 2 (source/frozen-floor-1.png) | Used, at the first try. |
| [frozen-floor-2](frozen-floor-2.txt) | assets/tiles/frozen/decor-floor.png rows 3 and 4 (source/frozen-floor-2.png) | Used, at the first try. |
| [frozen-floor-3](frozen-floor-3.txt) | assets/tiles/frozen/decor-floor.png rows 5 and 6 (source/frozen-floor-3.png) | Used, at the first try. The blue crystals were pure screen blue; softer_blue() calms them. |
| [frozen-floor-4](frozen-floor-4.txt) | assets/tiles/frozen/decor-floor.png rows 7 and 8 (source/frozen-floor-4.png) | Used, at the first try. Narrow gaps as in desert-floor-2. |
| [frozen-ceiling-1](frozen-ceiling-1.txt) | assets/tiles/frozen/decor-ceiling.png rows 1 and 2 (source/frozen-ceiling-1.png) | Used, at the first try. |
| [frozen-ceiling-2](frozen-ceiling-2.txt) | assets/tiles/frozen/decor-ceiling.png rows 3 and 5 (source/frozen-ceiling-2.png) | Used, at the first try. The threads of the drops were black; light_threads() makes them visible. |
| [frozen-ruins-1](frozen-ruins-1.txt) | assets/tiles/frozen/ruins.png 1 to 3 (source/frozen-ruins-1.png) | Used, at the first try. |
| [frozen-ruins-2](frozen-ruins-2.txt) | assets/tiles/frozen/ruins.png 4 to 6 (source/frozen-ruins-2.png) | Used, at the first try. |
| [frozen-landmark-1](frozen-landmark-1.txt) | assets/tiles/frozen/landmarks.png 1 (source/frozen-landmark-1.png) | Used, at the first try. |
| [frozen-landmark-2](frozen-landmark-2.txt) | assets/tiles/frozen/landmarks.png 2 (source/frozen-landmark-2.png) | Used, at the first try. The steam stands apart, so the whole picture is cut as one figure. |
| [frozen-landmark-3](frozen-landmark-3.txt) | assets/tiles/frozen/landmarks.png 3 (source/frozen-landmark-3.png) | Used, at the first try. |

## Monsters, traps, finds and hearts

Made by `make-monsters.py`; the mimic, the fainting miner, the slug, boards, display hearts and seed are drawn there without a generated picture. Two lessons:

- The tone: asked for "funny", the generator draws rolling eyes, grins and clothes, and the owner turned that down. "A serious 16-bit fantasy adventure game of 1995 ... NOT comical, NOT cute", with the older critters as reference, gave the right look at once.
- The size: when a good design came out too fine, it was snapped to the wanted size although that made it muddy, enlarged again and sent as Image 1 ("THE EXACT PIXEL GRID, badly shrunk"), with the fine picture as Image 2. The answer then nearly always had the right number of blocks.

| Prompt | Result | What happened |
| --- | --- | --- |
| [hat-slug-comic](hat-slug-comic.txt) | no game file | Rejected by the owner: far too comical. Also 31 blocks instead of 20. |
| [hat-slug-comic-2](hat-slug-comic-2.txt) | no game file | Right size, but the same comical design. |
| [hat-slug-design](hat-slug-design.txt) | the design of hat-slug.png | Right tone and colours; the hanging one looked like a jug. |
| [hat-slug-grid](hat-slug-grid.txt) | no game file | Right size, but still a jug. The script draws the slug after its colours. |
| [pickpocket-comic](pickpocket-comic.txt) | no game file | Rejected by the owner: a rat with mask and jersey is far too comical. |
| [pickpocket-comic-2](pickpocket-comic-2.txt) | no game file | Exactly the size asked for, but the same comical design. |
| [pickpocket-design](pickpocket-design.txt) | Image 2 of pickpocket.txt | Right tone, but about 41 blocks wide instead of 29. |
| [pickpocket](pickpocket.txt) | assets/sprites/creatures/pickpocket.png (source/pickpocket.png) | Used. 36 blocks wide; the script takes up to four columns out of the tail. |
| [rude-flower-comic](rude-flower-comic.txt) | no game file | Rejected by the owner: a flower with thick lips is far too comical. |
| [rude-flower](rude-flower.txt) | assets/sprites/creatures/rude-flower.png (source/rude-flower.png) | Used, at the first try. The script makes the stem five pixels longer. |
| [previous-owner-comic](previous-owner-comic.txt) | no game file | Rejected by the owner: far too comical. Also 46 blocks instead of 34. |
| [previous-owner-comic-2](previous-owner-comic-2.txt) | no game file | Right size, but the same comical design. |
| [previous-owner-design](previous-owner-design.txt) | Image 2 of previous-owner.txt | Right tone, but 50 to 64 blocks wide instead of 37. |
| [previous-owner](previous-owner.txt) | assets/sprites/creatures/previous-owner.png (source/previous-owner.png) | Used. |
| [finds-comic](finds-comic.txt) | no game file | Right size, but too bright and comical; the portrait was not readable. |
| [finds-design](finds-design.txt) | Image 2 of finds.txt | Right tone, but 25 blocks wide instead of 20. |
| [finds](finds.txt) | assets/sprites/things/finds.png (source/finds.png) | Used. |
| [traps-comic](traps-comic.txt) | no game file | Not used: the puffball had a face. |
| [traps-design](traps-design.txt) | Image 2 of traps.txt | Right tone, but twice as fine as asked. |
| [traps](traps.txt) | assets/tiles/traps.png 6 to 9 (source/traps.png) | Used. Boards and stone plate are drawn by the script. |
| [heart-big-comic](heart-big-comic.txt) | no game file | Rejected by the owner: belt, patch and scar are far too comical. |
| [heart-small-comic](heart-small-comic.txt) | no game file | Not used, same design; 60 blocks instead of 46. |
| [heart-big](heart-big.txt) | assets/sprites/shop/goods-big.png 11, goods.png 11 (source/heart-big.png) | Used, at the first try. So plain that it also survives at 44 pixels; the icon is written out in the script. |
