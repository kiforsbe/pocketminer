// How fast he gets about, and what boots and legs change about it.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { BLOCK, Mine, NO_CONTROLS, STEP, UPGRADES, createEconomy, createShift, updateShift } = loadGame();

// Pixels per second along a tunnel or up a ladder, with these levels and this much of a bag.
function speedOf(levels, { full = false, up = false } = {}) {
  const mine = new Mine({ seed: 4 });
  for (let row = 20; row <= 32; row += 1) {
    for (let column = 30; column <= 60; column += 1) {
      mine.setBlock(column, row, { rock: 0 });
      if (row === 30 || (column === 31 && row < 30 && row > 20)) {
        mine.quarters[mine.indexOf(column, row)] = 0;
      }
      if (column === 31 && row <= 30 && row > 20) {
        mine.ladders[mine.indexOf(column, row)] = 1;
      }
    }
  }
  const economy = createEconomy();
  Object.assign(economy.levels, levels);
  const shift = createShift({ mine, economy, seed: 1 });
  for (const kind of ["grub", "treasure", "boss"]) {
    shift.entities.with(kind).forEach((entity) => shift.entities.remove(entity));
  }
  shift.miner.position = { x: 31 * BLOCK + 10, y: 31 * BLOCK - shift.miner.size.height };
  shift.miner.bag = full ? { coal: 24 } : {};
  const run = (seconds) => {
    for (let time = 0; time < seconds; time += STEP) {
      updateShift(shift, { ...NO_CONTROLS, moveX: up ? 0 : 1, moveY: up ? -1 : 0 });
    }
  };
  run(0.6);
  const before = { ...shift.miner.position };
  run(1);
  return Math.hypot(shift.miner.position.x - before.x, shift.miner.position.y - before.y);
}

const near = (actual, wanted, what) => assert.ok(Math.abs(actual - wanted) < wanted * 0.03, `${what}: ${actual}, wanted ${wanted}`);

test("a full bag slows him down a little, and strong legs carry it away", () => {
  near(speedOf({}, { full: true }) / speedOf({}), 0.88, "at first");
  near(speedOf({ jump: 4 }, { full: true }) / speedOf({ jump: 4 }), 0.94, "halfway");
  near(speedOf({ jump: 8 }, { full: true }) / speedOf({ jump: 8 }), 1, "at level 8");
});

test("boots make him climb faster as well", () => {
  near(speedOf({}, { up: true }), 92, "without boots");
  near(speedOf({ boots: 10 }, { up: true }), 92 * 1.4, "at level 10");
});

test("the shop says what strong legs do about the load", () => {
  const { effect, show } = UPGRADES.jump;
  assert.match(show(effect(0)), /12%/);
  assert.match(show(effect(4)), /6%/);
  assert.match(show(effect(8)), /no bag too heavy/);
});
