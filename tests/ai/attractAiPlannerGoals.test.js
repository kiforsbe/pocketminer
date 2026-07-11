import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "../helpers/fakeWorld.js";
import { AttractAiWorldModel } from "../../src/ai/attractAiWorldModel.js";
import { AttractAiPlanner, EDGE_KIND } from "../../src/ai/attractAiPlanner.js";

function plannerFor(map, start) {
  const world = new FakeWorld(map);
  const player = fakePlayer();
  const model = new AttractAiWorldModel({ world, player });
  const planner = new AttractAiPlanner({ model });
  planner.startFlood(start.column, start.row);
  while (!planner.stepFlood(50)) { /* flood */ }
  return { world, model, planner };
}

test("chooses the closer of two equal-value ores", () => {
  const { planner } = plannerFor([
    "o.....o",
    "#######",
  ], { column: 2, row: 0 });
  const plan = planner.choosePlan({});
  assert.ok(plan);
  assert.equal(plan.goal.column, 0);
  assert.ok(plan.candidates.length >= 2);
  assert.ok(plan.candidates[0].rate >= plan.candidates[1].rate);
});

test("prefers high value over slightly closer low value", () => {
  const { planner } = plannerFor([
    "o...g..",
    "#######",
  ], { column: 2, row: 0 });
  // gold (value 14) two tiles away beats coal (value 1) two tiles away
  const plan = planner.choosePlan({});
  assert.equal(plan.goal.column, 4);
});

test("plan ends with a step that mines the goal tile", () => {
  const { planner } = plannerFor([
    "..o",
    "###",
  ], { column: 0, row: 0 });
  const plan = planner.choosePlan({});
  const lastStep = plan.steps[plan.steps.length - 1];
  assert.equal(lastStep.kind, EDGE_KIND.DIG);
  assert.equal(lastStep.params.digColumn, 2);
  assert.equal(lastStep.params.digRow, 0);
});

test("ceiling ore is reachable via a mineOnly stance below it", () => {
  const { planner } = plannerFor([
    "#o#",
    "...",
    "...",
    "###",
  ], { column: 0, row: 2 });
  const plan = planner.choosePlan({});
  assert.ok(plan, "ceiling ore should be minable from the floor below");
  const lastStep = plan.steps[plan.steps.length - 1];
  assert.equal(lastStep.params?.mineOnly, true);
});

test("targets whose cost exceeds remaining time are excluded", () => {
  const { planner } = plannerFor([
    "......o",
    "#######",
  ], { column: 0, row: 0 });
  const plan = planner.choosePlan({ timeLeft: 3.5 }); // reach ~0.96s + dig, buffer 3s excludes it
  assert.equal(plan, null);
});

test("returns null when no value targets remain", () => {
  const { planner } = plannerFor([
    "...",
    "###",
  ], { column: 0, row: 0 });
  assert.equal(planner.choosePlan({}), null);
});

test("a stranded pickup in a walled-off pocket becomes a dig-to goal", () => {
  const world = new FakeWorld([
    "..D.",
    "####",
  ]);
  const player = fakePlayer({ column: 0, row: 0 });
  const model = new AttractAiWorldModel({ world, player });
  const gameState = { pickups: [{ transform: { x: 3 * 32 + 6, y: 6, width: 20, height: 20 }, massValue: 14 }] };
  const planner = new AttractAiPlanner({ model, getGameState: () => gameState });
  planner.startFlood(0, 0);
  while (!planner.stepFlood(50)) { /* flood */ }

  // no ore on the map: without the pickup there is nothing to plan for
  const plan = planner.choosePlan({});
  assert.ok(plan, "pickup must be plannable");
  assert.equal(plan.goal.kind, "pickup");
  assert.equal(plan.goal.column, 3);
  const lastStep = plan.steps[plan.steps.length - 1];
  assert.equal(lastStep.column, 3, "route must end in the pickup's cell");
  assert.ok(plan.steps.some((step) => step.kind === EDGE_KIND.DIG), "reaching it requires digging the wall");
});

test("fully enclosed ore cannot be stance-mined; it must be tunneled to", () => {
  // ore at (0,0) has no open face: (1,0) is solid, (0,1) is solid, others out of bounds
  const world = new FakeWorld([
    "g#.",
    "#..",
    "...",
    "###",
  ]);
  const player = fakePlayer({ column: 0, row: 2 });
  const model = new AttractAiWorldModel({ world, player });
  const planner = new AttractAiPlanner({ model });
  planner.startFlood(0, 2);
  while (!planner.stepFlood(50)) { /* flood */ }

  const plan = planner.choosePlan({});
  assert.ok(plan, "enclosed ore must still be reachable by tunneling");
  const lastStep = plan.steps[plan.steps.length - 1];
  assert.notEqual(lastStep.params?.mineOnly, true, "must not seal the drop in a rock pocket via stance-mining");
});

test("nearby drops are valued as one cluster (a crater full of small drops is worth the trip)", () => {
  const world = new FakeWorld([
    "..D..",
    "#####",
  ]);
  const player = fakePlayer({ column: 0, row: 0 });
  const model = new AttractAiWorldModel({ world, player });
  const gameState = { pickups: [
    { transform: { x: 3 * 32 + 6, y: 6, width: 20, height: 20 }, massValue: 2 },
    { transform: { x: 4 * 32 + 6, y: 6, width: 20, height: 20 }, massValue: 3 },
  ] };
  const planner = new AttractAiPlanner({ model, getGameState: () => gameState });
  planner.startFlood(0, 0);
  while (!planner.stepFlood(50)) { /* flood */ }

  const plan = planner.choosePlan({});
  assert.ok(plan);
  assert.equal(plan.goal.kind, "pickup");
  assert.equal(plan.goal.value, 5, "the visit is worth the whole cluster, not one drop");
});
