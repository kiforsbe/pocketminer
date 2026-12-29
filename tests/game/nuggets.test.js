// The path of a nugget from the wall into the bag.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { Mine, NO_CONTROLS, STEP, bagCount, createEconomy, createShift, dropNugget, updateShift } = loadGame();

// The miner stands in a flat tunnel; x and y is a spot two blocks to his right.
function tunnelWithOre() {
  const mine = new Mine({ seed: 4 });
  const { left } = mine.shaft;
  for (let column = left + 4; column < left + 14; column += 1) {
    mine.setBlock(column, 6, { rock: 0 });
    mine.setBlock(column, 7, { rock: 0 });
    mine.quarters[mine.indexOf(column, 6)] = 0;
  }
  const shift = createShift({ mine, economy: createEconomy(), seed: 3 });
  shift.miner.position = { x: (left + 6) * 32, y: 7 * 32 - 28 };
  return { shift, x: (left + 8) * 32, y: 6 * 32 + 16 };
}

test("ore hops out of the wall, tumbles, then floats into the bag", () => {
  const { shift, x, y } = tunnelWithOre();
  dropNugget(shift, "copper", x, y);
  const clump = shift.entities.first("nugget");
  let highest = y;
  let collectedAt = null;
  for (let time = 0; time < 3 && collectedAt === null; time += STEP) {
    const events = updateShift(shift, NO_CONTROLS);
    highest = Math.min(highest, clump.position.y);
    if (time < 0.4) {
      assert.equal(clump.nugget.floating, 0, "it tumbles first");
    }
    if (events.some((event) => event.type === "collect")) {
      collectedAt = time;
    }
  }
  assert.ok(highest < y - 5, "it pops up a little");
  assert.ok(collectedAt > 0.5 && collectedAt < 1.8, `collected after ${collectedAt} seconds`);
  assert.equal(bagCount(shift.miner.bag), 1);
});

test("with a full bag the ore stays on the ground", () => {
  const { shift, x, y } = tunnelWithOre();
  shift.miner.bag = { coal: 1000 };
  dropNugget(shift, "copper", x, y);
  for (let time = 0; time < 2; time += STEP) {
    updateShift(shift, NO_CONTROLS);
  }
  const clump = shift.entities.first("nugget");
  assert.ok(clump, "still there");
  assert.ok(clump.position.y > 6 * 32 + 20 && clump.position.y < 7 * 32, `lies at ${clump.position.y - 6 * 32}`);
});
