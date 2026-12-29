import test from "node:test";
import assert from "node:assert/strict";
import { squareGrid } from "../../tools/art/squareGrid.mjs";

const PITCH = 11;

// A checkerboard of 11-pixel blocks whose rows start 4 pixels down.
function checkerboard(columns, rows, top) {
  const width = columns * PITCH;
  const height = rows * PITCH;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dark = (Math.floor(x / PITCH) + Math.floor((y - top + PITCH) / PITCH)) % 2 === 0;
      data.set(dark ? [20, 20, 20, 255] : [230, 200, 150, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

const evenCuts = (size, count) => Array.from({ length: count + 1 }, (_, index) => Math.round((index * size) / count));

function gridFor(image, columns, rows) {
  return {
    width: columns, height: rows,
    cellWidth: image.width / columns, cellHeight: image.height / rows,
    offsetX: 0, offsetY: 0,
    cutsX: evenCuts(image.width, columns), cutsY: evenCuts(image.height, rows),
    reliable: true, placed: true,
  };
}

test("rows cut too finely are rebuilt with the column size, on the real row edges", () => {
  const image = checkerboard(20, 10, 4);
  const grid = squareGrid(gridFor(image, 20, 25), image);
  assert.deepEqual(grid.cutsX, evenCuts(image.width, 20));
  assert.deepEqual(grid.cutsY, [0, 4, 15, 26, 37, 48, 59, 70, 81, 92, 103, 110]);
  assert.equal(grid.height, 11);
});

test("columns cut too finely are rebuilt with the row size", () => {
  const image = checkerboard(20, 10, 0);
  const grid = squareGrid(gridFor(image, 45, 10), image);
  assert.deepEqual(grid.cutsX, evenCuts(image.width, 20));
  assert.equal(grid.width, 20);
});

test("a grid that is already square is left alone", () => {
  const image = checkerboard(20, 10, 0);
  const grid = gridFor(image, 20, 10);
  assert.equal(squareGrid(grid, image), grid);
});
