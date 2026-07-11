import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "../helpers/fakeWorld.js";
import { AttractAiWorldModel, CHEST_TARGET_VALUE } from "../../src/ai/attractAiWorldModel.js";

function buildModel(map, playerOptions) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  return { world, player, model: new AttractAiWorldModel({ world, player }) };
}

test("magma marks itself and a 1-tile buffer as danger", () => {
  const { model } = buildModel([
    ".....",
    "..M..",
    ".....",
  ]);
  assert.equal(model.isDanger(2, 1), true);
  assert.equal(model.isDanger(1, 0), true);
  assert.equal(model.isDanger(3, 2), true);
  assert.equal(model.isDanger(0, 0), false);
  assert.equal(model.isDanger(4, 2), false);
});

test("out-of-bounds cells are danger", () => {
  const { model } = buildModel(["..", ".."]);
  assert.equal(model.isDanger(-1, 0), true);
  assert.equal(model.isDanger(0, 99), true);
});

test("digging directly below magma is forbidden", () => {
  const { model } = buildModel([
    ".M.",
    "###",
    "###",
  ]);
  assert.equal(model.isDigForbidden(1, 1), true);
  assert.equal(Number.isFinite(model.getDigSeconds(1, 1)), false);
  // outside the magma buffer, digging is allowed
  assert.equal(model.isDigForbidden(1, 2), false);
});

test("dig seconds derive from tile hp and player stats", () => {
  const { model } = buildModel([
    "...",
    "D..",
  ], { miningPower: 60 });
  // damagePerSwing = 60 * 1 * 0.18 = 10.8; dirt hp 24 -> 3 swings * 0.6s
  assert.ok(Math.abs(model.getDigSeconds(0, 1) - 1.8) < 1e-9);
  assert.equal(Number.isFinite(model.getDigSeconds(1, 1)), false); // empty is not diggable
});

test("open/support/standable classification treats platforms as passable support", () => {
  const { model } = buildModel([
    "...",
    ".P.",
    "#.#",
  ]);
  assert.equal(model.isOpen(1, 1), true); // platform is passable
  assert.equal(model.isSupport(1, 1), true); // and is support
  assert.equal(model.isStandable(1, 0), true); // standing on the platform
  assert.equal(model.isStandable(0, 1), true); // standing on stone
  assert.equal(model.isStandable(1, 2), false); // open but nothing below in bounds
});

test("value targets found for ore and chest; removed on tile change", () => {
  const { world, model } = buildModel([
    "o.C",
    "###",
  ]);
  const targets = [...model.getValueTargets()];
  assert.equal(targets.length, 2);
  const chest = targets.find((target) => target.column === 2);
  assert.equal(chest.value, CHEST_TARGET_VALUE);
  const coal = targets.find((target) => target.column === 0);
  assert.ok(coal.value > 0);

  world.setType(0, 0, "empty");
  model.handleTileChanged({ column: 0, row: 0, previousType: "coal", nextType: "empty" });
  assert.equal([...model.getValueTargets()].length, 1);
});

test("magma appearing via tile change extends the danger field", () => {
  const { model } = buildModel([
    "...",
    "...",
  ]);
  assert.equal(model.isDanger(1, 1), false);
  model.handleTileChanged({ column: 1, row: 1, previousType: "empty", nextType: "magma" });
  assert.equal(model.isDanger(0, 0), true);
  assert.equal(model.isDanger(1, 1), true);
});

test("taints expire after their duration", () => {
  const { model } = buildModel(["...", "###"]);
  model.addTaint(1, 0, 8);
  assert.equal(model.getTaintPenalty(1, 0), 8);
  model.update(9.9);
  assert.equal(model.getTaintPenalty(1, 0), 8);
  model.update(0.2);
  assert.equal(model.getTaintPenalty(1, 0), 0);
});
