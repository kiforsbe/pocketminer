"use strict";

// Where the lost things and the traps of a mine are. Like the plants of decor.js they follow
// from the seed with dice of their own, so they never move any ore. What has been picked up
// or set off is remembered in mine.taken, a set of block numbers that is saved with the mine.
//
// The only thing here that changes the rock are the old shafts under rotten boards. A mine
// saved before they existed is rebuilt without them (`oldShafts: false`, see mine.js).
(() => {
  const { LAYERS, createRandom } = PocketMiner;

  const WHOLE = 15; // all four quarters of a block

  // What people lose in mines, in the order of the picture. `worth` is in pieces of the
  // layer's ordinary ore, so a find is welcome at any depth; `often` weighs the dice. A
  // sandwich gives a heart back instead.
  const FINDS = Object.freeze({
    coins: { label: "Loose change", worth: 3, often: 6 },
    wallet: { label: "Somebody's wallet", worth: 8, often: 3 },
    watch: { label: "Pocket watch, still ticking", worth: 12, often: 2 },
    spoon: { label: "The good spoon", worth: 4, often: 4 },
    portrait: { label: "The Bailiff's portrait", worth: 9, often: 2 },
    dentures: { label: "Second-hand teeth", worth: 6, often: 3 },
    duck: { label: "Rubber duck", worth: 20, often: 1 },
    sandwich: { label: "Sandwich, hardly used", worth: 0, often: 3, heals: true },
  });
  // Two things that grow or lie there anyway, see FLOOR_KINDS.
  const NATURAL_FINDS = Object.freeze({ crystals: { label: "Crystals", worth: 2 }, bones: { label: "Old bones, for the museum", worth: 1.5 } });

  const FIND_SHARE = 0.14; // of the places where one could lie
  const NEAR_SHAFT = 7; // blocks around the lift without traps
  // Traps in each layer, from top to bottom.
  const TRAPS = Object.freeze({ boards: [2, 2, 2, 2], stone: [3, 5, 6, 6], puffball: [5, 5, 4, 6], bearTrap: [3, 4, 4, 4] });
  const SHAFT_DEPTH = [4, 8]; // blocks an old shaft goes down below its boards

  // What a thing of mine.decor is worth, as an entry of the lists above, or null for a plant.
  const findOf = ({ kind, what }) => (kind === "find" ? FINDS[what] : kind === "floor" ? NATURAL_FINDS[what] ?? null : null);

  // An open block with whole ground that can be walked over from both sides.
  function isPath(mine, column, row) {
    return [column - 1, column, column + 1].every((x) => mine.quarters[mine.indexOf(x, row)] === 0 && mine.quarters[mine.indexOf(x, row + 1)] === WHOLE);
  }

  // Block numbers that belong to somebody else: chests, lairs, halls, and pools once they are there.
  function occupied(mine) {
    const taken = new Set();
    mine.chests.forEach(({ column, row }) => [-1, 0, 1].forEach((x) => taken.add(mine.indexOf(column + x, row))));
    [...mine.lairs, ...mine.halls].forEach(({ room, floor }) => [...room, ...floor].forEach((index) => taken.add(index)));
    mine.decor.flat().filter(({ kind }) => kind === "pool").forEach(({ column, row }) => taken.add(mine.indexOf(column, row)));
    return taken;
  }

  // Every place where something could lie, layer by layer.
  function pathsByLayer(mine, busy) {
    const paths = LAYERS.map(() => []);
    for (let row = 4; row < mine.rows - 12; row += 1) {
      for (let column = 3; column < mine.columns - 3; column += 1) {
        const index = mine.indexOf(column, row);
        if (!busy.has(index) && isPath(mine, column, row)) {
          paths[mine.rocks[index]].push({ column, row });
        }
      }
    }
    return paths;
  }

  const farFromLift = ({ shaft }, { column }) => column < shaft.left - NEAR_SHAFT || column > shaft.left + shaft.width + NEAR_SHAFT;

  // Digs the shafts that will lie under boards. Comes before the pools and plants, which are
  // not the same in every region: the rock must be. mine.oldShaftsAt: [{ column, row, depth }].
  function digOldShafts(mine) {
    if (!mine.oldShafts) {
      return;
    }
    const random = createRandom(mine.seed + 3307);
    const busy = occupied(mine);
    pathsByLayer(mine, busy).forEach((paths, layer) => {
      for (let count = 0, attempt = 0; count < TRAPS.boards[layer] && attempt < 80 && paths.length; attempt += 1) {
        const { column, row } = random.pick(paths);
        const depth = random.whole(...SHAFT_DEPTH);
        if (farFromLift(mine, { column }) && canSink(mine, busy, column, row, depth)) {
          sink(mine, column, row, depth, busy);
          mine.oldShaftsAt.push({ column, row, depth });
          count += 1;
        }
      }
    });
  }

  function placeHazards(mine) {
    const random = createRandom(mine.seed + 4409);
    mine.traps = [];
    const busy = occupied(mine);
    const paths = pathsByLayer(mine, busy);
    for (const { column, row, depth } of mine.oldShaftsAt) {
      [-1, 0, 1].forEach((x) => busy.add(mine.indexOf(column + x, row)));
      mine.decor[row] = mine.decor[row].filter((thing) => thing.column !== column || thing.kind === "ceiling"); // rails and timber stood here
      mine.traps.push({ kind: "boards", column, row, depth });
      const bottom = row + depth;
      clear(mine, { column, row: bottom });
      mine.decor[bottom].push(find(mine, random, random.pick(["coins", "wallet", "dentures"]), column, bottom)); // of whoever fell in before
    }
    // Takes a place and the blocks beside it, so two traps never lie next to each other.
    const pick = (layer) => {
      for (let attempt = 0; attempt < 60 && paths[layer].length; attempt += 1) {
        const spot = random.pick(paths[layer]);
        const around = [-1, 0, 1].map((x) => mine.indexOf(spot.column + x, spot.row));
        if (farFromLift(mine, spot) && around.every((index) => !busy.has(index))) {
          around.forEach((index) => busy.add(index));
          clear(mine, spot);
          return spot;
        }
      }
      return null;
    };
    LAYERS.forEach((_, layer) => {
      for (const kind of ["stone", "puffball", "bearTrap"]) {
        for (let count = 0; count < TRAPS[kind][layer]; count += 1) {
          const spot = pick(layer);
          if (spot) {
            mine.traps.push({ kind, ...spot });
          }
        }
      }
      scatterFinds(mine, random, paths[layer], busy);
    });
  }

  const find = (mine, random, what, column, row) => ({ kind: "find", what, look: 0, flip: random.next() < 0.5, glows: false, layer: mine.rocks[mine.indexOf(column, row)], column, row });

  function scatterFinds(mine, random, paths, busy) {
    const bag = Object.entries(FINDS).flatMap(([id, { often }]) => Array(often).fill(id));
    for (const { column, row } of paths) {
      const lucky = random.next() < FIND_SHARE;
      const what = random.pick(bag);
      if (lucky && !busy.has(mine.indexOf(column, row))) {
        clear(mine, { column, row });
        mine.decor[row].push(find(mine, random, what, column, row));
      }
    }
  }

  // Plants make room for it; what hangs from the ceiling and the timber may stay.
  function clear(mine, { column, row }) {
    mine.decor[row] = mine.decor[row].filter((thing) => thing.column !== column || !["floor", "moss", "find"].includes(thing.kind));
  }

  // Whether an old shaft fits below: whole rock all around it, and nobody's floor.
  function canSink(mine, busy, column, row, depth) {
    for (let y = row + 1; y <= row + depth + 1; y += 1) {
      for (const x of [column - 1, column, column + 1]) {
        const index = mine.indexOf(x, y);
        if (mine.quarters[index] !== WHOLE || busy.has(index)) {
          return false;
        }
      }
    }
    return true;
  }

  function sink(mine, column, row, depth, busy) {
    for (let y = row + 1; y <= row + depth; y += 1) {
      const index = mine.indexOf(column, y);
      mine.quarters[index] = 0;
      mine.ores[index] = null;
      busy.add(index);
    }
    mine.version += 1;
  }

  // Whether a trap is still as it was set: not sprung, not dug away, and no ladder on it.
  function trapHolds(mine, { kind, column, row }) {
    const index = mine.indexOf(column, row);
    if (mine.taken.has(index) || mine.quarters[index] !== 0 || mine.ladders[index]) {
      return false;
    }
    const below = index + mine.columns;
    return kind === "boards" ? mine.quarters[below] === 0 && !mine.ladders[below] && mine.quarters[below - 1] > 0 && mine.quarters[below + 1] > 0 : (mine.quarters[below] & 0b0011) === 0b0011;
  }

  Object.assign(PocketMiner, { FINDS, digOldShafts, findOf, placeHazards, trapHolds });
})();
