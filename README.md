# Pocket Miner

![The miner at work, watched by the mole, the grub and the Bailiff](docs/main-art.png)

You bought a mine. The bank would like its money back.

Pocket Miner is a comic digging game. Take the lift down, dig out ore, haul it home before the siren, and spend the money on a better pick, bigger pockets and stronger legs. Then go deeper, where the rock is tougher and the ore is worth far more. All the while a mortgage of 500,000€ is waiting, and so is the Bailiff.

| | |
| --- | --- |
| ![Digging a tunnel beside the lift](docs/screenshots/digging.png) | ![The shop, with the mole explaining what he sells](docs/screenshots/shop.png) |
| ![The estate agent and all the mines](docs/screenshots/mines.png) | ![The shelf with bombs](docs/screenshots/bombs.png) |

> **Version 3 is a complete rebuild of the game.** It cannot read saves of the older versions, and later versions may not be able to read yours. The older game is still there: get the tag [v2.0.0](https://github.com/kiforsbe/pocketminer/tree/v2.0.0).

## Start the game

Play it at <https://kiforsbe.github.io/pocketminer/>.

To run your own copy you need a web server, because browsers keep the music and the pictures of plain files from the game. With [Node](https://nodejs.org) there is one in the folder, and nothing to install or compile:

```powershell
node tools/play.mjs
```

Then open <http://127.0.0.1:8123>. Any other web server or web site will do too. A double-click on `index.html` also starts the game, but without music and without the effects and the old screen. The game saves by itself in the browser.

## Controls

The game is made for a gamepad, but everything also works with keyboard and mouse. Switch whenever you like. Button names are those of an Xbox controller.

| What | Gamepad | Keyboard and mouse |
| --- | --- | --- |
| Walk | Left stick or D-pad | `A` `D` or `←` `→` |
| Climb, ride the lift | Left stick or D-pad, up and down | `W` `S` or `↑` `↓` |
| Dig | `X` or right trigger | `J`, `X` or left mouse button |
| Choose where to dig | The way you push the left stick | The direction keys, or point with the mouse |
| Dig in one go | Push the right stick any way | Hold the left mouse button where you want to dig |
| Jump | `A` | `Space` |
| Place a ladder | `Y` | `L`, `Q` or right mouse button |
| Use the big skill | `RB` | `K` or `F` |
| Next big skill | `LB` | `R` |
| Turn the Dodgy Doorknob, once you have it | Left trigger | `T` or `C` |
| Put up a sign for it | Hold the left trigger | Hold `T` or `C` |
| Throw a bomb | `B`, outside the lift | `E` or `Enter` |
| Next kind of bomb | Press a stick | `G` |
| Go home early (in the lift) | `B` | `E` or `Enter` |
| Map | View | `M` or `Tab` |
| Pause | Menu | `Esc` or `P` |
| Choose in a menu | `A` | `Enter`, `Space` or click |
| A setting with arrows | Left and right | Left and right, or click an arrow |
| Back in a menu | `B` | `Esc` or `Backspace` |
| Go dig, from the shop | `B` | `Esc` or `Backspace` |
| Shop, skills, bombs, relics: next and previous page | `RB` and `LB` | `E` and `Q` |
| Poke whoever is behind the counter | `Y` | `T`, or click on him |
| Credits: hold to roll faster, or back | `A` or down, or up | `Enter`, `↓` or left mouse button, or `↑` |
| Sound off, and on again | In the options, with the sliders | `N` |
| Full screen | In the options | `F11`, `Alt`+`Enter`, or in the options |

Under *Options → Graphics*, also during a break, you can turn the screen into an old one (light, medium or strong), either a monitor or a television with round corners, choose sharp or smooth pixel edges, and switch the effects off. Strong with smooth edges is the full trip back to the nineties.

The game speaks English, Swedish, Finland Swedish, Norwegian (Bokmål), Danish, Finnish, Icelandic, German, French and Spanish. It starts in your browser's language if it is one of these, and in English if not. Choose another under *Options → Language*. The title, the words on the signs in the mine and the "PAID" stamp stay English. Corrections from people who speak the languages are very welcome.

Everything you can set off during a shift shows its button on the screen, for the gamepad or the keyboard, whichever you used last.

Good to know:

- You can dig in eight directions, diagonals too.
- With the right stick you can dig one way while you walk another.
- Hold jump for a high jump, tap it for a small one.
- Hold the ladder button and up to build a ladder and climb it at the same time.
- You walk straight across a ladder in the floor. Press down to climb into the hole.

## A day at work

1. **Go down.** You start in the lift. Your first shifts last 60 seconds.
2. **Dig.** Ore pops out of the wall and floats into your bag. When the bag is full, ore stays on the ground.
3. **Haul.** Stand in the lift and your bag empties by itself. What is in the lift is safe. Go back for more if there is time.
4. **Get home.** The siren sounds 15 seconds before the end. Be in the lift when time runs out, or lose half of what is still in your bag.
5. **Shop.** Sell the haul, buy something nice, and go down again.

Your tunnels and ladders stay where they are, so every shift starts with the work you have already done.

### Grubs

Grubs are harmless, slow and greedy. They eat ore. Three hits pop one, and you get back all it has eaten and half as much again. Letting one eat first is a perfectly good business plan.

### Everybody else

You are not alone down there. Mushrooms glow, water drips, bats sleep in rows and would like to go on doing so. Old tunnels lead to places where somebody once had a good idea and no timber left. Every layer hides a hall with something enormous in it. Lava is hot, and you will notice. The small green blobs do not mind being stepped on. Much. Ten in one shift are worth something.

### Watch your step

![Things to pick up, traps and monsters in one tunnel](docs/screenshots/dangers.png)

You have three hearts, and the shop sells more. Some things down there would like one: a flower that spits, a chest that is not a chest, a ghost that only moves when you look away. Slugs drop onto your head, and rats go for your bag. Every one of them warns you first.

People have left things behind as well. Rotten boards lie over old shafts, loose stones hold up the ceiling, some mushrooms are full of spores, and somebody set bear traps. Look at the floor, and jump.

Without hearts you pass out. The shift is over and half of your bag is gone, but you wake up in the shop with everything you own.

They also lost wallets, watches and one rubber duck. Walk over them and the money is yours. A sandwich gives a heart back.

### Treasure

Something sparkles in the dark? Dig there. Wooden chests are full of ore, much of it from deeper down. Golden chests hide in closed rooms: they hold a diamond and let you pick one of three relics. With some luck you may keep all three.

**Diamonds** buy big skills. Wooden chests hold a chip of one, and monsters, grubs and lost things now and then drop one too. Five chips make a whole diamond.

Relics cannot be bought anywhere. Grandma's Matches make the rock explode, the Echo Pick breaks a whole vein at once, Bouncy Boots jump off thin air, and Kevin is a small grub with a propeller hat who fetches ore for you. The Dodgy Doorknob opens a door to somewhere else, and gets better at knowing where. There are fourteen. Finding one again makes it better, up to level 3, and you keep them as long as you keep the mine, unless a perk lets you take some along.

Every relic also has a partner. Bring one of the two to level 3, own the other, and the next golden chest melts them into something ridiculous. The page *Relics*, in the pause menu and in the shop, shows what belongs together.

### Gary

Somewhere in every layer sleeps a very large grub. The first is called Gary. Gary has a family. They walk at you, crouch and leap: jump when they land, and hit them while they are dizzy. Being under a leap costs a heart, and a few nuggets that you can pick up again. Beat one and its diamonds are yours, and so is the golden chest it had swallowed. The first time you beat each of them it also loses a **gold tooth**. After that you need more luck every time. Very seldom a chest, a monster or a lost wallet has one too.

### The Bailiff

When the siren sounds, the Bailiff comes to collect. He walks straight through rock and gets faster all the time. If he catches you, he takes half of your bag. He cannot touch you in the lift.

Loose rocks also start to fall. Dust comes first as a warning. A rock on the head costs a heart.

## The mortgage

You owe 500,000€. Every fifth shift the bank asks for a payment: 60€ first, then three times more each time. If you have the money, it is taken automatically.

If you do not, the game is not over. The Bailiff takes something of yours instead: first your good lamp, then your trousers. The rest is added to the next bill. Pay what you are behind and you get your things back.

You can pay extra in the shop whenever you like.

### Ladders on credit

You get a number of free ladder pieces every shift. When they are gone, the bank is happy to give you more and puts them on the mortgage. A piece costs 2€ at first and more as your lift goes deeper. So you are never stuck in a hole, only a little deeper in debt.

## Selling the mine

Paying off the mortgage is how you win a mine, and selling it is how you get a better one.

**1. Pay it off.** The bills alone take for ever. When you have saved enough, choose *Pay all I have* in the shop. Whatever is left over stays yours.

![The shop, with the button Pay all I have](docs/screenshots/sell-1-pay.png)

**2. Get the stamp.** The Bailiff has to stamp the papers, and he hates it. Go straight to the agent, or keep digging. There is no hurry: the more you dig up and the deeper you go, the more the mine is worth. From now on a sign stands at the entrance, and the shop has a green button, *Sell the mine*, where the bills used to be.

![The Bailiff stamps the mortgage as paid](docs/screenshots/sell-2-paid.png)

**3. Pick a new mine.** The estate agent is a weasel. At the top he shows what he gives you for yours, in gold teeth. Below are three mines of different sizes in the grasslands, the desert, the frozen peaks or the fungal jungle. Every region has its own rock, plants, animals, music and sights: look for the mammoth, the pharaoh and the golden miner. Each mine also has something odd about it, such as three times the grubs or a Bailiff who runs. He tells you his way, and below it stands what it really means. For your first three moves there is always a small, a medium and a large one. A small mine costs about 1.8 million, a large one 25. The large one is richer and will sell for more teeth; the small one is yours sooner. The offers stay the same until you sell, so waiting for better ones does not help.

![The estate agent with three mines to choose from](docs/screenshots/sell-3-offers.png)

**4. Read before you sign.** The contract lists what stays here and what you keep. *Let me think* takes you back, and nothing has happened.

![The contract, with what stays and what you keep](docs/screenshots/sell-4-contract.png)

**5. Spend your teeth.** The agent pays in **gold teeth**. Do not ask whose. They buy perks, which stay with you in every mine and are the reason to sell. This shop is only open now: once you leave for the new mine it stays closed until your next sale. Teeth you do not spend are kept.

![The nine perks and their prices in gold teeth](docs/screenshots/sell-5-perks.png)

### What changes in a new mine

A new mine starts over: the money, the upgrades, the bombs, the relics, the skills and the diamonds stay behind in the old one. The new mortgage is bigger, up to fifty times. But so is the price of ore, and your perks and teeth come along, so it goes faster than the first time.

*Mines* on the title screen shows every region, and the agent lets you look at the next three mines before you can afford one. The mines you have sold are there too. The new owner is never in, so go back and dig whenever you like: everything is as you left it. What you earn there stays there, and you cannot sell a mine twice.

### Perks

| Perk | What it does |
| --- | --- |
| Family biceps | Doubles your digging power, with every level |
| Natural charm | Doubles what ore pays, with every level |
| Packed luggage | Every new mine starts with 5 free levels of power, speed and bag for each level |
| Lift heirloom | Every new mine starts with a deeper lift |
| Pneumatic tube | Ore travels from your bag to the lift by itself |
| Family lawyer | The first bill you miss in a mine costs you nothing you own |
| Sentimental value | Keep a relic of your choice when you sell, up to three |
| Geology degree | Every new mine starts with 3 diamonds for each level |
| Sticky fingers | Take two of the three prizes from every golden chest |

## Upgrades

| Upgrade | What it does |
| --- | --- |
| Pick power | More rock per swing |
| Swing speed | More swings |
| Bag size | Carry more ore |
| Haggling | Better prices for ore |
| Boots | Walk and climb faster |
| Ladders | More free pieces per shift |
| Strong Legs | Jump higher, and hardly notice a full bag. At first you cannot even hop over one block |
| Climbing gloves | Climb bare rock: push against a wall and hold up. You can hang there and dig. The second pair also jumps off walls. On the page *Skills*, but for money |
| Shift length | More time |
| Lift depth | The lift goes deeper |
| Extra heart | Take one more hit before you pass out |

Levels 10, 25 and 50 double the effect of pick power, bag size and haggling. Hold the button to buy many levels quickly.

## Big skills

Diamonds buy the really good stuff, on the page *Skills* in the shop. After that, money makes each one stronger. Skills belong to the mine: in the next one you choose again.

| Skill | What it does |
| --- | --- |
| Belly Flop | Straight down, belly first |
| Meteor Punch | Punches a tunnel left, right, up or down, with him behind the fist. Hold the direction |
| The Big Pick | Every swing also hits the rock around |
| The Big Shout | Rock breaks all around, and the Bailiff loses his hat |
| The Drill | Seconds of pure brrrrr, also upwards |

## Bombs

The shop has a page full of them. Pay once, and every shift starts with a fresh handful. Dynamite rolls, Chewing Gum sticks to walls, the Cluster Melon bursts into slices, and The Big One is exactly that.

And then there is **Dolly**. Dolly is a sheep with a fuse. She wanders about as she pleases, jumps onto everything, has a bite to eat, and explodes. Where, only Dolly knows.

Blasts do not hurt you. They do throw you through the air, and some people use that as a staircase.

## The Mole

He runs the shop and tells you what everything does. Stand around long enough and he will tell you about his son as well. He is ticklish. The others say they are not. Do not give up too early.

## Tips

- Empty your bag more than once per shift. Only ore in your bag can be lost.
- Coal lies close to the lift. Start there.
- If the rock takes forever, buy pick power before you go deeper.
- You climb much more slowly than you fall. Think of the way back.
- Out of ladders? Dig diagonally upwards and walk up the steps, or use a ladder on credit.
- The map shows everything your lamp has shone on.

## Saving

The game saves in your browser after every shift, every purchase and every payment. It does not save the shift you are in, so finish it before you close the page. Private windows may forget everything, and clearing the browser's data also deletes your save.

The browser plays no sound until you have clicked or pressed a key once. Gamepad buttons do not count for that.

*Continue* on the title screen takes you straight into the next shift. *New game* is on the title screen too, and deletes your mines, money, upgrades, teeth and perks once the first new shift is over. *Call it a day* in the shop takes you back to the title screen.

## Passwords

*Options*, then *Password*, shows your game as sixteen letters, such as `LSAG-B7FN-R6YE-MLYS`. Click them, press `Ctrl`+`C` or choose *Copy it*. Take them to another computer, write them down, or give them to a friend. The normal save goes on as before; a password is something extra.

| It remembers | It does not remember |
| --- | --- |
| Which mine you are in, its region and its twist. A size it does not know is rounded down, and mines after the eighth come back as the eighth | The holes you have dug: you get a fresh mine |
| Your upgrades; high levels go to the nearest step | Mines you have sold |
| Which skills and relics you own, and which relics have melted together | The level of each relic: they all get the usual one |
| Your dearest bomb, and the cheaper ones come with it | The levels of skills and bombs: they are guessed from your pick |
| Your money, rounded down | Your depth record: it is guessed from your lift |
| Your teeth, rounded down | Which perks you bought: you get their teeth back, and the prestige shop is open to buy them again |
| | Diamonds you have not spent |
| About how much you still owe | Missed bills. The Bailiff has lost the note |

There is no `I`, `O`, `0` or `1` in a password, so nothing can be mixed up. Type it, paste it with `Ctrl`+`V`, or pick the letters with the gamepad. Loading one replaces your game and all your mines, so the game asks first. The new game is saved at once. A mine you only visit has no password.

## The demo

Leave the title screen alone for 30 seconds and the miner goes to work without you. He talks to himself. Press anything to take over. The demo never touches your save.

## Who made it

People and programs, both: see [CREDITS.md](CREDITS.md), or *Credits* on the title screen, where the whole cast shows up in person.

## Cheat codes

<details>
<summary>Spoilers. The Bailiff would rather you did not look.</summary>

Type them on any screen, with less than three quarters of a second between two keys. They do not work in the demo.

| Code | What it does |
| --- | --- |
| `ROSEBUD` | 10,000€ |
| `MOTHERLODE` | 50,000€ |
| `IDFA` | 25,000€ and 5 levels of every upgrade |
| `IDKFA` | 25,000€, 10 levels of every upgrade, every bomb and every big skill |
| `IDDQD` | Nothing can hurt you until you close the page. Again to switch it off |
| `↑ ↑ ↓ ↓ ← → ← → B A` | 30 gold teeth and 15 diamonds. Also with the gamepad |
| `↑ ↑ ↓ ↓ ← → ← → A B` | Try it |

The letters keep their usual meaning while you type, so in the mine he may dance a little. New bombs, a deeper lift and a longer shift arrive with the next shift.

</details>

## Licence

Copyright (C) 2026 kiforsbe. The game is free software under the [GNU Affero General Public License, version 3](LICENSE): use it, change it and pass it on, but whoever gets it from you, or plays it on your website, must be able to get your source as well. It comes without any warranty. For music and pictures made with AI services, the terms of those services apply too; see [CREDITS.md](CREDITS.md).

## Making changes

See [DEVELOPERS.md](DEVELOPERS.md).
