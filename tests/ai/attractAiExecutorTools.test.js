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
  const executor = new AttractAiExecutor({
    model,
    getGameState: gameState ? () => gameState : null,
    pacing: { reactionDelaySeconds: 0, ...pacing },
  });
  const output = createAiOutput();
  return { world, player, model, executor, output };
}

function tick(executor, player, world, output, dt = DT) {
  resetAiOutput(output);
  return executor.update({ player, world, dt, output });
}

function makePlan(steps) {
  const last = steps[steps.length - 1];
  return { goal: { column: last.column, row: last.row, value: 1, kind: "coal" }, rate: 1, costSeconds: 1, steps, candidates: [] };
}

function digStep(column, row, seconds = 3) {
  return { column, row, kind: EDGE_KIND.DIG, seconds, params: { digColumn: column, digRow: row } };
}

test("platform climb: digs blocked cells above, then places, then jumps", () => {
  const gameState = { primaryTool: "platform", platformCharges: 3 };
  const { world, player, executor, output } = setup([
    "#D#",
    "#D#",
    "#.#",
    "###",
  ], { column: 1, row: 2 }, { gameState });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.PLATFORM,
    seconds: 3,
    params: { placeColumn: 1, placeRow: 1, mode: "climb" },
  }]));

  // phase 1: mine the cell that will hold the platform
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.PLATFORM);
  assert.ok(output.actions.has("mine"));
  assert.ok(Math.abs(output.pointerWorld.y - 48) < 1e-9); // row 1 center

  // open both cells, expect a placement attempt
  world.setType(1, 1, "empty");
  world.setType(1, 0, "empty");
  tick(executor, player, world, output);
  assert.ok(output.actions.has("placePlatform"));
  assert.ok(Math.abs(output.placementAimWorld.y - 48) < 1e-9);

  // platform appears -> jump
  world.setType(1, 1, "platform");
  tick(executor, player, world, output);
  assert.ok(output.actions.has("jump"));
});

test("platform placement uses placeBomb action when bomb is primary", () => {
  const gameState = { primaryTool: "bomb", platformCharges: 3 };
  const { world, player, executor, output } = setup([
    "...",
    "...",
    "#..",
  ], { column: 0, row: 1 }, { gameState });
  executor.setPlan(makePlan([{
    column: 1,
    row: 1,
    kind: EDGE_KIND.PLATFORM,
    seconds: 1.5,
    params: { placeColumn: 1, placeRow: 2, mode: "bridge" },
  }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("placeBomb"), "platform key is placeBomb when bomb is primary");
});

test("bomb tactic triggers on a long dig run, places, retreats, then requests replan", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 2, bombs: [] };
  const { world, player, executor, output } = setup([
    "..DDD.",
    "######",
  ], { column: 1, row: 0 }, {
    gameState,
    pacing: { bombMinDigSeconds: 4, bombWaitSeconds: 0.2, bombRetreatTiles: 1 },
  });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.BOMB_PLACE);
  assert.ok(output.actions.has("placeBomb"), "platform primary -> bomb key is placeBomb");
  assert.ok(output.placementAimWorld);

  // the bomb system "spawns" a bomb
  gameState.bombs.push({ transform: { column: 1, row: 0 } });
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.BOMB_RETREAT);
  assert.equal(output.movementX, -1, "retreats away from the dig direction");

  let reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output);
  }
  assert.equal(reason, "bomb-detonated");
});

test("bomb tactic does not trigger without charges or below the dig threshold", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 0, bombs: [] };
  const { world, player, executor, output } = setup([
    "..DDD.",
    "######",
  ], { column: 1, row: 0 }, { gameState });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.BOMB_PLACE);

  gameState.bombCharges = 2;
  executor.setPlan(makePlan([digStep(2, 0, 1)])); // 1s of digging, under threshold
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.BOMB_PLACE);
});

