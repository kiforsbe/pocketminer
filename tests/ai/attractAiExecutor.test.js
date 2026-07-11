import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "../helpers/fakeWorld.js";
import { AttractAiWorldModel } from "../../src/ai/attractAiWorldModel.js";
import { EDGE_KIND } from "../../src/ai/attractAiPlanner.js";
import { AttractAiExecutor, EXEC_STATE, createAiOutput, resetAiOutput } from "../../src/ai/attractAiExecutor.js";

const DT = 1 / 60;

function setup(map, playerOptions, { pacing, gameState } = {}) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  const model = new AttractAiWorldModel({ world, player });
  const executor = new AttractAiExecutor({ model, pacing, getGameState: gameState ? () => gameState : null });
  const output = createAiOutput();
  return { world, player, model, executor, output };
}

function tick(executor, player, world, output, dt = DT) {
  resetAiOutput(output);
  return executor.update({ player, world, dt, output });
}

function makePlan(steps, goal = { column: steps.at(-1).column, row: steps.at(-1).row, value: 1, kind: "coal" }) {
  return { goal, rate: 1, costSeconds: 1, steps, candidates: [] };
}

test("react delay holds still, then walk step steers toward the target", () => {
  const { player, world, executor, output } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0.1 } });
  executor.setPlan(makePlan([{ column: 2, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  assert.equal(executor.state, EXEC_STATE.REACT);
  tick(executor, player, world, output);
  assert.equal(output.movementX, 0);
  for (let i = 0; i < 8; i += 1) {
    tick(executor, player, world, output);
  }
  assert.equal(output.movementX, 1);
  assert.equal(executor.state, EXEC_STATE.FOLLOW);
});

test("dig step within reach aims the pointer and mines", () => {
  const { player, world, executor, output } = setup([
    ".D..",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.DIG,
    seconds: 2,
    params: { digColumn: 1, digRow: 0 },
  }]));
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.DIG);
  assert.ok(output.actions.has("mine"));
  assert.equal(output.movementX, 0);
  assert.ok(Math.abs(output.pointerWorld.x - 48) < 1e-9); // center of column 1
});

test("mineOnly step completes when the tile opens without entering it", () => {
  const { player, world, executor, output } = setup([
    ".o",
    "##",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{
    column: 0,
    row: 0,
    kind: EDGE_KIND.DIG,
    seconds: 2,
    params: { digColumn: 1, digRow: 0, mineOnly: true },
  }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("mine"));
  world.setType(1, 0, "empty");
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "plan-completed");
});

test("jump step holds jump and steers", () => {
  const { player, world, executor, output } = setup([
    "...",
    "..#",
    "###",
  ], { column: 0, row: 1 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{ column: 2, row: 0, kind: EDGE_KIND.JUMP, seconds: 0.7, params: null }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("jump"));
  assert.equal(output.movementX, 1);
});

test("watchdog trips on no progress, taints the step cell, escalates to hard-reset", () => {
  const { player, world, executor, output, model } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0, stuckAfterSeconds: 0.2, hardResetTripCount: 3, hardResetWindowSeconds: 10 } });
  const plan = () => makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]);

  executor.setPlan(plan());
  let reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output); // player never moves
  }
  assert.equal(reason, "stuck");
  assert.ok(model.getTaintPenalty(3, 0) > 0);

  executor.setPlan(plan());
  reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output);
  }
  assert.equal(reason, "stuck");

  executor.setPlan(plan());
  reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output);
  }
  assert.equal(reason, "hard-reset");
});

test("steps complete as the player reaches each cell; finishing returns plan-completed", () => {
  const { player, world, executor, output } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([
    { column: 1, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null },
    { column: 2, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null },
  ]));
  tick(executor, player, world, output);
  assert.equal(executor.stepIndex, 0);
  player.transform.x = 1.5 * 32 - 11; // move center into column 1
  tick(executor, player, world, output);
  assert.equal(executor.stepIndex, 1);
  player.transform.x = 2.5 * 32 - 11;
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "plan-completed");
});

test("a step whose cell became danger invalidates the plan", () => {
  const { player, world, executor, output, model } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  world.setType(3, 0, "magma");
  model.handleTileChanged({ column: 3, row: 0, previousType: "empty", nextType: "magma" });
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "invalidated");
});

test("a walk step whose cell became solid invalidates the plan", () => {
  const { player, world, executor, output } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  world.setType(3, 0, "stone"); // terrain resettled into the planned route
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "invalidated");
});

