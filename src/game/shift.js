"use strict";

(() => {
  const { BLOCK, bailiffSystem, clockSystem, createEntities, createRandom, diggingSystem, effectOf, grubSystem, inLift, ladderSystem, loseHalfTheBag, looseRockSystem, movementSystem, nuggetSystem, sightSystem, spawnGrubs, unloadSystem } = PocketMiner;

  const GRUBS_PER_SHIFT = 7;
  const NO_CONTROLS = Object.freeze({ moveX: 0, moveY: 0, aimX: 0, aimY: 0, dig: false, jump: false, use: false, ladder: false });

  // The order matters: the clock may wake the Bailiff, then everything moves,
  // and only then is ore handed over.
  const SYSTEMS = [clockSystem, ladderSystem, movementSystem, diggingSystem, grubSystem, nuggetSystem, unloadSystem, bailiffSystem, looseRockSystem, sightSystem];

  function createMiner(x, feet) {
    return {
      position: { x, y: feet - 28 },
      size: { width: 16, height: 28 },
      velocity: { x: 0, y: 0 },
      contact: { grounded: true, climbsLedges: true, stepOffset: 0, sinceGround: 0 },
      controls: NO_CONTROLS,
      walker: {
        facing: 1, walked: 0, sinceStep: 0, stun: 0, climbing: false,
        jumpHeld: false, sinceJumpPress: Infinity, sinceWall: Infinity, wallSide: 0, wallLock: 0,
      },
      digger: { aim: { x: 1, y: 0 }, target: null, active: false, cooldown: 0, swing: 0 },
      bag: {},
    };
  }

  // One shift in the mine. It holds data only; the systems do the work, and
  // anything worth seeing or hearing is left in `events` for the game to play.
  function createShift({ mine, economy, seed = Date.now() }) {
    const floor = mine.shaftBottomRow() * BLOCK;
    const duration = effectOf("time", economy.levels.time);
    const events = [];
    const entities = createEntities();
    const shift = {
      mine, economy, entities, events,
      random: createRandom(seed),
      miner: entities.add(createMiner((mine.shaft.left + 1) * BLOCK - 8, floor)),
      lift: { floor, unloading: 0 },
      duration, timeLeft: duration, untilRock: 1, untilLadder: 0,
      ladders: effectOf("ladders", economy.levels.ladders),
      delivered: {}, deepestRow: 0, over: false, result: null,
      emit: (type, details = {}) => events.push({ type, ...details }),
    };
    spawnGrubs(shift, GRUBS_PER_SHIFT);
    return shift;
  }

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
    const home = inLift(shift, miner);
    if (shift.timeLeft <= 0 || (controls.use && home)) {
      finishShift(shift, home ? "home" : "missed");
    }
    return shift.events;
  }

  function finishShift(shift, reason) {
    const lost = reason === "missed" ? loseHalfTheBag(shift.miner.bag) : 0;
    const haul = {};
    for (const [ore, count] of [...Object.entries(shift.delivered), ...Object.entries(shift.miner.bag)]) {
      if (count > 0) {
        haul[ore] = (haul[ore] ?? 0) + count;
      }
    }
    shift.over = true;
    shift.result = { reason, lost, haul };
    shift.emit("over", { reason });
  }

  Object.assign(PocketMiner, { NO_CONTROLS, createShift, updateShift });
})();
