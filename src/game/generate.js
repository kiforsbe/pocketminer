"use strict";

// Builds a mine from its seed: layers, then caves, ore, lairs and chests.
//
// The same seed must always give the same mine, because saves store only the
// seed and what was dug. Any change here (or to the order of random calls) moves
// ore and chests in the parts of saved mines that nobody has dug yet. That is harmless,
// but moving a layer or a cave is not: then raise SAVE_VERSION in session.js. The twist
// of a mine may change the number of caves, veins and clusters.
(() => {
  const { LAYERS, LAYER_ORES, createRandom, layerIndexAtRow } = PocketMiner;

  // Block rows where the lift can stop, from the start of the game to the last upgrade.
  const LIFT_STOPS = Object.freeze([10, 22, 36, 52, 70, 90, 112, 136, 162]);

  const SHAFT_MARGIN = 3; // solid blocks kept on both sides of the shaft

  // Fills an empty mine in place. Caves come before veins, because ore is only
  // placed in blocks that are still solid.
  function generateMine(mine) {
    const random = createRandom(mine.seed);
    const { caves = 1, ores = {} } = PocketMiner.twistOf(mine); // read late: estate.js is loaded after this file
    layRock(mine, random);
    carveCaves(mine, random, caves);
    growVeins(mine, random, ores);
    placeClusters(mine, random, ores);
    digLairs(mine);
    hideChests(mine, random);
  }

  // Two waves of different length bend the layer borders by about three blocks. The
  // top rows stay flat so the ground meets the grass.
  function layRock(mine, random) {
    const waves = [random.between(0, 9), random.between(0, 9)];
    for (let column = 0; column < mine.columns; column += 1) {
      const bend = Math.round(Math.sin(column / 9 + waves[0]) * 2 + Math.sin(column / 3.7 + waves[1]) * 1.4);
      for (let row = 0; row < mine.rows; row += 1) {
        mine.rocks[mine.indexOf(column, row)] = layerIndexAtRow(Math.max(0, row + (row > 8 ? bend : 0)));
      }
    }
  }

  // Empties a block, but leaves the surface, the edges of the world and the rock
  // around the shaft alone. A cave may never open into the lift by itself.
  function openBlock(mine, column, row) {
    const nearShaft = column >= mine.shaft.left - SHAFT_MARGIN && column < mine.shaft.left + mine.shaft.width + SHAFT_MARGIN;
    if (row < 4 || row >= mine.rows - 2 || column < 2 || column >= mine.columns - 2 || nearShaft) {
      return;
    }
    mine.quarters[mine.indexOf(column, row)] = 0;
  }

  // An ellipse with three soft bumps, so caves do not look like stamped ovals.
  function carveBlob(mine, random, centreColumn, centreRow, halfWidth, halfHeight) {
    const wobble = random.between(0, 6);
    for (let row = Math.floor(centreRow - halfHeight); row <= centreRow + halfHeight; row += 1) {
      for (let column = Math.floor(centreColumn - halfWidth); column <= centreColumn + halfWidth; column += 1) {
        const x = (column - centreColumn) / halfWidth;
        const y = (row - centreRow) / halfHeight;
        if (x * x + y * y < 0.82 + 0.22 * Math.sin(Math.atan2(y, x) * 3 + wobble)) {
          openBlock(mine, column, row);
        }
      }
    }
  }

  // About one cave per 1000 blocks in each layer, each made of two overlapping
  // blobs, times `factor`. Tunnels join some of the caves that lie on the same side of the shaft.
  function carveCaves(mine, random, factor) {
    let top = 7; // the first cave starts below the first few rows
    for (const layer of LAYERS) {
      const bottom = Math.min(layer.toRow, mine.rows) - 4;
      if (bottom <= top) {
        break;
      }
      const count = Math.max(1, Math.round(((bottom - top) * mine.columns * factor) / 1000));
      let previous = null;
      for (let index = 0; index < count; index += 1) {
        // Alternate sides of the shaft so both directions are worth exploring.
        const side = index % 2 === 0 ? -1 : 1;
        const distance = random.between(SHAFT_MARGIN + 7, mine.columns / 2 - 10);
        const cave = {
          column: Math.round(mine.shaft.left + side * distance),
          row: random.whole(top + 3, Math.max(top + 3, bottom - 3)),
        };
        carveBlob(mine, random, cave.column, cave.row, random.between(6, 11), random.between(2.6, 4.4));
        carveBlob(mine, random, cave.column + random.whole(-6, 6), cave.row + random.whole(-2, 2), random.between(4, 7), random.between(2, 3.4));
        if (previous && Math.sign(previous.column - mine.shaft.left) === side && random.next() < 0.7) {
          carveTunnel(mine, random, previous, cave);
        }
        previous = index % 3 === 0 ? cave : previous;
      }
      top = bottom + 6;
    }
  }

  // Wanders from one cave to another, more sideways than down so it can be walked.
  function carveTunnel(mine, random, from, to) {
    let { column, row } = from;
    for (let step = 0; step < 160 && (column !== to.column || row !== to.row); step += 1) {
      if (random.next() < 0.75 && column !== to.column) {
        column += Math.sign(to.column - column);
      } else if (row !== to.row) {
        row += Math.sign(to.row - row);
      }
      if (random.next() < 0.86) { // leave a few plugs to dig through
        openBlock(mine, column, row);
      }
    }
  }

  // Veins per 1000 blocks of a layer, and how many steps one grows. Leftovers are the
  // medium ore of the layer above, so the old ore fades out instead of stopping dead.
  const VEINS = Object.freeze({
    junk: { per1000: 4.6, length: [5, 12] },
    medium: { per1000: 2.6, length: [4, 10] },
    leftovers: { per1000: 0.7, length: [3, 7] },
  });

  // `factors` may hold { ore: factor on how often it is found }.
  function growVeins(mine, random, factors) {
    LAYERS.forEach((layer, index) => {
      const from = Math.max(2, layerTop(index) - 2); // a little overlap across the wavy border
      const to = Math.min(layer.toRow + 1, mine.rows - 1);
      if (to <= from) {
        return; // a small mine ends above this layer
      }
      const kinds = [["junk", LAYER_ORES[index].junk], ["medium", LAYER_ORES[index].medium]];
      if (index > 0) {
        kinds.push(["leftovers", LAYER_ORES[index - 1].medium]);
      }
      for (const [kind, ore] of kinds) {
        const { per1000, length } = VEINS[kind];
        const count = Math.round(((to - from) * mine.columns * per1000 * (factors[ore] ?? 1)) / 1000);
        for (let vein = 0; vein < count; vein += 1) {
          growVein(mine, random, { ore, length }, random.whole(2, mine.columns - 3), random.whole(from, to));
        }
      }
    });
    // The first shift must always find something close to the lift.
    for (const side of [-1, 1]) {
      for (const row of [3, 8, 12]) {
        growVein(mine, random, { ore: "coal", length: [7, 15] }, mine.shaft.left + side * random.whole(4, 11), row);
      }
    }
  }

  const layerTop = (index) => (index > 0 ? LAYERS[index - 1].toRow : 0);

  // Clusters are laid out on a loose grid, one per cell. Pure chance would leave long
  // boring stretches; this way the next one is never far, yet the grid cannot be seen.
  const CLUSTER_CELL = Object.freeze({ columns: 13, rows: 9 });
  const CLUSTER_CHANCE = 0.85; // some cells stay empty, so finding one is still luck
  const GOOD_CHANCE = 0.42; // the others hold only the layer's medium ore
  const JACKPOT_CHANCE = 0.13;

  // `factors` as in growVeins: here they change how often a cluster has that ore inside.
  function placeClusters(mine, random, factors) {
    for (let top = 4; top < mine.rows - 3; top += CLUSTER_CELL.rows) {
      for (let left = 2; left < mine.columns - 3; left += CLUSTER_CELL.columns) {
        const column = Math.min(mine.columns - 3, left + random.whole(1, CLUSTER_CELL.columns - 2));
        const row = Math.min(mine.rows - 3, top + random.whole(1, CLUSTER_CELL.rows - 2));
        const roll = random.next();
        if (random.next() < CLUSTER_CHANCE) {
          growCluster(mine, random, column, row, roll, factors);
        }
      }
    }
  }

  // A small heap: something precious in the middle, wrapped in a ring of lesser ore that
  // gives it away. Seeing the ring means "dig here".
  function growCluster(mine, random, column, row, roll, factors) {
    const { junk, medium, good, jackpot } = LAYER_ORES[mine.rocks[mine.indexOf(column, row)]];
    const jackpots = JACKPOT_CHANCE * (factors[jackpot] ?? 1);
    const goods = GOOD_CHANCE * (factors[good] ?? 1);
    const [core, ring] = roll < jackpots ? [jackpot, good] : roll < jackpots + goods ? [good, medium] : [medium, junk];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) {
      if (random.next() < 0.55) {
        placeOre(mine, column + dx, row + dy, ring);
      }
    }
    placeOre(mine, column, row, core);
    placeOre(mine, column + random.pick([-1, 1]), row, core);
    if (random.next() < 0.6) {
      placeOre(mine, column, row + random.pick([-1, 1]), core);
    }
  }

  const LAIR = Object.freeze({ width: 13, height: 5 });
  const LAIR_NEAR = 20; // blocks from the shaft: a walk, but not an expedition
  const LAIR_FAR = 46;

  // One big room per layer for its boss, in the layer's lower half. mine.lairs holds
  // { layer, column, row: where the boss stands, beaten, room: indexes of its blocks,
  // floor: indexes of the blocks below }. It has a row of dice of its own, so lairs can
  // change without moving everything else.
  function digLairs(mine) {
    const random = createRandom(mine.seed + 4711);
    LAYERS.forEach(({ toRow }, layer) => {
      const top = layer ? LAYERS[layer - 1].toRow : 0;
      const bottom = Math.min(toRow, mine.rows - 4);
      if (top + 12 > bottom) {
        return; // a small mine for a test
      }
      const row = random.whole(Math.round((top + bottom) / 2) + 2, bottom - 5);
      const side = random.pick([-1, 1]);
      const column = mine.shaft.left + side * random.whole(LAIR_NEAR, LAIR_FAR);
      const half = Math.floor(LAIR.width / 2);
      if (column - half < 3 || column + half > mine.columns - 4) {
        return;
      }
      const room = [];
      const floor = [];
      for (let x = column - half; x <= column + half; x += 1) {
        const low = Math.abs(x - column) > half - 2 ? 1 : 0; // the corners of the ceiling are round
        for (let y = row - LAIR.height + 1 + low; y <= row; y += 1) {
          room.push(mine.indexOf(x, y));
        }
        floor.push(mine.indexOf(x, row + 1));
      }
      const lair = { layer, column, row, beaten: false, room, floor };
      openLair(mine, lair);
      mine.lairs.push(lair);
    });
  }

  // Hollows out the room and closes holes in its floor.
  function openLair(mine, { room, floor }) {
    room.forEach((index) => { mine.quarters[index] = 0; });
    floor.forEach((index) => { mine.quarters[index] = 15; });
  }

  const CHEST_CELL = Object.freeze({ columns: 30, rows: 20 }); // at most one cave chest in each
  const NOOK_NEAR = 6; // blocks from the shaft: just inside the lamp light at the first stop
  const NOOK_FAR = 20;
  const CHAMBER_CELL = Object.freeze({ columns: 48, rows: 34 }); // one golden chest in each

  // Chooses where chests stand. Each is { column, row, kind: "wood" or "gold", opened,
  // room: indexes of the blocks opened for it }. Three kinds of places:
  //   caves      a wooden chest on the floor, for whoever looks around
  //   nooks      a small hole near every lift stop, so each new stop starts with a find
  //   chambers   a golden chest in a closed room deep in the rock
  function hideChests(mine, random) {
    LIFT_STOPS.forEach((stop, index) => {
      let side = random.pick([-1, 1]);
      // A cave may be in the way, so other places are tried until one fits.
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const distance = index === 0 ? random.whole(NOOK_NEAR, NOOK_NEAR + 3) : random.whole(NOOK_NEAR + 4, NOOK_FAR);
        if (addRoom(mine, mine.shaft.left + (side > 0 ? 1 : 0) + side * distance, stop - 1, 2, 1, "wood")) {
          break;
        }
        side = -side;
      }
    });
    eachCell(mine, CHAMBER_CELL, (left, top) => {
      const column = left + random.whole(4, CHAMBER_CELL.columns - 6);
      const row = Math.max(16, top + random.whole(4, CHAMBER_CELL.rows - 4)); // not in the first few metres
      addRoom(mine, column, row, 3, 2, "gold");
    });
    eachCell(mine, CHEST_CELL, (left, top) => {
      const spots = [];
      for (let row = Math.max(5, top); row < Math.min(mine.rows - 3, top + CHEST_CELL.rows); row += 1) {
        for (let column = Math.max(3, left); column < Math.min(mine.columns - 3, left + CHEST_CELL.columns); column += 1) {
          if (standsHere(mine, column, row)) {
            spots.push([column, row]);
          }
        }
      }
      if (spots.length > 0) {
        const [column, row] = random.pick(spots);
        addChest(mine, { column, row, kind: "wood", room: [mine.indexOf(column, row)] });
      }
    });
  }

  function eachCell(mine, { columns, rows }, visit) {
    for (let top = 0; top + rows / 2 < mine.rows; top += rows) {
      for (let left = 0; left + columns / 2 < mine.columns; left += columns) {
        visit(left, top);
      }
    }
  }

  // An open block on untouched ground, with air above so it can be seen.
  const standsHere = (mine, column, row) => mine.quarters[mine.indexOf(column, row)] === 0
    && mine.quarters[mine.indexOf(column, row - 1)] === 0
    && mine.quarters[mine.indexOf(column, row + 1)] !== 0;

  // Hollows out a room of width x height blocks whose floor is `row` + 1, and puts a
  // chest in its middle. Returns false, and changes nothing, where it would not fit.
  function addRoom(mine, middle, row, width, height, kind) {
    const left = middle - Math.floor(width / 2);
    const room = [];
    if (hasNeighbour(mine, middle, row)) {
      return false;
    }
    for (let y = row - height + 1; y <= row + 1; y += 1) {
      for (let column = left; column < left + width; column += 1) {
        const inShaft = column >= mine.shaft.left - 1 && column <= mine.shaft.left + mine.shaft.width;
        const outside = column < 2 || column >= mine.columns - 2 || y < 3 || y >= mine.rows - 2;
        const index = mine.indexOf(column, y);
        const isFloor = y === row + 1;
        // Digging here would pull the ground from under a chest that was placed before.
        const inLair = mine.lairs.some(({ room: blocks, floor }) => blocks.includes(index) || floor.includes(index));
        const holdsChest = !isFloor && mine.chests.some((chest) => chest.column === column && chest.row + 1 === y);
        if (inShaft || outside || holdsChest || inLair || (isFloor && !mine.quarters[index])) {
          return false;
        }
        if (!isFloor) {
          room.push(index);
        }
      }
    }
    room.forEach((index) => { mine.quarters[index] = 0; });
    addChest(mine, { column: middle, row, kind, room });
    return true;
  }

  // Two chests side by side would look like a mistake.
  const hasNeighbour = (mine, column, row) => mine.chests.some((other) => Math.abs(other.column - column) < 6 && Math.abs(other.row - row) < 4);

  function addChest(mine, chest) {
    if (!hasNeighbour(mine, chest.column, chest.row)) {
      mine.chests.push({ ...chest, opened: false });
    }
  }

  // Walks sideways in one direction with small steps up and down, two blocks thick
  // in the middle. The result is a long band that is fun to follow.
  function growVein(mine, random, { ore, length }, startColumn, startRow) {
    const steps = random.whole(...length);
    const heading = random.pick([-1, 1]);
    let column = startColumn;
    let row = startRow;
    for (let step = 0; step < steps; step += 1) {
      placeOre(mine, column, row, ore);
      const nearCore = Math.abs(step - steps / 2) < steps / 5;
      if (nearCore) {
        placeOre(mine, column, row + 1, ore);
      }
      if (random.next() < 0.18) {
        placeOre(mine, column + random.whole(-1, 1), row - 1, ore);
      }
      if (random.next() < 0.72) {
        column += heading;
      } else {
        row += random.pick([-1, 1, 1]); // down twice as often as up
      }
    }
  }

  // Turns a solid block into ore. The shaft's columns stay clean all the way down,
  // because the lift will be extended through them.
  function placeOre(mine, column, row, ore) {
    const inShaft = column >= mine.shaft.left && column < mine.shaft.left + mine.shaft.width;
    if (column < 0 || column >= mine.columns || row < 1 || row >= mine.rows || inShaft) {
      return;
    }
    const index = mine.indexOf(column, row);
    if (mine.quarters[index]) {
      mine.ores[index] = ore;
    }
  }

  Object.assign(PocketMiner, { LIFT_STOPS, generateMine, openLair });
})();
