# Pocket Miner: making it fun

> A copy of the shared plan, exported on 29 December 2026. The original, with pictures and diagrams, is at <https://claude.ai/artifact/Fezy5kbbmDhXzyjq46eJ5u> (private to the owner). It describes where the game is going; for what is built today, see [architecture.md](architecture.md) and [game-design.md](game-design.md).

## Where the game stands

Most of phases 1 to 7 can be played, from the first shift to selling the mine and moving to another region. The rest of this page is the original plan. Where the two differ, this section is right.

**Built**

- **The shift:** lift, bag, siren, Bailiff, quarters, ladders, mini-map, map and the self-playing demo.
- **Things to find:** ore in veins and clusters, wooden and golden chests, 14 relics, and 7 fusions of two relics each.
- **Danger:** three hearts, more in the shop. Five monsters and four traps can slow him down or make him pass out, which ends the shift.
- **Lost things:** wallets, watches and other finds that pay at once.
- **Credits and cheat codes.** The title screen has rolling credits with the whole cast; the codes are in the README.
- **Passwords.** Besides the normal save, a game fits into sixteen letters to write down and enter elsewhere.
- **Volume.** Sliders for music and sounds, and a key that silences both.
- **Power:** eleven upgrades, five big skills and five bombs. Dolly is one of them and goes where she likes.
- **Creatures:** ore grubs, a family of four giant grubs, and small animals that only live there.
- **Selling the mine:** the Bailiff has to stamp the papers, a weasel offers three mines of different sizes with odd twists, and nine perks last for ever. Their shop is only open right after a sale.
- **Four regions:** grasslands, desert, frozen peaks and fungal jungle. Each has its own rock, plants, ruins, animals, pools, falls and three large landmarks.
- **All your mines:** sold mines are kept and can be visited, and the agent shows the next offers in advance.
- **The shop:** the Mole stands beside every page and explains what he sells. He is ticklish.

**Changed from the plan**

- **Gold teeth replace deeds.** The estate agent pays in them, and they buy perks. Finding one in a mine is rare. Diamonds from chests and bosses buy the big skills, which start over with every mine.
- **The first mortgage is 500,000€**, not 15,000€. Chests and relics made the ground much richer, and the simulated player was done after 6 shifts. Now it takes about 28.
- **Upgrade prices grow by 35 to 40% a level**, not 15%, for the same reason.
- **There are hearts after all.** Without hearts the shift ends, but it never costs more than half the bag.
- **The regions differ in looks and twists only.** Pouring sand, slippery ice and bouncing mushrooms are not built yet.

**Still to do**

- Crews that earn while you are away.
- A rule of its own for each region.
- The ending at the bank, achievements and collections.
- More music. Every layer of every region has two or three tunes, made with ACE Music v1 Flash and approved by the owner, that take turns, and every boss has his own. The screens still have the old ones.
- Playtests by people. The pace has only been measured with a simulated player.

## Verdict: a solid base, but not fun yet

Pocket Miner has a good premise, tidy controls and real charm in places, but almost nothing happens during a shift. You dig, a number goes up, and the clock stops. The fix is to make it a proper incremental game, where every shift makes the next one bigger, and to give each shift danger, discovery and a trip home.

What holds it back, most important first:

1. **There is no risk.** Ore is sold wherever you stand when time runs out. You never have to get it home, so there is no reason to stop digging and nothing to lose.
2. **There is nothing to find.** In 20 generated worlds, the largest natural cavity below the surface was two or three tiles. The rest is a solid block of evenly scattered ore, plus buried chests.
3. **Nothing pushes back.** There are no enemies, falling rocks or gas. The only hazard is magma in the deepest layer, and touching it ends the whole run at once.
4. **Every shift starts over.** The mine is regenerated each time, so your tunnels, platforms and discoveries never matter again.
5. **Growth runs out.** Every upgrade is bought once, and nothing earns for you. From the Gold Pickaxe up, every ordinary rock already breaks in one swing, so the last two pickaxes cost 25,300€ and only speed up a few ores.
6. **The first shift is the dullest.** Bare hands need four swings for dirt and seven for coal, at 0.6 seconds each. That is the first impression every player gets.

What is worth keeping: the debt story, the short shifts, the title art, the soundtrack that changes with depth, and Dolly the exploding sheep. Dolly is the funniest thing in the game and costs 24,000€, so few players will ever meet her.

## What similar games do

The good ones keep digging simple and put a decision on top of it: how far to go, what to carry and when to turn back.