test("pickup nearby triggers a collect detour that steers toward it and times out (production gameState.pickups path)", () => {
  const gameState = { pickups: [{ transform: { x: 3 * 32, y: 8, width: 20 } }] };
  const { world, player, executor, output } = setup([
    "......",
    "######",
  ], { column: 1, row: 0 }, { pacing: { collectTimeoutSeconds: 0.2 }, gameState });
  executor.setPlan(makePlan([{ column: 0, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT);
  assert.equal(output.movementX, 1);

  let sawFollow = false;
  for (let i = 0; i < 30; i += 1) {
    tick(executor, player, world, output);
    if (executor.state !== EXEC_STATE.COLLECT) {
      sawFollow = true;
      break;
    }
  }
  assert.ok(sawFollow, "collect detour must time out and resume the plan");
});

test("pickup nearby triggers a collect detour via world.getEntities fallback when gameState has no pickups", () => {
  const { world, player, executor, output } = setup([
    "......",
    "######",
  ], { column: 1, row: 0 }, { pacing: { collectTimeoutSeconds: 0.2 } });
  world.entities.pickups = [{ transform: { x: 3 * 32, y: 8, width: 20 } }];
  executor.setPlan(makePlan([{ column: 0, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT);
  assert.equal(output.movementX, 1);

  let sawFollow = false;
  for (let i = 0; i < 30; i += 1) {
    tick(executor, player, world, output);
    if (executor.state !== EXEC_STATE.COLLECT) {
      sawFollow = true;
      break;
    }
  }
  assert.ok(sawFollow, "collect detour must time out and resume the plan");
});

test("bomb placement aborts after 3 failed attempts and applies the tactic cooldown", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 2, bombs: [] };
  const { world, player, executor, output } = setup([
    "..DDD.",
    "######",
  ], { column: 1, row: 0 }, {
    gameState,
    pacing: { bombMinDigSeconds: 4, bombRetrySeconds: 0.05, bombTacticCooldownSeconds: 3 },
  });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.BOMB_PLACE);
  // no bomb ever appears; run until the tactic gives up
  let sawAbort = false;
  for (let i = 0; i < 60; i += 1) {
    tick(executor, player, world, output);
    if (executor.state !== EXEC_STATE.BOMB_PLACE && executor.state !== EXEC_STATE.BOMB_RETREAT) {
      sawAbort = true;
      break;
    }
  }
  assert.ok(sawAbort, "3 failed placements must abort the bomb tactic");
  assert.equal(executor.bomb, null);
  assert.ok(executor.bombTacticCooldownRemaining > 0, "abort must start the tactic cooldown");
  // cooldown blocks an immediate re-trigger
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.BOMB_PLACE);
});

test("bomb retreat refuses to walk into a danger cell", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 2, bombs: [] };
  const { world, player, executor, output } = setup([
    "M.DDD.",
    "######",
  ], { column: 1, row: 0 }, {
    gameState,
    pacing: { bombMinDigSeconds: 4, bombWaitSeconds: 0.5, bombRetreatTiles: 3 },
  });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));
  tick(executor, player, world, output); // triggers BOMB_PLACE
  gameState.bombs.push({ transform: { column: 1, row: 0 } });
  tick(executor, player, world, output); // transitions to BOMB_RETREAT
  assert.equal(executor.state, EXEC_STATE.BOMB_RETREAT);
  // retreat direction is -1 (away from digs) but (0,0) is inside the magma buffer -> must stand still
  assert.equal(output.movementX, 0, "retreat must not step into the danger buffer");
});

test("collected pickup ends the detour immediately (production gameState.pickups path)", () => {
  const pickup = { transform: { x: 3 * 32, y: 8, width: 20 } };
  const gameState = { pickups: [pickup] };
  const { world, player, executor, output } = setup([
    "......",
    "######",
  ], { column: 1, row: 0 }, { gameState });
  executor.setPlan(makePlan([{ column: 0, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT);
  gameState.pickups = [];
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.COLLECT);
});

test("unreachable pickup is abandoned and blacklisted instead of re-locking forever", () => {
  const gameState = { pickups: [{ transform: { x: 4 * 32, y: 6, width: 20, height: 20 } }] };
  const { world, player, executor, output } = setup([
    "..D...",
    "######",
  ], { column: 1, row: 0 }, {
    gameState,
    pacing: { collectStuckAfterSeconds: 0.2, collectBlacklistSeconds: 5 },
  });
  executor.setPlan(makePlan([digStep(2, 0)]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT, "detour must start toward the pickup");

  // the player never moves (pinned against the dirt wall); the detour must give up
  let leftCollect = false;
  let relocked = false;
  let sawMine = false;
  for (let i = 0; i < 90; i += 1) {
    tick(executor, player, world, output);
    if (executor.state !== EXEC_STATE.COLLECT) {
      leftCollect = true;
    } else if (leftCollect) {
      relocked = true;
    }
    if (output.actions.has("mine")) {
      sawMine = true;
    }
  }
  assert.ok(leftCollect, "pinned detour must be abandoned");
  assert.equal(relocked, false, "abandoned pickup must not be re-acquired while blacklisted");
  assert.ok(sawMine, "plan mining must resume after the detour is abandoned");
  assert.equal(executor.collectBlacklist.size, 1);
});

test("pickup resting inside a solid tile is never targeted", () => {
  // pickup centered in the gold tile at (3,0)
  const gameState = { pickups: [{ transform: { x: 3 * 32 + 6, y: 6, width: 20, height: 20 } }] };
  const { world, player, executor, output } = setup([
    "..Dg..",
    "######",
  ], { column: 1, row: 0 }, { gameState });
  executor.setPlan(makePlan([digStep(2, 0)]));
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.COLLECT, "embedded pickup must be ignored by the scan");
  assert.ok(output.actions.has("mine"), "plan mining must proceed instead");
});

test("collect detour hops a 1-tile ledge to fetch a drop instead of waiting for magnetism", () => {
  // drop rests in the freshly mined cell one up and one right of the player
  const gameState = { pickups: [{ transform: { x: 38, y: 6, width: 20, height: 20 } }] };
  const { world, player, executor, output } = setup([
    "..",
    ".D",
    "##",
  ], { column: 0, row: 1 }, { gameState });
  executor.setPlan(makePlan([digStep(1, 1)]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT);
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT);
  assert.equal(output.movementX, 1, "must walk toward the drop");
  assert.ok(output.actions.has("jump"), "must hop the ledge rather than stand and wait");
});
