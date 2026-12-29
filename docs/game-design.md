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
  pay --> sale[Sell the mine for deeds]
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

Values are `ORES` in `src/game/blocks.js`, places are `VEINS` in `src/game/generate.js`. A nugget is one quarter, so a full block gives four.

| Ore | € per nugget | Rows | Veins per 1000 blocks | Steps in a vein |
| --- | ---: | --- | ---: | --- |
| Coal | 1 | 2–44 | 3.6 | 7–15 |
| Copper | 2 | 14–60 | 1.9 | 6–13 |
| Tin | 8 | 40–92 | 2.6 | 6–14 |
| Iron | 14 | 56–112 | 1.8 | 6–13 |
| Silver | 64 | 86–140 | 2.3 | 5–12 |
| Gold | 110 | 104–164 | 1.5 | 5–11 |
| Ruby | 500 | 134–179 | 2.2 | 4–10 |
| Sapphire | 850 | 150–179 | 1.7 | 4–9 |

Rows are where veins start; they can wander a little further. Six extra coal veins always grow close to the lift, so the first shift finds something.

## Upgrades

`UPGRADES` in `src/game/economy.js`. L is the level. A price is rounded up.

| Upgrade | Price of the next level | Effect | Last level |
| --- | --- | --- | ---: |
| Pick power | 8 × 1.15^L | 10 × (1 + 0.25 L) × D | none |
| Swing speed | 14 × 1.15^L | 3 × (1 + 0.06 L) swings per second | 40 |
| Bag size | 6 × 1.15^L | (24 + 5 L) × D nuggets | none |
| Haggling | 25 × 1.15^L | (1 + 0.1 L) × D times the price | none |
| Boots | 15 × 1.15^L | 92 × (1 + 0.04 L) pixels per second | 20 |
| Ladders | 10 × 1.15^L | 12 + 3 L free pieces per shift | 30 |
| Knees | 30 × 1.5^L | 22 + 3.6 L pixels of jump | 10 |
| Climbing gloves | 600 | wall jumps and holding on | 1 |
| Shift length | 20 × 1.15^L | 60 + 3 L seconds | 20 |
| Lift depth | 60 × 3.4^L | the next stop | 8 |

**D** doubles at levels 10, 25 and 50: it is 1, then 2, 4 and 8.

Effect at a level, with the price of the *next* level in brackets:

| Upgrade | 0 | 1 | 5 | 10 |
| --- | --- | --- | --- | --- |
| Pick power | 10 (8€) | 12.5 (10€) | 22.5 (17€) | 70 (33€) |
| Swing speed | 3.0 (14€) | 3.2 (17€) | 3.9 (29€) | 4.8 (57€) |
| Bag size | 24 (6€) | 29 (7€) | 49 (13€) | 148 (25€) |
| Haggling | ×1.0 (25€) | ×1.1 (29€) | ×1.5 (51€) | ×4.0 (102€) |
| Boots | 92 (15€) | 95.7 (18€) | 110.4 (31€) | 128.8 (61€) |
| Ladders | 12 (10€) | 15 (12€) | 27 (21€) | 42 (41€) |
| Knees | 22 (30€) | 25.6 (45€) | 40 (228€) | 58 (sold out) |
| Climbing gloves | no (600€) | yes (sold out) | | |
| Shift length | 60 s (20€) | 63 s (23€) | 75 s (41€) | 90 s (81€) |
| Lift depth | stop 1 (60€) | stop 2 (204€) | stop 6 (27,262€) | |

### The lift and ladders on credit

| Lift level | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Reaches row | 10 | 22 | 36 | 52 | 70 | 90 | 112 | 136 | 162 |
| Price of the next level, € | 60 | 204 | 694 | 2,359 | 8,019 | 27,262 | 92,689 | 315,141 | |
| One ladder piece on credit, € | 2 | 6 | 18 | 54 | 162 | 486 | 1,458 | 4,374 | 13,122 |

A piece on credit costs 2 × 3^(lift level) and is added to the mortgage. When the mortgage is paid off, it comes out of your money instead, but never below zero.

## The mortgage

It starts at 15,000€. A payment is due after every 5th shift: 40 × 3^(payments asked before) €, plus what you are behind, and never more than you owe.

| After shift | Payment if you always pay | Still owed | Bill if you never pay | The Bailiff takes |
| ---: | ---: | ---: | ---: | --- |
| 5 | 40 | 14,960 | 40 | your lamp |
| 10 | 120 | 14,840 | 160 | your trousers |
| 15 | 360 | 14,480 | 520 | nothing |
| 20 | 1,080 | 13,400 | 1,600 | nothing |
| 25 | 3,240 | 10,160 | 4,840 | nothing |
| 30 | 9,720 | 440 | | |
| 35 | 440 | 0 | | |

Without the lamp you see 3 blocks far instead of 6. Without trousers you are cold. Both come back as soon as you are no longer behind.

## Selling the mine

`src/game/estate.js`. When the mortgage is paid the mine can be sold, now or later.

- **Price**: what the mine has earned × (1 + depth record ÷ 100). It never falls.
- **Deeds**: the square root of price ÷ 1,000, rounded down, at least 1. A first mine gives about 6 to 15, and each next one about seven times more.
- **Lost**: money, upgrade levels and the depth record of the mine. What the Bailiff took comes back. **Kept**: deeds and what they bought, the best depth ever.
- **Offers**: three mines, decided by the seed of the mine being sold. Leaving or reloading does not change them. At least two regions, three different twists, and a region he has never owned as long as there is one.

Each next mine is one **grade** better:

| | Factor per grade | Why |
| --- | ---: | --- |
| Ore, loan, bills, ladders on credit | 50 | big enough to feel like a new world |
| Upgrade prices | 84, and once 0.4 from the second mine on | makes up for the deeds |
| Toughness of rock | 1.4 | about what biceps gain per sale; more, and a late mine cannot be started |

