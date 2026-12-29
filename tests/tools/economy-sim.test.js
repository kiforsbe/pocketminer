// Guards the pace of the whole game with the simulator: a second mine must feel fast.
// One seed only, because it plays about thirty shifts. For real tuning run the tool.

import test from "node:test";
import assert from "node:assert/strict";
import { playMines } from "../../tools/economy-sim.mjs";

test("the second mine is paid off much faster than the first, and the first sale buys a perk", () => {
  const [first, second] = playMines({ mines: 2, seed: 1 });
  assert.ok(first.shifts >= 10 && first.shifts <= 60, `first mine: ${first.shifts} shifts`);
  assert.ok(second.shifts <= first.shifts * 0.65, `${second.shifts} of ${first.shifts} shifts`);
  assert.ok(first.teeth >= 1 && first.bought !== "0/0/0/0/0/0");
  assert.ok(second.teeth > first.teeth);
});
