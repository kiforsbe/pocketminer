import test from "node:test";
import assert from "node:assert/strict";
import { clearBackground, cutFrames } from "../../tools/art/cutFrames.mjs";

const MAGENTA = [255, 0, 255];
const RED = [200, 40, 40, 255];

function image(width, height, rects) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x, y, w, h, colour] of rects) {
    for (let row = y; row < y + h; row += 1) {
      for (let column = x; column < x + w; column += 1) {
        data.set(colour, (row * width + column) * 4);
      }
    }
  }
  return { width, height, data };
}

const pixel = (img, x, y) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

test("background and its tinted leftovers become fully transparent, art stays opaque", () => {
  const source = image(4, 1, [[0, 0, 1, 1, [255, 0, 255, 255]], [1, 0, 1, 1, [225, 30, 230, 255]], [2, 0, 1, 1, RED], [3, 0, 1, 1, [40, 40, 90, 120]]]);
  const result = clearBackground(source, MAGENTA);
  assert.deepEqual(pixel(result, 0, 0), [0, 0, 0, 0]);
  assert.deepEqual(pixel(result, 1, 0), [0, 0, 0, 0]);
  assert.deepEqual(pixel(result, 2, 0), RED);
  assert.deepEqual(pixel(result, 3, 0), [0, 0, 0, 0]);
});

test("frames keep their pixels, stand on the bottom row and line up on the head", () => {
  // Two 10x10 source boxes: same 4-wide head, but the second frame's foot sticks out and floats higher.
  const sheet = image(20, 10, [
    [3, 2, 4, 3, RED], [4, 5, 2, 4, RED],
    [12, 1, 4, 3, RED], [13, 4, 2, 4, RED], [15, 7, 4, 1, RED],
  ]);
  const { image: out, frames } = cutFrames(sheet, { columns: 2, rows: 1, cellWidth: 12, cellHeight: 8, headRows: 3 });
  assert.equal(out.width, 24);
  assert.deepEqual(frames.map((frame) => [frame.width, frame.height]), [[4, 7], [7, 7]]);
  for (const left of [0, 12]) {
    assert.deepEqual(pixel(out, left + 4, 1), RED, "head starts in the same place");
    assert.deepEqual(pixel(out, left + 7, 1), RED, "head ends in the same place");
    assert.equal(pixel(out, left + 8, 1)[3], 0);
    assert.deepEqual(pixel(out, left + 5, 7), RED, "feet stand on the bottom row");
  }
});

test("a frame too big for its cell is refused instead of squeezed", () => {
  const sheet = image(10, 10, [[1, 1, 8, 8, RED]]);
  assert.throws(() => cutFrames(sheet, { columns: 1, rows: 1, cellWidth: 6, cellHeight: 8 }), /8x8.*6x8/);
});

test("a set that cannot line up inside the cell is refused", () => {
  // Heads at opposite ends of two 9-wide bodies.
  const sheet = image(24, 10, [[1, 1, 3, 3, RED], [1, 4, 9, 4, RED], [19, 1, 3, 3, RED], [13, 4, 9, 4, RED]]);
  assert.throws(() => cutFrames(sheet, { columns: 2, rows: 1, cellWidth: 11, cellHeight: 8, headRows: 3 }), /outside/);
});

test("empty boxes are skipped", () => {
  const sheet = image(20, 10, [[2, 2, 4, 4, RED]]);
  assert.equal(cutFrames(sheet, { columns: 2, rows: 1, cellWidth: 8, cellHeight: 8 }).frames[1], null);
});

test("a long creature with its head at one end is moved over as a whole, heads still lined up", () => {
  // Heads (the tall 3-wide part) sit at the right end of a 10-wide and a 9-wide body.
  const sheet = image(24, 8, [
    [8, 1, 3, 3, RED], [1, 4, 10, 3, RED],
    [20, 1, 3, 3, RED], [14, 4, 9, 3, RED],
  ]);
  const { image: out } = cutFrames(sheet, { columns: 2, rows: 1, cellWidth: 12, cellHeight: 8, headRows: 3 });
  const headLeft = (cell) => [...Array(12).keys()].find((x) => pixel(out, cell * 12 + x, 2)[3] === 255);
  assert.equal(headLeft(0), headLeft(1));
  assert.equal(headLeft(0), 8);
});

test("without a key colour only transparency counts as background, so pink art survives", () => {
  const source = image(2, 1, [[0, 0, 1, 1, [255, 0, 255, 255]], [1, 0, 1, 1, [40, 40, 90, 120]]]);
  const result = clearBackground(source);
  assert.deepEqual(pixel(result, 0, 0), [255, 0, 255, 255]);
  assert.deepEqual(pixel(result, 1, 0), [0, 0, 0, 0]);
});
