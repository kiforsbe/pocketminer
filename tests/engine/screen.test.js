// The picture has one of three normal shapes and always shows the same amount of mine.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { fitPicture } = loadGame();

for (const [name, window, picture, scale] of [
  ["720p", [1280, 720], [640, 360], 2],
  ["1080p", [1920, 1080], [640, 360], 3],
  ["1440p", [2560, 1440], [640, 360], 4],
  ["4K", [3840, 2160], [640, 360], 6],
  ["a 16:10 laptop", [1920, 1200], [640, 400], 3],
  ["an old 4:3 screen", [1280, 960], [640, 480], 2],
]) {
  test(`${name} is filled completely with whole pixels`, () => {
    const fit = fitPicture(...window);
    assert.deepEqual([fit.width, fit.height, fit.scale, fit.left, fit.top], [...picture, scale, 0, 0]);
  });
}

test("odd windows get the shape that fills most of them, centred between bars", () => {
  const wide = fitPicture(3440, 1440);
  assert.deepEqual([wide.width, wide.height], [640, 360]);
  assert.equal(wide.left, (3440 - 640 * 4) / 2);
  assert.equal(wide.top, 0);
  const tall = fitPicture(900, 1400);
  assert.deepEqual([tall.width, tall.height, tall.left], [640, 480, 0]);
  assert.ok(tall.top > 300);
  const nearlySquare = fitPicture(1202, 914);
  assert.equal(nearlySquare.height, 480);
  for (const fit of [wide, tall, nearlySquare]) {
    assert.ok(fit.left >= 0 && fit.top >= 0);
  }
});
