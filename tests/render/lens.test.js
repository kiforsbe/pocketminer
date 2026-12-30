// What the glass bends, as numbers. How it looks can only be judged in a browser.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { MONITORS, TUBES, MOST_HEATS, MOST_WAVES, CHOICES, Mine, createLens, oldScreen, throughGlass } = loadGame();
const VIEW = { x: 100, y: 500, width: 768, height: 432 };
const shiftIn = (mine) => ({ mine, miner: { position: { x: 400, y: 700 }, size: { width: 12, height: 26 } } });
const quiet = shiftIn(new Mine({ seed: 3 }));

test("a blast sends out a ring that grows, weakens and ends", () => {
  const lens = createLens();
  lens.react([{ type: "blast", x: 300, y: 600, radius: 60, kind: "dynamite" }]);
  lens.update(0.05);
  const [early] = lens.look(quiet, VIEW).waves;
  assert.deepEqual([early.x, early.y], [200, 100], "in pixels of the picture");
  lens.update(0.2);
  const [late] = lens.look(quiet, VIEW).waves;
  assert.ok(late.radius > early.radius && late.push < early.push && late.push > 0);
  lens.update(2);
  assert.deepEqual(lens.look(quiet, VIEW).waves, []);
});

test("digging bends nothing, and there are never more waves than the shader takes", () => {
  const lens = createLens();
  lens.react([{ type: "hit", x: 1, y: 1 }, { type: "break", x: 1, y: 1 }]);
  assert.equal(lens.look(quiet, VIEW).waves.length, 0);
  lens.react(Array.from({ length: 20 }, (_, x) => ({ type: "blast", x, y: 0, radius: 40 })));
  const { waves } = lens.look(quiet, VIEW);
  assert.equal(waves.length, MOST_WAVES);
  assert.equal(waves.at(-1).x, 19 - VIEW.x, "the newest stay");
});

test("a jolt splits the colours for a moment", () => {
  const lens = createLens();
  lens.react([{ type: "hurt", x: 0, y: 0 }]);
  assert.ok(lens.look(quiet, VIEW).split > 0);
  lens.update(1);
  assert.equal(lens.look(quiet, VIEW).split, 0);
});

test("a new shift starts calm", () => {
  const lens = createLens();
  lens.react([{ type: "hurt" }, { type: "crater", x: 0, y: 0 }]);
  lens.clear();
  const { waves, split } = lens.look(quiet, VIEW);
  assert.deepEqual([waves.length, split], [0, 0]);
});

test("the air is hot over the desert and over lava he has seen, and nowhere else", () => {
  const above = { ...VIEW, y: -200 };
  assert.equal(createLens().look(shiftIn(new Mine({ seed: 3, region: "desert" })), above).heats.length, 1);
  assert.equal(createLens().look(shiftIn(new Mine({ seed: 3, region: "desert" })), VIEW).heats.length, 0);
  assert.equal(createLens().look(quiet, above).heats.length, 0);

  const mine = new Mine({ seed: 3 });
  const pools = mine.decor.flat().filter(({ kind, hot }) => kind === "pool" && hot);
  assert.ok(pools.length > 0, "this seed has lava");
  const view = { ...VIEW, x: pools[0].column * 32 - 300, y: pools[0].row * 32 - 200 };
  assert.equal(createLens().look(shiftIn(mine), view).heats.length, 0, "not seen yet");
  pools.forEach(({ column, row }) => mine.look(column, row));
  const { heats } = createLens().look(shiftIn(mine), view);
  assert.ok(heats.length > 0 && heats.length <= MOST_HEATS);
  assert.ok(heats[0].width >= 64, "the pieces of a pool are one box");
});

test("the middle and the edges of the glass", () => {
  assert.deepEqual(throughGlass(0.5, 0.5, 0.5), { x: 0.5, y: 0.5 });
  assert.deepEqual(throughGlass(0.2, 0.9, 0), { x: 0.2, y: 0.9 });
  const corner = throughGlass(0.02, 0.02, 0.5);
  assert.ok(corner.x < 0.02 && corner.y < 0.02, "near a corner the picture is further out than it seems");
});

test("every old screen has its numbers", () => {
  assert.deepEqual([MONITORS.length, TUBES.length], [CHOICES.monitor.length, CHOICES.tube.length]);
  assert.equal(oldScreen(0, 1), null, "switched off is off, whatever the kind");
  for (const monitor of [1, 2, 3]) {
    const [flat, television] = [oldScreen(monitor, 0), oldScreen(monitor, 1)];
    assert.equal(flat.corner, 0);
    assert.ok(television.corner > 0 && television.curve > 0 && television.rim > flat.rim, "a television is never flat");
    assert.equal(television.lines, flat.lines, "the kind changes only the glass");
  }
});
