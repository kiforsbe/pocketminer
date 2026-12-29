"use strict";

// The end of a shift: the clock, the siren, the Bailiff and falling rocks. It is
// there to make the way home exciting. It may cost ore, but never the game.
(() => {
  const { BLOCK, GRAVITY, MAX_FALL, QUARTER, STEP, centreOf, hasFusion, hurt, inLift, inShaft, isFainting, loseHalfTheBag, relicEffect } = PocketMiner;

  const SIREN_SECONDS = 15; // before the end, however long the shift is
  const DAY_OFF_PACE = 0.6; // of the clock after the siren, when nobody is in a hurry
  const COUNTDOWN_SECONDS = 5; // ticking

  // The Bailiff, in pixels, seconds and pixels per second. He starts slower than the
  // miner walks and gets faster, so leaving in time works. A twist of the mine can hurry him.
  const BAILIFF_START_DISTANCE = 340;
  const BAILIFF_SPEED = 48;
  const BAILIFF_ACCELERATION = 3;
  const BAILIFF_REACH = 20;
  const BAILIFF_GLOAT_SECONDS = 2.6; // a head start before he can catch you again
  const BAILIFF_WAITS_AT = 74; // how close he comes while you are safe in the lift

  const ROCK_EVERY = 1.1; // seconds, give or take
  const ROCK_WARNING = 0.65; // seconds of dust before it falls
  const STUN_SECONDS = 0.35; // a stumble, not a punishment

  const sirenOn = (shift) => shift.timeLeft <= SIREN_SECONDS;

  // Counts down, until he passes out. Emits siren once and tick every second at the end.
  function clockSystem(shift) {
    if (isFainting(shift)) {
      return;
    }
    const before = shift.timeLeft;
    const lazy = before <= SIREN_SECONDS && hasFusion(shift.economy, "dayoff");
    shift.timeLeft -= STEP * (lazy ? DAY_OFF_PACE : 1);
    if (before > SIREN_SECONDS && sirenOn(shift)) {
      wakeBailiff(shift);
      shift.emit("siren");
    } else if (shift.timeLeft < COUNTDOWN_SECONDS && Math.ceil(shift.timeLeft) < Math.ceil(before)) {
      shift.emit("tick");
    }
  }

  // He comes from the side facing away from the lift, so home is always a way out.
  // His component: { awake and gloating in seconds, facing, waiting: outside the lift,
  // fooled: seconds the fake moustache still works }.
  function wakeBailiff({ economy, entities, mine, miner }) {
    const side = miner.position.x < (mine.shaft.left + 1) * BLOCK ? -1 : 1;
    entities.add({
      position: { x: miner.position.x + side * BAILIFF_START_DISTANCE, y: miner.position.y - 40 },
      bailiff: { awake: 0, gloating: 0, facing: -side, waiting: false, fooled: hasFusion(economy, "dayoff") ? Infinity : relicEffect(economy, "moustache") },
    });
  }

  // Walks straight at the miner, through rock. Reaching him costs half the bag, except
  // in the lift. Emits caught.
  function bailiffSystem(shift) {
    const { miner } = shift;
    for (const { position, bailiff } of shift.entities.with("bailiff")) {
      bailiff.awake += STEP;
      bailiff.gloating = Math.max(0, bailiff.gloating - STEP);
      const target = centreOf(miner);
      if (bailiff.fooled > 0) {
        // He walks up and down and looks for somebody without a moustache.
        bailiff.fooled -= STEP;
        bailiff.facing = Math.sin(bailiff.awake * 1.6) > 0 ? 1 : -1;
        position.x += bailiff.facing * BAILIFF_SPEED * 0.6 * STEP;
        if (bailiff.fooled <= 0) {
          shift.emit("bailiffFooled", { ...position });
        }
        continue;
      }
      const dx = target.x - position.x;
      const dy = target.y - position.y;
      const distance = Math.hypot(dx, dy) || 1;
      bailiff.facing = Math.sign(dx) || bailiff.facing;
      const safe = inLift(shift, miner) || isFainting(shift); // nobody robs a man who is out cold
      bailiff.waiting = safe && distance < BAILIFF_WAITS_AT;
      if (bailiff.gloating > 0 || bailiff.waiting) {
        continue;
      }
      const speed = (BAILIFF_SPEED + bailiff.awake * BAILIFF_ACCELERATION) * (shift.twist.bailiff ?? 1);
      position.x += (dx / distance) * speed * STEP;
      position.y += (dy / distance) * speed * STEP;
      if (!safe && distance < BAILIFF_REACH) {
        bailiff.gloating = BAILIFF_GLOAT_SECONDS;
        miner.walker.stun = STUN_SECONDS;
        shift.emit("caught", { lost: loseHalfTheBag(miner.bag), x: target.x, y: target.y });
      }
    }
  }

  // During the siren rocks come loose near the miner, and so they do when he steps on the wrong
  // stone. One on the head costs a heart. Emits crumble and rockfall. Component: { warning: seconds of dust left }.
  function looseRockSystem(shift) {
    if (sirenOn(shift) && !isFainting(shift)) {
      shift.untilRock -= STEP;
      if (shift.untilRock <= 0) {
        shift.untilRock = ROCK_EVERY * shift.random.between(0.7, 1.4);
        loosenRock(shift);
      }
    }
    for (const entity of shift.entities.with("looseRock")) {
      const { position, velocity, looseRock } = entity;
      if (looseRock.warning > 0) {
        looseRock.warning -= STEP;
        continue;
      }
      velocity.y = Math.min(MAX_FALL, velocity.y + GRAVITY * 0.8 * STEP);
      position.y += velocity.y * STEP;
      const hurts = hitsMiner(position, shift.miner) && hurt(shift, { x: position.x, by: "rock", push: 0 });
      if (hurts || shift.mine.isSolid(Math.floor(position.x / QUARTER), Math.floor((position.y + 5) / QUARTER))) {
        shift.entities.remove(entity);
        shift.emit("rockfall", { x: position.x, y: position.y, hurts });
      }
    }
  }

  function hitsMiner({ x, y }, { position, size }) {
    return Math.abs(x - position.x - size.width / 2) < 12 && y > position.y && y < position.y + size.height;
  }

  // Finds a bit of ceiling up to 16 quarters above the miner, or does nothing. The
  // rock in the ceiling stays; only the falling piece is new.
  function loosenRock(shift) {
    const { miner, random } = shift;
    if (!inShaft(shift, miner)) {
      dropRockAt(shift, centreOf(miner).x + random.between(-90, 90), ROCK_WARNING);
    }
  }

  function dropRockAt(shift, x, warning) {
    const { mine, miner, entities } = shift;
    const qx = Math.floor(x / QUARTER);
    const start = Math.floor(miner.position.y / QUARTER);
    let qy = start;
    while (qy > start - 16 && !mine.isSolid(qx, qy)) {
      qy -= 1;
    }
    if (qy < start && mine.isSolid(qx, qy)) {
      const position = { x: qx * QUARTER + 8, y: (qy + 1) * QUARTER + 5 };
      entities.add({ position, velocity: { x: 0, y: 0 }, looseRock: { warning } });
      shift.emit("crumble", { ...position });
    }
  }

  Object.assign(PocketMiner, { SIREN_SECONDS, sirenOn, clockSystem, bailiffSystem, dropRockAt, looseRockSystem });
})();
