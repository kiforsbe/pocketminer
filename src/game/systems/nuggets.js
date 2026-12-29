"use strict";

// Ore on its way from the wall to the bag. A nugget is worth one unit of ore.
// While it floats it passes through rock, so nothing can be lost in a corner.
(() => {
  const { GRAVITY, MAX_FALL, QUARTER, STEP, addToBag, bagCount, bagSize, centreOf } = PocketMiner;

  const NOTICE_DISTANCE = 92; // pixels; almost three blocks
  const TUMBLE_SECONDS = 0.42; // ore pops out and tumbles before it comes to you
  const FLOAT_SPEED = 40; // pixels per second at first
  const FLOAT_ACCELERATION = 420;
  const TURNING = 9; // how quickly it bends towards the miner
  const PICKUP_DISTANCE = 11; // pixels from the middle of the miner

  // Adds one nugget at x, y (pixels). It bursts softly out of the wall, towards the
  // miner and slightly up. Its component is { ore, age and floating in seconds, look:
  // which of the four pictures }.
  function dropNugget(shift, ore, x, y) {
    const { random, miner } = shift;
    const towards = Math.sign(centreOf(miner).x - x) || random.pick([-1, 1]);
    shift.entities.add({
      position: { x: x + random.between(-3, 3), y: y + random.between(-3, 3) },
      velocity: { x: towards * random.between(15, 75) + random.between(-20, 20), y: random.between(-200, -120) },
      nugget: { ore, age: 0, floating: 0, look: random.whole(0, 3) },
    });
  }

  // Moves every nugget and emits collect. A full bag attracts nothing, so the ore
  // waits on the ground until there is room again.
  function nuggetSystem(shift) {
    const collectors = shift.entities.with("bag").filter(({ bag }) => bagCount(bag) < bagSize(shift));
    const calls = PocketMiner.magnetFactor(shift); // read late: relics.js is loaded after this file
    for (const entity of shift.entities.with("nugget")) {
      const { nugget } = entity;
      nugget.age += STEP;
      const collector = nugget.age > TUMBLE_SECONDS ? collectors.find((candidate) => distanceTo(entity, candidate) < NOTICE_DISTANCE * calls) : null;
      if (!collector) {
        nugget.floating = 0;
        bounce(shift.mine, entity);
        continue;
      }
      floatTowards(entity, collector);
      if (distanceTo(entity, collector) < PICKUP_DISTANCE && addToBag(shift, collector.bag, nugget.ore)) {
        shift.entities.remove(entity);
        shift.emit("collect", { ore: nugget.ore, x: entity.position.x, y: entity.position.y, full: bagCount(collector.bag) >= bagSize(shift) });
      }
    }
  }

  // Slow at first, as if it hesitates, then faster and faster into the bag.
  function floatTowards(entity, collector) {
    const { position, velocity, nugget } = entity;
    nugget.floating += STEP;
    const { x, y } = centreOf(collector);
    const distance = distanceTo(entity, collector) || 1;
    const speed = FLOAT_SPEED + nugget.floating * nugget.floating * FLOAT_ACCELERATION + nugget.floating * 90;
    const turn = Math.min(1, TURNING * STEP * (1 + nugget.floating * 3));
    velocity.x += (((x - position.x) / distance) * speed - velocity.x) * turn;
    velocity.y += (((y - position.y) / distance) * speed - velocity.y) * turn;
    const step = Math.min(1, distance / (Math.hypot(velocity.x, velocity.y) * STEP || 1));
    position.x += velocity.x * STEP * step;
    position.y += velocity.y * STEP * step;
  }

  function distanceTo({ position }, collector) {
    const { x, y } = centreOf(collector);
    return Math.hypot(x - position.x, y - position.y);
  }

  // Loose ore falls a little slower than the miner and settles after a bounce or two.
  function bounce(mine, { position, velocity }) {
    velocity.y = Math.min(MAX_FALL, velocity.y + GRAVITY * 0.7 * STEP);
    const x = position.x + velocity.x * STEP;
    if (mine.isSolid(Math.floor(x / QUARTER), Math.floor(position.y / QUARTER))) {
      velocity.x *= -0.4;
    } else {
      position.x = x;
    }
    const y = position.y + velocity.y * STEP;
    if (mine.isSolid(Math.floor(position.x / QUARTER), Math.floor((y + 3) / QUARTER))) {
      velocity.y *= -0.3;
      velocity.x *= 0.7;
    } else {
      position.y = y;
    }
  }

  Object.assign(PocketMiner, { dropNugget, nuggetSystem });
})();
