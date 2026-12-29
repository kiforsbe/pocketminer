// Grubs: crawling, eating and popping.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { Mine, GRUB_BONUS, NO_CONTROLS, STEP, createEconomy, createGrub, createShift, grubSystem, popGrub, updateShift } = loadGame();

// A closed cave ten blocks wide in solid topsoil: columns 22 to 31, row 20.
function cave() {
  const mine = new Mine({ seed: 4 });
  for (let row = 18; row < 24; row += 1) {
    for (let column = 20; column < 34; column += 1) {
      mine.setBlock(column, row, { rock: 0 });
    }
  }
  for (let column = 22; column < 32; column += 1) {
    mine.quarters[mine.indexOf(column, 20)] = 0;
  }
  return mine;
}

// A shift with nothing in it but one grub.
function withGrub(mine, x) {
  const shift = createShift({ mine, economy: createEconomy(), seed: 1 });
  for (const grub of shift.entities.with("grub")) {
    shift.entities.remove(grub);
  }
  return { shift, grub: shift.entities.add(createGrub({ x, y: 21 * 32 - 20 })) };
}

test("a grub crawls along the floor, turns at walls and never enters rock", () => {
  const { shift, grub: { position, size, grub } } = withGrub(cave(), 24 * 32);
  const seen = new Set();
  for (let step = 0; step < 40 / STEP; step += 1) {
    grubSystem(shift);
    seen.add(grub.facing);
    assert.ok(position.x >= 22 * 32 - 0.01 && position.x + size.width <= 32 * 32 + 0.01, `x ${position.x}`);
    assert.equal(position.y + size.height, 21 * 32);
  }
  assert.deepEqual([...seen].sort(), [-1, 1]);
});

test("a grub eats ore beside it, and popping it gives the ore back with a bonus", () => {
  const mine = cave();
  mine.setBlock(32, 20, { rock: 0, ore: "copper" });
  const { shift, grub } = withGrub(mine, 30 * 32);
  for (let step = 0; step < 30 / STEP; step += 1) {
    grubSystem(shift);
  }
  const eaten = grub.grub.belly.length;
  assert.equal(eaten, 4, "it crawls in and finishes the block");
  const dropped = popGrub(grub);
  assert.equal(dropped.length, Math.ceil(eaten * GRUB_BONUS) + 1);
  assert.ok(dropped.every((ore) => ore === "copper"));
});

test("the pick hits a grub in front of the miner before the rock behind it", () => {
  const { shift } = withGrub(cave(), 26 * 32 + 20);
  shift.miner.position = { x: 26 * 32, y: 21 * 32 - shift.miner.size.height };
  const events = [];
  for (let step = 0; step < 4 / STEP; step += 1) {
    events.push(...updateShift(shift, { ...NO_CONTROLS, aimX: 1, dig: true }));
  }
  assert.ok(events.some((event) => event.type === "grubPop"));
  assert.equal(shift.entities.with("grub").length, 0);
});
