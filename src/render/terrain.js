"use strict";

// Draws the rock of the mine: textures, ore, open caves, ladders and cracks.
//
// Drawing every block every frame would be slow, so the mine is cut into
// chunks that are painted once and then copied. Each frame a quick checksum
// tells whether something in or next to a chunk has changed; only then is it
// painted again. Only cracks are drawn fresh, because they change constantly.
//
// A chunk is built from three layers:
//   1. the back wall, seen through every opening
//   2. solid rock as if nothing had ever been dug, with blended rock borders, and with
//      the ore behind it where stones are missing
//   3. the quarters that are still there, cut out of 2 with the shapes from
//      src/render/edges.js, plus outlines and light
// The first two never change, so they are kept and digging stays cheap.
(() => {
  const { BLOCK, EDGE_PERIOD, FILLET, ORES, QUARTER, layerCoverage, openStones, oreLumps, quarterShape, regional } = PocketMiner;

  const CHUNK_BLOCKS = 8;
  const CHUNK = CHUNK_BLOCKS * BLOCK;
  const TEXTURE = 128; // rock textures repeat after this many pixels
  const ORE_ROWS = Object.freeze(Object.keys(ORES)); // row order in ore.png
  const LUMP = 18; // pixels of a cell in ore.png
  const HOLLOW = "rgba(14, 7, 18, 0.55)"; // darkens the rock behind the lumps
  const MARGIN = 4; // pixels around a chunk that its shadows depend on
  // The shadow of the wall on the ore: pixels to the right and down, and how strong.
  const WALL_SHADOW = Object.freeze([[0, 1, 0.55], [1, 1, 0.35], [2, 3, 0.4]]);
  const ROCK_TINT = 0.2; // how much of the colour of the rock a lump takes on
  const UNTINTED = "coal"; // hard enough to see on dark rock as it is
  const KEEP_CHUNKS = 90; // a full screen needs about 25; the rest are for coming back

  // Used until the textures have loaded, and as the colours of flying debris.
  const ROCK_COLOURS = Object.freeze([
    ["#8a5a36", "#6b4128", "#a87245"],
    ["#5f7291", "#465672", "#7d92b0"],
    ["#5a4a6e", "#40345a", "#786790"],
    ["#4a2a44", "#331c36", "#7d3348"],
  ]);
  // The same for the other regions, by hand from their textures.
  const REGION_ROCK_COLOURS = Object.freeze({
    desert: [["#bd9460", "#94703f", "#dcb981"], ["#8c6b2b", "#68501f", "#b08c42"], ["#5a212b", "#3f161f", "#8a3a3c"], ["#38141a", "#260c12", "#8a3a1e"]],
    frozen: [["#7f97bd", "#566b93", "#c9dcf2"], ["#3a8ca8", "#286a86", "#7fd0e2"], ["#334168", "#232d4c", "#56689a"], ["#17303c", "#101c26", "#2f6a7c"]],
    jungle: [["#684a2c", "#4a331d", "#7d8a3a"], ["#5c6b5b", "#435044", "#8ba086"], ["#20555a", "#163c42", "#3f8a80"], ["#2f1a50", "#1f1138", "#6a3fb0"]],
  });
  const rockColours = (region, rock) => (REGION_ROCK_COLOURS[region] ?? ROCK_COLOURS)[rock];
  const OUTLINE = "#160d14";
  const RIM_LIGHT = "rgba(255, 226, 170, 0.34)";
  const RIM_SHADE = "rgba(10, 4, 20, 0.4)";
  const CORNER_LIGHT = 6; // rims only near the open side, not deep inside

  function createTerrain(art) {
    let chunks = new Map();
    let drawnMine = null;

    // Everything that can change how a chunk looks, folded into one number.
    // The border of one block matters too, because edges depend on neighbours.
    function checksum(mine, chunkX, chunkY) {
      let sum = ["rock", "wall", "stones", "ore", "ladder", "backdrop"].reduce((bits, name) => bits * 2 + Number(art.ready(regional(name, mine.region))), 1);
      for (let row = chunkY * CHUNK_BLOCKS - 1; row <= (chunkY + 1) * CHUNK_BLOCKS; row += 1) {
        for (let column = chunkX * CHUNK_BLOCKS - 1; column <= (chunkX + 1) * CHUNK_BLOCKS; column += 1) {
          if (mine.inside(column, row)) {
            const index = mine.indexOf(column, row);
            sum = (Math.imul(sum, 31) + mine.quarters[index] + mine.ladders[index] * 16) | 0;
          }
        }
      }
      return sum;
    }

    function chunkAt(mine, chunkX, chunkY) {
      const key = `${chunkX},${chunkY}`;
      const sum = checksum(mine, chunkX, chunkY);
      let chunk = chunks.get(key);
      if (chunk?.sum === sum) {
        return chunk.canvas;
      }
      if (!chunk) {
        if (chunks.size >= KEEP_CHUNKS) {
          chunks.delete(chunks.keys().next().value);
        }
        chunk = { canvas: newCanvas(CHUNK), rock: null, wall: null };
        chunks.set(key, chunk);
      }
      const place = { firstColumn: chunkX * CHUNK_BLOCKS, firstRow: chunkY * CHUNK_BLOCKS };
      if (!chunk.rock && art.ready(regional("rock", mine.region)) && art.ready(regional("wall", mine.region)) && art.ready("ore") && art.ready(regional("stones", mine.region))) {
        chunk.rock = paintLayers(art, regional("rock", mine.region), mine, place);
        paintOre(chunk.rock.getContext("2d"), art, mine, place);
        chunk.wall = paintLayers(art, regional("wall", mine.region), mine, place);
      }
      chunk.sum = sum;
      paintChunk(chunk, art, mine, place);
      return chunk.canvas;
    }

    return {
      // `context` must already be moved so that world coordinates fit.
      draw(context, mine, { x, y, width, height }) {
        if (mine !== drawnMine) {
          chunks = new Map();
          drawnMine = mine;
        }
        for (let chunkY = Math.max(0, Math.floor(y / CHUNK)); chunkY * CHUNK < Math.min(y + height, mine.height); chunkY += 1) {
          for (let chunkX = Math.max(0, Math.floor(x / CHUNK)); chunkX * CHUNK < Math.min(x + width, mine.width); chunkX += 1) {
            context.drawImage(chunkAt(mine, chunkX, chunkY), chunkX * CHUNK, chunkY * CHUNK);
          }
        }
        drawCracks(context, art, mine);
      },
    };
  }

  function newCanvas(size) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }

  // One chunk of undug rock (or back wall): every rock type in its own texture,
  // the deeper ones laid over the higher ones with a soft, uneven border.
  function paintLayers(art, name, mine, { firstColumn, firstRow }) {
    const canvas = newCanvas(CHUNK);
    const context = canvas.getContext("2d");
    const rockAt = (column, row) => mine.rocks[mine.indexOf(Math.max(0, Math.min(mine.columns - 1, column)), Math.max(0, Math.min(mine.rows - 1, row)))];
    const present = new Set();
    for (let row = firstRow - 1; row <= firstRow + CHUNK_BLOCKS; row += 1) {
      for (let column = firstColumn - 1; column <= firstColumn + CHUNK_BLOCKS; column += 1) {
        present.add(rockAt(column, row));
      }
    }
    const [highest, ...deeper] = [...present].sort((a, b) => a - b);
    fillWithTexture(context, art.images[name], highest);
    for (const layer of deeper) {
      const piece = newCanvas(CHUNK);
      const pieceContext = piece.getContext("2d");
      const { mask, outline } = borderMask(rockAt, layer, firstColumn * BLOCK, firstRow * BLOCK);
      fillWithTexture(pieceContext, art.images[name], layer);
      pieceContext.globalCompositeOperation = "destination-in"; // keep only what the mask covers
      pieceContext.drawImage(mask, 0, 0);
      context.drawImage(piece, 0, 0);
      context.drawImage(outline, 0, 0);
    }
    return canvas;
  }

  // Textures repeat every 128 pixels and a chunk is 256, so they always line up.
  function fillWithTexture(context, image, rock) {
    for (let y = 0; y < CHUNK; y += TEXTURE) {
      for (let x = 0; x < CHUNK; x += TEXTURE) {
        context.drawImage(image, 0, rock * TEXTURE, TEXTURE, TEXTURE, x, y, TEXTURE, TEXTURE);
      }
    }
  }

  // Where rock number `layer` or deeper lies in a chunk, and a dark line along
  // its border that looks like the joint between two stones.
  function borderMask(rockAt, layer, left, top) {
    const size = CHUNK + 2; // one pixel extra all round, to find the border
    const inside = new Uint8Array(size * size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        inside[y * size + x] = Number(layerCoverage(rockAt, layer, left + x - 1, top + y - 1) > 0.5);
      }
    }
    const [mask, outline] = [newCanvas(CHUNK), newCanvas(CHUNK)];
    const [maskPixels, outlinePixels] = [mask, outline].map((canvas) => canvas.getContext("2d").createImageData(CHUNK, CHUNK));
    for (let y = 0; y < CHUNK; y += 1) {
      for (let x = 0; x < CHUNK; x += 1) {
        const at = (y + 1) * size + x + 1;
        const offset = (y * CHUNK + x) * 4;
        if (inside[at]) {
          maskPixels.data[offset + 3] = 255;
          const onBorder = !inside[at - 1] || !inside[at + 1] || !inside[at - size] || !inside[at + size];
          outlinePixels.data.set(onBorder ? [20, 10, 22, 170] : [0, 0, 0, 0], offset);
        }
      }
    }
    mask.getContext("2d").putImageData(maskPixels, 0, 0);
    outline.getContext("2d").putImageData(outlinePixels, 0, 0);
    return { mask, outline };
  }

  // Rock is cut out on its own sheet first; the wall shows through the holes.
  const sheet = { canvas: null };

  function paintChunk(chunk, art, mine, { firstColumn, firstRow }) {
    sheet.canvas ??= newCanvas(CHUNK);
    const rock = sheet.canvas.getContext("2d");
    const picture = chunk.canvas.getContext("2d");
    const left = firstColumn * BLOCK;
    const top = firstRow * BLOCK;
    for (const context of [rock, picture]) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, CHUNK, CHUNK);
      context.translate(-left, -top); // from here on everything is in mine coordinates
    }
    if (chunk.wall) {
      picture.drawImage(chunk.wall, left, top);
      paintBackdrops(picture, art, mine, left, top);
    }
    const source = { image: chunk.rock, left, top, region: mine.region };
    for (let qy = firstRow * 2; qy < Math.min(mine.rows, firstRow + CHUNK_BLOCKS) * 2; qy += 1) {
      for (let qx = firstColumn * 2; qx < Math.min(mine.columns, firstColumn + CHUNK_BLOCKS) * 2; qx += 1) {
        if (mine.isSolid(qx, qy)) {
          const index = mine.indexOf(qx >> 1, qy >> 1);
          copyRock(rock, source, mine.rocks[index], qx * QUARTER, qy * QUARTER, QUARTER, QUARTER);
          cutEdges(rock, mine, qx, qy);
        } else {
          paintShade(picture, mine, qx, qy);
          fillInnerCorners(rock, source, mine, qx, qy);
        }
      }
    }
    picture.drawImage(sheet.canvas, left, top);
    for (let row = firstRow; row < firstRow + CHUNK_BLOCKS; row += 1) {
      for (let column = firstColumn; column < firstColumn + CHUNK_BLOCKS; column += 1) {
        if (mine.hasLadder(column, row)) {
          paintLadder(picture, art, column * BLOCK, row * BLOCK);
        }
      }
    }
  }

  const FADE = 14; // pixels over which the view into the distance turns into rock

  // The hall of a landmark has no back wall: one looks into the distance there.
  function paintBackdrops(context, art, mine, left, top) {
    const name = regional("backdrop", mine.region);
    for (const { column, row, length, height } of art.ready(name) ? mine.halls : []) {
      const [x, y] = [column * BLOCK, (row - height + 1) * BLOCK];
      if (x < left + CHUNK && x + length * BLOCK > left && y < top + CHUNK && y + height * BLOCK > top) {
        context.drawImage(fadedBackdrop(art, name, length * BLOCK, height * BLOCK), x, y);
      }
    }
  }

  // The backdrop with ragged sides, for the day somebody digs away the rock beside it. There
  // is no half transparency in this game, so more and more pixels are left out instead.
  const backdrops = new Map();

  function fadedBackdrop(art, name, width, height) {
    if (!backdrops.has(name)) {
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [width, height];
      const context = canvas.getContext("2d");
      context.drawImage(art.images[name], 0, 0);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const inside = Math.min(x, width - 1 - x, y, height - 1 - y);
          if (inside < FADE && inside < ((x * 5 + y * 3 + (x ^ y)) % 8) * (FADE / 8)) {
            context.clearRect(x, y, 1, 1);
          }
        }
      }
      backdrops.set(name, canvas);
    }
    return backdrops.get(name);
  }

  function copyRock(context, { image, left, top, region }, rock, x, y, width, height) {
    if (image) {
      context.drawImage(image, x - left, y - top, width, height, x, y, width, height);
    } else { // the textures are still loading
      context.fillStyle = rockColours(region, rock)[0];
      context.fillRect(x, y, width, height);
    }
  }

  // Opens the undug rock of a chunk where there is ore. A vein keeps its shape while it is dug:
  // what counts is where ore was, not what is left.
  function paintOre(context, art, mine, { firstColumn, firstRow }) {
    const inMine = (list) => (column, row) => (mine.inside(column, row) ? list[mine.indexOf(column, row)] : null);
    paintVeins(context, art, { region: mine.region, rockAt: inMine(mine.rocks), oreAt: inMine(mine.ores) }, firstColumn * BLOCK, firstRow * BLOCK, CHUNK);
  }

  // Shows the ore behind a square of wall of `size` pixels, its corner at left, top. From back
  // to front: a dark hollow, the lumps with a hint of the colour of the rock, and the shadow
  // of the wall on them. All that is then cut to the holes that missing stones leave.
  function paintVeins(context, art, { region, rockAt, oreAt }, left, top, size) {
    const [x0, y0, wide] = [left - MARGIN, top - MARGIN, size + MARGIN * 2];
    const open = openStones(PocketMiner.STONES[region] ?? PocketMiner.STONES.grassland, rockAt, oreAt, x0, y0, wide);
    if (open.length === 0) {
      return;
    }
    const [holes, ore, shade] = Array.from({ length: 3 }, () => newCanvas(wide));
    const [cut, picture, shadow] = [holes, ore, shade].map((canvas) => canvas.getContext("2d"));
    const shapes = art.images[regional("stones", region)];
    open.forEach(({ x, y, shape: [, , width, height, sheetX, sheetY] }) => cut.drawImage(shapes, sheetX, sheetY, width, height, x - x0, y - y0, width, height));

    // One colour of the rock of every block: 0 is the middle one, 1 the dark one.
    const fillRock = (onto, shadeOfRock) => {
      for (let y = Math.floor(y0 / BLOCK) * BLOCK; y < y0 + wide; y += BLOCK) {
        for (let x = Math.floor(x0 / BLOCK) * BLOCK; x < x0 + wide; x += BLOCK) {
          onto.fillStyle = rockColours(region, rockAt(x / BLOCK, y / BLOCK) ?? 0)[shadeOfRock];
          onto.fillRect(x - x0, y - y0, BLOCK, BLOCK);
        }
      }
    };
    const lumps = oreLumps(oreAt, x0, y0, wide);
    const lay = (chosen) => chosen.forEach(({ ore: kind, look, x, y }) => {
      picture.drawImage(art.images.ore, look * LUMP, ORE_ROWS.indexOf(kind) * LUMP, LUMP, LUMP, x - LUMP / 2 - x0, y - LUMP / 2 - y0, LUMP, LUMP);
    });
    lay(lumps);
    picture.globalCompositeOperation = "source-atop";
    picture.globalAlpha = ROCK_TINT;
    fillRock(picture, 0);
    picture.globalAlpha = 1;
    picture.globalCompositeOperation = "source-over";
    lay(lumps.filter(({ ore: kind }) => kind === UNTINTED));
    picture.globalCompositeOperation = "destination-over"; // behind the lumps: first the shade, then the rock
    picture.fillStyle = HOLLOW;
    picture.fillRect(0, 0, wide, wide);
    fillRock(picture, 1);
    picture.globalCompositeOperation = "source-over";

    // The light comes from the top left, so the wall is dark on what lies below and right of it.
    for (const [right, down, strength] of WALL_SHADOW) {
      shadow.globalCompositeOperation = "source-over";
      shadow.clearRect(0, 0, wide, wide);
      shadow.fillStyle = OUTLINE;
      shadow.fillRect(0, 0, wide, wide);
      shadow.globalCompositeOperation = "destination-out";
      shadow.drawImage(holes, right, down);
      picture.globalAlpha = strength;
      picture.drawImage(shade, 0, 0);
    }
    picture.globalAlpha = 1;
    picture.globalCompositeOperation = "destination-in";
    picture.drawImage(holes, 0, 0);
    context.drawImage(ore, MARGIN, MARGIN, size, size, 0, 0, size, size);
  }

  // Cuts the worn edge and rounded corners out of a quarter that faces air, and
  // lays an outline and a little light over what is left.
  function cutEdges(context, mine, qx, qy) {
    const open = {
      up: !mine.isSolid(qx, qy - 1), down: !mine.isSolid(qx, qy + 1),
      left: !mine.isSolid(qx - 1, qy), right: !mine.isSolid(qx + 1, qy),
    };
    if (!open.up && !open.down && !open.left && !open.right) {
      return;
    }
    const { away, finish } = edgePiece(open, qx, qy);
    context.globalCompositeOperation = "destination-out";
    context.drawImage(away, qx * QUARTER, qy * QUARTER);
    context.globalCompositeOperation = "source-over";
    context.drawImage(finish, qx * QUARTER, qy * QUARTER);
  }

  // There are 15 ways to be open and 16 places in the repeating pattern, so at
  // most 240 small pieces are ever made. Each is made when first needed.
  const pieces = new Map();

  function edgePiece(open, qx, qy) {
    const key = [open.up, open.down, open.left, open.right, qx % EDGE_PERIOD, qy % EDGE_PERIOD].map(Number).join();
    if (!pieces.has(key)) {
      pieces.set(key, makeEdgePiece(open, quarterShape(open, qx, qy)));
    }
    return pieces.get(key);
  }

  // `away` covers the pixels to remove. `finish` holds the outline, a lit rim
  // on top and a shaded one below.
  function makeEdgePiece(open, shape) {
    const [away, finish] = [newCanvas(QUARTER), newCanvas(QUARTER)];
    const [removing, painting] = [away.getContext("2d"), finish.getContext("2d")];
    const last = QUARTER - 1;
    // Beyond the quarter there is rock, unless that side is open.
    const rockAt = (x, y) => {
      if (y < 0) return !open.up;
      if (y > last) return !open.down;
      if (x < 0) return !open.left;
      return x > last ? !open.right : shape[y][x];
    };
    const outlined = (x, y) => rockAt(x, y) && !(rockAt(x - 1, y) && rockAt(x + 1, y) && rockAt(x, y - 1) && rockAt(x, y + 1));
    for (let y = 0; y < QUARTER; y += 1) {
      for (let x = 0; x < QUARTER; x += 1) {
        if (!shape[y][x]) {
          removing.fillRect(x, y, 1, 1);
          continue;
        }
        const nearTop = open.up && y < CORNER_LIGHT && (!rockAt(x, y - 2) || !rockAt(x, y - 3));
        const nearBottom = open.down && y > last - CORNER_LIGHT && (!rockAt(x, y + 2) || !rockAt(x, y + 3));
        painting.fillStyle = outlined(x, y) ? OUTLINE : nearTop ? RIM_LIGHT : nearBottom ? RIM_SHADE : "transparent";
        painting.fillRect(x, y, 1, 1);
      }
    }
    return { away, finish };
  }

  // Where rock stands both beside and above (or below) an opening, a bit of it
  // stays in the corner, so tunnels look hacked out and not cut with a ruler.
  function fillInnerCorners(context, source, mine, qx, qy) {
    const rock = mine.rocks[mine.indexOf(qx >> 1, qy >> 1)];
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        if (!mine.isSolid(qx + side, qy) || !mine.isSolid(qx, qy + end)) {
          continue;
        }
        FILLET.forEach((width, step) => {
          const x = qx * QUARTER + (side < 0 ? 0 : QUARTER - width);
          const y = qy * QUARTER + (end < 0 ? step : QUARTER - 1 - step);
          copyRock(context, source, rock, x, y, width, 1);
          context.fillStyle = OUTLINE;
          context.fillRect(side < 0 ? x + width - 1 : x, y, 1, 1);
        });
      }
    }
  }

  // Rock throws a soft shadow on the wall behind it, which gives caves depth.
  function paintShade(context, mine, qx, qy) {
    const x = qx * QUARTER;
    const y = qy * QUARTER;
    context.fillStyle = "rgba(5, 2, 14, 0.38)";
    if (mine.isSolid(qx, qy - 1)) {
      context.fillRect(x, y, QUARTER, 9);
    }
    if (mine.isSolid(qx - 1, qy)) context.fillRect(x, y, 5, QUARTER);
    if (mine.isSolid(qx + 1, qy)) context.fillRect(x + QUARTER - 3, y, 3, QUARTER);
  }

  function paintLadder(context, art, x, y) {
    if (art.ready("ladder")) {
      context.drawImage(art.images.ladder, x, y);
      return;
    }
    context.fillStyle = "#b8793c";
    context.fillRect(x + 7, y, 3, BLOCK);
    context.fillRect(x + 22, y, 3, BLOCK);
    for (let rung = 3; rung < BLOCK; rung += 8) {
      context.fillRect(x + 7, y + rung, 18, 2);
    }
  }

  // Only the few quarters being worked on have damage, so this is cheap.
  function drawCracks(context, art, mine) {
    for (const key of mine.damage.keys()) {
      const qx = key % (mine.columns * 2);
      const qy = Math.floor(key / (mine.columns * 2));
      const stage = Math.min(2, Math.floor(mine.damageAt(qx, qy) * 3));
      if (art.ready("cracks") && mine.isSolid(qx, qy)) {
        context.drawImage(art.images.cracks, stage * QUARTER, 0, QUARTER, QUARTER, qx * QUARTER, qy * QUARTER, QUARTER, QUARTER);
      }
    }
  }

  Object.assign(PocketMiner, { ORE_ROWS, ROCK_COLOURS, createTerrain, paintVeins, rockColours });
})();