### Twists

For the simulated player all of these take about equally long, within 15% (20 seeds, mines 2 and 3).

| Twist | Effect |
| --- | --- |
| Nothing special | none |
| Pets included | 3 times the grubs |
| Very solid walls | rock × 1.6, ore pays × 1.4 |
| Open-plan living | twice the caves, so also less ore |
| A short commute | shifts 10 seconds shorter, ore pays × 1.3 |
| Close to the bank | Bailiff × 1.4 faster, mortgage × 0.75 |
| Has potential | half the coal veins, twice the silver, gold, ruby and sapphire |

### Deeds

L is the level, prices are in deeds and rounded up.

| Deed | Price of the next level | Effect | Last level |
| --- | --- | --- | ---: |
| Family biceps | 2 × 2.5^L | digging power × 1.15^L | none |
| Natural charm | 2 × 2.5^L | ore price × 1.15^L | none |
| Packed luggage | 1 × 3^L | every new mine starts with 2 L levels of power, speed and bag | 4 |
| Lift heirloom | 3 × 20^L | every new mine starts with the lift L stops deeper | 3 |
| Pneumatic tube | 4 × 3^L | 0.5 L nuggets a second go from the bag to the lift, from anywhere | 6 |
| Family lawyer | 3 | the first missed bill in every mine takes no belonging. It is still owed | 1 |

### How long a mine takes

`node tools/economy-sim.mjs 8 21-34` plays 14 games of eight mines. Average shifts to pay the mortgage:

| Mine | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Shifts | 26.1 | 13.5 | 13.6 | 14.0 | 10.2 | 15.2 | 10.3 | 10.6 |
| Of the first | 100% | 52% | 52% | 54% | 39% | 58% | 39% | 41% |

The AI is weaker than a person, so only the ratios mean something.

## Movement

| | Value |
| --- | --- |
| Miner | 12 × 26 pixels: his body only, so he fits through a gap one quarter wide. Digging up or down always clears a whole block, so a ladder fits |
| Steps over | one quarter, without jumping |
| Full bag | up to 12% slower |
| Climbing | 92 pixels per second |
| Lift | 170 pixels per second |
| Falling | 420 pixels per second at most, no harm from falling |

A block is 32 pixels. Jumps measured in the game:

| Knees | Bought height | Real jump | Clears |
| ---: | ---: | ---: | --- |
| 0 | 22 | 24 pixels | a quarter, not a block |
| 1 | 25.6 | 28 pixels | a quarter, not a block |
| 5 | 40 | 43 pixels | a block |
| 10 | 58 | 61 pixels | almost two blocks |

The shortest tap gives about 8 pixels at level 0 and 18 at level 10.

Top walking speed: 92 pixels (2.9 blocks) per second at boots 0, 129 (4.0) at level 10, 166 (5.2) at level 20.

## Creatures and danger

**Grubs** (`systems/grubs.js`). Seven per shift, 5 to 44 blocks from the shaft. They crawl at 20 pixels per second, eat a quarter of ore in 1.6 seconds and hold up to 12. Three hits pop one, whatever the pick. It drops 1.5 times what it ate, rounded up, plus one.

**The siren** (`systems/siren.js`) sounds 15 seconds before the end, however long the shift is. The last 5 seconds tick.

**The Bailiff** starts 340 pixels away, on the far side from the lift. He walks 48 pixels per second and gains 3 every second, so about 93 at the very end. Being caught costs half of the bag and a stun of 0.35 seconds. Then he gloats for 2.6 seconds.

**Loose rocks** fall about every 1.1 seconds during the siren, after 0.65 seconds of dust. They stun for 0.35 seconds.

**Too late?** Whoever is not in the lift at the end loses half of the bag. What was unloaded is always safe.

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
- **Prices**: change `basePrice` to move an upgrade earlier or later. Change `growth` only for upgrades with few levels.
- **Walking and falling** must stay well below 16 pixels per step (960 per second), or bodies can pass through rock.
- **Layers, veins and caves**: any change moves the ore in saved mines. See [Saves](../DEVELOPERS.md#saves).
- **Never rename** the keys of `UPGRADES` or `ORES`. Upgrade keys are stored in saves, and ore keys name colours and rows of pictures.

### What the tests guard

| Test file in `tests/game/` | Fails when |
| --- | --- |
| `autopilot.test.js` | The AI miner gets home in fewer than 10 of 12 first shifts, earns less than 10€ in one of them, or does not earn at least twice as much with upgrades |
| `economy.test.js` | Prices do not grow by 15%, levels 10, 25 and 50 do not double digging power, or the mortgage does not work as described |
| `mine.test.js` | A mine has no big cave (60 blocks), too little or too much ore (5–20%), fewer than 12 coal blocks near the lift, or a blocked shaft; or a save comes back changed |
| `shift.test.js` | The first hop clears a whole block, or knees 5 does not; ladders, gloves, lift, siren or Bailiff break their rules; someone ends up inside rock |
| `nuggets.test.js` | Ore does not tumble first, or takes more than 1.8 seconds to reach the bag |
| `grubs.test.js` | Grubs leave their cave, or give back the wrong amount |
| `estate.test.js`, `selling.test.js` | A mine can be sold twice or too early, offers change on reload, a twist or deed does nothing, old saves change, or the ore of the first mine moves |
| `tests/tools/economy-sim.test.js` | The second mine takes more than 65% of the shifts of the first |
| `session.test.js` | Screens, saving, buying by holding the button, or the demo break |

In these first shifts the AI miner earns about 51€ on average (20 mines). It is a cautious player, so a person can do better.
