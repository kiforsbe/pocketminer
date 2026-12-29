"use strict";

// The lift, and the bag that is emptied into it. The shaft is the open column in
// the middle of the mine; the lift is the floor that travels in it. Being in the
// lift at the end of the shift is what counts as "home".
(() => {
  const { BLOCK, STEP, approach, perkEffect, effectOf, overlapsRock } = PocketMiner;

  const LIFT_SPEED = 170; // pixels per second
  const LEVEL_SPEED = 60; // pixels per second
  const STEP_UP = 40; // pixels
  const PULL_IN = 2; // pixels per step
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

  const CAGE_HEIGHT = 44; // pixels above the lift's floor that belong to the cage

  // Standing on the lift or in the air inside its cage. There the shaft is no ladder:
  // up and down move the lift.
  function inCage(shift, entity) {
    const above = shift.lift.floor - (entity.position.y + entity.size.height);
    return inShaft(shift, entity) && above > -2 && above < CAGE_HEIGHT;
  }

  // Whoever still stands with one foot on the edge of the shaft is pulled in. Returns
  // whether that was needed.
  function pullInside({ mine }, { position, size }) {
    const left = mine.shaft.left * BLOCK;
    const inside = Math.max(left, Math.min(left + mine.shaft.width * BLOCK - size.width, position.x));
    const outside = inside !== position.x;
    position.x = approach(position.x, inside, PULL_IN);
    return outside;
  }

  // When nobody steers, the lift comes to rest level with the nearest row of blocks, so its
  // floor meets the tunnels. In between, he would walk against its edge or under it.
  function levelLift({ lift }, passenger) {
    const level = Math.round(lift.floor / BLOCK) * BLOCK;
    if (lift.floor !== level) {
      lift.floor = approach(lift.floor, level, LEVEL_SPEED * STEP);
      passenger.position.y = lift.floor - passenger.size.height;
    }
  }

  // Coming in a little below the lift's floor, he steps up onto it. The picture follows
  // smoothly, as with any ledge.
  function stepOntoLift(shift, { position, size, contact, velocity }) {
    const below = position.y + size.height - shift.lift.floor;
    if (below > 1 && below <= STEP_UP && !overlapsRock(shift.mine, { x: position.x, y: position.y - below }, size)) {
      position.y -= below;
      contact.stepOffset += below;
      velocity.y = 0;
    }
  }

  // Moves the lift with its passenger, direction -1 is up. It stays between the
  // surface and the bottom of the shaft.
  function rideLift(shift, entity, direction) {
    const { mine, lift } = shift;
    const { position, size } = entity;
    if (pullInside(shift, entity)) {
      return;
    }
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

  // In the lift, or beside a Revolving Door (doorknob.js is loaded after this file).
  // Empties the bag into `delivered` one nugget at a time, so it can be heard.
  function unloadSystem(shift) {
    for (const entity of shift.entities.with("bag", "contact")) {
      if (!(inLift(shift, entity) || PocketMiner.besideDoor(shift, entity)) || bagCount(entity.bag) === 0) {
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

  // The pneumatic tube, a perk: sends nuggets from the bag to the lift, slowly but from
  // anywhere. Emits tube.
  function tubeSystem(shift) {
    const { miner, lift } = shift;
    const perSecond = perkEffect(shift.economy, "tube");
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

  Object.assign(PocketMiner, { inCage, inShaft, inLift, levelLift, pullInside, stepOntoLift, rideLift, bagSize, bagCount, addToBag, loseHalfTheBag, tubeSystem, unloadSystem });
})();
