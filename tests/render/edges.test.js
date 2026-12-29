import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

loadGame({ skip: ["src/main.js", ...["font", "panels", "chest", "relics", "skills", "hud", "map", "talking", "estate", "screens"].map((name) => `src/render/ui/${name}.js`)] });
const { EDGE_PERIOD, layerCoverage, oreLook, quarterShape } = globalThis.PocketMiner;

const NONE = { up: false, down: false, left: false, right: false };
const count = (shape) => shape.flat().filter(Boolean).length;

test("a quarter with rock on all sides is completely filled", () => {
  assert.equal(count(quarterShape(NONE, 0, 0)), 256);
});

test("two open sides round off the corner between them and leave the others alone", () => {
  const shape = quarterShape({ ...NONE, up: true, left: true }, 0, 0);
  assert.equal(shape[0][0], false);
  assert.equal(shape[1][1], false);
  assert.equal(shape[15][15], true);
});

test("neighbouring quarters meet without a step in the edge", () => {
  const surface = (shape, x) => shape.findIndex((row) => row[x]);
  for (let qx = 0; qx < EDGE_PERIOD; qx += 1) {
    const here = quarterShape({ ...NONE, up: true }, qx, 3);
    const next = quarterShape({ ...NONE, up: true }, qx + 1, 3);
    assert.ok(Math.abs(surface(here, 15) - surface(next, 0)) <= 1, `between ${qx} and ${qx + 1}`);
  }
});

test("floors stay flat enough to stand on and edges never eat deep into the rock", () => {
  for (let qx = 0; qx < EDGE_PERIOD; qx += 1) {
    const floor = quarterShape({ ...NONE, up: true }, qx, 0);
    assert.ok(floor[1].every(Boolean));
    const all = quarterShape({ up: true, down: true, left: true, right: true }, qx, qx);
    assert.ok(count(all) > 150, `${count(all)} of 256 pixels left`);
  }
});

test("a step between two rock types becomes a slope instead of a staircase", () => {
  // Rock 1 fills everything below a border that drops one block at column 1.
  const rockAt = (column, row) => Number(row >= (column < 1 ? 1 : 2));
  const covered = (x, y) => layerCoverage(rockAt, 1, x, y, () => 0) > 0.5;
  assert.equal(covered(8, 60), true);
  assert.equal(covered(56, 36), false);
  const borderAt = (x) => { let y = 0; while (!covered(x, y)) y += 1; return y; };
  for (let x = 1; x < 64; x += 1) {
    assert.ok(Math.abs(borderAt(x) - borderAt(x - 1)) <= 3, `jump at ${x}`);
  }
});

test("a vein ends in rounded corners and is filled in between", () => {
  const vein = (qx, qy) => qx >= 2 && qx < 6 && qy >= 2 && qy < 4; // two blocks side by side
  assert.deepEqual([[2, 2], [5, 2], [2, 3], [5, 3]].map(([qx, qy]) => oreLook(vein, qx, qy)), [4, 5, 6, 7]);
  assert.ok(oreLook(vein, 3, 2) < 4);
});
