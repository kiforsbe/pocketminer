// The picture must fill common screens with whole-number pixels and no gaps.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { fitPicture } = loadGame();

for (const [name, width, height, expected] of [
  ["small laptop", 1366, 768, { scale: 2, width: 683, height: 384 }],
  ["1080p", 1920, 1080, { scale: 3, width: 640, height: 360 }],
  ["1440p", 2560, 1440, { scale: 4, width: 640, height: 360 }],
  ["ultrawide", 3440, 1440, { scale: 4, width: 860, height: 360 }],
  ["4K", 3840, 2160, { scale: 6, width: 640, height: 360 }],
  ["1080p with browser toolbars", 1920, 940, { scale: 3, width: 640, height: 314 }],
  ["tiny window", 400, 300, { scale: 1, width: 400, height: 300 }],
]) {
  test(`${name} is filled with whole-number pixels`, () => {
    const picture = fitPicture(width, height);
    assert.deepEqual(picture, expected);
    assert.ok(picture.width * picture.scale >= width && picture.height * picture.scale >= height, "no gap at the edges");
  });
}
