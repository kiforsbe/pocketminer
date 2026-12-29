import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

loadGame({ skip: ["src/main.js", ...["font", "panels", "chest", "relics", "skills", "hud", "map", "talking", "estate", "password", "screens"].map((name) => `src/render/ui/${name}.js`)] });
const { EDGE_PERIOD, layerCoverage, STONES, openStones, oreLumps, quarterShape } = globalThis.PocketMiner;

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

test("every block of ore can be seen: stones are missing in front of it, and more inside a vein", () => {
  for (const [region, stones] of Object.entries(STONES)) {
    for (let layer = 0; layer < 4; layer += 1) {
      const rockAt = () => layer;
      for (let place = 0; place < 40; place += 1) {
        const alone = (column, row) => (column === place && row === place * 3 ? "coal" : null);
        const seen = openStones(stones, rockAt, alone, place * 32 - 32, place * 96 - 32, 96).reduce((sum, { shape }) => sum + shape[2] * shape[3], 0);
        assert.ok(seen >= 60, `${seen} pixels of a block at ${place} in ${region}, layer ${layer}`);
      }
      const vein = (column, row) => (column >= 2 && column < 10 && row >= 2 && row < 10 ? "gold" : null);
      const all = openStones(stones, rockAt, () => "gold", 96, 96, 192).length;
      assert.ok(openStones(stones, rockAt, vein, 96, 96, 192).length > all * 0.9);
      assert.ok(openStones(stones, rockAt, vein, 360, 0, 200).length === 0, "nothing is open where no ore is near");
    }
  }
});

test("parts of the mine drawn at different times fit together", () => {
  const vein = (column, row) => (row === 3 && column > 5 && column < 11 ? "iron" : null);
  const near = (list, key) => list.filter(({ x }) => Math.abs(x - 256) < 9).map(key).sort();
  const lump = ({ x, y, look }) => `${x},${y},${look}`;
  assert.deepEqual(near(oreLumps(vein, 0, 0, 256), lump), near(oreLumps(vein, 256, 0, 256), lump));
  const crossing = (list) => list.filter(({ x, shape }) => x < 256 && x + shape[2] > 256).map(({ x, y }) => `${x},${y}`).sort();
  const open = (left) => crossing(openStones(STONES.grassland, () => 0, vein, left, 0, 256));
  assert.deepEqual(open(0), open(256));
});