| Game | What it does | What to take from it |
| --- | --- | --- |
| [Dome Keeper](https://www.gamedeveloper.com/road-to-igf-2023/how-dome-keeper-focuses-on-systems-that-feed-into-one-another) | Attack waves put mining on a clock. Depth comes from small choices about direction, target and load. | A deadline you must be home for, and upgrades that feel different at once |
| [SteamWorld Dig](https://gamedeveloper.com/design/game-design-deep-dive-the-digging-mechanic-in-i-steamworld-dig-i-) | Your own tunnels can trap you. Early testers dug straight down, got stuck and had a bad time until better jumping gave them a way out. | Make the way back a puzzle, with good movement to solve it |
| [Spelunky](https://www.gamedeveloper.com/design/how-i-spelunky-i-s-designer-set-out-to-create-complexity-with-simplicity) | Each monster has one simple, readable behaviour. Surprises come from how they overlap. | A few simple creatures that interact with terrain and each other |
| [Deep Rock Galactic: Survivor](https://www.pcgamer.com/games/roguelike/deep-rock-galactic-survivor-review) | Most bugs cannot dig, so tunnels become escape routes and bottlenecks. Biomes add their own terrain rules. | Digging is also your defence, and each layer plays differently |
| [Wall World](https://store.steampowered.com/app/2187290/Wall_World/) | You explore generated mines, then hurry back to your vehicle before an attack. Blueprints found underground unlock new gear. | Put the exciting upgrades in the mine, not only in the shop |
| [Boulder Dash](<https://en.wikipedia.org/wiki/Boulder_Dash_(video_game)>) | Boulders fall when you dig out the dirt below them, and can be used against enemies. | Falling rock is a hazard and a weapon |
| [Mr. Driller](https://en.wikipedia.org/wiki/Mr._Driller) | Air runs out as you descend, and collapsing blocks can crush you. | Keep the pressure visible and easy to understand |
| [Nodebuster](https://store.steampowered.com/app/3107330/Nodebuster/) | A short incremental: harvest nodes, then spend the result in a large upgrade tree. 97% positive on Steam. | An active incremental can be small and still be loved |
| [Keep on Mining!](https://store.steampowered.com/app/3769130/Keep_on_Mining/) | Mine rocks, turn ore into bars, buy skills and pickaxes, and later unlock a mine that earns by itself. 91% positive on Steam. | Mining suits the recipe; our difference is a real world to dig through |

There is a warning in the reviews too. [Dome Keeper was criticised](https://en.wikipedia.org/wiki/Dome_Keeper) for becoming predictable after several runs, and for splitting attention between mining and defence. Pocket Miner should therefore stay a mining game: enemies complicate the dig and never replace it with a separate combat mode.

## The heart of it: an incremental game

Pocket Miner should follow the standard incremental recipe: dig, earn, upgrade, dig faster, and eventually reset for permanent power. The world, the creatures and the lift are what make it more than a list of rising numbers.

| Standard ingredient | In Pocket Miner |
| --- | --- |
| Something active to do | A 60-second shift of digging |
| Main currency | Euros from ore brought to the lift |
| Upgrades that keep going | Levels you can buy again and again, each dearer than the last |
| Automation | Crews who dig while you do, and while you are away |
| New content as you grow | Deeper layers, richer ore, new tools and new biomes |
| Prestige | Pay off the mortgage, sell the mine and buy a richer one |
| A final goal | Dig all the way down to the bank, and buy it |

### The goal

**Every mine is bought with a mortgage, and clearing it wins the round.** Digging deeper is how you do it: the ore is worth more, but you need better equipment to reach it. The mortgage and your depth record are always on screen.

1. **Clear the mortgage.** The mine is now yours, and you may sell it.
2. **Sell now or dig deeper?** Every new depth record raises the sale price, so staying a little longer is always tempting.
3. **Buy a better mine.** It has richer ore, a new biome and a much larger mortgage. Then the climb starts again, faster than before.
4. **Buy the bank.** At the bottom of the last mine you break through the ceiling of the bank’s head office. You pay off everything, buy the bank, and the Bailiff now works for you. In endless mode he carries your bag.

*Diagram: Clearing the mortgage opens the way to a richer mine (UML state diagram of the whole game, from the first mine to the ending)*

Mine with a mortgage\
The mine is yours\
Choose a mine\
Spend deeds\
Sell the mine\
Dig a shift\
Buy upgrades\
Something is\
repossessed\
Dig even deeper\
Buy upgrades\
Buy the bank\
new game\
borrow\
lift leaves\
next shift\
payment missed\
caught up\
mortgage cleared\
sell\
receive deeds\
better offers\
bottom of the last mine\
ending, then endless mode

There is no game over. The mortgage looms, but falling behind is embarrassing rather than fatal.

### Upgrades you keep buying

- **Levels:** pick power, swing speed, bag size, haggling, boots, ladders, jump height, shift length and lift depth. Most have many levels.
- **Milestones:** levels 10, 25 and 50 double the effect, so there is always a jump to aim for.
- **Big purchases:** new tools change how you move through rock, and arrive when plain levels start to slow down.

### Crews that earn for you

- **Hire crews** after the first few shifts: a nephew with a bucket, a retired dwarf, then a flock of sheep. You see them working in the mine.
- **Their income follows your depth record,** so your own digging always matters and crews never replace it.
- **They work while the game is closed,** at half pay for up to eight hours. Coming back starts with a pile of money to spend.

### Selling the mine

Once the mortgage is cleared you can sell whenever you like. You leave the money, levels, tools and crews behind, and receive **deeds**: permanent currency for a separate upgrade tree.

The sale price is everything the mine has earned, raised by how deep you got. A higher price also brings richer mines onto the market.

- **What deeds buy:** faster digging, better starting tools, automatic banking, crews from the first shift, and keeping one relic.
- **How many you get:** use the square root of the sale price, so a price four times higher gives twice the deeds. [AdVenture Capitalist uses the same shape](https://www.gamedeveloper.com/design/the-math-of-idle-games-part-iii).
- **Why it feels good:** the early layers that took an hour now take minutes, and a new biome is waiting.

### The numbers

Prices should grow exponentially while income grows more slowly, with multipliers letting the player catch up. That is [the basic maths of the genre](https://www.gamedeveloper.com/design/the-math-of-idle-games-part-i). These are my starting values for playtesting:

| What | Start with |
| --- | --- |
| Price of the next level | 15% more than the last |
| Ore value in each deeper layer | About 8 times the layer above |
| First purchase | During or right after the first shift |
| Something affordable | After almost every shift |
| Something new | About every 10 minutes |
| First mine sale | After 45 to 60 minutes |
| The ending | After about 8 hours |
| First mortgage | 15,000€, as today |
| Ore value and mortgage in each new mine | Both about 50 times the last mine |

Build a small simulator that plays the economy automatically. It shows dead stretches and runaway growth in seconds, before anyone has to playtest them.

## Inside a shift: get it home

Ore should count only once it reaches the lift. That one rule creates tension, makes tunnels matter and gives enemies something to threaten.

*Diagram: Every shift builds to one question: go deeper or go home? (The new shift loop · 6 steps, 1 decision)*

Ride the lift down · pick which stop to start from\
Dig, find and load up · caves, creatures, treasure\
Deeper or home? · heavier load, riskier climb\
Race back to the lift · the siren wakes the Bailiff\
Bank what you carried · half is lost if you are caught\
Spend and prepare · levels, tools, crews, lift stops\
stay\
leave, or the siren sounds\
same mine, next shift\
The mine stays as you left it until you sell it and start a deeper one.

- **The lift replaces automatic selling.** You can bank several times in a shift, but each trip costs time.
- **Weight matters a little.** A full bag slows climbing slightly, so greed is something you feel.
- **The end of a shift is an event.** At 15 seconds a siren sounds, dust falls and loose rock starts dropping. At zero the lift leaves.
- **Missing the lift hurts a little.** You lose half of the ore you are carrying and wake up at the surface. Everything already banked is safe.
- **The mine lasts until you sell it.** Your tunnels, lift stops and unexplored caves are still there next shift, so every shift prepares the next one.
- **There is no fixed number of shifts.** Four mines, each in its own biome, take you down to the bank at your own pace.

*Diagram: The last 15 seconds decide how much of the haul counts (UML sequence diagram of the end of a shift. Dashed arrows are what comes back.)*

Miner\
Mine\
Bailiff\
Lift\
Bank\
15 seconds left: the siren sounds and rocks start falling\
swings the pick\
nuggets for the bag\
wakes him up\
chases\
loads the ore\
delivers it all\
euros for upgrades\
half the ore in the bag is lost\
If he reaches the lift\
If he is caught or the lift has left

The numbers here are starting points for playtesting.

## World generation: big maps, distinct biomes

Maps stay large, every mine has its own biome, and every layer within a biome plays differently. Today there is one biome, and its four layers differ in rock texture, ore type and music but not in how you play them.

*Image: Concept of the grasslands mine with a lift, caves and ore veins*

Grasslands. The scenes in this document are generated mood pictures. They show the feeling to aim for, are not on a true pixel grid and are not game files.

### Layers within a map

Each layer needs a rule, a danger, a temptation and a place worth finding. These are the four grassland layers:

| Layer | Its rule | Danger | Temptation | Landmarks |
| --- | --- | --- | --- | --- |
| **Topsoil Vein** | Soft soil: loose gravel falls when undermined | Falling gravel, grubs | Shallow coal and copper veins, buried lunchboxes | Root caves, an abandoned shack, an old lift |
| **Shale Shelf** | Rock breaks in sheets: one hit can crack a whole row | Bats, gas pockets that bombs ignite | Tin and iron seams that run sideways | Bat caverns, flooded tunnels, a derailed mine train |
| **Basalt Forge** | Too hard to rush: follow natural cracks or use bombs | Steam vents on a rhythm, moles | Gold behind walls that need a blast | Vent halls, a lost dwarf workshop, a sealed vault |
| **Abyssal Crown** | Lava flows and cools into rock when it meets water | Lava worms, rising magma | Gem geodes, one legendary gem per mine | Lava lake, giant geode, the worm’s nest |

Light is the shared ingredient. The surface is bright, and each layer gets darker, so a lantern radius, glowing crystals and lava become part of finding your way.

### Map biomes

Each mine is set in a biome with its own surface, sky, rocks, music and rule. Today’s map becomes the grasslands, and desert comes next.

| Biome | Layers, top to bottom | Its rule | New creature | Special find |
| --- | --- | --- | --- | --- |
| **Grasslands** | Topsoil, shale, basalt, abyss | The gentle start: solid ground and clear dangers | Ore grub | Old mine works |
| **Desert** | Dune sand, sandstone, buried ruins, scorched deep | Loose sand pours into every gap you open; sandstone holds firm | Sandworm that swims through sand but not stone | Sealed tombs, amber and opal |
| **Frozen peaks** | Snowpack, blue ice, frozen lake, hot springs | Ice is slippery but see-through, so you can spot ore inside it | Ice mites that freeze your tunnels shut | A frozen mammoth, diamonds |
| **Fungal jungle** | Leaf litter, root maze, mushroom caverns, sunken temple | Vines grow back behind you; mushrooms bounce you upwards | Spore frogs that leap at light | Temple idols, emeralds |

*Image: Concept of the desert biome*

The desert, the first new biome.

*Image: Concept of the frozen peaks on the left and the fungal jungle on the right*

Frozen peaks and fungal jungle.

- **Shared by all biomes:** four depth steps, the common ores, the lift, the Bailiff and the shop. This keeps each new biome affordable.
- **Unique to each biome:** one rule, one creature, one or two gems, a rock set, landmarks and a soundtrack.
- **Desert has a head start.** The atlas already holds unused sand, red earth, cactus and dry bush art. It needs redrawing to match the new style, but the direction is there.

### Big maps and becoming unstoppable

Keep the current 192 by 180 tiles for the first mine, and grow later mines to around 256 by 240. A large map is the reward for getting strong: early on you scratch at one corner, and by the end you tear across it.

The game cannot deliver that yet. Without swing bonuses, even the best pickaxe breaks one block every 0.6 seconds, while the miner walks about six tiles a second. Digging needs its own speed curve:

| Stage | Digging speed | How it feels |
| --- | --- | --- |
| Mine 1 | 1 to 2 blocks a second | Chunks fly off with every swing, and each block is a choice |
| Mine 2 | About 3 a second | Soft rock gives way in one hit |
| Mine 3 | About 6 a second | You dig as fast as you walk |
| Mine 4 | 10 or more a second | You run through rock and leave a wide tunnel behind you |

*Image: Concept of a fully upgraded miner boring through deep rock at speed*

Where the growth leads: a late-game miner tearing through the deepest layer.

Speed must not remove the danger. Fast digging takes you further from the lift, bigger hauls are worth more to lose, and the deepest rock still resists. The Bailiff also gets faster in each mine.

To stop a big map feeling empty, spread landmarks evenly, reveal explored areas on a mini-map, and let players add lift stops as they go deeper.

### Blocks that break into quarters

Each 32-pixel block is made of four 16-pixel quarters that break off separately. Every swing then visibly takes something away, and stronger tools can take bigger bites.

- **Whole blocks are still the unit for planning.** The mine is generated, and ore is placed, in whole blocks. Quarters only decide how a block comes apart.
- **Ore comes loose piece by piece.** A block holds up to four nuggets, so even a half-finished block pays.
- **Aiming helps you.** Swinging forwards clears the two quarters in the way before going deeper, so the miner always fits through.
- **A single quarter never blocks you.** The miner steps over it without jumping.
- **Rough edges look better.** Tunnels and caves get smaller, more natural steps instead of big square holes.

The risk is that digging feels fiddly. If it does in the first prototype, whole blocks break as today and the quarters only show the damage.

### How to build a mine

Replace the current tile-by-tile dice roll with steps that each add structure:

1. **Choose the biome.** Load its rocks, rule, creatures, landmarks and colours from one data file.
2. **Bend the layer borders.** Use wavy edges and pockets of the next layer instead of straight lines.
3. **Carve caves.** Aim for a few large caverns per layer, linked by natural tunnels that are partly blocked.
4. **Grow ore veins.** Draw branching veins that get richer towards a core, so spotting one tile means “follow this”.
5. **Place landmarks.** Hand-made rooms with random details, chosen by layer. Spelunky-style [room templates](https://ems.andrew.cmu.edu/2014_60210a/maj/08/27/technological-artdesign-spelunky/index.html) give a small team a lot of variety.
6. **Spend a danger budget.** Deeper areas and richer rewards buy more hazards and creatures.
7. **Check it.** Test hundreds of seeds automatically: every lift stop is reachable, nothing traps the player at the start, and treasure has a way in and out.

Give clues before rewards: sparkles near a vein, warm rock near lava, squeaking near bats. Players then make informed gambles instead of guesses.

### Choosing the next mine

After a sale, an estate agent offers two or three mines, each combining a biome with a twist. Examples are “Desert, gassy: double iron, but bombs are dangerous” and “Frozen peaks, old works: more landmarks, unstable ceilings”. A few biomes and twists then make every new mine different.

## Creatures and hazards

Add enemies, but make each one a digging problem. The pickaxe can hit and knock back, and bombs, falling rock and lava do the rest. No guns.

| Creature | What it does | What the player does about it |
| --- | --- | --- |
| **Ore grub** | Eats exposed ore and gets fatter. Popping it returns the ore with a bonus. | Kill it now, or let it fatten up? |
| **Magpie bat** | Sleeps in caverns, wakes to loud noise, steals one ore and flees | Dig quietly, seal the cave or chase the thief |
| **Miner mole** | Burrows towards the nearest chest and carries it off | Beat it to the chest, or follow the tunnel it digs |
| **Lava worm** | Tunnels through rock towards vibration | Lure it through hard basalt, then get out of the way |
| **The Bailiff** | A debt collector who appears when the siren sounds and walks through walls. A touch costs half your bag. | Run for the lift |

*Image: Miner, ore grub, magpie bat, miner mole, lava worm, Bailiff, Dolly the sheep and spore frog*

The cast: miner, ore grub, magpie bat, miner mole, lava worm, the Bailiff, Dolly and a spore frog.

The Bailiff is the signature idea. He works like Spelunky’s ghost, but he is funny, he fits the debt story, and he turns the last 15 seconds into a chase.

*Image: Concept of the Bailiff chasing the miner to the lift with seven seconds left*

Seven seconds left, a full bag and the Bailiff right behind you.

- **Health:** three helmet cracks. Losing the last one ends the shift and costs half your bag. Magma should burn a crack and bounce you away instead of ending a 30-shift run.
- **Hazards that work for you:** falling rock crushes creatures, gas explosions open vaults, and water makes lava safe to cross.
- **Fairness:** every threat has a sound and a visible warning before it can hurt you.
- **Dolly:** introduce the exploding sheep in the first mine as a rare find. Let creatures react to her, and make her the mascot.

Start with the Bailiff, then the grub. Between them they test escape and greed, which are the two feelings the new loop depends on.

### How big everyone is

The block is the measure for everything: a normal tunnel is one block, or 32 pixels, high. Size decides who can follow you, so players can learn to dig their own escape routes.

*Image: The miner, six creatures, the Bailiff and the lift drawn to scale on the block grid*

Everyone to scale. The miner and the ore grub are finished test sprites. The others are scaled-down concept art standing in for sprites that do not exist yet.

| Who | Size in pixels | In blocks, wide by high | Where it fits |
| --- | --- | --- | --- |
| Miner | 20 by 31 | ⅔ by 1 | A tunnel one block high |
| Ore grub | 43 by 22 | 1⅓ by ⅔ | Any tunnel you can use |
| Magpie bat | 33 by 22 | 1 by ⅔ | Any tunnel; with folded wings, a single quarter |
| Miner mole | 62 by 30 with a chest | 2 by 1 | Digs its own tunnel, which you can use |
| Dolly | 30 by 30 | 1 by 1 | Any tunnel, so she can follow you |
| Spore frog | 32 by 22 | 1 by ⅔ | Any tunnel, but it needs two blocks of height to leap |
| The Bailiff | 40 by 56 | 1¼ by 1¾ | Everywhere, because he walks through walls |
| Lava worm | 32 thick, 160 long | 5 by 1, or over 2 high when it rears up | Digs its own tunnel, which you can use |
| Lift | 64 by 64 | 2 by 2 | Its own shaft |

- **A gap of one quarter is a safety valve.** Only a bat gets through it, so digging a narrow slit instead of a full tunnel keeps everything else out.
- **The Bailiff towers over you.** He is almost twice your height, and he is the only one who ignores the rules of the rock.
- **The last tool makes room for everyone.** The sapphire breaker leaves a tunnel three blocks high, which is faster for you and easier for whatever follows.
- **What counts as a hit is slightly smaller than the drawing.** Near misses then feel lucky instead of unfair.

On a 1080p screen the view is 17 blocks high, so the miner takes up about a seventeenth of it. The miner and grub sizes come from finished test sprites. The rest are proposals.

## Progression: new abilities and real power

Levels make the numbers climb; tools and relics change how you play. Relics come from treasure chests, bend the rules and last until you sell the mine.

### Relics to try first

- **Echo Pick:** the fifth hit in a row cracks every matching tile it touches.
- **Magnet Boots:** walk up walls while carrying metal ore.
- **Short Fuse:** bombs explode on impact and throw you into the air.
- **Canary:** sings near gas, chests and sleeping creatures.
- **Grappling Rope:** fixes the climb home, and makes deep digs tempting.
- **Greedy Pockets:** ore is worth more the longer you carry it, and you lose all of it if caught.
- **Sheep Whistle:** Dolly follows you and digs where you point.
- **Bribe:** pay the Bailiff once per mine to look away.

The best moments come from combinations, such as Short Fuse with Magnet Boots. Offer one of three relics per chest, about two or three per mine.

### Pickaxes

Replace the eight pickaxes with five tools that each change how you move through rock. Power and speed levels apply to all of them, and together they drive the speed curve above:

1. **Wood pick:** knocks off one quarter per swing. It is the starting tool, so the first shift feels good at once.
2. **Copper pick:** takes half a block per swing, just enough to walk straight ahead.
3. **Gold pick:** smashes a whole block per swing, twice as fast.
4. **Ruby drill:** hold to bore straight ahead at walking speed.
5. **Sapphire breaker:** charge through rock, smashing a tunnel three tiles high.

*Diagram: Better tools take bigger bites out of the rock (What each tool removes, digging to the right. Thick squares are blocks, thin ones are quarters.)*

Wood pick\
Copper pick\
Gold pick\
Ruby drill\
Sapphire breaker\
one quarter\
half a block\
a whole block\
straight on, nonstop\
three blocks high

### The mortgage

The current dues rise from 3€ to 6,563€, but they stay near 19% of the income the game expects, so a player who is keeping up never feels them. Turn the debt into a mortgage that looms over every mine:

- **A payment is due every five shifts,** and the countdown is always visible. Pay extra whenever you like.
- **Miss one and the Bailiff repossesses something.** He starts with your helmet lamp and works his way to your trousers. You get everything back when you catch up.
- **It is a real choice.** Pay it down sooner to be able to sell, or invest in upgrades and pay it off faster later.
- **Clearing it is a party.** The Bailiff stamps the papers through gritted teeth, and a “For sale” sign goes up at the mine entrance.
- **He keeps chasing you afterwards.** Until you sell, he comes for property tax.

### Achievements and long-term goals

Give small permanent bonuses for doing interesting things, such as “escape with one second left” or “let a grub eat ten gems”. Add collections, personal bests and an endless mode after the ending.

### Funny throughout

The game is a comedy about a cheerful miner and an absurd bank. The humour comes from what happens, not from long texts that players skip.

- **The Bailiff** is polite, petty and never gives up. He leaves invoices for everything, including the siren.
- **Dolly** is delighted by every explosion, especially her own.
- **The estate agent** describes a mine full of lava as “naturally heated”.
- **Upgrades and achievements** get one short joke each, and always say clearly what they do.
- **Danger stays readable.** A joke never hides a warning, and repeated lines vary so they do not wear out.

### The self-playing demo

Leave the title screen alone for 30 seconds and the game plays itself. An AI miner digs, fills his bag, builds ladders and races for the lift, while the grubs and the Bailiff follow their own instincts.

- **He plays by the rules.** He uses the same controls and has the same limits as a person, so what you see is what the game really is.
- **He talks.** Short lines in speech bubbles fit what happens, such as “It’s not stealing if it’s geology.”
- **Three stages.** The demo picks an early, middle or late game, so it also shows what upgrades do.
- **Any button returns to the title.**

## Controls: gamepad first

Design every action and menu for a gamepad first, then give mouse and keyboard equally good controls. Digging should feel so good in the hands that it is fun before anything has been earned.

*Diagram: Move with the left thumb, dig with the right (Proposed gamepad layout during a shift. Blue marks the controls you use all the time.)*

Y\
X\
B\
A\
Left trigger\
Left shoulder\
Left stick\
D-pad\
View: map\
grappling rope\
hold to aim a platform\
walk, run and aim\
move exactly, pick items\
Right trigger\
Right shoulder\
A: jump\
X: dig, like the trigger\
B: use the lift\
Y: place a ladder\
Right stick\
Menu: pause\
dig where you point\
hold to aim a bomb\
dig in any direction

### How the miner moves

Think of a Metroidvania such as Castlevania: Dawn of Sorrow, played by a heavy man with a pickaxe. He is deliberate at first, and agility is something you earn.

|  | At the start | When upgraded |
| --- | --- | --- |
| Walking | Slow to get going | Clearly faster |
| Jumping | A hop of about ⅔ block, enough for a quarter | Over a whole block at level 4, almost two blocks at level 10 |
| Walls | No help | Climbing gloves: cling, dig sideways and jump off walls |

**Digging, ladders and the lift are the main ways to get around.** He carries a number of ladder pieces each shift and places them with one button. Holding it while climbing keeps building. Ladders stay in the mine, so a well-planned tunnel pays off for many shifts.

### Mini-map and map

- **The mini-map** sits in a corner and shows the nearby tunnels, the lift and which way is home.
- **The full map** opens with the View button, or M on the keyboard. It fills in as the lamp shines on things: tunnels, caves, ladders and ore you have seen but not dug.
- **It lasts as long as the mine.** Spotting a vein you cannot reach yet is a reason to come back.

### What makes it feel good

- **Dig where you point.** The game picks the nearest solid quarter in that direction and outlines it, so slightly sloppy aim still hits.
- **Dig one way while moving another.** The right stick digs on its own, so you can climb and clear the ceiling at the same time.
- **Forgiving jumps.** You can jump just after leaving an edge, or press slightly before landing. A short press gives a small hop.
- **Rock you can feel.** Soil gives a light tap, basalt a heavy thud, and a vein a quick double knock. When the Bailiff gets close, the controller beats like a heart.
- **Switch any time.** Button hints follow whatever you touched last and match the controller. All buttons can be changed.

Vibration depends on [the browser and the controller](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect). It can be turned off, and it never carries information that is not also seen or heard.

### Menus without a mouse pointer

- One item is always clearly selected, and the stick or D-pad moves to its neighbour.
- A chooses, B goes back and the shoulder buttons change shelf. This is the same in every menu.
- Hold A to keep buying levels, faster and faster, with a rising sound. That is the best moment in an incremental game, so it deserves the best button.
- The mouse can click everything directly, and the keyboard follows the same selection.

### What is wrong today

- The left stick only knows on and off, so you cannot walk slowly.
- The triggers do nothing, and there is no vibration.
- The View button switches two things at once: the performance readout and the survey panel.
- The store cannot be used with a gamepad.

## Art, sound and feel

The goal is 16-bit through rose-tinted glasses: how those games look in memory, not what the hardware could do. That means rich colour, smooth animation and moody light, but with a restricted palette and every pixel visibly on one grid. The title screen already points the right way with its bold shapes, strong colour and cheerful miner.

### What is wrong with the current art

- **Far too many colours.** The terrain atlas has about 64,000 and one 32-pixel dirt tile has 716. The Super Nintendo could show [up to 256 at once](https://en.wikipedia.org/wiki/Super_Nintendo_Entertainment_System). This is why everything looks noisy and slightly blurry.
- **Soft edges.** About half of the player sprite’s visible pixels are partly transparent, which leaves halos. Real pixel art has hard edges.
- **Three styles at once.** The bombs use 14 flat colours, while the miner and sheep use thousands. The interface uses modern web fonts and rounded pills.
- **The hero does not match.** The title miner has a red helmet and lamp; the in-game miner has neither.
- **Ore looks like stickers.** Each ore tile brings its own grey square, whatever rock surrounds it.
- **Caves look like missing tiles.** Openings are square black holes, and their moss looks like surface grass.

Some good material is already there. The atlas contains a mine cart, lanterns, ladders, a lift wheel, a shack and timber frames that the game never draws.

### Rules for the new art

- **A restricted palette, not a hardware limit.** Use about 64 colours for the whole game, with roughly 24 forming each biome’s own look. Shift hue as well as brightness in shadows, as [this palette guide](https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes) explains.
- **Hard edges, light from the top left.** No partial transparency, and no smooth gradients. Light fades in steps or dithering.
- **Modern luxuries that keep the look:** more animation frames, deep parallax backgrounds, many particles and glowing crystals, all drawn on the same grid.
- Ore is an overlay drawn on top of whichever rock holds it.
- **Rock edges are drawn to fit their neighbours.** Use the 47-tile blob set, because Pixel Artist already supports it, with 16-pixel tiles so that broken quarters get proper edges. Assemble all 47 from one seamless texture plus edges, so every combination joins up.
- Dark cave backgrounds with depth, so an opening reads as a place.

### A true pixel grid

Draw the whole game, interface included, into one small 960 by 540 picture, then enlarge it by a whole number: 2 times for 1080p, 4 for 4K. Every pixel is then the same size and lines up with every other. This is what separates it from games that paste pixel sprites onto a smooth, high-resolution scene.

- **One pixel size everywhere.** Text, particles, light and menus all use the same grid.
- **Nothing lands between pixels.** Positions are rounded when drawn, while movement stays smooth underneath.
- **No free rotation or stretching.** Spinning ore and debris get drawn frames instead.
- **Odd window sizes show more of the mine.** They never stretch the picture by a fraction, because [uneven scaling blurs or distorts pixels](https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look).

The current game breaks these rules: it draws at full screen resolution, uses smooth gradients for sky and caves, and rotates particles and pickups freely.

**Tile size: 32-pixel blocks made of four 16-pixel quarters, with a miner about 31 pixels tall.** He still fits a tunnel one block high, and tests showed that his face falls apart at 24 pixels. The view becomes about 30 by 17 blocks, down from 40 by 22 today.

### How to make the assets

Use Codex image generation for the main artwork, Gemini for alternatives, and free tools to turn the results into proper pixel art. Retire the scripts that draw terrain with code.

Image generators imitate pixel art: their “pixels” are uneven, blurred and full of extra colours. This now works for characters, using a better prompt and an import script. These two animations are true pixel art, enlarged six times, with real transparency:

*Image: Six frames of the miner walking*

Miner walk, 6 frames, up to 33 pixels tall, 24 colours.

*Image: Four frames of the ore grub crawling*

Ore grub crawl, 4 frames, up to 24 pixels tall, 17 colours.

| Tool | Use it for | Cost and access | Watch out for |
| --- | --- | --- | --- |
| [Codex image generation](https://github.com/openai/skills/blob/main/skills/.system/imagegen/SKILL.md) | Mock-ups, tiles, creatures, landmarks, key poses | Already installed, uses your ChatGPT plan; [you own the output](https://openai.com/policies/row-terms-of-use/) | Images use up plan limits [3 to 5 times faster](https://learn.chatgpt.com/docs/pricing) than ordinary requests |
| Google Gemini | Second opinions and variations | Your Google account; [free limits change and are not published](https://support.google.com/gemini/answer/16275805) | Images carry an [invisible watermark](https://gemini.google/overview/image-generation/) |
| [Xprite pixelate](https://www.npmjs.com/package/@xprite/pixelate) | Finding the real pixel grid; the best of the tools I compared, and used by the import script | Free, no account | Works on characters, not on whole scenes or text |
| [Piskel](https://www.piskelapp.com/) | Hand clean-up and animation, with sprite sheet export | Free, in the browser | Basic compared with paid editors |
| [Lospec](https://lospec.com/palette-list) | Finding and downloading palettes | Free | Check the terms of each palette |
| CC0 packs, such as [GrafxKid’s caves](https://grafxkid.itch.io/cave-tileset) | Placeholders in the prototype | Free, commercial use allowed | Often 16-pixel tiles, and other games use them |

**Recommended route:**

1. **Set the style.** Generate several mock-ups of one game screen, using the title art as the reference. Pick one and rebuild it on the real pixel grid.
2. **Lock the palette.** Take the colours from that screen and use them for everything afterwards.
3. **Generate in small batches.** Give each prompt a reference that is already true pixel art, and say that every block is one pixel. Ask for one subject on a genuinely transparent background, which Codex can deliver.
4. **Import with the script.** It finds the grid, limits the colours, makes every pixel solid or fully transparent, and lines the poses up without stretching them. It refuses sheets it cannot read reliably.
5. **Finish by hand.** Make tile edges join up, and fix faces and outlines.
6. **Animate in one image.** Ask for all frames of a movement at once, describe each pose, and say which parts stay identical. Fix leftover differences in Pixel Artist.

Start with the miner, one rock, one ore and one cave background. If those four look right together, the method works.

If the game goes to Steam, AI-made art that ships with it [must be disclosed](https://partner.steamgames.com/doc/gettingstarted/contentsurvey).

### Make digging feel good

- A tiny pause and a camera nudge when a block breaks, and a real shake for bombs. Neither exists today. Include a setting to turn shaking off.
- Different sounds and debris for soil, slate, basalt and gems.
- Rising notes when you collect ore in a streak.
- Ore visibly piling up in the miner’s backpack.
- Banking as a small celebration: the haul tumbles out and the total counts up.
- Quiet music while digging, so creature sounds carry a warning. Let the siren start the chase music.

### Music

Keep the current soundtrack for now. New tracks are needed later for the chase, the store, the desert, the frozen peaks and the jungle. These tools cost nothing extra:

**Quality and licence**

| Model on your own PC | Instrumental score | Score with vocals | Licence | In five words | May the music go in a game you sell? |
| --- | --- | --- | --- | --- | --- |
| Stable Audio 3 Medium | 3.02 | Not tested | [Stability AI Community License](https://stability.ai/community-license-agreement) | Free under $1M, must register | Yes. You own the output, but commercial use requires registering with Stability AI. |
| MiniMax Music 3 | Not tested | 3.48 | [MiniMax-Music3 Community License](https://huggingface.co/MiniMaxAI/MiniMax-Music3/blob/main/LICENSE) | Free under $20M, show name | Yes. Credit it by name to be safe. |
| YuE2 | Not tested | 3.35 | [CC BY-NC 4.0 with an exception](https://github.com/multimodal-art-projection/YuE/blob/main/MODEL_LICENSE) | Individuals may sell, companies can’t | Unclear, because games are not mentioned. |
| ACE-Step 1.5 | 2.42 | 2.95 | [MIT](https://github.com/ace-step/ACE-Step-1.5/blob/main/LICENSE) | Use freely, keep copyright notice | Yes. The notice only matters if you pass on the program itself. |
| ACE-Step 1.5 XL | Not tested | Not tested | [MIT](https://github.com/ace-step/ACE-Step-1.5/blob/main/LICENSE) | Use freely, keep copyright notice | Yes, on the same terms. |

The scores come from [listening tests with music experts](https://arxiv.org/html/2612.11348) published in December 2026. The best online service scored 4.17, so local models are still clearly behind. The authors were testing their own scoring tool, and it is only one study.

**What it takes to run them**

Your PC has a GeForce RTX 5060 Ti with 16 GB of graphics memory, about 14 GB of it free in normal use, and 32 GB of system memory.

| Model | Install size | Graphics memory needed | Longest track | On your card |
| --- | --- | --- | --- | --- |
| [Stable Audio 3 Medium](https://huggingface.co/stabilityai/stable-audio-3-medium/tree/main) | 10.5 GB | About 5 to 7 GB | 6 min 20 s | Runs comfortably |
| [ACE-Step 1.5](https://huggingface.co/ACE-Step/Ace-Step1.5/tree/main) | 10.1 GB | Under 4 GB at minimum, with a setup for 8 to 16 GB cards | 10 min | Runs comfortably |
| [ACE-Step 1.5 XL](https://huggingface.co/ACE-Step/acestep-v15-xl-turbo/tree/main) | About 30 GB: 20 GB plus the standard package | At least 12 GB with offloading, 20 GB recommended | 10 min | Runs, but slower |
| [MiniMax Music 3](https://huggingface.co/MiniMaxAI/MiniMax-Music3/tree/main) | 57.4 GB | Just under 24 GB at full quality, 8 GB in its slowest mode | About 5 min | Runs, but clearly slower |
| [YuE2](https://huggingface.co/m-a-p/YuE2-3B/tree/main) | 7.8 GB | 24 GB in its standard setup | Not checked | Uncertain, because its low-memory modes are experimental |

- **Offloading** keeps parts of the model in system memory and swaps them in when needed. It saves graphics memory but takes longer.
- **Slow is acceptable here.** Each track is made once, and the game ships the finished file.
- **Disk space:** the sizes are the official model files. Each program and its Python packages come on top, usually several GB. The I: drive has the most room, with about 1,360 GB free. With offloading, 32 GB of system memory could be tight for MiniMax.
- **Before downloading Stable Audio:** you need a free Hugging Face account and must accept its licence. Testing it is fine without registering, but register with Stability AI before using its music in a game you sell. A “Powered by Stability AI” line in the credits is a sensible precaution.

None of these has been run on this PC yet. The Stable Audio memory figure comes from a secondary source quoting Stability’s own test. The ACE-Step, MiniMax and YuE2 figures come from their official pages.

**Recommendation: start with Stable Audio 3 Medium.** It fits your card easily and scored best of the local models on instrumental music, which is what the game needs. Make the same chase track with ACE-Step 1.5 and pick by ear without knowing which is which. Try MiniMax Music 3 only if neither is good enough. For short jingles, such as clearing the mortgage, compose by hand in [Furnace](https://github.com/tildearrow/furnace) or [BeepBox](https://www.beepbox.co). Both are free, and the songs are yours.

Before selling the game, note where each current track came from and what its terms allow. AI-made music also counts towards the Steam disclosure mentioned above.

## Code: what has to change

**The game is being remade on its own branch.** The old version stays untouched on `main`. Sounds, music, title art and ideas that still fit are reused, and the rest is thrown out.

- **No build step.** It is plain HTML, JavaScript and canvas. Copy the folder to any website to play, or start the small server in `tools/play.mjs`.
- **An entity component system.** Everything in the mine is a mix of small data parts, and separate systems make them move, dig and bite. There is no inheritance, so a new monster is a new mix of parts plus one small behaviour file.
- **Tests that play the game.** Fast checks cover the rules without a browser, and the AI miner plays whole shifts to find spots where a player would get stuck.

*Diagram: The game and the simulator share one set of economy rules (UML component diagram of the planned code. An arrow means “uses”.)*

Input\
Phase controller\
Pixel renderer\
Shift systems\
Economy rules\
Interface parts\
Game data\
Economy simulator\
Saved progress\
gamepad first, keyboard, mouse\
decides what runs now:\
shift, shop, sale or menu\
one pixel picture that fills\
the window, with no HTML\
digging, movement, lift,\
creatures, bombs, pickups\
prices, levels, crews,\
mortgage, sale, deeds\
panel, button, list,\
counter, bitmap font\
biomes, layers, creatures,\
relics, upgrade prices\
plays hours of the economy\
in seconds, no graphics\
kept in the browser,\
with a backup to export

### Everything on the canvas, filling the whole window

**There is no HTML interface.** Every menu, panel, message and number is drawn on the canvas. That keeps everything on the same pixel grid, and lets every screen shake, animate and work with a gamepad.

**The game fills the window from edge to edge.** There is no page around it, no frame and no scroll bar. A full-screen setting sits in the title and pause menus, with F11 or Alt+Enter as shortcuts.

Different screens show more or less of the mine, and the picture is never stretched. Use the largest whole-number enlargement that still shows at least 24 by 15 blocks:

| Screen | Enlarged | Blocks you see |
| --- | --- | --- |
| Small laptop, 1366 by 768 | 1 time | About 43 by 24 |
| 1080p | 2 times | 30 by 17 |
| 1440p | 3 times | About 27 by 15 |
| Ultrawide, 3440 by 1440 | 3 times | About 36 by 15 |
| 4K | 4 times | 30 by 17 |

Counters and menus stick to the screen edges, so they fit every shape. In a browser, full screen and sound need a first press from the player. [Chrome has worked on accepting gamepad buttons](https://chromium.googlesource.com/chromium/src/+/6e6304736564c6cdb96b650facb133c34b9e2189) for this, but other browsers may still want a key or click, so the title screen must handle both. A desktop version for Steam can start in full screen.

Build one small set of pixel interface parts and use it everywhere: panel, button, list, tooltip, tab, number counter and bitmap font.

| Screen | On canvas | Difficulty |
| --- | --- | --- |
| Timer, bank, bag, lift arrow, health | Small pixel counters and icons | Low |
| Survey information | A label beside the block you aim at | Low |
| Relic choice | Three cards that flip over | Low |
| Title, pause and game over | Animated scenes with a simple menu | Medium |
| Shift summary | The haul tumbles out and is counted | Medium |
| Store | A shop counter with big, quick level-up buttons; deeds get their own upgrade tree | Medium |
| Password entry | A letter grid you move around, as old console games had | Medium |

*Image: Concept of a store counter with tools on shelves*

The store on canvas. This picture predates the incremental plan, so it shows the tools but not yet the level-up buttons.

Two invisible pieces of HTML should remain: a text field, so players can paste a password or use a phone keyboard, and plain labels and buttons for screen readers.

**HTML-in-Canvas** is a new browser feature that [draws real HTML inside a canvas](https://github.com/WICG/html-in-canvas). It is reported to be [on by default from Chrome 157, but missing in Firefox and Safari](https://html-in-canvas.dev/docs/browser-support/). Do not build the game on it yet: those players would lose the menus, and ordinary web text would not follow the pixel grid.

Today the hotbar and tool dials are on canvas, while almost everything else is HTML with about 2,750 lines of styles. Move one screen at a time and delete its HTML and styles as you go, starting with what players see during a shift.

### Groundwork

1. **The pixel renderer.** Draw to the small picture and enlarge it. Do this first, because all new art and interface work depends on it.
2. **Fixed simulation step.** Enemies, chases and high-speed digging must behave the same at every frame rate.
3. **A phase controller outside `main.js`.** The file is about 1,500 lines, and the lift, siren and mine sales would make it worse.
4. **Saved progress.** A lasting mine, upgrade levels and time away cannot fit in a 14-character password. Save automatically in the browser, let players export a backup, and keep passwords for sharing a mine.
5. **An economy that is only data and formulas.** Keep prices, levels, crews and deeds separate from drawing and input, so the simulator and the game run exactly the same rules.
6. **Quarters in the world grid.** About 20 source files use the current tile size. Store which quarters of a block remain, and let collisions, aiming, bombs and drawing ask the world instead of assuming whole blocks.
7. **Biomes, layers, creatures and relics as data.** A new biome should mostly be a new data file and new art.
8. **A creature system.** Give each creature one small behaviour file that uses the existing collision system.
9. **The AI miner.** One small program has three jobs: it runs the demo, plays shifts in the tests, and will later balance the prices.
10. **Mine tests.** Check every generated mine for reachability, and time how long the largest maps take to build.

*Diagram: Everything in the mine is a mix of small parts (Entity component system. A dot means the thing has that part; “its own” is the small part that makes it special.)*

position\
velocity\
body\
controls\
digger\
bag\
health\
its own\
Miner\
Ore grub\
The Bailiff\
Nugget\
Falling rock\
Systems run in order, 60 times a second\
Clock and controls\
Movement\
Digging\
Creatures and ore\
siren, person or\
AI miner decides\
walk, hop, ladder,\
lift, collisions\
quarters break,\
nuggets fly out\
grubs, Bailiff, bag,\
rocks, map

## Build order

Prove the fun with ugly art first. Each phase ends with a playtest, and the next one starts only if the answer is yes.

*Diagram: Every phase must pass a playtest before the next one starts (UML activity diagram of the build order. A “no” means changing that phase and testing again.)*

playtest · yes · no\
1\. Prototype the loop\
2\. Prove the growth curve\
3\. Make the mine worth exploring\
4\. Set the look\
5\. Bring it to life\
6\. Add the desert\
7\. Reach the bank\
8\. Give reasons to return\
full window, gamepad, lift, Bailiff, quarters, levels\
simulator, tools, crews, mortgage, store on canvas\
new generator, veins, landmarks, gas, light\
terrain sets, new hero, every menu on canvas\
creatures, helmet health, relics, early Dolly\
biome system, estate agent, deed tree\
frozen peaks, jungle, the ending, new music\
achievements, collections, settings, endless mode\
Just one more upgrade?\
Nervous on the way home?\
Do they sell gladly, and\
is mine two much faster?\
Is there a place they\
want to go back to?\
Does a stranger\
understand a screenshot?\
Do players tell each\
other stories about it?\
Does the desert change\
how people dig?\
Do players reach\
the ending?

1. **Prototype the loop.** Set up the full-window pixel renderer and the gamepad controls, then add the lift, bag loss, the siren, the Bailiff, the ore grub, breakable quarters, ladders, caves, the map, the first levelled upgrades and the self-playing demo, with placeholder art. Start with the wood pick, and build new interface pieces on canvas from the start.
   - **Playtest:** do people say “just one more upgrade”, and does the trip home make them nervous? Are quarters satisfying or fiddly, and is digging with a gamepad fun on its own?
2. **Prove the growth curve.** Build the economy simulator, then add the five digging tools, crews, the mortgage and selling the mine. Add the store on canvas and saved progress, and tune it all on a full-size map.
   - **Playtest:** do people sell their first mine gladly, and does the second one feel wonderfully fast?
3. **Make the mine worth exploring.** Build the new generator for all four grassland layers, with veins, landmarks, falling gravel, gas and light. Keep each mine until it is sold.
   - **Playtest:** can players describe a place they want to go back to?
4. **Set the look.** Approve one finished screen, assemble the 47-tile terrain sets, then replace the hero, tiles and interface. Move every remaining menu to canvas, delete the old HTML and styles, and add the digging feedback.
   - **Playtest:** does a stranger understand a screenshot, and does it match the title art?
5. **Bring it to life.** Add ore grubs, bats, moles, the lava worm, helmet health, the first eight relics and an early Dolly.
   - **Playtest:** do players tell each other stories about what happened?
6. **Add the desert.** Build it as the test of the biome system, along with the estate agent’s offers and the full deed tree.
   - **Playtest:** does the desert change how people dig, or only how it looks?
7. **Reach the bank.** Add the frozen and jungle biomes and the ending, with music for each.
   - **Playtest:** do players reach the ending, and where do they stop if not?
8. **Give reasons to return.** Add achievements, collections, volume and accessibility settings and an endless mode.

### What to stop doing

- No new upgrade types until the simulator shows the basic curve works.
- No final art before phase 1 is fun.
- No separate combat mode, crafting or base building.

### Decisions made

- **Goal:** clear each mine’s mortgage, sell it and buy a richer one. Going deeper is how you earn it. The ending at the bank is a proposal.
- **Blocks:** 32 pixels, breaking into four 16-pixel quarters. The first prototype tests how it feels.
- **Tone:** funny throughout.
- **Biomes:** grasslands, desert, frozen peaks, then fungal jungle.

* **Interface:** everything on canvas, with no HTML interface, starting from the store counter picture.
* **Screen:** the game fills the whole window and has a proper full-screen mode.
* **Controls:** gamepad first, with full mouse and keyboard support.
* **Music:** the current soundtrack stays for now. New tracks come from tools without extra licences or costs.

- **Movement:** a heavy, deliberate miner. Digging, ladders and the lift come first, and agility is upgraded.
- **Map:** a mini-map and a full map that fills in as you explore.
- **Demo:** an AI miner and AI monsters play behind the title screen.
- **Code:** a remake without a build step, as an entity component system.
