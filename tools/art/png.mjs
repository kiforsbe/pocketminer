// Full PNG decode (any filter, RGB/RGBA/palette 8-bit) and plain encode, for scratch processing.
import { inflateSync, deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

export function readPng(path) {
  const buf = readFileSync(path);
  let w = 0, h = 0, ct = 0, bd = 0, plte = null, trns = null;
  const idat = [];
  for (let at = 8; at < buf.length;) {
    const len = buf.readUInt32BE(at), type = buf.toString('ascii', at + 4, at + 8);
    const d = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; if (d[12]) throw new Error('interlaced'); }
    else if (type === 'PLTE') plte = d;
    else if (type === 'tRNS') trns = d;
    else if (type === 'IDAT') idat.push(d);
    at += 12 + len;
  }
  if (bd !== 8) throw new Error('bit depth ' + bd);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch, bpp = ch;
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = px.subarray(y * stride, (y + 1) * stride);
    const up = y ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0, b = up ? up[x] : 0, c = up && x >= bpp ? up[x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[x] = v & 255;
    }
  }
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    if (ct === 6) data.set(px.subarray(i * 4, i * 4 + 4), i * 4);
    else if (ct === 2) { data.set(px.subarray(i * 3, i * 3 + 3), i * 4); data[i * 4 + 3] = 255; }
    else if (ct === 3) { const k = px[i]; data.set(plte.subarray(k * 3, k * 3 + 3), i * 4); data[i * 4 + 3] = trns && k < trns.length ? trns[k] : 255; }
    else if (ct === 0) { data.fill(px[i], i * 4, i * 4 + 3); data[i * 4 + 3] = 255; }
    else if (ct === 4) { data.fill(px[i * 2], i * 4, i * 4 + 3); data[i * 4 + 3] = px[i * 2 + 1]; }
  }
  return { width: w, height: h, data };
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
export function writePng(path, { width, height, data }) {
  const ih = Buffer.alloc(13); ih.writeUInt32BE(width); ih.writeUInt32BE(height, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// Nearest-neighbour upscale, optionally on a checkerboard so alpha shows.
export function upscale(img, s, checker = true) {
  const out = { width: img.width * s, height: img.height * s, data: new Uint8ClampedArray(img.width * s * img.height * s * 4) };
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
    const si = ((y / s | 0) * img.width + (x / s | 0)) * 4, di = (y * out.width + x) * 4;
    const a = img.data[si + 3] / 255;
    const bg = checker ? ((((x >> 3) + (y >> 3)) & 1) ? 200 : 160) : 0;
    for (let c = 0; c < 3; c++) out.data[di + c] = Math.round(img.data[si + c] * a + bg * (1 - a));
    out.data[di + 3] = 255;
  }
  return out;
}
