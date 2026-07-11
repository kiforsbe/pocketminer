import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "../helpers/fakeWorld.js";
import { AttractAiController, createAttractAiController } from "../../src/ai/attractAiController.js";

const DT = 1 / 60;

function setup(map, playerOptions, gameState = { timeLeft: 120 }) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  const controller = createAttractAiController({ getGameState: () => gameState });
  controller.setSession({ world, template: { name: "Test" }, player });
  return { world, player, controller, gameState };
}

test("controller exposes the npc controller contract", () => {
  const controller = new AttractAiController({});
  for (const method of ["attachPlayer", "setSession", "reset", "update", "isDown", "wasPressed", "wasReleased", "getMovementVector", "getPointerWorld", "getMiningAimWorld", "getPlacementAimWorld", "getDebugSnapshot", "endFrame"]) {
    assert.equal(typeof controller[method], "function", `missing ${method}`);
  }
  assert.equal(controller.kind, "npc");
});

test("plans toward the only ore and emits movement", () => {
  const { world, player, controller } = setup([
    "....o",
    "#####",
  ], { column: 0, row: 0 });
  // several frames: flood completes, plan chosen, react delay elapses
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  assert.equal(controller.getMovementVector().x, 1);
  assert.ok(controller.isDown("right"));
  const snapshot = controller.getDebugSnapshot();
  assert.equal(snapshot.active, true);
  assert.equal(snapshot.plan.goal.column, 4);
});

test("pressed/released edges derive from actionsDown transitions", () => {
  const { world, player, controller } = setup([
    ".o",
    "##",
  ], { column: 0, row: 0 });
  let sawPressed = false;
  for (let i = 0; i < 60; i += 1) {
    controller.update(player, DT, world);
    if (controller.wasPressed("mine")) {
      sawPressed = true;
      break;
    }
    controller.endFrame();
  }
  assert.ok(sawPressed, "mine must register as pressed on its first frame");
});

test("mining the goal triggers a replan and trace records it", () => {
  const { world, player, controller } = setup([
    ".o..o",
    "#####",
  ], { column: 0, row: 0 });
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  world.setType(1, 0, "empty"); // goal mined externally
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  const snapshot = controller.getDebugSnapshot();
  assert.equal(snapshot.plan.goal.column, 4, "should retarget the remaining ore");
  const events = controller.trace.toJSON().events;
  assert.ok(events.some((event) => event.type === "plan"));
  assert.ok(events.some((event) => event.type === "replan"));
});

test("reset clears session and snapshot goes inactive", () => {
  const { world, player, controller } = setup([
    ".o",
    "##",
  ], { column: 0, row: 0 });
  controller.update(player, DT, world);
  controller.reset();
  assert.equal(controller.getDebugSnapshot().active, false);
  assert.equal(controller.getMovementVector().x, 0);
  // update after reset must not throw
  controller.update(null, DT, null);
});

test("trace begins a shift with grid snapshot on setSession", () => {
  const { controller } = setup([
    "..",
    "##",
  ], { column: 0, row: 0 });
  const json = controller.trace.toJSON();
  assert.equal(json.shift.columns, 2);
  assert.equal(json.shift.rows, 2);
  assert.ok(json.shift.gridRle.length > 0);
  assert.ok(json.shift.tileLegend);
});

test("replan starts a fresh flood from the current cell instead of reusing the stale one", () => {
  const { world, player, controller } = setup([
    ".o..o",
    "#####",
  ], { column: 0, row: 0 });
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  assert.equal(controller.getDebugSnapshot().plan.goal.column, 1, "closer ore should be the initial goal");

  world.setType(1, 0, "empty"); // goal mined externally -> forces a replan next frame
  controller.update(player, DT, world);
  controller.endFrame();

  const events = controller.trace.toJSON().events;
  assert.ok(events.some((event) => event.type === "replan"), "replan must be recorded on this frame");
  assert.equal(
    controller.planner.isFloodDone(),
    false,
    "a replan must start a fresh flood from the player's current cell immediately, not reuse the stale (up to 2.5s old) flood",
  );

  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  const snapshot = controller.getDebugSnapshot();
  assert.ok(snapshot.plan, "a fresh plan must be chosen once the new flood completes");
  assert.equal(snapshot.plan.goal.column, 4, "the remaining ore must become the new goal");
});

test("after mining a goal, the next plan waits for the drop-settle window", () => {
  const { world, player, controller } = setup([
    ".o..o",
    "#####",
  ], { column: 0, row: 0 });
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  assert.equal(controller.getDebugSnapshot().plan.goal.column, 1);

  world.setType(1, 0, "empty"); // goal mined
  // a few frames: replan fires, flood restarts, but the commit must hold
  for (let i = 0; i < 12; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  assert.equal(controller.getDebugSnapshot().plan, null, "plan commit must wait out the settle window");
  assert.ok(controller.planCommitDelayRemaining > 0);

  // after the window, the remaining ore is targeted
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  assert.equal(controller.getDebugSnapshot().plan.goal.column, 4);
});
