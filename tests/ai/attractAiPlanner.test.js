import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "../helpers/fakeWorld.js";
import { AttractAiWorldModel } from "../../src/ai/attractAiWorldModel.js";
import { AttractAiPlanner, EDGE_KIND } from "../../src/ai/attractAiPlanner.js";

function floodedPlanner(map, start, { gameState = null, playerOptions } = {}) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  const model = new AttractAiWorldModel({ world, player });
  const planner = new AttractAiPlanner({ model, getGameState: gameState ? () => gameState : null });
  planner.startFlood(start.column, start.row);
  while (!planner.stepFlood(50)) { /* flood to completion */ }
  return { world, model, planner };
}

test("walking along a floor costs walk seconds per tile", () => {
  const { planner } = floodedPlanner([
    ".....",
    "#####",
  ], { column: 0, row: 0 });
  const cost = planner.costTo(4, 0);
  assert.ok(Number.isFinite(cost));
  assert.ok(Math.abs(cost - 4 * (32 / 200)) < 1e-9);
});

test("digging through a wall is reachable and costs dig time", () => {
  const { planner } = floodedPlanner([
    "..D..",
    "#####",
  ], { column: 0, row: 0 });
  const cost = planner.costTo(4, 0);
  assert.ok(Number.isFinite(cost));
  assert.ok(cost > 1.8, `expected dig cost included, got ${cost}`); // dirt dig is 1.8s
  const path = planner.buildPath(4, 0);
  assert.ok(path.some((step) => step.kind === EDGE_KIND.DIG));
});

test("never digs a tile directly below magma", () => {
  const { planner } = floodedPlanner([
    ".M.",
    ".#.",
    ".#.",
    "###",
  ], { column: 0, row: 2 });
  // The column under the magma is unreachable by digging down through it
  assert.equal(Number.isFinite(planner.costTo(1, 1)), false);
});

test("cells inside the magma buffer are unreachable", () => {
  const { planner } = floodedPlanner([
    "....M",
    "#####",
  ], { column: 0, row: 0 });
  assert.ok(Number.isFinite(planner.costTo(2, 0)));
  assert.equal(Number.isFinite(planner.costTo(3, 0)), false); // buffer cell
});

test("fall edges land on the first support below", () => {
  const { planner } = floodedPlanner([
    "..",
    "#.",
    "#.",
    "##",
  ], { column: 0, row: 0 });
  const path = planner.buildPath(1, 2);
  assert.ok(path, "landing cell should be reachable");
  const fallStep = path.find((step) => step.kind === EDGE_KIND.FALL);
  assert.ok(fallStep);
  assert.equal(fallStep.column, 1);
  assert.equal(fallStep.row, 2);
});

test("jump-up reaches a 2-tile ledge", () => {
  const { planner } = floodedPlanner([
    "...",
    "..#",
    ".##",
    "###",
  ], { column: 0, row: 2 });
  // ledge top cell is (2,0), standing on (2,1)'s support
  const cost = planner.costTo(2, 0);
  assert.ok(Number.isFinite(cost));
  const path = planner.buildPath(2, 0);
  assert.ok(path.some((step) => step.kind === EDGE_KIND.JUMP || step.kind === EDGE_KIND.DIG));
});

test("platform climb ascends a vertical shaft when charges exist", () => {
  const gameState = { platformCharges: 3, platformCooldown: 0 };
  const { planner } = floodedPlanner([
    "#.#",
    "#.#",
    "#.#",
    "#.#",
    "###",
  ], { column: 1, row: 3 }, { gameState });
  const cost = planner.costTo(1, 1);
  assert.ok(Number.isFinite(cost), "shaft top should be reachable via platform climbs");
  const path = planner.buildPath(1, 1);
  assert.ok(path.some((step) => step.kind === EDGE_KIND.PLATFORM));
});

test("platform climb is unavailable with no charges and no cooldown ticking", () => {
  const gameState = { platformCharges: 0, platformCooldown: 0 };
  const { planner } = floodedPlanner([
    "#.#",
    "#.#",
    "#.#",
    "#.#",
    "###",
  ], { column: 1, row: 3 }, { gameState });
  assert.equal(Number.isFinite(planner.costTo(1, 1)), false);
});

test("taints add cost when the route must pass through the tainted cell", () => {
  // Same-row flat jumps (dy=0) never rise into the ceiling row, so a single tainted
  // column can be jumped clean over (max jump span is 3 tiles). Taint three
  // consecutive columns so no single jump (span <= 3) can clear the whole span
  // without landing on at least one tainted cell.
  const map = [
    "##########",
    "..........",
    "##########",
  ];
  const clean = floodedPlanner(map, { column: 0, row: 1 });
  const tainted = floodedPlanner(map, { column: 0, row: 1 });
  tainted.model.addTaint(4, 1, 8);
  tainted.model.addTaint(5, 1, 8);
  tainted.model.addTaint(6, 1, 8);
  tainted.planner.startFlood(0, 1);
  while (!tainted.planner.stepFlood(50)) { /* flood */ }
  assert.ok(Number.isFinite(clean.planner.costTo(9, 1)));
  assert.ok(tainted.planner.costTo(9, 1) > clean.planner.costTo(9, 1) + 7);
});

test("dig-down into a pre-existing shaft lands at the fall landing cell", () => {
  const { planner } = floodedPlanner([
    ".#",
    "D#",
    ".#",
    ".#",
    "##",
  ], { column: 0, row: 0 });
  // digging the dirt at (0,1) opens into an air shaft; the edge must land at (0,3)
  const cost = planner.costTo(0, 3);
  assert.ok(Number.isFinite(cost), "landing cell below the dug hole must be reachable");
  const path = planner.buildPath(0, 3);
  const digStep = path.find((step) => step.kind === EDGE_KIND.DIG);
  assert.ok(digStep);
  assert.equal(digStep.row, 3);
});
