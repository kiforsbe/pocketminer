"use strict";

// The lift, and the bag that is emptied into it. The shaft is the open column in
// the middle of the mine; the lift is the floor that travels in it. Being in the
// lift at the end of the shift is what counts as "home".
(() => {
  const { BLOCK, STEP, deedEffect, effectOf, overlapsRock } = PocketMiner;

  const LIFT_SPEED = 170; // pixels per second
  const UNLOAD_PER_SECOND = 26; // nuggets, at the least

  // How many nuggets fit, and how many are in there.
  const bagSize = (shift) => effectOf("bag", shift.economy.levels.bag);
  const bagCount = (bag) => Object.values(bag).reduce((sum, count) => sum + count, 0);

  // Puts in as many as fit and returns how many that was.
  function addToBag(shift, bag, ore, count = 1) {
    const taken = Math.min(count, bagSize(shift) - bagCount(bag));
    if (taken > 0) {
      bag[ore] = (bag[ore] ?? 0) + taken;
    }
    return taken;
  }

  // Takes half, rounded up, and returns how many. The ore picked up first goes first.
  function loseHalfTheBag(bag) {
    const lost = Math.ceil(bagCount(bag) / 2);
    let toLose = lost;
    for (const ore of Object.keys(bag)) {
      const taken = Math.min(bag[ore], toLose);
      bag[ore] -= taken;
      toLose -= taken;
    }
    return lost;
  }

  // In the open shaft, whether on the lift or not.
  function inShaft({ mine }, { position, size }) {
    const centre = position.x + size.width / 2;
    const left = mine.shaft.left * BLOCK;
    const feet = position.y + size.height;
    return centre > left && centre < left + mine.shaft.width * BLOCK && feet <= mine.shaftBottomRow() * BLOCK + 1;
  }

  // Standing on the lift's floor.
  function inLift(shift, entity) {
    const feet = entity.position.y + entity.size.height;
    return inShaft(shift, entity) && entity.contact.grounded && Math.abs(feet - shift.lift.floor) < 2;
  }

  // Moves the lift with its passenger, direction -1 is up. It stays between the
  // surface and the bottom of the shaft.
  function rideLift({ mine, lift }, { position, size }, direction) {
    const floor = Math.max(0, Math.min(mine.shaftBottomRow() * BLOCK, lift.floor + direction * LIFT_SPEED * STEP));
    if (!overlapsRock(mine, { x: position.x, y: floor - size.height }, size)) {
      lift.floor = floor;
      position.y = floor - size.height;
    }
  }

  // Moves one nugget from the bag to what is safe. Returns its ore, or null if there was
  // none. Both ways out of the bag use this, so nothing can be counted twice.
  function deliverOne(shift, bag) {
    const ore = Object.keys(bag).find((name) => bag[name] > 0);
    if (!ore) {
      return null;
    }
    bag[ore] -= 1;
    shift.delivered[ore] = (shift.delivered[ore] ?? 0) + 1;
    return ore;
  }

  // Empties the bag into `delivered` one nugget at a time, so it can be heard.
  function unloadSystem(shift) {
    for (const entity of shift.entities.with("bag", "contact")) {
      if (!inLift(shift, entity) || bagCount(entity.bag) === 0) {
        shift.lift.unloading = 0;
        continue;
      }
      // A bigger bag empties faster, so waiting never gets boring.
      shift.lift.unloading += STEP * Math.max(UNLOAD_PER_SECOND, bagSize(shift) / 1.5);
      while (shift.lift.unloading >= 1) {
        shift.lift.unloading -= 1;
        const ore = deliverOne(shift, entity.bag);
        if (!ore) {
          break;
        }
        shift.emit("deliver", { ore, left: bagCount(entity.bag) });
      }
    }
  }

  // The pneumatic tube, a deed: sends nuggets from the bag to the lift, slowly but from
  // anywhere. Emits tube.
  function tubeSystem(shift) {
    const { miner, lift } = shift;
    const perSecond = deedEffect(shift.economy, "tube");
    if (perSecond === 0 || bagCount(miner.bag) === 0) {
      lift.tubing = 0;
      return;
    }
    lift.tubing += STEP * perSecond;
    while (lift.tubing >= 1) {
      lift.tubing -= 1;
      const ore = deliverOne(shift, miner.bag);
      if (ore) {
        shift.emit("tube", { ore, left: bagCount(miner.bag) });
      }
    }
  }

  Object.assign(PocketMiner, { inShaft, inLift, rideLift, bagSize, bagCount, addToBag, loseHalfTheBag, tubeSystem, unloadSystem });
})();
