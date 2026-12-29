// Guards the pace of the whole game with the simulator: a second mine must feel fast.
// One seed only, because it plays about thirty shifts. For real tuning run the tool.

import test from "node:test";
import assert from "node:assert/strict";
import { playMines } from "../../tools/economy-sim.mjs";

test("the second mine is paid off much faster than the first, and every sale pays teeth worth having", () => {
  const [first, second] = playMines({ mines: 2, seed: 1 });
  assert.ok(first.shifts >= 10 && first.shifts <= 60, `first mine: ${first.shifts} shifts`);
  assert.ok(second.shifts <= first.shifts * 0.65, `${second.shifts} of ${first.shifts} shifts`);
  assert.ok(first.purchases[0] >= 1, "something to buy after the very first shift");
  assert.equal(first.layerAt.length, 3, "topsoil, shale and basalt");
  assert.ok(first.layerAt[1] >= 3 && first.layerAt[2] >= first.layerAt[1] + 3, `layers reached in shifts ${first.layerAt}`);
  // He may spend the first ones on big skills instead, so what counts is what they could buy.
  assert.ok(first.teeth >= 5, `${first.teeth} teeth for the first mine`);
  assert.notEqual(second.bought, "0/0/0/0/0/0", "perks after the second sale");
  assert.ok(second.teeth > first.teeth);
});
