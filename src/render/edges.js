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

  // Ore lies behind the wall and is seen where stones are missing from it. `stones` is an entry
  // of STONES for each layer, `rockAt` and `oreAt` tell what is at (column, row). Returns the
  // missing stones that touch a square of `size` pixels, as [{ x, y, shape }] with x and y in
  // the mine. Inside a vein most are gone, towards its border fewer and fewer. The place
  // alone decides, so parts drawn at different times fit together.
  const TEXTURE = 128; // the stones repeat after this many pixels
  const MOST_OPEN = 0.86; // of the stones in the middle of a vein
  const HARDLY_ORE = 0.22; // a stone that belongs less than this to a vein is always there

  function openStones(stones, rockAt, oreAt, left, top, size) {
    const open = [];
    for (let tileY = Math.floor(top / TEXTURE) - 1; tileY * TEXTURE < top + size; tileY += 1) {
      for (let tileX = Math.floor(left / TEXTURE) - 1; tileX * TEXTURE < left + size; tileX += 1) {
        stones.forEach((list, layer) => list.forEach((shape, number) => {
          const [x, y] = [tileX * TEXTURE + shape[0], tileY * TEXTURE + shape[1]];
          if (x >= left + size || x + shape[2] <= left || y >= top + size || y + shape[3] <= top) {
            return;
          }
          const [middleX, middleY] = [x + shape[2] / 2, y + shape[3] / 2];
          const [column, row] = [Math.floor(middleX / BLOCK), Math.floor(middleY / BLOCK)];
          if (rockAt(column, row) !== layer) {
            return;
          }
          const { share } = richest(oreAt, middleX, middleY);
          const dice = scatter(tileX * 97 + number, tileY * 89 + layer) / 1023;
          if (hidesBlock(oreAt, x, y, shape) || dice < Math.min(MOST_OPEN, (share - HARDLY_ORE) * 1.5)) {
            open.push({ x, y, shape });
          }
        }));
      }
    }
    return open;
  }

  // Whether a stone lies in front of the middle of a block with ore. Such a one is always gone,
  // or a small vein could not be seen at all.
  function hidesBlock(oreAt, x, y, [, , width, height]) {
    for (let row = Math.ceil(y / BLOCK - 0.5); (row + 0.5) * BLOCK < y + height; row += 1) {
      for (let column = Math.ceil(x / BLOCK - 0.5); (column + 0.5) * BLOCK < x + width; column += 1) {
        if (oreAt(column, row)) {
          return true;
        }
      }
    }
    return false;
  }

  // The lumps of ore behind the wall, as [{ ore, look, x, y }], x and y being the middle and
  // look the column in ore.png. They lie close together and a little beyond the vein, because
  // the wall hides what is not to be seen. The small ones come first, to be drawn below.
  const LUMP_EVERY = 9; // pixels between two lumps
  const LUMP_SHIFT = 2.4; // pixels one may stray from its place
  const LUMP_REACH = 12; // from this far outside a lump can still be seen
  // Looks in ore.png for each size, and how large a part of the lumps has at least this size.
  const LUMP_SIZES = Object.freeze([{ first: 0, looks: 4, upTo: 0.6 }, { first: 4, looks: 4, upTo: 0.9 }, { first: 8, looks: 4, upTo: 1 }]);

  function oreLumps(oreAt, left, top, size) {
    const lumps = [];
    for (let row = Math.floor((top - LUMP_REACH) / LUMP_EVERY); row * LUMP_EVERY <= top + size + LUMP_REACH; row += 1) {
      for (let column = Math.floor((left - LUMP_REACH) / LUMP_EVERY) - 1; column * LUMP_EVERY <= left + size + LUMP_REACH; column += 1) {
        const [first, second, third] = [scatter(column, row), scatter(column + 5003, row), scatter(column, row + 7001)].map((number) => number / 1023);
        const x = Math.round((column + (row & 1) / 2) * LUMP_EVERY + (first - 0.5) * 2 * LUMP_SHIFT);
        const y = Math.round(row * LUMP_EVERY + (second - 0.5) * 2 * LUMP_SHIFT);
        const { ore } = richest(oreAt, x, y);
        if (ore) {
          const grade = LUMP_SIZES.findIndex(({ upTo }) => third <= upTo);
          lumps.push({ ore, look: LUMP_SIZES[grade].first + (scatter(column, row + 311) % LUMP_SIZES[grade].looks), x, y, grade });
        }
      }
    }
    return lumps.sort((a, b) => b.grade - a.grade || a.y - b.y);
  }

  // Which ore a point belongs to most, and how much, 0 to 1. Like layerCoverage.
  function richest(oreAt, x, y) {
    const [column, row] = [x / BLOCK - 0.5, y / BLOCK - 0.5];
    const [left, top] = [Math.floor(column), Math.floor(row)];
    const [across, down] = [column - left, row - top];
    const shares = new Map();
    for (const [c, r, share] of [[left, top, (1 - across) * (1 - down)], [left + 1, top, across * (1 - down)], [left, top + 1, (1 - across) * down], [left + 1, top + 1, across * down]]) {
      const ore = oreAt(c, r);
      if (ore) {
        shares.set(ore, (shares.get(ore) ?? 0) + share);
      }
    }
    let best = { ore: null, share: 0 };
    shares.forEach((share, ore) => { best = share > best.share ? { ore, share } : best; });
    return best;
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

  Object.assign(PocketMiner, { EDGE_PERIOD, FILLET, layerCoverage, openStones, oreLumps, quarterShape, scatter });
})();
