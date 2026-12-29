"use strict";

// Small creatures that make the mine feel alive: bats, blobs, beetles, mice, worms,
// salamanders and jellies. They want nothing from him, cannot be hurt and never hurt
// him. They are there to look at, to startle, and in the case of blobs to step on.
//
// Component `critter`: { kind, mood, moodLeft: seconds, facing, walked: pixels, age, home:
// { x, y } for bats }. The dice are their own (`shift.critterRandom`), so they never change
// what the rules throw. Only those near the miner move.
(() => {
  const { BLOCK, GRAVITY, QUARTER, STEP, centreOf, createRandom, dropNugget, LAYER_ORES } = PocketMiner;

  // What lives in each layer; naming one twice makes it twice as common.
  const HOMES = Object.freeze([
    ["blob", "blob", "blob", "mouse", "beetle", "worm"],
    ["blob", "blob", "beetle", "beetle", "mouse"],
    ["blob", "salamander", "salamander", "beetle"],
    ["blob", "jelly", "jelly", "jelly"],
  ]);
  const KINDS = Object.freeze({
    blob: { width: 12, height: 9, speed: 9 },
    beetle: { width: 12, height: 8, speed: 26, flees: 70, shy: 3 * BLOCK },
    mouse: { width: 14, height: 9, speed: 34, flees: 118, shy: 4 * BLOCK },
    salamander: { width: 16, height: 8, speed: 18, flees: 60, shy: 2.5 * BLOCK },
    worm: { width: 10, height: 10, speed: 0, shy: 2 * BLOCK },
    jelly: { width: 12, height: 14, speed: 12, shy: 2 * BLOCK },
    bat: { width: 14, height: 12, speed: 84, shy: 3.5 * BLOCK },
  });
  const FLOOR_SHARE = 0.085; // of all open places with a floor
  const BAT_SHARE = 0.014; // of all open places with a ceiling; bats hang in groups
  const MOST = 170; // in one shift
  const AWAKE_RANGE = 24 * BLOCK; // further away nobody sees them, so they rest
  const FLAT_SECONDS = 3.5; // a blob stays a puddle for so long, and is not amused
  const BOUNCE = 150; // pixels per second, for whoever lands on one
  const BLOBS_FOR_A_PRIZE = 10;
  const NOISE_RANGE = 8 * BLOCK; // bats hear explosions from so far
  const FLIGHT_SECONDS = [5, 9];
  const LOUD = Object.freeze(["bang", "blast", "crater", "stuntGo", "bossLand", "siren"]);

  function spawnCritters(shift, seed) {
    const random = createRandom(seed * 31 + 77);
    shift.critterRandom = random;
    shift.squished = 0;
    const { mine } = shift;
    let left = MOST;
    for (let row = 3; row < mine.rows - 1; row += 1) {
      for (let column = 2; column < mine.columns - 2; column += 1) {
        const index = mine.indexOf(column, row);
        const inShaft = column >= mine.shaft.left - 1 && column <= mine.shaft.left + mine.shaft.width;
        if (mine.quarters[index] !== 0 || inShaft || left <= 0) {
          continue;
        }
        const layer = mine.rocks[index];
        if (mine.quarters[index + mine.columns] === 15 && random.next() < FLOOR_SHARE) {
          left -= 1;
          addCritter(shift, random.pick(HOMES[layer]), column * BLOCK + 16, (row + 1) * BLOCK, layer);
        }
        if (mine.quarters[index - mine.columns] === 15 && random.next() < BAT_SHARE) {
          for (let bat = 0; bat < random.whole(1, 3) && left > 0; bat += 1) {
            left -= 1;
            addCritter(shift, "bat", column * BLOCK + 6 + bat * 11, row * BLOCK + KINDS.bat.height, layer);
          }
        }
      }
    }
  }

  // x is the middle and y the feet, in pixels.
  function addCritter({ entities, critterRandom }, kind, x, y, layer = 0) {
    const { width, height } = KINDS[kind];
    const position = { x: x - width / 2, y: y - height };
    return entities.add({
      position, size: { width, height }, velocity: { x: 0, y: 0 },
      critter: { kind, layer, mood: kind === "bat" ? "asleep" : "calm", moodLeft: critterRandom.between(0, 3), facing: critterRandom.pick([-1, 1]), walked: 0, age: critterRandom.between(0, 5), home: { ...position } },
    });
  }

  const HOT_HOP = 290; // pixels per second
  // Lava costs a heart, and nobody stands still in it.
  function warmFeet(shift) {
    const { mine, miner } = shift;
    if (!miner.contact.grounded || PocketMiner.isFainting(shift)) {
      return;
    }
    const at = centreOf(miner);
    const [column, row] = [Math.floor(at.x / BLOCK), Math.floor((miner.position.y + miner.size.height - 2) / BLOCK)];
    if (mine.decor[row]?.some((thing) => thing.hot && thing.column === column && PocketMiner.decorHolds(mine, thing))) {
      miner.velocity.y = -HOT_HOP;
      miner.contact.grounded = false;
      miner.walker.blown = true; // no button cuts this jump short
      PocketMiner.hurt(shift, { x: at.x, by: "lava", push: 0 });
      shift.emit("hotFeet", { x: at.x, y: miner.position.y + miner.size.height });
    }
  }

  function critterSystem(shift) {
    warmFeet(shift);
    const him = centreOf(shift.miner);
    const noise = shift.events.find((event) => LOUD.includes(event.type));
    for (const entity of shift.entities.with("critter")) {
      const at = centreOf(entity);
      const [dx, dy] = [him.x - at.x, him.y - at.y];
      if (Math.abs(dx) > AWAKE_RANGE || Math.abs(dy) > AWAKE_RANGE) {
        continue;
      }
      entity.critter.age += STEP;
      entity.critter.moodLeft -= STEP;
      LIVES[entity.critter.kind](shift, entity, dx, dy, noise);
    }
  }

  const feel = (critter, mood, seconds) => Object.assign(critter, { mood, moodLeft: seconds });

  // Falls until there is rock below. Returns whether it stands.
  function stand({ mine }, { position, size, velocity }) {
    const feet = position.y + size.height;
    const below = mine.isSolid(Math.floor((position.x + size.width / 2) / QUARTER), Math.floor((feet + 1) / QUARTER));
    if (below) {
      velocity.y = 0;
      position.y = Math.floor((feet + 1) / QUARTER) * QUARTER - size.height;
      return true;
    }
    velocity.y = Math.min(300, velocity.y + GRAVITY * 0.6 * STEP);
    position.y += velocity.y * STEP;
    return false;
  }

  // Walks and turns around at walls and edges. Returns false when it had to turn.
  function walk({ mine }, { position, size, critter }, speed) {
    const x = position.x + critter.facing * speed * STEP;
    const front = critter.facing > 0 ? x + size.width : x;
    const qx = Math.floor(front / QUARTER);
    const feet = position.y + size.height;
    if (mine.isSolid(qx, Math.floor((feet - 2) / QUARTER)) || !mine.isSolid(qx, Math.floor((feet + 2) / QUARTER))) {
      critter.facing *= -1;
      return false;
    }
    position.x = x;
    critter.walked += speed * STEP;
    return true;
  }

  // Strolls and rests in turn, and runs from him when he comes close.
  function scurry(shift, entity, dx, dy) {
    const { critter } = entity;
    const { speed, flees, shy } = KINDS[critter.kind];
    if (!stand(shift, entity)) {
      return;
    }
    if (Math.abs(dx) < shy && Math.abs(dy) < BLOCK * 1.5 && critter.mood !== "cornered") {
      if (critter.mood !== "fleeing") {
        critter.facing = -Math.sign(dx) || 1;
        feel(critter, "fleeing", 1.2);
        shift.emit("scurry", { ...centreOf(entity), kind: critter.kind });
      }
    }
    if (critter.mood === "fleeing") {
      if (!walk(shift, entity, flees)) {
        feel(critter, "cornered", 1.5); // it has nowhere to go and hopes for the best
      } else if (critter.moodLeft <= 0) {
        feel(critter, "calm", shift.critterRandom.between(1, 3));
      }
      return;
    }
    if (critter.moodLeft <= 0) {
      const resting = critter.mood === "resting";
      feel(critter, resting ? "calm" : "resting", shift.critterRandom.between(1, 3.5));
      critter.facing = resting ? shift.critterRandom.pick([-1, 1]) : critter.facing;
    }
    if (critter.mood === "calm") {
      walk(shift, entity, speed);
    }
  }

  const LIVES = {
    // Crawls about. Whoever walks over one or lands on it hears "blob"; it lies flat for a
    // while, looks offended and gets up again.
    blob(shift, entity, dx, dy) {
      const { critter, position, size } = entity;
      if (critter.mood === "flat") {
        stand(shift, entity);
        if (critter.moodLeft <= 0) {
          feel(critter, "calm", 2);
          shift.emit("unsquish", centreOf(entity));
        }
        return;
      }
      if (!stand(shift, entity)) {
        return;
      }
      const { miner } = shift;
      const feet = miner.position.y + miner.size.height;
      const stepsOnIt = Math.abs(dx) < (size.width + miner.size.width) / 2 && feet > position.y + 2 && miner.position.y < position.y;
      if (!stepsOnIt) {
        walk(shift, entity, KINDS.blob.speed);
        return;
      }
      feel(critter, "flat", FLAT_SECONDS);
      shift.squished += 1;
      if (miner.velocity.y > 60) {
        miner.velocity.y = -BOUNCE;
        miner.contact.grounded = false;
      }
      const at = { x: position.x + size.width / 2, y: position.y + size.height };
      shift.emit("squish", { ...at, count: shift.squished });
      if (shift.squished % BLOBS_FOR_A_PRIZE === 0) {
        dropNugget(shift, LAYER_ORES[critter.layer].good, at.x, at.y - 10);
        shift.emit("squishPrize", { ...at, count: shift.squished });
      }
    },
    beetle: scurry,
    mouse: scurry,
    salamander: scurry,
    // Looks out of the ground, ducks when he comes near, and comes out again.
    worm(shift, { critter }, dx, dy) {
      const near = Math.hypot(dx, dy) < KINDS.worm.shy;
      if (near) {
        critter.mood = "hiding";
        critter.moodLeft = 1.5;
      } else if (critter.moodLeft <= 0) {
        feel(critter, critter.mood === "calm" ? "wiggling" : "calm", shift.critterRandom.between(1.5, 4));
      }
      critter.facing = Math.sign(dx) || 1; // it keeps an eye on him
    },
    // Floats on the spot and drifts away from him without hurry.
    jelly({ mine, critterRandom }, { critter, position, velocity }, dx, dy) {
      if (critter.moodLeft <= 0) {
        critter.moodLeft = critterRandom.between(2, 4);
        velocity.x = critterRandom.between(-1, 1) * KINDS.jelly.speed;
        velocity.y = critterRandom.between(-1, 1) * KINDS.jelly.speed * 0.6;
      }
      const near = Math.hypot(dx, dy) < KINDS.jelly.shy;
      const push = near ? -26 : 0;
      drift(mine, position, velocity.x + Math.sign(dx) * push, velocity.y + Math.sign(dy) * push * 0.6 + Math.sin(critter.age * 2.4) * 7);
    },
    bat(shift, entity, dx, dy, noise) {
      const { critter, position, velocity } = entity;
      const { critterRandom: random, mine } = shift;
      if (critter.mood === "asleep" || critter.mood === "peeking") {
        const near = Math.hypot(dx, dy) < KINDS.bat.shy;
        const heard = noise && (noise.x === undefined || Math.hypot(noise.x - position.x, noise.y - position.y) < NOISE_RANGE);
        const roof = mine.isSolid(Math.floor((critter.home.x + 7) / QUARTER), Math.floor((critter.home.y - 4) / QUARTER));
        if (near || heard || !roof) {
          feel(critter, "flying", random.between(...FLIGHT_SECONDS));
          velocity.x = -Math.sign(dx || 1) * random.between(40, 90);
          velocity.y = 60;
          shift.emit("batWakes", centreOf(entity));
        } else if (critter.moodLeft <= 0) {
          feel(critter, critter.mood === "asleep" ? "peeking" : "asleep", random.between(1, 5));
        }
        return;
      }
      fly(shift, entity);
    },
  };

  // Moves freely, but not into rock. Returns the axis that was blocked, or null.
  function drift(mine, position, speedX, speedY) {
    const x = position.x + speedX * STEP;
    const y = position.y + speedY * STEP;
    const free = (px, py) => !mine.isSolid(Math.floor((px + 7) / QUARTER), Math.floor((py + 6) / QUARTER));
    const [freeX, freeY] = [free(x, position.y), free(position.x, y)];
    position.x = freeX ? x : position.x;
    position.y = freeY ? y : position.y;
    return !freeX ? "x" : !freeY ? "y" : null;
  }

  // A restless zigzag. When a bat is tired it goes home and hangs itself up again; if home
  // is too far or gone, any ceiling will do.
  function fly(shift, { critter, position, velocity }) {
    const { critterRandom: random, mine } = shift;
    const tired = critter.moodLeft <= 0;
    const [homeX, homeY] = [critter.home.x - position.x, critter.home.y - position.y];
    if (tired && Math.hypot(homeX, homeY) < 6) {
      Object.assign(position, critter.home);
      feel(critter, "asleep", random.between(3, 8));
      return;
    }
    const wantsX = tired ? Math.sign(homeX) * 70 : Math.sin(critter.age * 1.7 + critter.home.x) * KINDS.bat.speed;
    const wantsY = tired ? Math.sign(homeY) * 55 : Math.cos(critter.age * 2.9 + critter.home.x) * 60;
    velocity.x += (wantsX + random.between(-60, 60) - velocity.x) * 0.08;
    velocity.y += (wantsY + random.between(-60, 60) - velocity.y) * 0.1;
    const hit = drift(mine, position, velocity.x, velocity.y);
    if (hit) {
      velocity[hit] *= -0.7;
      const underRoof = mine.isSolid(Math.floor((position.x + 7) / QUARTER), Math.floor((position.y - 8) / QUARTER));
      if (tired && underRoof) {
        const top = (Math.floor((position.y - 8) / QUARTER) + 1) * QUARTER;
        critter.home = { x: position.x, y: top };
        position.y = top;
        feel(critter, "asleep", random.between(3, 8));
      }
    }
    critter.facing = Math.sign(velocity.x) || critter.facing;
  }

  Object.assign(PocketMiner, { addCritter, critterSystem, spawnCritters });
})();
