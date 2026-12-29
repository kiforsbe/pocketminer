"use strict";

// The shapes of rock edges: where rock meets open air, and where one kind of
// rock turns into another.
//
// Rock against air works like a "blob 47" tile set, but on 16x16 quarters.
// A blob set has 47 whole tiles because a 32x32 block can have that many
// combinations of open sides and corners. Here each quarter only looks at its
// own neighbours and picks an edge, a rounded outer corner or a filled inner
// corner. Four quarters together make every one of the 47 blocks, and also all
// half-broken blocks, which a set of whole tiles cannot show.
//
// Everything in this file is plain calculation without drawing, so it can be
// tested. src/render/terrain.js turns the shapes into pixels.
(() => {
  const { BLOCK, QUARTER } = PocketMiner;

  const EDGE_PERIOD = 4; // edges repeat after this many quarters, so pieces can be reused
  const LENGTH = EDGE_PERIOD * QUARTER;
  const CORNER = 6; // radius of a rounded outer corner, in pixels
  const FILLET = Object.freeze([4, 2, 1, 1]); // rock left in an inner corner, row by row

  // How far each side is worn in, in pixels, along one period. The ends match,
  // so the pattern can repeat. Floors are almost flat, because the miner stands
  // on the true edge and must not seem to float.
  const WEAR = Object.freeze({
    up: wearPattern((t) => 0.3 + 0.5 * Math.sin(t * 3 + 1)),
    down: wearPattern((t) => 1.1 + Math.sin(t * 2) + 0.7 * Math.sin(t * 5 + 2)),
    left: wearPattern((t) => 0.8 + 0.8 * Math.sin(t * 2 + 4) + 0.5 * Math.sin(t * 5)),
    right: wearPattern((t) => 0.8 + 0.8 * Math.sin(t * 3 + 2) + 0.5 * Math.sin(t * 4 + 1)),
  });

  function wearPattern(wave) {
    return Object.freeze(Array.from({ length: LENGTH }, (_, index) => Math.max(0, Math.round(wave((index / LENGTH) * Math.PI * 2)))));
  }

  const wrap = (value) => ((value % LENGTH) + LENGTH) % LENGTH;

  // Which of the 16x16 pixels of a quarter are rock, as rows of true and false.
  // `open` tells which of its four sides face air.
  function quarterShape(open, qx, qy) {
    const last = QUARTER - 1;
    return Array.from({ length: QUARTER }, (_, y) => Array.from({ length: QUARTER }, (__, x) => {
      const alongX = wrap(qx * QUARTER + x);
      const alongY = wrap(qy * QUARTER + y);
      const worn = (open.up && y < WEAR.up[alongX]) || (open.down && last - y < WEAR.down[alongX])
        || (open.left && x < WEAR.left[alongY]) || (open.right && last - x < WEAR.right[alongY]);
      const fromSide = open.left && x < CORNER ? x : open.right && last - x < CORNER ? last - x : null;
      const fromTop = open.up && y < CORNER ? y : open.down && last - y < CORNER ? last - y : null;
      const outsideCorner = fromSide !== null && fromTop !== null
        && Math.hypot(CORNER - fromSide - 0.5, CORNER - fromTop - 0.5) > CORNER;
      return !worn && !outsideCorner;
    }));
  }

  // Which picture of ore a quarter shows: 0 to 3 are full looks picked at random, 4 to
  // 7 are the rounded ends of a vein (top left, top right, bottom left, bottom right).
  // Same quarter rule as for rock: a corner is where the ore stops on both outer sides.
  function oreLook(hasOre, qx, qy) {
    const [left, right, up, down] = [hasOre(qx - 1, qy), hasOre(qx + 1, qy), hasOre(qx, qy - 1), hasOre(qx, qy + 1)];
    if (left !== right && up !== down) {
      return 4 + Number(left) + Number(up) * 2;
    }
    return scatter(qx, qy) % 4;
  }

  // How strongly a point belongs to rock number `layer` or deeper, 0 to 1. The
  // border runs where this is a half. Blending the four nearest block centres
  // turns the staircase of blocks into a slope; `noise` makes it uneven.
  function layerCoverage(rockAt, layer, x, y, noise = borderNoise) {
    const column = x / BLOCK - 0.5;
    const row = y / BLOCK - 0.5;
    const left = Math.floor(column);
    const top = Math.floor(row);
    const across = column - left;
    const down = row - top;
    const has = (c, r) => Number(rockAt(c, r) >= layer);
    const upper = has(left, top) * (1 - across) + has(left + 1, top) * across;
    const lower = has(left, top + 1) * (1 - across) + has(left + 1, top + 1) * across;
    return upper * (1 - down) + lower * down + noise(x, y);
  }

  // Two sizes of bumps: stones pushing into the other rock, and rough edges.
  function borderNoise(x, y) {
    return (smoothNoise(x / 13, y / 13) - 0.5) * 0.62 + (smoothNoise(x / 5 + 40, y / 5) - 0.5) * 0.24;
  }

  function smoothNoise(x, y) {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const across = ease(x - left);
    const down = ease(y - top);
    const upper = scatter(left, top) * (1 - across) + scatter(left + 1, top) * across;
    const lower = scatter(left, top + 1) * (1 - across) + scatter(left + 1, top + 1) * across;
    return (upper * (1 - down) + lower * down) / 1023;
  }

  const ease = (t) => t * t * (3 - 2 * t);

  // A steady "random" number from 0 to 1023, always the same for one place.
  function scatter(x, y) {
    let mixed = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
    return (mixed ^ (mixed >>> 16)) & 1023;
  }

  Object.assign(PocketMiner, { EDGE_PERIOD, FILLET, layerCoverage, oreLook, quarterShape, scatter });
})();
