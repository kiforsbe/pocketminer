# Developing Pocket Miner

How to run, test, change and publish the game. The bigger picture is in [docs/architecture.md](docs/architecture.md), the rules and numbers in [docs/game-design.md](docs/game-design.md), the rules for pictures in [docs/art-guide.md](docs/art-guide.md), and the long-term plan in [docs/plan.md](docs/plan.md).

## Run

```powershell
node tools/play.mjs
```

Then open <http://127.0.0.1:8123>. There is no build step. The server hands out a copy taken when it started, so somebody can play while you keep working and your unfinished edits do not show. When a change is ready, announce it. The open game then shows a notice, waits for the shift to end, counts down and reloads:

```powershell
node tools/play.mjs update "A calmer camera"
```

## Test

You need [Node](https://nodejs.org) 20 or newer. There is nothing to install.

```powershell
node --test                            # everything, a few seconds
node --test tests/game/shift.test.js   # one file, while working on it
```

`node --test` also runs the tests of the art tools in `tests/tools/`.

## Where things are

```text
index.html          the page: one canvas and the list of scripts, in order
src/engine/         input, screen, sound, random numbers, entities, words
src/lang/           every word the player reads, one file per language
src/game/           the rules: rock, mine, money, shifts, menus, saving
src/game/systems/   one rule each: digging, movement, grubs, the siren...
src/ai/             the miner who plays the demo, and what he says
src/render/         everything that draws
src/main.js         the loop
tests/              tests, in the same folders
assets/             pictures, sounds, music; the folders are explained in docs/art-guide.md
tools/art/          scripts that make or import pictures
tools/audio/        scripts that make sounds, and how the tunes by ACE-Step and ACE Music were made
docs/               architecture, game design, art guide, plan
```

## How it fits together

`main.js` moves the game in steps of 1/60 second. Each step it reads the input and calls `updateSession`. The session knows which screen is showing. During a shift it calls `updateShift`, which runs a list of *systems* over the *entities*. The systems change data and leave *events* behind. `feedback.js` makes those events heard and felt, `render/effects.js` makes them seen, and the rest of `render/` draws the current state.

Every file is a plain script. It takes what it needs from the global `PocketMiner` and adds what it offers:

```js
"use strict";

// What this file is for.
(() => {
  const { STEP } = PocketMiner;

  function countSheep(seconds) { /* ... */ }

  Object.assign(PocketMiner, { countSheep });
})();
```

## Recipes

### Add a word or a line

Put the English in `src/lang/en.js` under a new key and look it up with `say("key")` where it is drawn. A sentence with a number or a name in it is a function there, so that each language can order its words as it likes; never join pieces of a sentence in the code. Then add the key to every other file in `src/lang/`. Until then that language shows the English, but `tests/render/languages.test.js` fails.

Look words up when they are needed, never when a script loads, or they stay in one language. Tables such as `UPGRADES` do this with `wordedTable`, see `src/engine/language.js`.

### Add a language

1. Copy `src/lang/en.js` to `src/lang/<code>.js` (`pt` for Portuguese, `sv-FI` for a language as one country speaks it). At the foot, register it as `PocketMiner.LANGUAGES.<code>` with its own `name`, its `decimal` mark and `silentE: false` (only English has letters that are written and not said).
2. Translate `words`. Keep the keys, and the length of every list. Rewrite the jokes so that they are funny, not literal, and note the names you gave everybody at the top of the file. Do not translate names of people, songs and tools, cheat codes or password letters. `mine.names` must keep its order, because saves hold the English name.
3. Add its code and name to `src/lang/list.js`. That order is the order of the *Language* button. Do not add it to `index.html`: a language is loaded when it is wanted.
4. Run `node --test tests/render/languages.test.js tests/render/ui.test.js`. They say which letters the font lacks and which lines are too long. Shorten the words rather than changing a screen.
5. Look at the screens in the game: a test only measures the places somebody thought of.

A letter the font lacks goes into `src/render/ui/font.js`: an accented one usually only into `MARKED`, which puts a mark on a letter that is there; any other is drawn in `BODY_EXTRA` and `HEADLINE_EXTRA`. Alphabets other than the Latin one would need far more than that.

### Add an upgrade

Say, a magnet that pulls in ore from further away.

1. Add it at the end of `UPGRADES` in `src/game/economy.js`. Old saves start it at level 0.

   ```js
   magnet: { label: "Magnet", joke: "Attracts ore and bad decisions.", basePrice: 40, maxLevel: 10, effect: (level) => 92 + level * 12, show: (value) => `pulls from ${(value / 32).toFixed(1)} blocks` },
   ```

2. Use the effect where the rule lives. Here that is `nuggetSystem` in `src/game/systems/nuggets.js`, instead of `NOTICE_DISTANCE`:

   ```js
   const noticeDistance = effectOf("magnet", shift.economy.levels.magnet);
   ```

   `effectOf` must be in the list the file takes from `PocketMiner`.
3. Put it on the shelf: `SHELF` in `src/game/menus.js`. Two shelves of five are full, so something has to move to the page *Skills*, as the gloves did, or the shop needs a third shelf.
4. Draw a 24 × 24 icon in `assets/sprites/shop/icons.png`. Icons are in shop order, and the coin comes last, so the new icon goes just before the coin. The goods on the shelf are `goods.png` (48 × 48) and `goods-big.png` (96 × 96), in the same order.
5. Test that it does something, and add it to the tables in `docs/game-design.md`.

Never rename the key of an upgrade: it is stored in saves.

### Add a big skill

1. `src/game/skills.js`: add an entry to `SKILLS` with its price in diamonds, its money price, recharge time, effect and joke.
2. `src/game/systems/stunts.js`: give it a wind-up time and a force, and say in `carryOn` what happens every step.
3. `src/render/stunts.js`: its light and fire, and in `stuntPose` which picture he has. `SHOUTS` in `src/render/effects.js`: what he yells.
4. Add its emblem at the end of `skills.png` and `skill-icons.png`, in the order of `SKILLS`.
5. `WORTH_IT` in `src/ai/autopilot.js`: when the demo miner should use it.
6. Add a test to `tests/game/skills.test.js`.

### Add a bomb

1. `src/game/bombs.js`: add an entry at the end of `BOMBS` with words, prices, number a shift, radius, force and fuse.
2. `src/game/systems/bombs.js`: give it a `SIZE`. Special behaviour goes into `fly` (on its way) or `goOff`.
3. Pictures at the end of `bombs-big.png` (96 × 96), `bomb-icons.png` (24 × 24) and `bombs.png` (a row of 24 × 24), and its word in `BOOMS` in `src/render/effects.js`.
4. The page has room for six cards; a seventh needs another row or column in `EMBLEMS` in `src/game/menus.js`.
5. Add a test to `tests/game/bombs.test.js` and a row to the table in `docs/game-design.md`.

### Add a relic

1. `src/game/relics.js`: add an entry at the end of `RELICS` with its words and its strength at level 1, 2 and 3.
2. `src/game/systems/relics.js`: say what it does. If it answers something that happens, add that event to `ANSWERS`. For a rule elsewhere, ask `relicEffect(economy, "id")` there.
3. Add its picture at the end of `relics.png` (64 × 64) and `relic-icons.png` (24 × 24).
4. Relics come in pairs: add its partner too, and what they melt into in `FUSIONS`, with a picture in `fusions.png` (80 × 80) and `fusion-icons.png` (24 × 24).
5. Add a test to `tests/game/relics.test.js` and a row to the table in `docs/game-design.md`.

### Add or change a tune

1. Put `Name-intro.mp3`, `Name-loop.mp3` and `Name-outro.mp3` into `assets/music`. The loop must fit to itself.
2. Use the name in `MUSIC` in `src/game/feedback.js` for a screen, or in `tunes` of a region in `src/game/estate.js` for a layer. A layer may have any number; [when they change](docs/game-design.md#music) is decided in `src/game/playlist.js`.

### Add a perk

1. `src/game/estate.js`: add an entry at the end of `PERKS`, with prices in gold teeth. Its effect at level 0 must change nothing.
2. Give it a level in `perkLevels` in `createEconomy` (`src/game/economy.js`). Old saves get it by themselves.
3. Use `perkEffect(economy, "id")` where the rule lives.
4. Add its picture at the end of `perks.png` (80 × 80, `tools/art/make-perks.py`). Ten cards fill the page: an eleventh needs another column, `PERK_COLUMNS` in `src/game/menus.js`.
5. Add it to `tests/game/estate.test.js` and to the table in `docs/game-design.md`.

### Add a twist

Add an entry to `TWISTS` in `src/game/estate.js`: what the agent says, what is true, and its effects from the list above it. Then check that it is neither a gift nor a punishment: `node tools/economy-sim.mjs 3 1-16 yourTwist` should come close to the same line with `ordinary`.

### Add a region

1. `src/game/estate.js`: a label, four layer names and the tunes of the four layers in `REGIONS`.
2. The same sixteen pictures as in `assets/tiles/grasslands/`, with the same names and layout, in a folder of its own, and its name in `REGIONS_WITH_ART` in `src/render/art.js`.
3. Colours: `REGION_ROCK_COLOURS` in `src/render/terrain.js` and `MAP_ROCK` in `src/render/ui/map.js`.
4. What the agent says about it: `REGION_WORDS` in `src/render/ui/estate.js`, when he sells it, and in `src/render/ui/mines.js`, in his album.
5. In `src/game/decor.js`: from which layer it has pools (`POOLS_FROM_LAYER`), and whether they glow. In `src/render/nature.js`: where its landmarks and its last ruin shine (`LANDMARK_LIGHTS`, `RUIN_LIGHTS`).

### Add somebody who speaks

Give him a voice in `VOICES` in `src/game/speech.js`, and name his screen and the function with his words in `TALKERS` in `src/game/feedback.js`. The bubble, the letters and the breathing are in `src/render/ui/talking.js`. If he can be poked, and everybody should be, add him to `src/game/tickle.js`.

### Tune the economy

`tools/economy-sim.mjs` plays whole mines with the AI miner and a sensible shopper, who buys upgrades and skills, takes relics and sells the mine:

```powershell
node tools/economy-sim.mjs            # three mines with seed 1
node tools/economy-sim.mjs 3 1-8      # the same for eight seeds side by side, and their average
node tools/economy-sim.mjs 3 1-8 airy # every mine after the first has this twist
node tools/economy-sim.mjs 5 1-8 any small # he always takes the small mine; also middling and large
```

Eight seeds are the least that says anything: luck with chests makes one mine twice as long as another. The targets are in [game-design.md](docs/game-design.md#how-long-a-mine-takes).

### Add an ore

1. `src/game/blocks.js`: add it at the end of `ORES`.

   ```js
   opal: { label: "Opal", value: 1200, layer: 3 },
   ```

2. `src/game/generate.js`: say where it grows in `VEINS`.

   ```js
   { ore: "opal", from: 160, to: 180, per1000: 1, length: [3, 6] },
   ```

3. Pictures, in the order of `ORES`: a new row in `assets/tiles/ore.png` and a new column in `assets/sprites/things/nuggets.png`. Both are drawn by `tools/art/make-tiles.py`.
4. Colours: `ORE_COLOURS` in `src/render/effects.js` and `MAP_COLORS` in `src/render/ui/map.js`.
5. This moves the ore in saved mines, so raise `SAVE_VERSION`. See [Saves](#saves).
6. Run `node --test tests/game/mine.test.js`. It checks that there is not too much or too little ore.

### Add a layer

1. `src/game/blocks.js`: add it to `LAYERS`, from top to bottom. Give the layer above it a real `toRow`; the last one keeps `Infinity`. The mine is 180 rows deep, so make room or raise `rows` in `src/game/mine.js`.
2. Pick a `hitSound` from `SOUNDS` in `src/game/feedback.js`, and give every region tunes for it (`tunes` in `src/game/estate.js`).
3. Pictures: one more 128 × 128 texture in `assets/tiles/grasslands/rock.png` and `wall.png`, at the same place in the order.
4. Colours: `ROCK_COLOURS` in `src/render/terrain.js` and the `rock` colours in `MAP_COLORS`.
5. Give it ore, and perhaps a stop in `LIFT_STOPS` (`src/game/mine.js`). For one more stop, also raise `maxLevel` of the `lift` upgrade.
6. Raise `SAVE_VERSION`, and run `mine.test.js` and `autopilot.test.js`.

### Add a creature

A creature is a plain object made of components, and a system that brings it to life. `src/game/systems/grubs.js` is a complete example. The smallest useful one looks like this, in a new file `src/game/systems/rats.js`:

```js
"use strict";

// Rats: harmless, nervous, and gone before you can say cheese.
(() => {
  const { GRAVITY, MAX_FALL, STEP, centreOf, moveSideways, moveVertically } = PocketMiner;

  const RUN_SPEED = 60; // pixels per second

  // x and y are the top left corner in pixels.
  function createRat({ x, y }) {
    return {
      position: { x, y },
      size: { width: 12, height: 8 },
      velocity: { x: 0, y: 0 },
      contact: { grounded: true, climbsLedges: true, stepOffset: 0, sinceGround: 0 },
      rat: { squeaked: false },
    };
  }

  // Runs away from the miner. Emits squeak once.
  function ratSystem(shift) {
    for (const entity of shift.entities.with("rat")) {
      const { velocity, rat } = entity;
      velocity.x = RUN_SPEED * (Math.sign(centreOf(entity).x - centreOf(shift.miner).x) || 1);
      velocity.y = Math.min(MAX_FALL, velocity.y + GRAVITY * STEP);
      moveSideways(shift.mine, entity, velocity.x * STEP);
      moveVertically(shift.mine, entity, velocity.y * STEP);
      if (!rat.squeaked) {
        rat.squeaked = true;
        shift.emit("squeak", centreOf(entity));
      }
    }
  }

  Object.assign(PocketMiner, { createRat, ratSystem });
})();
```

Then:

1. Add the script to `index.html`, after `movement.js` (it uses `GRAVITY`) and before `shift.js`.
2. Add `ratSystem` to `SYSTEMS` in `src/game/shift.js`.
3. Put some in the mine in `createShift`: `entities.add(createRat({ x, y }))`. `spawnGrubs` shows how to find a cave floor.
4. Draw it: a function in `src/render/characters.js`, called from `src/render/world.js`.

Reuse components before you invent new ones. Anything with `position`, `size`, `velocity` and `contact` can use the collision helpers.

### Add a monster, a trap or a find

- **Monster**: add its size and health to `KINDS`, its layers to `HOMES` and what it does to `LIVES` in `src/game/systems/monsters.js`. Give it a warning and an answer. It hurts him with `hurt(shift, { x, by })` and nothing else. Draw it in `drawMonsters` in `src/render/hazards.js`.
- **Trap**: how many per layer in `TRAPS` in `src/game/hazards.js`, what it does in `STEPS_ON` and `REACH` in `src/game/systems/traps.js`, its picture in `traps.png`.
- **Find**: a line at the end of `FINDS` in `src/game/hazards.js` and a picture at the end of `finds.png`.

Sounds are in `src/game/feedback.js`, words and particles in `src/render/effects.js`. Add a test to `tests/game/hazards.test.js` and a row to `docs/game-design.md`. Adding a trap or a find moves those in saved mines, but no rock.

### Add a plant, a stone or a small animal

- **Plant or stone**: add its name to `FLOOR_KINDS` or `CEILING_KINDS` in `src/game/decor.js` and to the layers in `FLOOR_LIFE` or `CEILING_LIFE`, and a row of four looks to `decor-floor.png` or `decor-ceiling.png` in the folder of every region (`tools/art/make-life.py`, `make-region-*.py`). Put it in `GLOWING` if it shines.
- **Small animal**: add it to `KINDS`, `HOMES` and `LIVES` in `src/game/systems/critters.js`, a row to `critters.png` of every region, and its frames to `FRAMES` in `src/render/nature.js`.

### Add a system

A system is a function that takes the shift. It asks for the entities it needs, changes them, and returns nothing:

```js
function sleepSystem(shift) {
  for (const { velocity } of shift.entities.with("velocity", "asleep")) {
    velocity.x = 0;
  }
}
```

Add it to `SYSTEMS` in `src/game/shift.js`. **The order matters**: the clock comes first, then movement, then everything that depends on where things are. A system keeps no data of its own. What it must remember goes in a component or, if it is about the whole shift, in the shift object in `createShift`.

### Add an event with sound and particles

1. Emit it in the system. Give x and y in pixels if it happens somewhere.

   ```js
   shift.emit("squeak", centreOf(entity));
   ```

2. Add it to the list at the top of `src/game/shift.js`.
3. Sound and rumble: an entry in `REACTIONS` in `src/game/feedback.js`. `shake` takes the strong motor, the weak motor and milliseconds.

   ```js
   squeak(_, shake) {
     audio.play("tick", { rate: 2 });
     shake(0, 0.2, 40);
   },
   ```

4. Looks: an entry in `REACTIONS` in `src/render/effects.js`. `dust`, `throwBits` and `write` are there to use.

   ```js
   squeak: ({ x, y }) => dust(x, y, 3),
   ```

5. If it is a big moment, the picture itself can bend: an entry in `REACTIONS` in `src/render/lens.js`, with `ring` or `whirl`. Keep it for things that happen now and then.

### Add a sound

1. Put a `.wav` file in `assets/sfx/`.
2. Add it to `SOUNDS` in `src/game/feedback.js`, with its volume:

   ```js
   footstep: sfx("footstep", 0.12),
   ```

3. Play it with `audio.play("footstep")`. `rate` makes it higher or lower, `volume` is multiplied with the one above.

Music is a file `assets/music/<name>-loop.mp3`. Use the name as in [Add or change a tune](#add-or-change-a-tune).

### Add a menu button

Say, a button on the result screen that goes back to the title.

1. `src/game/menus.js`: add its id and its text to the screen. The text is a key, `say("menu.enough")`, with its words in `src/lang/`.

   ```js
   result: (session, width, height) => centred([["toShop", say("menu.toShop")], ["toTitle", say("menu.enough")]], width, height - 70),
   ```

2. `src/game/session.js`: say what it does, in `ACTIONS`.

   ```js
   toTitle: backToTitle,
   ```

It then works with gamepad, keyboard and mouse. Check that it fits all three picture shapes: 768 × 432, 768 × 480 and 768 × 576.

For a new screen: add its buttons to `MENUS`, draw it in `src/render/ui/screens.js`, and go there with `show(session, "name")`. If it has a way back, add it to `BACK`.

### Add somebody to the credits

Add a block to `CREDITS` in `src/game/credits.js`; the kinds are listed above it. Lines are not wrapped, so a test checks that they fit. Somebody new in the cast also needs a drawing in `FIGURES` in `src/render/ui/credits.js`. Keep `CREDITS.md` in step.

### Add a cheat code

Add its keys and what it does to `CHEATS` in `src/game/cheats.js`. `apply` changes the session and returns the line to show. Only codes made of directions, A and B can be entered with a gamepad. Then add it to the spoilers in `README.md` and to `tests/game/cheats.test.js`.

To show a line of your own over any screen, set `session.notice = { text, until }`, with `until` in seconds of `session.time`.

### Add something to say

The words are in `src/lang/`, see *Add a word or a line*. What the shopkeeper says about buttons is under `keeper.on.…` (list the button in `REMARKED` in `src/render/ui/keeper.js`), and what everybody behind a counter says to customers who only look under `keeper.idle`, `agent.idle` and `bailiff.idle`. A test checks that the shopkeeper's bubble never covers his hat.

Lines for the demo are the `demo.…` groups. Add a line to any group, in every language, and it will be used. To react to another event, add a group, and connect the event to it in `REACTIONS` in `src/ai/demo.js`:

```js
squeak: "rat",
```

Keep lines short enough to read in under three seconds.

### Add a picture

1. Draw it, or make it with the tools in [tools/art](tools/art/README.md). Follow [docs/art-guide.md](docs/art-guide.md): one art pixel is one picture pixel, solid or fully transparent.
2. Add it to `PICTURES` in `src/render/art.js`, with its size and frames in a comment. It is fetched ahead with the others once the title shows; draw it only when `art.ready` says so.
3. Draw it with whole numbers for the position, or it gets blurred:

   ```js
   if (art.ready("grub")) {
     context.drawImage(art.images.grub, Math.round(x), Math.round(y));
   }
   ```

   `ready` matters: pictures load while the game already runs.

The art of the old game is at the tag `v2.0.0`.

## Saves

The save is in the browser's `localStorage`, under `pocket-miner`, and the mines he has left under `pocket-miner-mines`. `src/game/session.js` reads and writes it.

| Change | What to do |
| --- | --- |
| New field in the economy, new upgrade, new setting | Give it a starting value in `createEconomy`, `UPGRADES` or `DEFAULT_SETTINGS`. Old saves get it by themselves |
| Anything in `generate.js`, layer borders, lift stops, or the size of the mine | Raise `SAVE_VERSION` |
| New information per block | Extend `toSave` and `fromSave` in `src/game/mine.js` and raise `SAVE_VERSION` |
| Renaming a key of `UPGRADES` or the economy | Do not, or raise `SAVE_VERSION` |

**Passwords** (`src/game/password.js`) do not notice new things by themselves. A new upgrade, relic, skill, bomb, region or twist changes what every old password means. So whenever you add one, change `SALT`: old passwords are then refused instead of read wrongly. A new upgrade also needs a line in `FIELDS`. A mine's grade must be one of `GRADES` there, or it is rounded to the nearest. There is room for about 100 times as many games as there are now, and that room is what catches typing errors, so make steps coarser before you use it up.

Mines are built again from their seed, so a different generator puts different rock around old tunnels.

**Raising `SAVE_VERSION` throws old saves away.** That is fine for a prototype. Once people play for real, convert old saves in `load` instead.

## Debugging

The whole game is in `PocketMiner.session`. In the browser's console (`F12`):

```js
PocketMiner.session.economy.money = 100000;   // in the shop
PocketMiner.session.economy.levels.lift = 6;  // from the next shift
PocketMiner.session.shift.timeLeft = 16;      // the siren in one second
PocketMiner.session.shift.miner               // every component of the miner
PocketMiner.session.idle = 29;                // the demo, on the title screen
localStorage.removeItem("pocket-miner");      // forget the save, then reload
```

- **Every test fails at once?** A script is missing in `index.html`, comes too early, or uses the page while loading. The first error names the file.
- **Something is `undefined` at the top of a file?** It is loaded before the file that offers it.
- **A bug that comes and goes?** Rules use `shift.random`, which repeats for the same seed. Find the seed, and play it in a test with `createShift({ mine, economy, seed })`.
- **No music, no effects, "Not here" at the old screen?** The game was opened as a file. Use the server.

## Coding rules

- **Document the code well.** Each file starts with what it is for and what it must not do. Exported functions say what they do, take and return, with units. Other comments explain why. Never repeat the code in words.
- Plain scripts only. No build step, no modules, no packages in the game.
- Data and functions. No inheritance; build things from components.
- The rules never draw, play sound or touch the page.
- All drawing is on the canvas. No HTML buttons or text.
- No words for the player in the code: they are in `src/lang/`.
- Gamepad first, always with full keyboard and mouse support.
- Use `Math.random` only for looks and sound, never in the rules.
- Give numbers a name and, where it is not obvious, a unit and a reason.
- New rules get tests. Keep the documents in step with the code.

## Commits

- Small commits at logical points, with green tests.
- Start the message with `feat:`, `fix:`, `docs:` or similar, then say what changes for the player or developer.
- Push only when the owner says so.

## Putting it online

`.github/workflows/deploy-pages.yml` publishes `index.html`, `src/` and `assets/` to GitHub Pages; nothing else is needed to play. If the game ever loads a file from another folder, add it there. It runs when a release is published on GitHub, or by hand: *Actions → Deploy To GitHub Pages → Run workflow*. It does not run on an ordinary push. In the repository's settings, *Pages* must have *GitHub Actions* as its source.

Any other web host works too: upload those three. File names must match exactly, capitals included, because most web servers care about that and Windows does not.