test("dig watchdog trips when tile hp never decreases", () => {
  const { player, world, executor, output, model } = setup([
    ".D..",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0, digStuckAfterSeconds: 0.3 } });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.DIG,
    seconds: 2,
    params: { digColumn: 1, digRow: 0 },
  }]));
  let reason = null;
  for (let i = 0; i < 40 && !reason; i += 1) {
    reason = tick(executor, player, world, output); // nothing ever damages the tile
  }
  assert.equal(reason, "stuck");
  assert.ok(model.getTaintPenalty(1, 0) > 0);
});

test("platform watchdog trips after the placement timeout", () => {
  const gameState = { primaryTool: "platform", platformCharges: 0 };
  const { player, world, executor, output } = setup([
    "#.#",
    "#.#",
    "#.#",
    "###",
  ], { column: 1, row: 2 }, { pacing: { reactionDelaySeconds: 0, platformStuckAfterSeconds: 0.3 }, gameState });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.PLATFORM,
    seconds: 3,
    params: { placeColumn: 1, placeRow: 1, mode: "climb" },
  }]));
  let reason = null;
  for (let i = 0; i < 40 && !reason; i += 1) {
    reason = tick(executor, player, world, output); // no charges -> placement never succeeds
  }
  assert.equal(reason, "stuck");
});

test("dwell holds the same frame a dig completes and setPlan clears stale dwell", () => {
  const { player, world, executor, output } = setup([
    ".D..",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0, postBreakDwellSeconds: 0.2 } });
  executor.setPlan(makePlan([
    { column: 1, row: 0, kind: EDGE_KIND.DIG, seconds: 2, params: { digColumn: 1, digRow: 0 } },
    { column: 2, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null },
  ]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("mine"));
  // the dig completes: tile opens and the player is moved into the landing cell
  world.setType(1, 0, "empty");
  player.transform.x = 1.5 * 32 - 11;
  tick(executor, player, world, output);
  assert.equal(output.movementX, 0, "same-frame dwell must suppress driving the next step");
  assert.ok(executor.dwellRemaining > 0);
  // a fresh plan must not inherit the dwell
  executor.setPlan(makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  assert.equal(executor.dwellRemaining, 0);
});

test("reactive recovery hops a 1-tile ledge the plan did not encode", () => {
  const { player, world, executor, output } = setup([
    "....",
    "..#.",
    "####",
  ], { column: 1, row: 1 }, { pacing: { reactionDelaySeconds: 0 } });
  // walk step targets (3,1)... which is blocked by the ledge at (2,1); above it (2,0) is open
  executor.setPlan(makePlan([{ column: 3, row: 1, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  assert.equal(output.movementX, 1);
  assert.ok(output.actions.has("jump"), "must hop the unplanned ledge");
});

test("drop-through step invalidates when the player is not standing on the platform", () => {
  const { player, world, executor, output } = setup([
    ".",
    "#",
    ".",
    "#",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  // player stands on SOLID ground at (0,0), not a platform (row 1 is "#")
  executor.setPlan(makePlan([{
    column: 0,
    row: 2,
    kind: EDGE_KIND.FALL,
    seconds: 0.5,
    params: { dropThroughPlatform: true },
  }]));
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "invalidated");
  assert.equal(output.actions.has("dropPlatform"), false);
});

test("drop-through step drives dropPlatform when the player is actually on the platform", () => {
  const { player, world, executor, output } = setup([
    ".",
    "P",
    ".",
    "#",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  // player stands on a real PLATFORM at (0,0) (row 1 is "P")
  executor.setPlan(makePlan([{
    column: 0,
    row: 2,
    kind: EDGE_KIND.FALL,
    seconds: 0.5,
    params: { dropThroughPlatform: true },
  }]));
  const reason = tick(executor, player, world, output);
  assert.notEqual(reason, "invalidated");
  assert.ok(output.actions.has("dropPlatform"));
});

test("reactive recovery mines through an unplanned blocker when it cannot hop", () => {
  const { player, world, executor, output } = setup([
    "#..#",
    ".D..",
    "####",
  ], { column: 0, row: 1 }, { pacing: { reactionDelaySeconds: 0 } });
  // walk step targets (3,1); dirt at (1,1) blocks; ceiling at (0,0) prevents the hop
  // (hop needs (1,0) and (0,0) open — (0,0) is solid, so hop unavailable; dirt within reach -> mine)
  executor.setPlan(makePlan([{ column: 3, row: 1, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("mine"), "must chew through the blocker");
  assert.equal(output.movementX, 0);
});
