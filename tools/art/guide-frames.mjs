// node template.mjs <out.png> <cols> <rows> <cellW> <cellH> <scale> [gap]
// A layout guide to upload to ChatGPT: magenta canvas, one box per sprite cell
// (cellW x cellH art pixels, each `scale` screen px), with a faint pixel grid
// and a darker cell border, all close enough to magenta to key out as background.
// Prints the cell rectangles as JSON (screen px) for cutting the result.
import { writePng } from './png.mjs';
const [, , out, cols, rows, cw, ch, scale, gap = 40] = process.argv.map((v, i) => (i > 2 ? +v : v));
const W = cols * cw * scale + (cols + 1) * gap, H = rows * ch * scale + (rows + 1) * gap;
const data = new Uint8ClampedArray(W * H * 4);
const put = (x, y, c) => data.set(c, (y * W + x) * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, [255, 0, 255, 255]);
const cells = [];
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const x0 = gap + c * (cw * scale + gap), y0 = gap + r * (ch * scale + gap);
  cells.push({ x: x0, y: y0, w: cw * scale, h: ch * scale });
  for (let y = 0; y < ch * scale; y++) for (let x = 0; x < cw * scale; x++) {
    const border = x < 2 || y < 2 || x >= cw * scale - 2 || y >= ch * scale - 2;
    const line = x % scale === 0 || y % scale === 0;
    if (border) put(x0 + x, y0 + y, [150, 0, 150, 255]);
    else if (line) put(x0 + x, y0 + y, [225, 0, 225, 255]);
  }
}
writePng(out, { width: W, height: H, data });
console.log(JSON.stringify({ W, H, cells }));
