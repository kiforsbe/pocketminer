"use strict";

(() => {
  const { BLOCK, STEP, effectOf, overlapsRock } = PocketMiner;

  const LIFT_SPEED = 170;
  const UNLOAD_PER_SECOND = 26;

  const bagSize = (shift) => effectOf("bag", shift.economy.levels.bag);
  const bagCount = (bag) => Object.values(bag).reduce((sum, count) => sum + count, 0);

  function addToBag(shift, bag, ore, count = 1) {
    const taken = Math.min(count, bagSize(shift) - bagCount(bag));
    if (taken > 0) {
      bag[ore] = (bag[ore] ?? 0) + taken;
    }
    return taken;
  }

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

  function inShaft({ mine }, { position, size }) {
    const centre = position.x + size.width / 2;
    const left = mine.shaft.left * BLOCK;
    const feet = position.y + size.height;
    return centre > left && centre < left + mine.shaft.width * BLOCK && feet <= mine.shaftBottomRow() * BLOCK + 1;
  }

  function inLift(shift, entity) {
    const feet = entity.position.y + entity.size.height;
    return inShaft(shift, entity) && entity.contact.grounded && Math.abs(feet - shift.lift.floor) < 2;
  }

  function rideLift({ mine, lift }, { position, size }, direction) {
    const floor = Math.max(0, Math.min(mine.shaftBottomRow() * BLOCK, lift.floor + direction * LIFT_SPEED * STEP));
    if (!overlapsRock(mine, { x: position.x, y: floor - size.height }, size)) {
      lift.floor = floor;
      position.y = floor - size.height;
    }
  }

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
        const ore = Object.keys(entity.bag).find((name) => entity.bag[name] > 0);
        if (!ore) {
          break;
        }
        entity.bag[ore] -= 1;
        shift.delivered[ore] = (shift.delivered[ore] ?? 0) + 1;
        shift.emit("deliver", { ore, left: bagCount(entity.bag) });
      }
    }
  }

  Object.assign(PocketMiner, { inShaft, inLift, rideLift, bagSize, bagCount, addToBag, loseHalfTheBag, unloadSystem });
})();
