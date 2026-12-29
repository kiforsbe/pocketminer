// The picture must fill common screens with whole-number pixels and no gaps.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { fitPicture } = loadGame();

for (const [name, width, height, expected] of [
  ["small laptop", 1366, 768, { scale: 1, width: 1366, height: 768 }],
  ["1080p", 1920, 1080, { scale: 2, width: 960, height: 540 }],
  ["1440p", 2560, 1440, { scale: 3, width: 854, height: 480 }],
  ["ultrawide", 3440, 1440, { scale: 3, width: 1147, height: 480 }],
  ["4K", 3840, 2160, { scale: 4, width: 960, height: 540 }],
  ["tiny window", 400, 300, { scale: 1, width: 400, height: 300 }],
]) {
  test(`${name} is filled with whole-number pixels`, () => {
    const picture = fitPicture(width, height);
    assert.deepEqual(picture, expected);
    assert.ok(picture.width * picture.scale >= width && picture.height * picture.scale >= height, "no gap at the edges");
  });
}
