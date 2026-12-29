// Lets the AI play whole shifts. This is the main guard for balance: if a new
// player can no longer earn enough, or upgrades stop paying off, it fails here.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { Mine, autopilotControls, bankHaul, createAutopilot, createEconomy, createShift, updateShift } = loadGame();

// Plays one shift to the end. travelled is in pixels, income in euros.
function playShift(mine, economy, seed) {
  const shift = createShift({ mine, economy, seed });
  const pilot = createAutopilot();
  let travelled = 0;
  while (!shift.over) {
    const { x, y } = shift.miner.position;
    updateShift(shift, autopilotControls(pilot, shift));
    travelled += Math.hypot(shift.miner.position.x - x, shift.miner.position.y - y);
  }
  return { ...shift.result, travelled, income: bankHaul(economy, shift.result.haul).total };
}

test("the AI miner digs up ore and usually makes it home", () => {
  const results = [];
  for (let seed = 1; seed <= 12; seed += 1) { // several mines, so one lucky or unlucky one decides nothing
    results.push(playShift(new Mine({ seed }), createEconomy(), seed));
  }
  const home = results.filter((result) => result.reason === "home").length;
  assert.ok(home >= 10, `home ${home} of 12`);
  for (const [index, result] of results.entries()) {
    assert.ok(result.income >= 10, `seed ${index + 1} earned ${result.income}`);
    assert.ok(result.travelled > 600, `seed ${index + 1} moved ${result.travelled}px`);
  }
});

test("upgrades clearly pay off for the same miner in the same mine", () => {
  const earn = (levels) => {
    let total = 0;
    for (let seed = 1; seed <= 5; seed += 1) {
      const economy = createEconomy();
      Object.assign(economy.levels, levels);
      total += playShift(new Mine({ seed }), economy, seed).income;
    }
    return total;
  };
  assert.ok(earn({ power: 10, speed: 8, bag: 10, value: 5 }) > earn({}) * 2);
});
