"use strict";

// Bombs on their way: thrown, stuck, rolling, or walking about on four legs. Their names,
// prices and strengths are in ../bombs.js.
//
// Component `bomb`: { kind (a key of BOMBS, or "slice" of the melon), fuse: seconds left,
// radius: pixels, force: swings of his pick, stuck }. Dolly also has `sheep`: { mood:
// "walking", "grazing" or "puffed", moodLeft: seconds, facing, walked: pixels }.
//
// A blast never takes anything from him. It throws him through the air, which can even be
// the quickest way up.
(() => {
  const { BLOCK, BOMBS, GRAVITY, MAX_FALL, STEP, bombLevel, centreOf, hitCircle, inLift, moveSideways, moveVertically, digPower, overlapsRock, packBombs, pressesRock, strikeBoss, strikeChest, strikeGrub } = PocketMiner;

  const SIZE = Object.freeze({ dynamite: 10, gum: 12, melon: 14, big: 22, slice: 8 }); // pixels, both ways
  const SHEEP_SIZE = Object.freeze({ width: 24, height: 20 });
  const THROW = Object.freeze({ along: 165, up: 185, high: 340 }); // pixels per second
  const BOUNCE = 0.35; // of the speed that is left
  const GROUND_DRAG = 260; // pixels per second squared
  const CHAIN_FUSE = 0.12; // seconds until a bomb in a blast goes off as well
  const SLICE = Object.freeze({ fuse: [0.45, 0.95], radius: 1.35, along: 190, up: [180, 330] });
  const BLOWN = Object.freeze({ reach: 24, along: 210, up: 330, stun: 0.25 }); // what a blast does to him
  const BAILIFF_FLIES = 260; // pixels
  const BAILIFF_SITS = 2.5; // seconds until he has found his hat
  // Dolly, as she always was.
  const SHEEP_SPEED = 84;
  const SHEEP_WALKS = [0.8, 1.6]; // seconds
  const SHEEP_GRAZES = [0.35, 0.9];
  const SHEEP_LEAPS = 4; // blocks, at the most
  const SHEEP_HOPS = 0.35; // chance for a little hop out of sheer joy
  const HOP_HEIGHT = 20; // pixels
  const PUFFED_SECONDS = 1.2; // she stops and swells up before the bang

  // Throws a bomb when the button is pressed, moves all of them, and lets them go off.
  // Emits throw, blast, blown, sheepJump, baa and noBombs.
  function bombSystem(shift) {
    const { economy, miner } = shift;
    const { use, switchBomb } = miner.controls;
    if (switchBomb) {
      chooseNext(shift);
    }
    if (use && !inLift(shift, miner) && miner.walker.stun === 0 && !miner.stunt && Object.keys(shift.bombs).length) {
      throwBomb(shift, economy.chosenBomb);
    }
    for (const entity of shift.entities.with("bomb")) {
      const { bomb } = entity;
      bomb.fuse -= STEP;
      if (entity.sheep) {
        wander(shift, entity);
      } else if (!bomb.stuck) {
        fly(shift.mine, entity);
      }
    }
    // Apart from moving them, because a blast shortens the fuses of others.
    for (const entity of shift.entities.with("bomb").filter(({ bomb }) => bomb.fuse <= 0)) {
      goOff(shift, entity);
    }
  }

  // Puts the next kind that he still has on the button. Stays where it is if there is none.
  function chooseNext({ bombs, economy }) {
    const ids = Object.keys(bombs);
    const at = ids.indexOf(economy.chosenBomb);
    const next = ids.map((_, index) => ids[(at + 1 + index) % ids.length]).find((id) => bombs[id] > 0);
    economy.chosenBomb = next ?? economy.chosenBomb;
  }

  function throwBomb(shift, id) {
    const { bombs, economy, miner } = shift;
    if (!bombs[id]) {
      shift.emit("noBombs", centreOf(miner));
      return;
    }
    const entity = addBomb(shift, id, centreOf(miner).x, miner.position.y + miner.size.height, Math.max(1, bombLevel(economy, id)));
    if (!entity) {
      shift.emit("notReady"); // no room for a sheep in here
      return;
    }
    const { aimX, aimY, moveX, moveY } = miner.controls;
    const [x, y] = Math.hypot(aimX, aimY) > 0.1 ? [aimX, aimY] : [moveX, moveY];
    const length = Math.hypot(x, y);
    const down = length > 0.3 && y > Math.abs(x);
    const up = length > 0.3 && -y > Math.abs(x);
    const side = Math.sign(x) || miner.walker.facing;
    if (entity.sheep) {
      entity.sheep.facing = side;
    } else if (!down) {
      entity.position.y -= 8; // from his hand
      entity.velocity.x = up ? side * 30 : side * THROW.along + miner.velocity.x * 0.5;
      entity.velocity.y = up ? -THROW.high : -THROW.up;
    }
    bombs[id] -= 1;
    economy.bombKnown = true; // only ends the hint on the display
    shift.emit("throw", { ...centreOf(entity), kind: id });
    if (bombs[id] === 0) {
      chooseNext(shift);
    }
  }

  // Lights a bomb with its feet at x, y. Returns it, or null where it does not fit.
  function addBomb(shift, kind, x, y, level = 1) {
    const { entities, mine } = shift;
    const { force, fuse, radius } = BOMBS[kind];
    const size = kind === "dolly" ? { ...SHEEP_SIZE } : { width: SIZE[kind], height: SIZE[kind] };
    const block = Math.floor(x / BLOCK) * BLOCK;
    const place = [x - size.width / 2, block + (BLOCK - size.width) / 2].map((left) => ({ x: left, y: y - size.height })).find((spot) => !overlapsRock(mine, spot, size));
    if (!place) {
      return null;
    }
    return entities.add({
      position: place, size, velocity: { x: 0, y: 0 }, contact: { grounded: false, climbsLedges: kind === "dolly", stepOffset: 0 },
      bomb: { kind, fuse, radius: radius(level) * BLOCK, force, stuck: false },
      ...(kind === "dolly" ? { sheep: { mood: "grazing", moodLeft: 0.3, facing: 1, walked: 0 } } : {}),
    });
  }

  function fly(mine, entity) {
    const { bomb, contact, position, velocity } = entity;
    velocity.y = Math.min(MAX_FALL, velocity.y + GRAVITY * STEP);
    const [speedX, speedY] = [velocity.x, velocity.y];
    moveSideways(mine, entity, velocity.x * STEP);
    const hitWall = speedX !== 0 && velocity.x === 0;
    moveVertically(mine, entity, velocity.y * STEP);
    const hitFloor = velocity.y === 0 && speedY !== 0;
    if (bomb.kind === "gum" && (hitWall || hitFloor)) {
      Object.assign(bomb, { stuck: true, side: hitWall ? Math.sign(speedX) : 0 });
      velocity.x = 0;
      return;
    }
    if (hitWall) {
      velocity.x = -speedX * BOUNCE;
    }
    if (hitFloor && Math.abs(speedY) > 90) {
      velocity.y = -speedY * BOUNCE;
    }
    if (contact.grounded) {
      velocity.x -= Math.sign(velocity.x) * Math.min(Math.abs(velocity.x), GROUND_DRAG * STEP);
    }
    position.x = Math.max(0, position.x);
  }

  // Dolly goes where she likes, leaps onto whatever is in her way, has a bite to eat in
  // between, and stops to think when it is nearly time.
  function wander(shift, entity) {
    const { mine, random } = shift;
    const { bomb, contact, position, sheep, velocity } = entity;
    if (bomb.fuse < PUFFED_SECONDS && sheep.mood !== "puffed") {
      sheep.mood = "puffed";
      shift.emit("puffed", centreOf(entity));
    }
    sheep.moodLeft -= STEP;
    if (sheep.mood !== "puffed" && sheep.moodLeft <= 0 && contact.grounded) {
      if (sheep.mood === "walking") {
        Object.assign(sheep, { mood: "grazing", moodLeft: random.between(...SHEEP_GRAZES) });
        shift.emit("baa", centreOf(entity));
      } else {
        Object.assign(sheep, { mood: "walking", moodLeft: random.between(...SHEEP_WALKS), facing: random.pick([-1, 1]) });
        if (random.next() < SHEEP_HOPS) {
          leap(shift, entity, HOP_HEIGHT);
        }
      }
    }
    const walking = sheep.mood === "walking";
    if (walking && contact.grounded && pressesRock(mine, entity, sheep.facing)) {
      const height = ledgeAhead(mine, entity);
      if (height) {
        leap(shift, entity, height + 10);
      } else {
        sheep.facing *= -1;
      }
    }
    if (walking || !contact.grounded) {
      velocity.x = sheep.mood === "puffed" ? 0 : sheep.facing * SHEEP_SPEED;
    } else {
      velocity.x = 0;
    }
    velocity.y = Math.min(MAX_FALL, velocity.y + GRAVITY * STEP);
    const before = position.x;
    moveSideways(mine, entity, velocity.x * STEP);
    moveVertically(mine, entity, velocity.y * STEP);
    contact.stepOffset = Math.max(0, contact.stepOffset - 160 * STEP);
    sheep.walked += Math.abs(position.x - before);
  }

  // How many pixels up the ledge in front of her is, with room to stand on it and to get
  // there. 0 if it is too high, even for her.
  function ledgeAhead(mine, { position, size, sheep }) {
    const feet = position.y + size.height;
    for (let height = BLOCK / 2; height <= SHEEP_LEAPS * BLOCK; height += BLOCK / 2) {
      const top = Math.round((feet - height) / (BLOCK / 2)) * (BLOCK / 2) - size.height;
      if (overlapsRock(mine, { x: position.x, y: top - 6 }, size)) {
        return 0; // the ceiling is in the way
      }
      if (!overlapsRock(mine, { x: position.x + sheep.facing * 6, y: top - 1 }, size)) {
        return feet - size.height - top;
      }
    }
    return 0;
  }

  function leap(shift, entity, height) {
    entity.velocity.y = -Math.sqrt(2 * GRAVITY * height);
    entity.contact.grounded = false;
    shift.emit("sheepJump", centreOf(entity));
  }

  function goOff(shift, entity) {
    const { economy, entities, random } = shift;
    const { bomb } = entity;
    const at = centreOf(entity);
    entities.remove(entity);
    hitCircle(shift, at, bomb.radius, bomb.force, "bomb");
    shift.emit("blast", { ...at, radius: bomb.radius, kind: bomb.kind });
    if (bomb.kind === "melon") {
      for (let slice = 0; slice < BOMBS.melon.slices; slice += 1) {
        entities.add({
          position: { x: at.x - SIZE.slice / 2, y: at.y - SIZE.slice / 2 }, size: { width: SIZE.slice, height: SIZE.slice },
          velocity: { x: ((slice / (BOMBS.melon.slices - 1)) * 2 - 1) * SLICE.along, y: -random.between(...SLICE.up) },
          contact: { grounded: false, climbsLedges: false, stepOffset: 0 },
          bomb: { kind: "slice", fuse: random.between(...SLICE.fuse), radius: SLICE.radius * BLOCK, force: bomb.force, stuck: false },
        });
      }
    }
    const reaches = (other, extra = 0) => {
      const { x, y } = other.size ? centreOf(other) : other.position;
      return Math.hypot(x - at.x, y - at.y) < bomb.radius + extra;
    };
    // Slices are born in the melon's blast, so they do not count.
    for (const other of entities.with("bomb").filter((candidate) => candidate.bomb.kind !== "slice" && reaches(candidate))) {
      other.bomb.fuse = Math.min(other.bomb.fuse, CHAIN_FUSE);
    }
    entities.with("grub").filter((grub) => reaches(grub)).forEach((grub) => strikeGrub(shift, grub, Infinity));
    entities.with("monster").filter((monster) => reaches(monster)).forEach((monster) => PocketMiner.strikeMonster(shift, monster, Infinity));
    const power = digPower(economy) * bomb.force;
    entities.with("boss").filter((boss) => reaches(boss, 30)).forEach((boss) => strikeBoss(shift, boss, power));
    for (const chest of entities.with("treasure").filter((candidate) => reaches(candidate))) {
      if (chest.treasure.chest.kind !== "gold" || !shift.choice) { // only one can be chosen from at a time
        strikeChest(shift, chest, Infinity);
      }
    }
    for (const { position, bailiff } of entities.with("bailiff").filter((candidate) => reaches(candidate, 20))) {
      shift.emit("bailiffScared", { ...position });
      position.x += (Math.sign(position.x - at.x) || 1) * BAILIFF_FLIES;
      bailiff.gloating = BAILIFF_SITS;
    }
    if (reaches(shift.miner, BLOWN.reach) && !inLift(shift, shift.miner)) {
      blowHimAway(shift, at);
    }
  }

  function blowHimAway(shift, at) {
    const { miner } = shift;
    const { x, y } = centreOf(miner);
    miner.velocity.x = Math.max(-1, Math.min(1, (x - at.x) / 24)) * BLOWN.along;
    miner.velocity.y = -BLOWN.up;
    Object.assign(miner.walker, { climbing: false, wall: 0, stun: BLOWN.stun, blown: true });
    miner.contact.grounded = false;
    shift.emit("blown", { x, y });
  }

  Object.assign(PocketMiner, { addBomb, bombSystem });
})();
