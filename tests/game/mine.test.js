// Digging, the edges of the world, what every generated mine must offer, and
// saving. The numbers of the generator are guarded here.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { Mine, QUARTER, LAYERS } = loadGame();

test("a block breaks one quarter at a time and gives one nugget per ore quarter", () => {
  const mine = new Mine({ seed: 1, columns: 40, rows: 40 });
  mine.setBlock(5, 5, { rock: 0, ore: "coal" });
  assert.equal(mine.isSolid(10, 10), true);
  const hit = mine.hit(10, 10, 100000);
  assert.equal(hit.broken, true);
  assert.equal(hit.ore, "coal");
  assert.equal(mine.isSolid(10, 10), false);
  assert.equal(mine.isSolid(11, 10), true, "the other three quarters stay");
});

test("weak hits add up until the quarter breaks, and leftover power is reported", () => {
  const mine = new Mine({ seed: 1, columns: 40, rows: 40 });
  mine.setBlock(5, 5, { rock: 0 });
  const toughness = LAYERS[0].toughness;
  assert.equal(mine.hit(10, 10, toughness - 1).broken, false);
  const second = mine.hit(10, 10, 5);
  assert.equal(second.broken, true);
  assert.equal(second.leftover, 4);
});

test("the edges of the world cannot be dug", () => {
  const mine = new Mine({ seed: 1, columns: 40, rows: 40 });
  assert.equal(mine.isSolid(-1, 10), true);
  assert.equal(mine.hit(-1, 10, 1e9).broken, false);
  assert.equal(mine.isSolid(10, 80), true);
  assert.equal(mine.isSolid(10, -5), false, "open sky above the ground");
});

test("the same seed gives the same mine, and different seeds differ", () => {
  const rocks = (seed) => {
    const mine = new Mine({ seed });
    return mine.ores.join();
  };
  assert.equal(rocks(7), rocks(7));
  assert.notEqual(rocks(7), rocks(8));
});

// Twenty-five seeds, because a generator that fails sometimes still fails.
test("every mine has real caves, ore veins and an open lift shaft", () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    const mine = new Mine({ seed });
    assert.ok(mine.largestCave() >= 60, `seed ${seed}: largest cave ${mine.largestCave()}`);
    const oreShare = mine.ores.filter(Boolean).length / mine.ores.length;
    assert.ok(oreShare > 0.05 && oreShare < 0.2, `seed ${seed}: ore share ${oreShare}`);
    const coalNearSurface = mine.countOre("coal", { fromRow: 0, toRow: 14, near: 16 });
    assert.ok(coalNearSurface >= 12, `seed ${seed}: only ${coalNearSurface} coal blocks near the start`);
    for (let qy = 0; qy < mine.shaftBottomRow() * 2; qy += 1) {
      assert.equal(mine.isSolid(mine.shaft.left * 2, qy), false, `seed ${seed}: shaft blocked at ${qy}`);
    }
  }
});

test("a dug mine is the same after saving and loading", () => {
  const mine = new Mine({ seed: 3 });
  mine.hit(mine.shaft.left * 2 - 1, 20, 1e9);
  mine.liftStop = 2;
  mine.applyLiftStop();
  const copy = Mine.fromSave(JSON.parse(JSON.stringify(mine.toSave())));
  assert.equal(copy.isSolid(mine.shaft.left * 2 - 1, 20), false);
  assert.equal(copy.shaftBottomRow(), mine.shaftBottomRow());
  assert.deepEqual([...copy.quarters], [...mine.quarters]);
});

test("a quarter is 16 pixels", () => assert.equal(QUARTER, 16));
