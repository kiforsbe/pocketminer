// The picture has one of three normal shapes and always shows the same amount of mine.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { createScreen, fitPicture } = loadGame();

for (const [name, window, picture, scale] of [
  ["1080p", [1920, 1080], [768, 432], 2.5],
  ["1440p", [2560, 1440], [768, 432], 10 / 3],
  ["4K", [3840, 2160], [768, 432], 5],
  ["a 16:10 laptop", [1920, 1200], [768, 480], 2.5],
  ["an old 4:3 screen", [1920, 1440], [768, 576], 2.5],
]) {
  test(`${name} is filled completely`, () => {
    const fit = fitPicture(...window);
    assert.deepEqual([fit.width, fit.height, fit.scale, fit.left, fit.top], [...picture, scale, 0, 0]);
  });
}

test("odd windows get the shape that fills most of them, centred between bars", () => {
  const wide = fitPicture(3440, 1440);
  assert.deepEqual([wide.width, wide.height], [768, 432]);
  assert.equal(wide.left, (3440 - 2560) / 2);
  assert.equal(wide.top, 0);
  const tall = fitPicture(900, 1400);
  assert.deepEqual([tall.width / tall.height, tall.left], [1.6, 0]);
  assert.ok(tall.top > 300);
  const nearlySquare = fitPicture(1100, 1000);
  assert.equal(nearlySquare.width / nearlySquare.height, 1.6);
  for (const fit of [wide, tall, nearlySquare]) {
    assert.ok(fit.left >= 0 && fit.top >= 0);
  }
});

test("4:3 is only used in a window of that shape, not while resizing", () => {
  const shape = (...window) => { const { width, height } = fitPicture(...window); return width / height; };
  assert.equal(shape(1024, 768), 4 / 3);
  assert.equal(shape(1600, 1210), 4 / 3); // a few pixels off, like a maximised window
  for (const width of [900, 960, 1120, 1200, 1300]) {
    assert.ok(shape(width, 800) > 1.5, `${width} x 800`);
  }
});

test("without WebGL it is asked for once, and the picture is drawn plainly", () => {
  let asked = 0;
  const drawn = [];
  const context = (name) => new Proxy({}, { get: (_, key) => (key === "drawImage" ? () => drawn.push(name) : () => {}), set: () => true });
  const canvas = (name) => ({ width: 0, height: 0, getContext: (kind) => { asked += kind === "webgl2" ? 1 : 0; return kind === "2d" ? context(name) : null; } });
  globalThis.window = { innerWidth: 768, innerHeight: 432, devicePixelRatio: 1 };
  globalThis.document = { createElement: () => canvas("small") };
  const screen = createScreen(canvas("page"));
  assert.equal(screen.isPlain, false, "nobody has asked yet");
  for (let frame = 0; frame < 5; frame += 1) {
    screen.begin({ monitor: 3, tube: 1, soft: false, effects: true });
    assert.equal(screen.over(), screen.context, "the display goes straight onto the picture");
    screen.show(null);
  }
  assert.equal(asked, 1);
  assert.equal(screen.isPlain, true);
  assert.deepEqual(drawn, Array(5).fill("page"));
  assert.deepEqual(screen.toPicture(10, 20), { x: 10, y: 20 }, "and the mouse is not bent");
});
