# Game design

What the game is about, all its numbers, and how to change them without breaking it.

The tables were made by running the code. If you change a number in the code, change it here too.

## Direction

- **An incremental game at heart.** Dig, sell, buy an upgrade, dig more. Prices grow by a fixed factor, and effects double at certain levels.
- **Every mine is bought with a mortgage.** Pay it off, sell the mine, buy a richer one. See [Selling the mine](#selling-the-mine).
- **Deeper is richer and tougher.** Each layer needs a better pick and pays for the next one.
- **A heavy, deliberate miner.** He starts slowly and hardly jumps. Being nimble is something you buy.
- **Setbacks, not game over.** The worst that can happen is losing ore, a lamp, or your trousers.
- **Funny throughout.** Every upgrade has a joke, every character has something to say.

The long-term plan is in [plan.md](plan.md).

## The core loop

```mermaid
flowchart LR
  dig[Dig ore] --> haul[Haul it to the lift]
  haul --> sell[Sell]
  sell --> buy[Buy upgrades]
  sell --> pay[Pay the mortgage]
  buy --> dig
  pay --> sale[Sell the mine for gold teeth]
  sale --> dig
```

Inside a shift there is a smaller loop: how much longer do I dare to stay? The bag fills, the lift is far, and the siren is coming.

## Layers

`LAYERS` in `src/game/blocks.js`. Rows are blocks; the borders wave by about three blocks up and down. Toughness is the digging power one quarter of a block takes. Ore is 1.4 times tougher.

| Layer | Rows | Toughness | A block at the start | A block with power and speed 10 |
| --- | --- | ---: | ---: | ---: |
| Topsoil Vein | 0–39 | 10 | 1.3 s | 0.1 s |
| Shale Shelf | 40–85 | 45 | 6 s | 0.5 s |
| Basalt Forge | 86–133 | 200 | 27 s | 2.4 s |
| Abyssal Crown | 134–179 | 900 | 120 s | 11 s |

Times are toughness × 4 ÷ (power × swings per second), rounded. Power left over from one quarter goes into the next, up to four quarters per swing.

## Ores

Values are `ORES` in `src/game/blocks.js`: euros per nugget. A nugget is one quarter, so a full block gives four.

| Coal | Copper | Tin | Iron | Silver | Gold | Ruby | Sapphire |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2 | 8 | 14 | 64 | 110 | 500 | 850 |

Every layer offers four kinds (`LAYER_ORES`), so there is always something better to look out for and a taste of what lies below:

| Layer | Junk | Medium | Good, from the next layer | Jackpot | € per block, on average |
| --- | --- | --- | --- | --- | ---: |
| Topsoil Vein | coal 6.3% | copper 3.8% | tin 1.3% | iron 0.3% | 1.2 |
| Shale Shelf | tin 5.9% | iron 4.3% | silver 1.2% | gold 0.4% | 9 |
| Basalt Forge | silver 5.9% | gold 4.5% | ruby 1.3% | sapphire 0.4% | 75 |
| Abyssal Crown | ruby 5.8% | sapphire 5.7% | | | 315 |

The shares are of all blocks in the layer (six mines). A few veins of the layer above also reach down.

- **Junk and medium ore** grow in long veins (`growVeins` in `src/game/generate.js`).
- **Good ore and jackpots** sit in small clusters with a shell of lesser ore (`placeClusters`): one in most areas of 13 × 9 blocks. Seeing the shell says that something better may be inside.
- Extra coal grows close to the lift, so the first shift finds something.

## Treasure chests

`hideChests` in `src/game/generate.js` and `src/game/systems/chests.js`. Three hits open one, whatever the pick. A sparkle can be seen in the dark now and then. An opened chest stays open.

| Chest | Where | Inside |
| --- | --- | --- |
| Wooden | On cave floors, one per 30 × 20 blocks at most, and in a small nook near every lift stop | 10 nuggets plus 3 per layer: 15% jackpot, 35% good, the rest medium. One chip of diamond |
| Golden | In closed chambers, one per 48 × 34 blocks, and one from every beaten boss | One diamond and a choice of three relics. In 12% of them he may keep all three |

### Relics

`src/game/relics.js` and `src/game/systems/relics.js`. They cannot be bought. Finding one again makes it stronger, up to level 3. He keeps them as long as he keeps the mine; the perk *Sentimental value* lets him take some along. Whoever owns all of them gets free upgrade levels instead.

| Relic | What it does | Level 1 | 2 | 3 |
| --- | --- | ---: | ---: | ---: |
| Nervous Canary | Puts chests and lairs within so many blocks on the map | 18 | 26 | 40 |
| Grandma's Matches | One in so many broken pieces explodes: 1.7 blocks around, 6 swings to each quarter | 14 | 10 | 6 |
| Fridge Magnet | Ore flies to him from so many times as far (normally 92 pixels) | 1.8 | 2.6 | 3.6 |
| Echo Pick | Breaking ore also breaks so many pieces of the same vein | 8 | 16 | 40 |
| Bouncy Boots | Extra jumps in mid-air | 1 | 2 | 3 |
| Lucky Cat | Chance that ore counts twice | 12% | 24% | 40% |
| Fake Moustache | Seconds before the Bailiff recognises him | 6 | 9 | 14 |
| Lead Slippers | Blocks of floor smashed after a fall of about a block and a half | 1 | 3 | 5 |
| Alchemist's Sneeze | Chance that ore turns into the next better kind | 10% | 18% | 30% |
| Mine Espresso | Faster swings after collecting ore, at most | +60% | +100% | +160% |
| Kevin | A tame grub fetches a piece of ore every so many seconds | 2.4 | 1.6 | 0.9 |
| Broken Clock | Seconds for a grub, a chest, a boss (not after the siren) | 2, 4, 10 | 4, 8, 20 | 6, 12, 30 |
| Dodgy Doorknob | Takes him elsewhere, see below. Rests between two turns | 12 s | 10 s | 8 s |
| Bottomless Lunchbox | Chance that ore drops straight into the lift | 12% | 22% | 35% |

**The Dodgy Doorknob** (`src/game/systems/doorknob.js`) has its own button. A tap turns it; holding it for half a second puts up a sign, from level 2. There is one sign in a mine, and it stays there until he puts it up elsewhere.

- Level 1: to a random free spot within 12 blocks. One time in twelve it is inside the rock: the shift is over and half of the bag is lost, as if he had missed the lift.
- Level 2: to a random spot within 5 blocks of the lift. From within 9 blocks of the lift it leads to within 5 blocks of the sign instead.
- Level 3: exactly into the lift, and from the lift exactly to the sign.

They work together on purpose: an explosion can start an echo, and the magnet, the cat and the espresso love what comes out of it. Three rules keep that from running forever: only his own swings and skills count for the matches, an echo never echoes, and the slippers break one block deep.

#### Fusions

`FUSIONS` in `src/game/relics.js`. Every relic has one partner. When one of the two is at level 3 and the other at any level, the next golden chest offers their fusion first. Both parts then count as level 3, and this comes on top:

| Fusion | Parts | On top of both |
| --- | --- | --- |
| Grandma's Revenge | Matches + Echo Pick | Every piece an echo breaks explodes too, 1.1 blocks around |
| Black Hole Cat | Magnet + Lucky Cat | Every 5 seconds up to 14 pieces of ore within 6 blocks leave the rock; loose ore comes from 9 times as far |
| Meteor Boots | Bouncy Boots + Lead Slippers | One crater of 3.2 blocks around per jump |
| Kevin's Squadron | Kevin + Canary | Three Kevins |
| Midas Flu | Sneeze + Espresso | 60% of ore turns better while he is buzzing (after about 8 pieces of ore in a row) |
| The Bailiff's Day Off | Moustache + Clock | The Bailiff never catches him, and after the siren the clock runs at 60% |
| Revolving Door | Doorknob + Lunchbox | The sign becomes a door: walking into it leads to the lift, the knob leads back, without any rest. Loose ore within 5 blocks of it goes through by itself, and beside it the bag empties as in the lift |

Relics he already owns come up twice as often as new ones, so that a fusion is within reach. The page *Relics* (in the pause menu and in the shop) shows every pair as a recipe, and what is missing.

**The opening** takes 2.7 seconds (`CHEST_SHOW` in `session.js`) while the clock stands still: the lid rattles, three reels stop one by one, then the prizes appear. A press skips it. The jingle in `tools/audio/make-jingles.py` keeps the same time.

## Upgrades

`UPGRADES` in `src/game/economy.js`. L is the level. A price is rounded up.

| Upgrade | Price of the next level | Effect | Last level |
| --- | --- | --- | ---: |
| Pick power | 12 × 1.35^L | 10 × (1 + 0.25 L) × D | none |
| Swing speed | 14 × 1.4^L | 3 × (1 + 0.06 L) swings per second | 40 |
| Bag size | 6 × 1.4^L | (24 + 5 L) × D nuggets | none |
| Haggling | 40 × 1.35^L | (1 + 0.1 L) × D times the price | none |
| Boots | 15 × 1.4^L | 92 × (1 + 0.04 L) pixels per second, walking and climbing | 20 |
| Ladders | 20 × 1.4^L | 12 + 3 L free pieces per shift | 30 |
| Strong Legs | 30 × 1.5^L | 22 + 3.6 L pixels of jump. A full bag costs 12% of the walking speed, 1.5 points less per level, nothing from level 8 | 10 |
| Climbing gloves | 600 × 2.5^L | 1: climb rock walls at 70% of the ladder speed, hang on and dig from there. 2: jump off walls too. Sold on the page *Skills*, for money | 2 |
| Shift length | 20 × 1.4^L | 60 + 3 L seconds | 20 |
| Lift depth | 250 × 6.5^L | the next stop | 8 |
| Extra heart | 90 × 4^L | 3 + L hearts at the start of every shift | 5 |

**D** doubles at levels 10, 25 and 50: it is 1, then 2, 4 and 8.

Effect at a level, with the price of the *next* level in brackets:

| Upgrade | 0 | 1 | 5 | 10 |
| --- | --- | --- | --- | --- |
| Pick power | 10 (12€) | 12.5 (17€) | 22.5 (54€) | 70 (242€) |
| Swing speed | 3.0 (14€) | 3.2 (20€) | 3.9 (76€) | 4.8 (405€) |
| Bag size | 24 (6€) | 29 (9€) | 49 (33€) | 148 (174€) |
| Haggling | ×1.0 (40€) | ×1.1 (54€) | ×1.5 (180€) | ×4.0 (805€) |
| Boots | 92 (15€) | 95.7 (21€) | 110.4 (81€) | 128.8 (434€) |
| Ladders | 12 (20€) | 15 (28€) | 27 (108€) | 42 (579€) |
| Strong Legs | 22 (30€) | 25.6 (45€) | 40 (228€) | 58 (sold out) |
| Climbing gloves | no (600€) | climbing (1,500€) | | |
| Shift length | 60 s (20€) | 63 s (28€) | 75 s (108€) | 90 s (579€) |
| Lift depth | stop 1 (250€) | stop 2 (1,625€) | stop 6 (2,900,727€) | |

### The lift and ladders on credit

| Lift level | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Reaches row | 10 | 22 | 36 | 52 | 70 | 90 | 112 | 136 | 162 |
| Price of the next level, € | 250 | 1,625 | 10,563 | 68,657 | 446,266 | 2,900,727 | 18,854,723 | 122,555,698 | |
| One ladder piece on credit, € | 2 | 6 | 18 | 54 | 162 | 486 | 1,458 | 4,374 | 13,122 |

A piece on credit costs 2 × 3^(lift level) and is added to the mortgage. When the mortgage is paid off, it comes out of your money instead, but never below zero.

## Diamonds and big skills

`src/game/skills.js` and `src/game/systems/stunts.js`. Diamonds unlock skills. One lies in every golden chest, and the bosses of the four layers give 2, 3, 4 and 5. Five **chips** make a diamond. Diamonds, chips and skills belong to the mine, so in the next one he starts without them, and amounts and prices are the same everywhere. All five skills cost 15. Money raises a skill's level afterwards: base price × 2.2^(level − 1), and in later mines by the same factor as upgrades.

| Skill | Diamonds | Base price | Levels | Effect at level L | Recharge |
| --- | ---: | ---: | ---: | --- | ---: |
| Belly Flop | 1 | 40€ | 12 | digs 3 + L blocks straight down | 9 s |
| Meteor Punch | 2 | 60€ | 12 | flies through 4 + L blocks: left, right, up or down. The direction can still change in the 0.4 s before he takes off | 10 s |
| The Big Pick | 2 | 80€ | 8 | every swing also hits the four quarters beside, with 30% + 10% × L | always on |
| The Big Shout | 4 | 150€ | 10 | breaks rock within 2.6 + 0.4 L blocks and scares the Bailiff off | 15 s |
| The Drill | 6 | 250€ | 12 | 3 + 0.5 L seconds: at least 14 swings a second at 1.6 times the power; pulls him along, also upwards | 22 s |

How hard they hit depends on the pick: flop and punch deal 9 swings to each quarter, the shout 6 in the middle and 3 at its edge. So no skill opens a layer he is not ready for: rock that holds stops him with a bump.

### Lucky finds

`src/game/luck.js`. Everything rolls once, when it gives way.

| Source | A chip | A gold tooth |
| --- | ---: | ---: |
| Boss, the first time he beats this one | – | 100% |
| The same boss again, in another mine | – | 50%, 25%, 12.5%, 6.25%, then 5% |
| Golden chest | – | 2% |
| Wooden chest | 100% | 0.5% |
| Lost thing | 15% | 0.5% |
| Monster | 15% | 0.2% |
| Grub | 5% | 0.2% |

A tooth from the ground counts 5 times as much per grade, rounded. The main source of teeth is a sale.

## Bombs

`src/game/bombs.js` and `src/game/systems/bombs.js`. Sold on their own page of the shop. A bomb is paid once; from then on every shift in this mine starts with a fresh handful. The next levels cost the second price × 2^(level − 1), up to level 10. In later mines all of these prices grow like those of upgrades.

| Bomb | Price, next level | A shift | Blocks around | Swings to each quarter | Goes off after | Special |
| --- | --- | --- | --- | ---: | ---: | --- |
| Dynamite | 40€, 25€ | 2 + L | 1.8 + 0.1 L | 8 | 1.7 s | Rolls and bounces |
| Dolly | 300€, 150€ | 1 + L/2 | 3 + 0.15 L | 14 | 7.5 s | Walks off, see below |
| Chewing Gum | 900€, 400€ | 2 + L/2 | 2.2 + 0.12 L | 10 | 2 s | Sticks to the first thing it touches |
| Cluster Melon | 4,000€, 1,500€ | 1 + L/2 | 2 + 0.1 L | 9 | 1.6 s | Bursts into 6 slices of 1.35 blocks around |
| The Big One | 20,000€, 7,000€ | 1 + L/3 | 5 + 0.25 L | 22 | 2.8 s | Is big |

A swing is one of his own, so a better pick makes better bombs, and no bomb opens a layer too early. `relics.js` handles what breaks: echoes, sneezes and the rest work with bombs too.

**Dolly** is a sheep with a fuse, and the mascot. She goes where she likes: 0.8 to 1.6 seconds of walking at 84 pixels per second in a random direction, then 0.35 to 0.9 seconds of grazing, with a hop of joy one time in three. She leaps onto any ledge up to four blocks high. For the last 1.2 seconds she stops and swells up. One wooden chest in twelve has a wild one in it, so everybody meets her early, even without money.

**A blast** takes nothing from him. It throws him through the air (330 pixels per second upwards), which can be the quickest way up. It pops grubs, opens chests, hurts bosses, sets off other bombs and sends the Bailiff flying for 2.5 seconds. In the lift he is safe.

## The mortgage

It starts at 500,000€. A payment is due after every 5th shift: 60 × 3^(payments asked before) €, plus what you are behind, and never more than you owe.

| After shift | Payment if you always pay | Still owed | Bill if you never pay | The Bailiff takes |
| ---: | ---: | ---: | ---: | --- |
| 5 | 60 | 499,940 | 60 | your lamp |
| 10 | 180 | 499,760 | 240 | your trousers |
| 15 | 540 | 499,220 | 780 | nothing |
| 20 | 1,620 | 497,600 | 2,400 | nothing |
| 25 | 4,860 | 492,740 | 7,260 | nothing |
| 30 | 14,580 | 478,160 | 21,840 | nothing |
| 35 | 43,740 | 434,420 | 65,580 | nothing |
| 40 | 131,220 | 303,200 | 196,800 | nothing |
| 45 | 303,200 | 0 | | |

A first bill is never below 60€, also for the small loans in old saves.

The first bill is about half of what a shift brings. After that income grows faster than the bills, so they hurt only whoever spends everything or falls far behind. They used to grow five times, which outran the income as soon as it levelled off, around shift 25. Saves from that time owe no more than the milder bills would have been. The loan itself is paid off by whoever wants to sell: *Pay all I have*.

Without the lamp you see 4 blocks far instead of 7. Without trousers you are cold. Both come back as soon as you are no longer behind.

## Selling the mine

`src/game/estate.js`. When the mortgage is paid the mine can be sold, now or later.

- **Price**: what the mine has earned × (1 + depth record ÷ 100). It never falls.
- **Paid in gold teeth**: the square root of price ÷ 25,000, rounded down, at least 1. A first mine gives about 8, and one a whole grade better eight or nine times more.
- **Lost**: money, upgrade levels, bombs, diamonds, big skills, relics, fusions, the sign of the doorknob and the depth record of the mine. What the Bailiff took comes back. **Kept**: teeth, perks, the relics he chooses (see *Sentimental value*), how often he has beaten each boss, the best depth ever.
- **Going back**: every sold mine is kept as it was, with its money, upgrades, diamonds, skills, bombs and relics. *Mines* on the title leads there. Money stays in its mine; teeth and perks go along. A sold mine cannot be sold again.
- **Looking ahead**: *Mines* also shows all regions, and the three real offers before the mortgage is paid.
- **Offers**: three mines, decided by the seed of the mine being sold. Leaving or reloading does not change them. At least two regions, three different twists, and a region he has never owned as long as there is one.

Each next mine is up to one **grade** better. The first three sales offer one of each size, later ones only large mines (`SIZES`):

| Size | Grade | Ore and loan | Loan after the first mine |
| --- | ---: | ---: | ---: |
| Small | + 1/3 | × 3.7 | 1.8 million |
| Medium | + 2/3 | × 13.6 | 6.8 million |
| Large | + 1 | × 50 | 25 million |

What a whole grade means:

| | Factor per grade | Why |
| --- | ---: | --- |
| Ore, bills, ladders on credit | 50 | big enough to feel like a new world |
| Loan | 50, and 1.6 more for every grade above the first | charm doubles what ore pays; without this, late mines were over in two shifts. With 2 instead of 1.6 one simulated player in four got stuck |
| Prices of upgrades, bombs and skill levels | 130, and once 0.33 from the second mine on | makes up for the perks |
| Teeth found in the mine | 5 | a sale pays about 7 times more each time, so they would soon be nothing |
| Toughness of rock | 2 | as much as one level of biceps, which every large mine pays for; more, and a late mine cannot be started |

Right after signing he is in the **prestige shop**, the only place that sells perks. It closes when he leaves for the new mine and opens again with the next sale. Whoever stops there comes back to it. While he could still buy a perk or pack a relic, leaving for the new mine asks once more; going from the perks to the relics never does. A second press on *Sign here* does nothing for 0.6 seconds.

### Twists

For the simulated player all of these take about equally long: 11 to 17 shifts for mines 2 and 3 (16 seeds), against 15 to 16 without a twist.

| Twist | Effect |
| --- | --- |
| Nothing special | none |
| Pets included | 3 times the grubs |
| Very solid walls | rock × 1.6, ore pays × 1.3 |
| Open-plan living | twice the caves, so also less ore |
| A short commute | shifts 10 seconds shorter, ore pays × 1.2 |
| Close to the bank | Bailiff × 1.4 faster, mortgage × 0.75 |
| Has potential | half the coal veins; 1.5 times the veins and clusters of silver, gold, ruby and sapphire |

### Perks

`PERKS` in `src/game/estate.js`. L is the level, prices are in gold teeth and rounded up. He loses everything else, so a perk must be worth it. All of them count for the mine he has just bought.

| Perk | Price of the next level | Effect | Last level |
| --- | --- | --- | ---: |
| Family biceps | 3 × 8.5^L | digging power × 2^L | none |
| Natural charm | 3 × 8.5^L | ore price × 2^L | none |
| Packed luggage | 2 × 3^L | every new mine starts with 5 L levels of power, speed and bag | 4 |
| Lift heirloom | 3 × 20^L | every new mine starts with the lift L stops deeper | 3 |
| Pneumatic tube | 4 × 3^L | 0.5 L nuggets a second go from the bag to the lift, from anywhere | 6 |
| Family lawyer | 3 | the first missed bill in every mine takes no belonging. It is still owed | 1 |
| Sentimental value | 5 × 6^L | he may keep L relics of the mine he sells, with their levels. Fusions come apart | 3 |
| Geology degree | 2 × 3^L | every new mine starts with 3 L diamonds | 5 |
| Sticky fingers | 25 | two of the three prizes in every golden chest | 1 |

### How long a mine takes

The targets, for the simulated player: 22 to 30 shifts for the first mine, at most half of that for the second, 20 to 60% for later ones, on average about 5 shifts or more, and no mine that cannot be finished.

`node tools/economy-sim.mjs 8 21-28` plays 8 games of eight mines, taking mines of any size. Average shifts to pay the mortgage (mines 7 and 8 were measured just before bombs became dearer):

| Mine | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Shifts | 24.4 | 10.4 | 10.8 | 10.5 | 15.0 | 11.1 | 5.8 | 4.6 |
| Of the first | 100% | 43% | 44% | 43% | 62% | 46% | 23% | 19% |

A single mine can differ a lot: the first one took between 19 and 29 shifts, with other seeds up to 32. No game got stuck. Whoever takes the small mines gets there in 7 to 9 shifts each. The AI is weaker than a person, so only the ratios mean something.

How the first mine goes: the shale is reached in about shift 6, the basalt in about shift 18, and there is something to buy after nearly every shift until the last three to five, when everything goes to the bank.

**Why the prices are so steep.** The ground is rich: clusters and chests bring about three times what the first version of the game gave, and relics and skills multiply that. With the old prices (15,000€, growth 1.15) the first mine was over in 6 shifts. The ore stayed as it is. Instead each level now costs 35 to 40% more than the last, because a new layer pays about eight times as much, and a stop of the lift 6.5 times more, because the lift is the door to the next layer.

## Movement

| | Value |
| --- | --- |
| Miner | 12 × 26 pixels: his body only, so he fits through a gap one quarter wide. Digging up or down always clears a whole block, so a ladder fits |
| Steps over | one quarter, without jumping |
| Full bag | up to 12% slower |
| Climbing | 92 pixels per second, faster with boots. Whoever walks onto a ladder keeps walking across it, at any height of the ladder; only down starts climbing. Whoever falls past it keeps falling |
| Lift | 170 pixels per second. When nobody steers it comes to rest level with the nearest row of blocks. He steps up onto it from up to 40 pixels below; inside the cage he never climbs |
| Falling | 420 pixels per second at most, no harm from falling |

A block is 32 pixels. Jumps measured in the game:

| Strong Legs | Bought height | Real jump | Clears |
| ---: | ---: | ---: | --- |
| 0 | 22 | 24 pixels | a quarter, not a block |
| 1 | 25.6 | 28 pixels | a quarter, not a block |
| 5 | 40 | 43 pixels | a block |
| 10 | 58 | 61 pixels | almost two blocks |

The shortest tap gives about 8 pixels at level 0 and 18 at level 10.

Top walking speed: 92 pixels (2.9 blocks) per second at boots 0, 129 (4.0) at level 10, 166 (5.2) at level 20.

## Creatures and danger

**Hearts** (`systems/health.js`). Three at the start of every shift, one more for each level of *Extra heart*. A hit takes one, stuns him for 0.35 seconds and pushes him away; after that nothing can hurt him for 1.6 seconds. In the lift and in the middle of a big skill he is safe. Without hearts he passes out: a sad tune, 2.6 seconds on the ground, and the shift is over. Like missing the lift it costs half of what is in the bag, and never money or anything he owns. Blasts of his own bombs do not hurt him.

**Grubs** (`systems/grubs.js`). Seven per shift, 5 to 44 blocks from the shaft. They crawl at 20 pixels per second, eat a quarter of ore in 1.6 seconds and hold up to 12. Three hits pop one, whatever the pick. It drops 1.5 times what it ate, rounded up, plus one.

**Bosses** (`systems/boss.js`): Gary, Gary's Dad, Gary's Mum and Grandma Gary, one in a lair in each layer, 20 to 46 blocks from the shaft. A boss sleeps until he comes within 6.5 blocks. Then it walks at him for 1.5 seconds, crouches for 0.55, leaps, and is dizzy for 1.3 seconds, in which it takes double damage. Its health is 26 × the toughness of its layer. Walking into it throws him back; being under its leap costs a heart as well. Both shake 3 nuggets out of the bag, which can be picked up again. Being on the ground near its landing stuns him; whoever jumps feels nothing. It falls asleep, healed, when he is 15 blocks away. Beaten once, it is gone from this mine for good and leaves 16 nuggets, diamonds and perhaps a gold tooth.

**The siren** (`systems/siren.js`) sounds 15 seconds before the end, however long the shift is. The last 5 seconds tick.

**The Bailiff** starts 340 pixels away, on the far side from the lift. He walks 48 pixels per second and gains 3 every second, so about 93 at the very end. Being caught costs half of the bag and a stun of 0.35 seconds. Then he gloats for 2.6 seconds.

**Loose rocks** fall about every 1.1 seconds during the siren, after 0.65 seconds of dust. One on the head costs a heart.

**Too late?** Whoever is not in the lift at the end loses half of the bag. What was unloaded is always safe.

### Monsters

`systems/monsters.js`. Up to 14 in the first layer and 16 in each of the others, at least 5 blocks apart and 6 from the lift, and none at all in the very first shift of a game. They are there again every shift. Each has a warning and an answer:

| Monster | Layers | Does | Answer |
| --- | --- | --- | --- |
| Slug | 1–3 | Drops from the ceiling onto his head: 55% of the speed and 80% of the jump, for 9 seconds | Three jumps shake it off |
| Rat | All | Runs at him when he carries ore, takes 30% of the bag (at least 6), flees at 116 pixels per second and digs itself in after 8 seconds | One blow: it drops everything and half as much again |
| Spitting flower | All | Takes a breath for 0.65 seconds, then spits a seed along its tunnel. A hit costs a heart | Swing at the seed, jump, or two blows |
| False chest | All | Looks like a wooden chest with one thing wrong. Wakes when he is 30 pixels away, hops after him for 7 seconds and bites: a heart | Four blows, or walk away |
| Ghost | 3–4 | Comes nearer only while he looks the other way, faster and faster (26 to 62 pixels per second). Its touch costs a heart | Look at it. Bombs and big skills drive it off |

One that is beaten drops ore of its layer: 1, 1, 3, 6 and 4 nuggets.

### Traps

`src/game/hazards.js` puts them there, `systems/traps.js` springs them. They lie on paths, never within 7 blocks of the lift or next to each other, and can be seen and jumped over. A sprung trap stays sprung, also in the save.

| Trap | In each layer, from the top | Does |
| --- | --- | --- |
| Rotten boards | 2, 2, 2, 2 | Creak for 0.42 seconds, then drop him down an old shaft of 4 to 8 blocks. Whoever runs gets across. At the bottom lies what the last one lost |
| Loose stone | 3, 5, 6, 6 | Four rocks fall from the ceiling, 0.4 seconds later and one after the other. One on the head costs a heart |
| Puffball | 5, 5, 4, 6 | Spores: left and right are swapped for 4 seconds. Full again after 20 seconds |
| Bear trap | 3, 4, 4, 4 | Holds him for 2.4 seconds. Every press of jump saves half a second |

### Lost things

Whatever he walks over is his, and the money is paid at once. Worth is counted in nuggets of the layer's medium ore, so a find is welcome at any depth.

| Find | Worth | How often |
| --- | ---: | ---: |
| Loose change | 3 | 6 |
| Wallet | 8 | 3 |
| Pocket watch | 12 | 2 |
| Spoon | 4 | 4 |
| Portrait of the Bailiff | 9 | 2 |
| Second-hand teeth | 6 | 3 |
| Rubber duck | 20 | 1 |
| Sandwich | a heart, if one is missing | 3 |

They lie on 14% of the paths. Two things that grow there anyway can be picked up too: crystals (2) and old bones (1.5).

## Life in the mine

Harmless, there to look at and to startle. Every region has its own plants, ruins, animals and landmarks. They stand in the same places and follow the same rules.

**Halls** (`digHalls` in `src/game/decor.js`). One in every layer, closed, 11 blocks long and 6 high, never near the shaft. In it stands one of the three landmarks of the region. There is good ore of the layer overhead (40% of the ceiling) and in the floor at both ends (60%), and none under the landmark, so nobody digs it away.

| Region | Landmarks | Pools and falls |
| --- | --- | --- |
| Grasslands | Giant geode, derailed train, dwarf workshop | Lava, from the basalt down |
| Desert | Tomb door, amber treasure, startled pharaoh | Quicksand and falling sand |
| Frozen peaks | Mammoth in ice, hot spring with bathers, gate of ice | Warm springs, from the second layer down |
| Fungal jungle | Shrine of the golden miner, giant mushroom, root with eyes | Green water |

**Pools** lie in level floors without ore, 3 to 5 blocks long; there are about 7 to 10 in the grasslands and 10 to 20 elsewhere. If the ceiling is at most 9 blocks up, something pours down in the middle, until somebody digs away the rock it comes from. He wades through all of them. Lava is hot: he hops (290 pixels per second upwards) and loses a heart.

**Old tunnels** (`src/game/decor.js`). Three in every layer, 10 to 20 blocks long and two high, with timber frames, rails, minecarts, signs and a skeleton who never clocked out. In the desert there are columns and a mummy instead, in the ice sledges and an explorer, in the jungle pillars and a hammock. One or two places have caved in, and there may be ore in the rubble.

**Plants and stones** grow by layer in the grasslands; elsewhere everything grows everywhere: grass, ferns, mushrooms, roots and vines at the top; pale moss, glowing mushrooms and cobwebs below; crystals, stalactites and glow-worms at the bottom. They take 30% of the free places on floors and 26% on ceilings. Whatever loses the rock it stands on or hangs from is gone. Glowing ones give a little light, at most 9 at a time.

**Small creatures** (`src/game/systems/critters.js`), at most 170 a shift:

| Creature | Lives in | Does |
| --- | --- | --- |
| Blob | Everywhere | Goes *blob* when stepped on, bounces him a little, and gets up again after 3.5 seconds, offended |
| Mouse, beetle | Upper layers | Run away; a beetle in a corner falls on its back |
| Worm | Top | Looks out of the ground and ducks |
| Salamander | Basalt | Runs, rests, sticks out its tongue |
| Jelly | The bottom | Floats |
| Bat | Everywhere | Sleeps in groups of up to three. Opens one eye when he comes near, flies up when he comes nearer or something bangs |

Nothing can hurt them and they hurt nobody. Every tenth blob of a shift pays a good ore of the layer. They have their own dice, `shift.critterRandom`, so they never change what the rules throw.

## The people behind the counters

The shopkeeper stands beside every page of the shop. He says what a thing does now, what it would do next, and what he thinks of it. A mouse visits the counter every 23 seconds.

After 15 seconds without a choice he, the agent and the Bailiff start to make remarks, six each, and then give up.

He is ticklish (`src/game/tickle.js`). So is the Bailiff, who denies it, while the agent sends a bill. Each poke gets the next line; after 9 seconds of peace they start over. The last line comes with a show of 5.6 seconds: the Mole laughs himself off his chair (7 pokes), the agent loses his gold tooth and the Bailiff his hat (6 each). It costs and earns nothing.

## Music

Every layer of every region has its own list of tunes, `TUNES` in `src/game/estate.js`. It may hold any number. `src/game/playlist.js` decides when a tune gives way to the next, by how long it has been **heard**, over all shifts:

- **At the start of a shift or on entering a layer** it gives way after its intro and 3 full rounds of its loop, and never before 3 minutes. That is about every third or fourth shift at first.
- **In the middle of a long shift** it stays for 4 rounds, and at least 4.5 minutes. Then it plays its loop to the end, then its outro, and the next one begins. Never while the siren sounds.
- **No turn is longer than 6 minutes**, plus the rest of the last round, however long the loop is.
- **Otherwise it goes on where it was left**, after the shop, a boss or another layer, instead of starting from the top every shift.
- **What comes next** is by chance, but never the same one again, and nothing twice before all have been heard once.
- **A layer with one tune** just goes on.
- **A boss** cuts in with a tune of his own. Gary and Grandma have two each, which take turns from fight to fight. The tune fades straight into its loop and, when he is beaten, straight out again. The tune of the layer then goes on where it was.

## Tuning

1. Change one number at a time.
2. Run the test file that guards it.
3. Play a few shifts. The tests know what is possible, not what is fun.
4. Update the tables above.

To see the new prices and effects:

```powershell
node -e "import('./tests/helpers/loadGame.js').then(({ loadGame }) => { const { UPGRADES, priceOf, effectOf } = loadGame(); for (const id in UPGRADES) console.log(id, [0, 1, 5, 10].filter((level) => level <= (UPGRADES[id].maxLevel ?? 10)).map((level) => priceOf(id, level) + ' EUR -> ' + effectOf(id, level).toFixed(1)).join(' | ')); })"
```

Advice:

- **Toughness and ore values belong together.** A layer is about 4.5 times tougher than the one above, and its ore 7 to 8 times more valuable. That is what makes going deeper worth it.
- **Prices**: change `basePrice` to move an upgrade earlier or later, and `growth` to make its high levels last longer. Then run the simulator, see [DEVELOPERS.md](../DEVELOPERS.md#tune-the-economy).
- **The pace of later mines** depends on very little: with 88 instead of 130 for `PRICE_PER_GRADE` and rock only 1.4 times tougher, mines 4 and 5 were over in 5 shifts.
- **Walking and falling** must stay well below 16 pixels per step (960 per second), or bodies can pass through rock.
- **Layers and caves**: any change moves the rock in saved mines. See [Saves](../DEVELOPERS.md#saves).
- **Never rename** the keys of `UPGRADES` or `ORES`. Upgrade keys are stored in saves, and ore keys name colours and rows of pictures.

### What the tests guard

| Test file in `tests/game/` | Fails when |
| --- | --- |
| `autopilot.test.js` | The AI miner gets home in fewer than 10 of 12 first shifts, earns less than 10€ in one of them, or does not earn at least twice as much with upgrades |
| `economy.test.js` | Prices do not grow by their factor, levels 10, 25 and 50 do not double digging power, or the mortgage does not work as described |
| `mine.test.js` | A mine has no big cave (60 blocks), too little or too much ore (5–20%), fewer than 12 coal blocks near the lift, or a blocked shaft; or a save comes back changed |
| `shift.test.js` | The first hop clears a whole block, or Strong Legs 5 does not; ladders, gloves, lift, siren or Bailiff break their rules; someone ends up inside rock |
| `nuggets.test.js` | Ore does not tumble first, or takes more than 1.8 seconds to reach the bag |
| `hazards.test.js` | Hearts, passing out, a trap, a monster or a find breaks its rules; a layer has too few traps or finds; or two tunes of a layer do not take turns |
| `cheats.test.js`, `credits.test.js` | A code gives the wrong thing or presses buttons, or the credits differ from `CREDITS.md` |
| `password.test.js`, `volume.test.js` | A password loses levels, relics or debt, makes him richer, lets typing errors through or replaces a game without asking; or sliders and mute do not do what they say |
| `grubs.test.js` | Grubs leave their cave, or give back the wrong amount |
| `treasure.test.js` | A layer lacks one of its four ores, a chest floats, or a chest gives the wrong thing |
| `relics.test.js` | A relic does not do what its card says |
| `skills.test.js` | A skill does not do what it says, a lair has a hole, a boss breaks its rules, or a beginner cannot beat Gary |
| `luck.test.js` | A boss does not lose its first tooth, a find is too common, chips do not add up, or sticky fingers take the wrong thing |
| `estate.test.js`, `selling.test.js` | The prestige shop stays open, a mine can be sold twice or too early, offers change on reload, a twist or perk does nothing, old saves change, or the same seed gives another mine |
| `tests/tools/economy-sim.test.js` | The second mine takes more than 65% of the shifts of the first, there is nothing to buy after the first shift, or a layer is reached too early |
| `session.test.js` | Screens, saving, buying by holding the button, or the demo break |

In a first shift the AI miner earns about 170€ on average (6 mines), since there are chests and better ore.
