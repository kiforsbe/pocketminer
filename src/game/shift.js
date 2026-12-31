"use strict";

// One shift: the lift goes down, the clock runs, and the systems do their work
// until time is up or the miner goes home. session.js decides what happens
// before and after.
//
// Events. Whatever is worth seeing or hearing is emitted and picked up by
// feedback.js (sound, rumble), render/effects.js (what it looks like) and the
// demo's speech. The rules never read them. x and y are pixels in the mine.
//   hit, break    { x, y, rock, ore, order }  a quarter was struck or broke; order
//                 counts the quarters of one swing from 0
//   collect       { ore, x, y, full }   a nugget went into the bag
//   deliver       { ore, left }         one nugget unloaded in the lift, left in bag
//   tube          { ore, left }         one nugget sent to the lift by the pneumatic tube
//   ladder        { x, y }              own ladder piece placed
//   creditLadder  { x, y, price }       ladder piece put on the mortgage
//   jump, step    {}                    step: one footstep of walking
//   land          { x, y, speed }            came down hard
//   grubHit, grubBite  { x, y }         a grub was hit, or ate a quarter of ore
//   grubPop       { x, y, count }       a grub burst into count nuggets
//   chestHit      { x, y }              a chest was struck
//   chestOpen     { x, y, kind, diamonds } "wood" or "gold"
//   stunt, stuntGo, stuntEnd  { id, x, y }   a big skill: run-up, action, over
//   skillChosen   { id }                another skill is on the button
//   notReady      {}                    the skill button did nothing
//   bonk          { x, y }              a punch or flop hit rock that is too hard
//   bossWake      { x, y, name }        a boss noticed him
//   bossLeap, bossLand  { x, y }
//   bossHit       { x, y, weak }        weak: it was dizzy and took double
//   bossBump      { x, y, lost }        it ran into him, lost nuggets fell out
//   bossDown      { x, y, diamonds, name }
//   tooth         { x, y, teeth } a lucky find, see luck.js
//   chips         { x, y, count, made, have } chips of diamond, the diamonds they made and the chips left
//   bailiffScared { x, y }              by a shout or a bomb
//   sneeze, lucky { x, y, ore }         a relic made ore better, or doubled it
//   fuse, bang    { x, y }              matches: about to explode, exploded
//   stomp, boing  { x, y }              lead slippers, a jump in mid-air
//   pop, crater   { x, y }              Grandma's Revenge, Meteor Boots
//   suck          { x, y }              the Black Hole Cat takes a gulp
//   moreTime      { x, y, seconds }     the broken clock
//   song          { x, y }              the canary found something
//   bailiffFooled { x, y }
//   squish        { x, y, count }       he stepped on a blob, the count-th in this shift
//   squishPrize   { x, y, count }       every tenth one
//   unsquish      { x, y }              a blob got up again
//   hotFeet       { x, y }              he stepped into lava and jumps
//   scurry        { x, y, kind }        a small animal ran away
//   batWakes      { x, y }
//   siren, tick   {}                    tick: once a second at the very end
//   caught        { lost, x, y }        the Bailiff took lost nuggets
//   crumble       { x, y }              dust, a rock will fall here soon
//   rockfall      { x, y, hurts }       a rock landed, hurts if on the miner
//   teleport      { x, y, fromX, fromY, home }   the doorknob or the door moved him; home: into the lift
//   signUp        { x, y }              he put up his sign
//   noSign        { x, y }              the knob has nowhere to lead to
//   lunch         { x, y, ore }         a piece went straight into the lift
//   throw         { x, y, kind }        a bomb left his hand
//   noBombs       { x, y }              none of that kind left
//   blast         { x, y, radius, kind }   a bomb went off; radius in pixels
//   blown         { x, y }              and it threw him through the air
//   puffed, baa, sheepJump   { x, y }   Dolly is about to go off, bleats, jumps
//   wildDolly     { x, y }              she was asleep in a chest
//   walled        { x, y }              the knob led into solid rock
//   hurt          { x, y, by, left }    he lost a heart
//   faint         { x, y }              the last one
//   find          { x, y, what, label, money, heals }   he picked something up
//   creak, boardsBreak, click, spores, snap, trapOpens   { x, y }   traps, see systems/traps.js
//   slugDrops, splat, hatOn, hatOff, ratSees, robbed, ratGone, deepBreath, spit, seedBursts, swat,
//   chestWakes, chestHops, bite, haunts, boo   { x, y }   monsters, see systems/monsters.js
//   monsterHit, monsterDown   { x, y, kind }
//   over          { reason }            "home", "missed", "fainted" or "walled"
(() => {
  const {
    BLOCK, bailiffSystem, bombSystem, bossSystem, chestSystem, clockSystem, createEntities, createHearts, createRandom, createRelicMemory, critterSystem, diggingSystem, effectOf, findSystem, grubSystem, healthSystem, inLift, isFainting, knobSystem, ladderSystem, loseHalfTheBag, looseRockSystem, mishapSystem, monsterSystem, movementSystem,
    nuggetSystem, packBombs, relicSystem, sightSystem, spawnBosses, spawnChests, spawnCritters, spawnGrubs, spawnMonsters, spawnTraps, stuntSystem, trapSystem, tubeSystem, twistOf, unloadSystem,
  } = PocketMiner;

  // What bumps into rock: his body only. The picture is 31 pixels tall and about 20
  // wide; the top of the helmet, its brim, the arms and the pick stick out, so they
  // never catch on anything. Its bottom is at his soles.
  const BODY = Object.freeze({ width: 12, height: 26 });

  const GRUBS_PER_SHIFT = 7;
  // Hands off. The shape is explained in engine/input.js.
  const NO_CONTROLS = Object.freeze({ moveX: 0, moveY: 0, aimX: 0, aimY: 0, dig: false, jump: false, use: false, ladder: false, skill: false, switchSkill: false, knob: false, switchBomb: false });

  // The order matters: the clock may wake the Bailiff, then everything moves,
  // and only then is ore handed over.
  // What befalls him changes the controls, so it comes before everything that reads them.
  // Ladders come before movement, so a new piece can be climbed in the same step.
  const SYSTEMS = [clockSystem, healthSystem, mishapSystem, ladderSystem, stuntSystem, movementSystem, trapSystem, findSystem, diggingSystem, grubSystem, chestSystem, monsterSystem, bossSystem, bombSystem, nuggetSystem, unloadSystem, tubeSystem, bailiffSystem, looseRockSystem, sightSystem, relicSystem, knobSystem, critterSystem];

  // The miner's components. Any entity with `controls`, `walker`, `contact`,
  // `velocity` and a body can walk; add `digger` to dig and `bag` to carry.
  //   contact   grounded, climbsLedges (steps over one quarter), stepOffset (pixels
  //             the picture lags behind after a step up), sinceGround (seconds)
  //   walker    facing (-1 or 1), walked (pixels, for the walk frames), sinceStep
  //             (pixels since a footstep), stun (seconds left), wall (side of the rock he
  //             climbs, -1 or 1, or 0), climbing (on a
  //             ladder), the jump and wall timers in seconds, wallSide (-1 or 1)
  //   digger    aim (one of 8 directions), target ({ qx, qy } or null), active,
  //             cooldown (seconds), swing (1 at the blow, down to 0, for drawing)
  //   bag       { ore: count }
  function createMiner(middle, feet) {
    return {
      position: { x: middle - BODY.width / 2, y: feet - BODY.height },
      size: { ...BODY },
      velocity: { x: 0, y: 0 },
      contact: { grounded: true, climbsLedges: true, stepOffset: 0, sinceGround: 0 },
      controls: NO_CONTROLS,
      walker: {
        facing: 1, walked: 0, sinceStep: 0, stun: 0, climbing: false, wall: 0,
        jumpHeld: false, sinceJumpPress: Infinity, sinceWall: Infinity, wallSide: 0, wallLock: 0, airJumps: 0,
      },
      digger: { aim: { x: 1, y: 0 }, target: null, active: false, cooldown: 0, swing: 0 },
      bag: {},
    };
  }

  // Returns the shift, which every system gets. It holds data only:
  //   mine, economy        shared with the session and changed in place
  //   entities, miner      everything that moves; miner is one of the entities
  //   random               for this shift only, so a seed repeats it exactly
  //   twist                what is odd about this mine, an entry of TWISTS
  //   lift                 { floor (pixels), unloading and tubing (part of a nugget) }
  //   duration, timeLeft   seconds
  //   untilRock, untilLadder   seconds until the next one may come
  //   ladders              own pieces left
  //   bombs                { id: how many are left } of every kind he owns
  //   delivered            { ore: count } safely in the lift
  //   deepestRow           block row the feet have reached
  //   choice               what a golden chest offers, or null: { options: three of { relic },
  //                        { fusion } or { id, levels } for an upgrade, all: true if he may have them all }
  //   relics               what the relics remember, see systems/relics.js
  //   recharge             { id: seconds } until each big skill can be used again
  //   hearts               see systems/health.js
  //   traps, held, woozy   see systems/traps.js
  //   hat                  the slug on his head or null, see systems/monsters.js
  //   found                euros from things he picked up
  //   over, result         result is { reason, lost, haul, found } once it is over
  //   emit(type, details)  adds an event
  function createShift({ mine, economy, seed = Date.now() }) {
    const floor = mine.shaftBottomRow() * BLOCK;
    const twist = twistOf(economy);
    const duration = effectOf("time", economy.levels.time) + (twist.seconds ?? 0);
    const events = [];
    const entities = createEntities();
    const shift = {
      mine, economy, twist, entities, events,
      bombs: packBombs(economy),
      random: createRandom(seed),
      miner: entities.add(createMiner((mine.shaft.left + 1) * BLOCK, floor)),
      lift: { floor, unloading: 0, tubing: 0 },
      duration, timeLeft: duration, untilRock: 1, untilLadder: 0,
      ladders: effectOf("ladders", economy.levels.ladders),
      delivered: {}, deepestRow: 0, choice: null, recharge: {}, relics: createRelicMemory(), hearts: createHearts(economy), traps: spawnTraps(mine), held: 0, woozy: 0, found: 0, over: false, result: null,
      emit: (type, details = {}) => events.push({ type, ...details }),
    };
    spawnGrubs(shift, Math.round(GRUBS_PER_SHIFT * (twist.grubs ?? 1)));
    spawnChests(shift);
    spawnBosses(shift);
    spawnCritters(shift, seed);
    spawnMonsters(shift, seed);
    return shift;
  }

  // Moves the shift on by one STEP and returns its events. It is the same array every
  // time and is emptied by the next call, so use them at once.
  function updateShift(shift, controls) {
    shift.events.length = 0;
    if (shift.over) {
      return shift.events;
    }
    const { miner } = shift;
    miner.controls = controls;
    for (const system of SYSTEMS) {
      system(shift);
    }
    shift.deepestRow = Math.max(shift.deepestRow, Math.floor((miner.position.y + miner.size.height) / BLOCK));
    if (shift.over) {
      return shift.events; // the doorknob led into a wall
    }
    if (isFainting(shift)) {
      if (shift.hearts.fainting === 0) {
        finishShift(shift, "fainted");
      }
      return shift.events;
    }
    const home = inLift(shift, miner);
    if (shift.timeLeft <= 0 || (controls.use && home)) {
      finishShift(shift, home ? "home" : "missed");
    }
    return shift.events;
  }

  // Whoever is not in the lift loses half of the bag. What was delivered is always safe.
  // `reason` is "home", "missed", "fainted" or "walled" (the doorknob put him into the rock).
  function finishShift(shift, reason) {
    const lost = reason !== "home" ? loseHalfTheBag(shift.miner.bag) : 0;
    const haul = {};
    for (const [ore, count] of [...Object.entries(shift.delivered), ...Object.entries(shift.miner.bag)]) {
      if (count > 0) {
        haul[ore] = (haul[ore] ?? 0) + count;
      }
    }
    shift.over = true;
    shift.result = { reason, lost, haul, found: shift.found };
    shift.emit("over", { reason });
  }

  Object.assign(PocketMiner, { NO_CONTROLS, createShift, finishShift, updateShift });
})();
