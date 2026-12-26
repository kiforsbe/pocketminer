import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MOTION_MAX_FALL_SPEED } from "../../src/core/ecsComponents.js";
import { Player } from "../../src/core/player.js";
import { World } from "../../src/core/world.js";
import { KinematicsSystem } from "../../src/systems/kinematicsSystem.js";

const DT = 1 / 60;

function createGroundedPlayer(jumpPower) {
  const kinematicsSystem = new KinematicsSystem();
  const world = new World({ seed: 42, kinematicsSystem });
  const keys = { jump: false };
  const controller = {
    isDown: () => false,
    wasPressed: (action) => action === "jump" && keys.jump,
  };
  const player = new Player({ ...world.getSpawnPosition(), bonuses: { jumpPower }, kinematicsSystem, controller });
  for (let frame = 0; frame < 60; frame += 1) {
    player.update(DT, world);
  }
  assert.equal(player.motion.grounded, true);
  return { player, world, keys };
}

function measureJump(jumpPower) {
  const { player, world, keys } = createGroundedPlayer(jumpPower);
  const startY = player.transform.y;
  let highestY = startY;
  let jumpsConsumed = 0;
  keys.jump = true;
  for (let frame = 0; frame < 120; frame += 1) {
    player.update(DT, world);
    keys.jump = false;
    highestY = Math.min(highestY, player.transform.y);
    jumpsConsumed += player.consumeJump() ? 1 : 0;
  }
  return { height: startY - highestY, jumpsConsumed };
}

test("jumpPower bonus raises jump height", () => {
  const base = measureJump(0).height;
  assert.ok(base > 60 && base < 80, `unexpected base height ${base}`);
  // height scales with the square of launch speed: 1.5^2 = 2.25
  assert.ok(measureJump(0.5).height > base * 2);
});

test("jump speed is capped so a jump cannot tunnel through a one-tile ceiling", () => {
  const { player } = createGroundedPlayer(5);
  assert.equal(player.getJumpSpeed(), DEFAULT_MOTION_MAX_FALL_SPEED);
});

test("consumeJump reports each jump exactly once so its sound plays once", () => {
  assert.equal(measureJump(0).jumpsConsumed, 1);
});

test("an unconsumed jump does not leak into a later frame", () => {
  const { player, world, keys } = createGroundedPlayer(0);
  keys.jump = true;
  player.update(DT, world);
  keys.jump = false;
  player.update(DT, world);
  assert.equal(player.consumeJump(), false);
});
