"use strict";

(() => {
  const { LAYERS, createRandom, layerIndexAtRow } = PocketMiner;

  const SHAFT_MARGIN = 3;

  // Fills an empty mine with layers, caves and ore veins, in that order.
  function generateMine(mine) {
    const random = createRandom(mine.seed);
    layRock(mine, random);
    carveCaves(mine, random);
    growVeins(mine, random);
  }

  function layRock(mine, random) {
    const waves = [random.between(0, 9), random.between(0, 9)];
    for (let column = 0; column < mine.columns; column += 1) {
      const bend = Math.round(Math.sin(column / 9 + waves[0]) * 2 + Math.sin(column / 3.7 + waves[1]) * 1.4);
      for (let row = 0; row < mine.rows; row += 1) {
        mine.rocks[mine.indexOf(column, row)] = layerIndexAtRow(Math.max(0, row + (row > 8 ? bend : 0)));
      }
    }
  }

  function openBlock(mine, column, row) {
    const nearShaft = column >= mine.shaft.left - SHAFT_MARGIN && column < mine.shaft.left + mine.shaft.width + SHAFT_MARGIN;
    if (row < 4 || row >= mine.rows - 2 || column < 2 || column >= mine.columns - 2 || nearShaft) {
      return;
    }
    mine.quarters[mine.indexOf(column, row)] = 0;
  }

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

  function carveCaves(mine, random) {
    let top = 7;
    for (const layer of LAYERS) {
      const bottom = Math.min(layer.toRow, mine.rows) - 4;
      if (bottom <= top) {
        break;
      }
      const count = Math.max(1, Math.round(((bottom - top) * mine.columns) / 1000));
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

  const VEINS = [
    { ore: "coal", from: 2, to: 44, per1000: 3.6, length: [7, 15] },
    { ore: "copper", from: 14, to: 60, per1000: 1.9, length: [6, 13] },
    { ore: "tin", from: 40, to: 92, per1000: 2.6, length: [6, 14] },
    { ore: "iron", from: 56, to: 112, per1000: 1.8, length: [6, 13] },
    { ore: "silver", from: 86, to: 140, per1000: 2.3, length: [5, 12] },
    { ore: "gold", from: 104, to: 164, per1000: 1.5, length: [5, 11] },
    { ore: "ruby", from: 134, to: 180, per1000: 2.2, length: [4, 10] },
    { ore: "sapphire", from: 150, to: 180, per1000: 1.7, length: [4, 9] },
  ];

  function growVeins(mine, random) {
    for (const vein of VEINS) {
      const bottom = Math.min(vein.to, mine.rows - 1);
      if (bottom <= vein.from) {
        continue;
      }
      const count = Math.round(((bottom - vein.from) * mine.columns * vein.per1000) / 1000);
      for (let index = 0; index < count; index += 1) {
        growVein(mine, random, vein, random.whole(2, mine.columns - 3), random.whole(vein.from, bottom));
      }
    }
    // The first shift must always find something close to the lift.
    for (const side of [-1, 1]) {
      for (const row of [3, 8, 12]) {
        growVein(mine, random, VEINS[0], mine.shaft.left + side * random.whole(4, 11), row);
      }
    }
  }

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
        row += random.pick([-1, 1, 1]);
      }
    }
  }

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

  Object.assign(PocketMiner, { generateMine });
})();
