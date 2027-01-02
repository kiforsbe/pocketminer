# Architecture

How Pocket Miner is put together. For step-by-step recipes see [DEVELOPERS.md](../DEVELOPERS.md), for the rules and numbers [game-design.md](game-design.md).

## Overview

```mermaid
flowchart LR
  engine["engine<br>input, screen, sound,<br>random numbers, entities"]
  game["game<br>rules, mine, money,<br>shifts, menus, saving"]
  ai["ai<br>the miner who<br>plays the demo"]
  render["render<br>everything you see"]
  main["main.js<br>the loop"]
  engine --> game --> ai --> render --> main
```

Each part may use what is to its left. There is one exception: `game/session.js` runs the demo, so it uses `ai` and is loaded after it.

| Folder | Job | Must not |
| --- | --- | --- |
| `src/engine/` | Things any game needs | Know anything about mining |
| `src/game/` | What happens and what it costs | Draw or touch the page |
| `src/game/systems/` | One rule each: walking, digging, the siren... | Keep data of their own |
| `src/ai/` | Plays through the same controls as a person | Cheat |
| `src/render/` | Draws the current state | Change the rules' data |
| `src/main.js` | Connects it all to the browser | Contain rules |

`game/feedback.js` is the link to the ears and hands: it turns events into sound, music and rumble. `engine/audio.js` plays sound effects with plain `<audio>` elements. `engine/music.js` plays the tunes with Web Audio, because only that can loop without a gap and let one tune flow into the next: intro, loop, and an outro when he digs into another layer. That happens only once he is 5 blocks inside it and has stayed for 3 seconds, in both directions, so working along a border changes nothing. A boss gets only the loop of his tune, faded in and out (`loopOnly`). Which tune a layer plays is up to `game/playlist.js`, see [game-design.md](game-design.md#music). A tune is three files in `assets/music`: `<name>-intro.mp3`, `-loop.mp3` and `-outro.mp3`.

## The loop

```mermaid
flowchart TD
  input["input.poll<br>gamepad, keyboard, mouse"] --> session["updateSession<br>which screen is it?"]
  session -->|on a menu| menu["choose, buy, pay"]
  session -->|in a shift| shift["updateShift<br>systems in order"]
  shift --> events["events<br>hit, collect, siren..."]
  menu --> sounds["menu sounds"]
  events --> feedback["feedback<br>sound, music, rumble"]
  sounds --> feedback
  events --> effects["effects<br>particles, words, shake"]
  feedback --> draw["draw the world<br>and the screen on top"]
  effects --> draw
  draw --> show["screen.show<br>through the glass,<br>enlarged to the window"]
```

**Fixed time step.** The game always moves in steps of 1/60 second (`STEP`). `main.js` runs as many steps as real time asks for, then draws once. So the game plays the same on a 60 Hz and a 144 Hz display, and the tests give the same result every time. After a hiccup at most five steps are caught up; the rest of the time is dropped.

**One small picture.** Everything is drawn into one small canvas that is then enlarged (`engine/screen.js`), so every art pixel has the same size. The miner and the 32 × 32 tiles set that size; no picture may be enlarged while drawing. It has one of three normal shapes: 768 × 432 (16:9), 768 × 480 (16:10) or 768 × 576 (4:3). The wide one that fills more of the window is used, with dark bars around it if the window has another shape. 4:3 is only for windows that really are 4:3. 4K is 5 times as large and exactly sharp. 1080p is 2.5 times as large; there, and at other in-between sizes, the edges of the pixels are slightly softened.

**The glass.** On its way to the window the finished picture can go through `engine/glass.js`, a second canvas with WebGL that lies exactly over the first. The graphics card then does, in this order:

1. *Bending.* Whole pixels of the mine are moved: rings from explosions, a whirl at the doorknob, hot air over lava and sand, red and blue apart when he is hurt. No new pixels are made, so the grid stays. `render/lens.js` decides what bends, as plain numbers.
2. *Glow.* Bright things light up what is around them.
3. *Joining.* The display is laid in front. `main.js` draws it into `screen.over()`, a see-through canvas of its own, so nothing bends it.
4. *Showing.* The picture is enlarged, with sharp or smooth pixel edges, and as an old screen if wanted: scan lines, stripes of three colours, a curved glass and a glow. A television (`TUBES`) also has large round corners, which hide a bit of the picture, and a rim where the picture fades out. This is translated from the runtime of Amiga Native. On curved glass the mouse is bent in the same way (`throughGlass`).

Sharp and without the monitor, the result is the same to the pixel as without the glass. Everything works without it too: `screen.show` falls back to drawing plainly when there is no WebGL 2 or no graphics card, when the browser refuses, and while the graphics card is away. The menu then says "Not here".

It costs next to nothing with a graphics card: about 2 to 3 ms for a whole frame with and without it, at 1080p and 4K (measured in Edge on an RTX 5060 Ti; weaker cards are not measured). Without a card a frame went from 11 to 36 ms, or 58 with the monitor, so there it is not used at all.

**Two alphabets.** All text is painted by `render/ui/font.js`. `scale: 1` is the normal text, 10 pixels high. Scales 2, 3 and 4 are 14, 20 and 30 pixels high, for headings and numbers; their corners are rounded in single pixels, so big letters have as much detail as the rest of the picture. Both have the letters of the languages in `src/lang/`; most accented ones are put together from a letter and a mark.

**Words.** `engine/language.js` holds the language in use and looks words up by key (`say`), falling back to English. Every file in `src/lang/` is one language. Text is looked up when it is drawn, so a change in the Options shows at once. The setting is `"auto"` (the browser's languages) or a code. Only English and the language in use are loaded: `lang/list.js` names them all, and choosing another adds its script to the page. The first picture waits for it. Saved games never hold words to be read: a mine keeps its English name as the key to it (`mineTitle`).

## Screens

`session.screen` says what is showing. All changes happen in `game/session.js`.

```mermaid
stateDiagram-v2
  [*] --> title
  title --> shift: Play, Continue, New game
  title --> options: Options
  title --> mines: Mines
  title --> credits: Credits
  credits --> title: Back, or the end
  mines --> title: Back
  mines --> shop: visit a mine
  mines --> agent: What is for sale?
  agent --> mines: Back
  options --> title: Back
  options --> picture: Graphics
  picture --> options: Back
  pause --> picture: Graphics
  picture --> pause: Back
  title --> demo: 30 s without input
  demo --> demo: shift over, next one
  demo --> title: any button
  shift --> pause: Pause
  pause --> shift: Back to work
  pause --> shift: Leave the shift
  shift --> map: Map
  map --> shift: Map, Pause or Back
  shift --> result: shift over
  result --> shop: To the shop
  shop --> shift: Go dig!
  result --> cleared: the mortgage is paid
  shop --> cleared: the last payment
  cleared --> shop: Keep digging
  cleared --> agent: See the agent
  shop --> agent: Sell the mine
  agent --> shop: No thanks
  agent --> perks: signed, a new mine
  perks --> keepsakes: he may keep relics
  keepsakes --> perks: Back
  perks --> shop: To my new mine
  keepsakes --> shop: To my new mine
  shop --> skills: Special skills
  skills --> shop: Back
  skills --> shift: Go dig!
  shift --> chest: a golden chest opens
  pause --> relics: Relics
  skills --> relics: Relics
  relics --> pause: Back
  relics --> skills: Back
  chest --> shift: one of three picked
```

"Leave the shift" sets the clock to zero. The shift then ends itself in the next step. `main.js` also pauses a shift when the window loses focus.

"Cleared" appears once in every mine (`showUnlessCleared`), also when the game was closed before it could. The agent asks for a signature on the same screen: `session.chosenOffer` is the offer he is asked about, or null. From the mines screen he can look at the same offers before the mortgage is paid; `session.previewing` then keeps him from taking one. The shoulder buttons leaf through shop, skills, bombs and relics (`PAGES`).

**The prestige shop** is the screens `perks` and `keepsakes`. It is open while `economy.prestigeOpen` is true: `signDeal` sets it and `closePrestige` ends it for good. It is saved, and every way to the shop or into the mine leads here first (`toShop`, `play`). `economy.leftRelics` holds the relics of the sold mine until then. When he could still buy or pack something, `leavePrestige` asks first (`session.leaving`).

**All his mines.** A sold mine is kept. `leaveBehind` in `estate.js` packs what belongs to a mine (money, upgrades, diamonds, skills, bombs, relics), and `moveInto` brings back that of another; `HIS_OWN` lists what goes with the player instead. `session.album` holds the mines he has left. `economy.sold` marks one he only visits: `canSell` is false there, so it pays teeth once. The screen is `ui/mines.js`.

**One shop.** Its four pages and the prestige shop share a room: the shopkeeper on the left, tabs and purse at the top, "Call it a day" and "Go dig!" below. Only the goods on the right change, so nothing jumps when leafing. The tabs are the only way between the pages: `pageTabs` in `panels.js` places them, `menus.js` makes menu items of them (`tab`, no `label`), and Q/E or LB/RB leaf as well. What a thing does is said by him and not printed on the card. `wareOf` in `keeper.js` knows the words for every kind of thing. `speechTopic` changes whenever anybody begins to say something new; both his voice (`feedback.js`) and the letters in the bubble start again when it does.

**Credits.** `game/credits.js` holds the text as a list of blocks, works out where each lies and rolls them; `session.credits` is how far they have come. `ui/credits.js` draws them, with the cast from the sheets of the game. The facts must agree with `CREDITS.md`.

**Cheat codes.** `input.poll` reports in `typed` what was typed since the last poll: letters and arrows, and from the gamepad directions, A and B. `updateSession` lets `game/cheats.js` look for a code before anything else sees the input, on every screen but the demo, and takes the button presses away when they were meant for one. What a code did is shown in `session.notice`, a line that `ui/notice.js` draws over any screen until its time is up. During a shift a cheat is not saved until the shift ends.

**Passwords.** `game/password.js` turns an economy into 16 letters and back. `FIELDS` lists what is in it, each a number of so many steps; together they make one large number. A check is added, and the whole is scrambled so that one more level changes every letter. About 1 wrong password in 100 is still accepted. What is not in it, `complete` derives. The mine is dug from the password as its seed. `session.password` holds what the three screens need, and `ui/password.js` draws them. While he enters one, `updateLetters` takes the typed letters from `input.poll` (`written`, `writing`, `pasted`), and mute, cheats and steering by letters are off.

**Volume.** `settings.music` and `settings.sound` go from 0 to 10, and 8 is as loud as the files were made. Music starts at 6 and sounds at 8. A menu item with a `level` is a slider. `session.muted` silences both without moving the sliders and is not saved. `feedback.js` turns all of it into a loudness for `audio.settings`.

**Poking.** `game/tickle.js` lets the player poke whoever stands behind a counter. It has no effect on the game.

Menus are lists of buttons with a place on the picture (`game/menus.js`). The drawing code and all input devices use the same list, so what you see is what you can press.

## Mines, regions and twists

`game/estate.js` holds everything about selling: where a mine can be (`REGIONS`), what is odd about it (`TWISTS`), the permanent upgrades (`PERKS`), the three offers with their sizes (`SIZES`) and the deal. `game/luck.js` knows the chances of finding chips of diamond and gold teeth: whatever gives way calls `tryLuck`. `signDeal` starts a fresh economy and carries over only the fields in `KEPT`, so a new field is lost with the mine unless it is named there.

Three functions know the numbers, and everything else must ask them: `oreValue` (euros for a nugget), `digPower` (a swing of the pick) and `mine.toughnessAt` (rock, in which a boss counts as well).

## Entities, components, systems

Everything that moves in a shift is an *entity*: a plain object. Its properties are its *components*. A *system* is a function that handles every entity with the components it needs. A thing is what it is made of; there are no classes for creatures and no inheritance.

| Component | Miner | Grub | Nugget | Bailiff | Loose rock |
| --- | :-: | :-: | :-: | :-: | :-: |
| `position` | ● | ● | ● | ● | ● |
| `velocity` | ● | ● | ● | | ● |
| `size`, `contact` | ● | ● | | | |
| `controls`, `walker`, `digger`, `bag` | ● | | | | |
| `health`, `grub` | | ● | | | |
| `nugget` | | | ● | | |
| `bailiff` | | | | ● | |
| `looseRock` | | | | | ● |

Chests have `position`, `velocity`, `size`, `contact` and `treasure`; bosses the same with `boss` instead. Lit bombs have `bomb`, Dolly also has `sheep`, small creatures have `critter`, and those that mean him harm `monster`. Whatever hurts him calls `hurt` in `systems/health.js`, so mercy, hearts and cheats have one place. While the miner performs a big skill he also has `stunt`.

The systems run in this order, once per step (`SYSTEMS` in `game/shift.js`):

| System | Works on | Does |
| --- | --- | --- |
| `clockSystem` | the shift | Counts down, sounds the siren, wakes the Bailiff |
| `healthSystem` | the miner, `shift.hearts` | Counts down the moment of mercy after a hit, and passing out |
| `mishapSystem` | the miner | Changes his controls while he is out cold, stuck or full of spores |
| `ladderSystem` | the miner | Places ladders |
| `stuntSystem` | the miner, `stunt` | Starts and carries out the big skills |
| `movementSystem` | `controls` + `walker` | Walking, jumping, climbing, the lift |
| `trapSystem` | `shift.traps`, and the miner | Springs what he steps on |
| `findSystem` | `mine.decor`, and the miner | Pays for what he picks up |
| `diggingSystem` | `controls` + `digger` | Aims and swings the pick |
| `grubSystem` | `grub` | Crawls and eats |
| `chestSystem` | `treasure` | Lets chests fall |
| `monsterSystem` | `monster`, `seed`, and the miner | Slugs, rats, flowers, false chests and ghosts |
| `bossSystem` | `boss`, and the miner | Sleeps, walks, leaps, bumps |
| `bombSystem` | `bomb`, `sheep`, and the miner | Throws bombs, moves them and lets them go off; Dolly wanders |
| `nuggetSystem` | `nugget`, and those with a `bag` | Bounces, floats, gets collected |
| `unloadSystem` | `bag` + `contact` | Empties the bag in the lift |
| `tubeSystem` | the miner | Sends ore to the lift through the pneumatic tube, a perk |
| `bailiffSystem` | `bailiff`, and the miner | Chases and catches |
| `looseRockSystem` | `looseRock`, and the miner | Loosens rocks and drops them |
| `sightSystem` | the miner | Puts what the lamp shows on the map |
| `relicSystem` | the events of this step, `kevin` | Explosions, echoes, Kevin and all that relics do by themselves |
| `knobSystem` | the miner, `mine.sign` | The Dodgy Doorknob, its sign and the Revolving Door |
| `critterSystem` | `critter` | Bats, blobs and other small creatures |

The contents of each component are described where it is made: `createMiner` in `shift.js`, `createGrub` in `grubs.js`, and so on.

The mine itself is not an entity. It is one object with arrays (`game/mine.js`), because it has 34,560 blocks and lives longer than a shift.

## Coordinates and units

- **Pixels**: positions and sizes, in art pixels. x grows to the right, y grows *downwards*. `position` is the top left corner of a body. Nuggets, the Bailiff and loose rocks have no `size`; their position is the point itself.
- **Blocks** `(column, row)`: 32 pixels. Carry rock, ore and ladders. Row 0 is right under the grass.
- **Quarters** `(qx, qy)`: 16 pixels, four per block. This is what gets dug.
- **Time** is in seconds, speed in pixels per second.
- **Money** is in euros.

The mine is 192 blocks wide and 180 deep. The lift shaft is two blocks wide, in the middle.

## Events

The rules never play a sound or throw a particle. They leave a note, such as

```js
shift.emit("grubPop", { ...at, count: ores.length });
```

`feedback.js` decides how that sounds and feels, `render/effects.js` how it looks, and `ai/demo.js` whether the miner has something to say. All events and their fields are listed at the top of `game/shift.js`. The list is emptied at the start of every step.

## Saving

The settings are saved on their own, under `pocket-miner-settings`, because they can change in the middle of a shift. The mines he has left are under `pocket-miner-mines`, about 35 KB each, and are written only when he sells or travels. The game itself is one JSON text in the browser's `localStorage` under `pocket-miner`, written after a shift and after every purchase:

```js
{ version, economy, mine: { seed, region, twist, grade, columns, rows, liftStop, blocks, opened, beaten, taken, oldShafts } }
```

The rock is not stored. It is built again from the seed. `blocks` has one letter per block for what has changed: which quarters are left, whether there is a ladder, whether it is on the map. That makes about 35 KB. `opened` and `beaten` list the chests and bosses that are done with, by their place in the mine's lists. `taken` lists the blocks where a find was picked up or a trap sprung. `oldShafts` is missing in mines from before there were traps; they are built without the shafts under rotten boards, so their rock stays as it was.

It is written after every shift, purchase, payment and changed setting. A save that cannot be read counts as no save. What to do when the format changes is in [DEVELOPERS.md](../DEVELOPERS.md#saves).

## What is loaded when

Nothing is loaded before it is wanted, and what is likely to be wanted soon is fetched ahead.

| What | Loaded | Fetched ahead |
| --- | --- | --- |
| Pictures (`render/art.js`) | When first drawn or asked about | Once the title picture is there: all that look the same everywhere and those of the player's region; every region at the agent |
| Sounds (`engine/audio.js`) | When first played | Once those pictures are here, one after another, menu sounds first |
| Music (`engine/music.js`) | One tune at a time | The tunes likely next (`game/feedback.js`), not before the sounds |
| Languages (`engine/language.js`) | English and the one in use | The others once the Options are open |

`engine/lookahead.js` decides when. The first picture waits at most three seconds for the language. The scripts of the game itself are all on the page.

## Why plain scripts?

The game is meant for a web server. It must still start with a double-click on `index.html`, though with less. A page opened like that (`file://`) is restricted by the browser:

- **No `fetch`.** So there is no music then, which is the only thing that is fetched.
- **No modules.** So every file is an ordinary script, wrapped in a function, that adds its public functions to one global object, `PocketMiner`. Sounds are plain `<audio>` elements.
- **No `getImageData`.** Once a picture file has been drawn on a canvas, the browser refuses to read that canvas back. A server would allow it, but then the game would not start from a file at all. Everything must be done by drawing.
- **WebGL may not have the pictures** either, for the same reason. So the glass only works from a web server; from a file the picture is shown plainly.

`tests/game/files.test.js` checks this.

The price is that order matters: a script can only use what was loaded before it. The order in `index.html` is:

1. `engine/`, with `language.js`, `lang/list.js` and `lang/en.js` right after `ecs.js`
2. `game/`: blocks, generate, decor, hazards, mine, economy, skills, relics, estate
3. `game/systems/`: collision first, as it holds `STEP` and the helpers for bodies
4. `game/shift.js`
5. `ai/`
6. `game/credits.js`, `game/cheats.js`, `game/password.js`, `game/menus.js`, `game/session.js`, `game/playlist.js`, `game/feedback.js`
7. `render/`: art, then `ui/`, then the parts of the world, then `world.js`
8. `main.js`

## Drawing

| File in `src/render/` | Draws |
| --- | --- |
| `art.js` | Nothing; loads the pictures and lists them |
| `edges.js` | The shapes of rock edges and borders, as plain calculation without drawing |
| `stones.js` | Nothing; where every stone of every rock texture lies. Made by `tools/art/make-tiles.py` |
| `terrain.js` | Rock, ore, ladders and cracks, kept in painted chunks |
| `light.js` | Darkness and lamps |
| `surface.js` | Sky, trees, grass, the tower over the shaft |
| `characters.js` | Miner, Bailiff, grubs, bosses, chests, nuggets, lift |
| `nature.js` | Landmarks, pools and what pours into them, plants, ruins, small creatures, fireflies, drops of water and eyes in the dark |
| `hazards.js` | Traps, lost things, monsters, and what they do to him |
| `stunts.js` | Fire, rings and sparks of the big skills |
| `bombs.js` | Lit bombs and Dolly |
| `effects.js` | Explosions, particles, floating words, screen shake |
| `lens.js` | Nothing; decides what the glass bends (`engine/glass.js`) |
| `camera.js` | Nothing; decides which part of the mine is in view, calmly |
| `world.js` | Puts all of the above together |
| `ui/font.js`, `ui/panels.js` | Letters, panels, buttons |
| `ui/talking.js` | People behind a counter and their speech bubbles: the mole, the agent, the Bailiff |
| `ui/keeper.js` | Nothing; what the shopkeeper says about everything on his shelves, and when nobody buys anything |
| `ui/shop.js` | The shop: one room for all five pages, the shopkeeper, his wall and his visitors |
| `ui/mines.js` | The agent's album: all regions, and the player's own mines |
| `ui/credits.js` | The rolling credits and their cast |
| `ui/notice.js` | One line over any screen, such as what a cheat code did |
| `ui/password.js` | A game as sixteen letters, and the block of letters to enter another |
| `ui/estate.js` | The paid mortgage, the estate agent with his offers and contract |
| `ui/hud.js`, `ui/slots.js`, `ui/map.js` | The display during a shift; in it the slots of skill, bomb and doorknob with their buttons; the map |
| `ui/skills.js`, `ui/bombs.js`, `ui/relics.js` | The pictures and cards on the special shelves |
| `ui/chest.js`, `ui/screens.js` | The opening of a golden chest; title, options, pause and pay slip |

Pictures of a region are asked for with `regional(name, region)`: "rock" becomes "rock:desert", and what has no version of its own keeps its name. The plain names are those of the grasslands. `decor.js` decides what grows, stands and flows where, by names from the grasslands ("frame", "crystals"); in another region the same place in the sheet shows something else. The same goes for the colours of flying bits (`rockColours`) and of rock on the map (`rockOnMap`).

Pictures load while the game already runs, so drawing code asks `art.ready(name)` first.

## Testing

Tests use Node's own test runner and need no packages.

`tests/helpers/loadGame.js` reads the list of scripts from `index.html` and runs them in that order, without `main.js`. A forgotten or misplaced script therefore fails every test at once. It also means no script may use the page while it is being loaded.

The tests play the game: they build a small mine, hold some buttons for some seconds, and look at what happened. The AI miner plays whole shifts to check the balance. [game-design.md](game-design.md#what-the-tests-guard) lists which test guards what.

## How rock is drawn

A mine block is 32 × 32 pixels and breaks into four quarters of 16 × 16. Three rules in `src/render/edges.js` make that look natural:

- **Rock against air.** This is the idea of a "blob 47" tile set, worked out per quarter. Each quarter looks at its own neighbours and gets an edge, a rounded outer corner or a filled inner corner. Four quarters together give all 47 blob tiles, plus every half-broken block, which a set of whole tiles cannot show.
- **Rock against other rock.** The border is not stored in tiles at all. `layerCoverage` blends the four nearest block centres and adds a little noise, so steps of whole blocks become an uneven slope. Any two rock types fit together without extra art.
- **Ore behind rock.** Inside a vein stones are missing from the wall (`openStones`), most in its middle and fewer towards its border, and the ore shows behind them. The shapes come from `stones.png` and `stones.js`, one for every stone of every texture. This is painted into the undug rock once, so digging cuts through it like through stone.

Only the picture is rounded. Collisions still use the square quarters, and floors are kept almost flat so nobody seems to float.
