// Turns a generated sprite sheet into real pixel art. See README.md.
// node import-sheet.mjs <in.png> <out.png> <columns>x<rows> <cellWidth>x<cellHeight> [colours=24] [key colour]
import { registerHooks } from "node:module";
import { clearBackground, cutFrames } from "./cutFrames.mjs";
import { readPng, writePng } from "./png.mjs";
import { squareGrid } from "./squareGrid.mjs";

// @xprite/pixelate 0.2.3 builds "/C:/..." file paths on Windows, so its worker never starts.
registerHooks({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (url.endsWith("/grid-ac-rl-consensus.js")) {
      loaded.source = String(loaded.source).replace(
        "decodeURIComponent(url.pathname) :",
        "decodeURIComponent(url.pathname).replace(/^\\/([A-Za-z]:)/, \"$1\") :",
      );
    }
    return loaded;
  },
});

const pair = (text) => text.split("x").map(Number);
const [source, target, layout, cell, colours = "24", key] = process.argv.slice(2);
if (!cell) {
  console.error("Usage: node import-sheet.mjs <in.png> <out.png> <columns>x<rows> <cellWidth>x<cellHeight> [colours] [key colour]");
  process.exit(1);
}

const pixelate = await import("@xprite/pixelate");
await pixelate.preloadWasm();
const background = key && [0, 2, 4].map((at) => Number.parseInt(key.slice(at, at + 2), 16));
const [columns, rows] = pair(layout);
const [cellWidth, cellHeight] = pair(cell);

const { width, height, data } = readPng(source);
const input = clearBackground({ width, height, data }, background);
if (input.data.every((value, index) => index % 4 !== 3 || value === 255)) {
  console.error("The image has no transparent background. Generate it again, or pass its flat background colour as the key.");
  process.exit(1);
}
const grid = pixelate.detectWithAlgorithm(input, pixelate.PixelationAlgorithm.Auto);
if (!grid.reliable) {
  console.error("No consistent pixel grid found. Generate the sheet again with a true-pixel reference image.");
  process.exit(1);
}
const art = pixelate.pixelateImage(input, {
  mode: pixelate.PixelationMode.RecoverGrid,
  grid: squareGrid(grid, input),
  colorPicker: pixelate.CellColorPicker.TwoStage,
  paletteSnap: { colors: Number(colours) },
});
const { image, frames } = cutFrames(clearBackground(art, background), { columns, rows, cellWidth, cellHeight });
writePng(target, image);
console.log(`${target}: ${frames.filter(Boolean).length} frames, sizes ${frames.map((f) => (f ? `${f.width}x${f.height}` : "empty")).join(" ")}`);
process.exit(0); // the grid detector leaves a worker running
