"use strict";

// What makes the mine look lived in: old galleries with rotten timber and cave-ins, and
// plants and stones on the floors and ceilings of caves. None of it blocks the way or is
// worth anything; it is there to be found.
//
// Everything follows from the mine's seed with dice of its own, so it can change without
// moving any ore, and nothing has to be saved. A plant is only there as long as the rock
// it grows on is whole, which whoever draws it checks with `decorHolds`.
(() => {
  const { LAYERS, LAYER_ORES, createRandom } = PocketMiner;

  const GALLERIES_PER_LAYER = 3;
  const GALLERY = Object.freeze({ height: 2, shortest: 10, longest: 20 });
  const HALL = Object.freeze({ length: 11, height: 6 }); // a landmark is 7 by 4 blocks
  const LANDMARK_BY_LAYER = Object.freeze([1, 2, 0]); // below that the dice decide
  const FRAME_EVERY = 5; // blocks between two timber frames
  const WHOLE = 15; // all four quarters of a block

  // The order in these lists is the order of the pictures, see docs/art-guide.md.
  const FLOOR_KINDS = Object.freeze(["moss", "mushrooms", "glowshrooms", "ferns", "stalagmites", "crystals", "bones", "rubble"]);
  const CEILING_KINDS = Object.freeze(["roots", "vines", "stalactites", "cobwebs", "glowworms"]);
  const RUIN_KINDS = Object.freeze(["frame", "brokenFrame", "caveIn", "minecart", "skeleton", "keepOut"]);
  const GLOWING = Object.freeze(["glowshrooms", "crystals", "glowworms"]);

  // What grows in each layer. Naming one twice makes it twice as common.
  const FLOOR_LIFE = Object.freeze([
    ["moss", "moss", "mushrooms", "mushrooms", "ferns", "rubble", "bones"],
    ["moss", "glowshrooms", "glowshrooms", "stalagmites", "stalagmites", "ferns", "rubble"],
    ["stalagmites", "stalagmites", "rubble", "rubble", "crystals", "bones"],
    ["crystals", "crystals", "glowshrooms", "stalagmites", "bones"],
  ]);
  const CEILING_LIFE = Object.freeze([
    ["roots", "roots", "roots", "vines", "cobwebs"],
    ["stalactites", "stalactites", "vines", "cobwebs", "glowworms"],
    ["stalactites", "stalactites", "stalactites", "cobwebs"],
    ["glowworms", "glowworms", "stalactites", "vines"],
  ]);
  const FLOOR_SHARE = 0.3; // of the places where something could stand
  const CEILING_SHARE = 0.26;
  const MOSS_PATCH = [2, 6]; // blocks
  const POOL_SHARE = 0.4; // of the places where one fits
  const POOL_LENGTH = [3, 5]; // blocks
  const HIGHEST_FALL = 9; // blocks
  const POOLS_FROM_LAYER = Object.freeze({ grassland: 2, desert: 0, frozen: 1, jungle: 0 }); // lava only runs deep down
  const GLOWING_POOLS = Object.freeze(["grassland", "frozen"]);
  // The same places in the pictures of the other regions hold other things, see docs/art-guide.md;
  // cactus flowers and heaps of snow do not shine.
  const doesGlow = (what, region) => GLOWING.includes(what) && !(what === "glowshrooms" && (region === "desert" || region === "frozen"));
  const MOSS_SHARE = 0.16; // of floor blocks where a patch of moss begins

  // Old galleries: long, low and level, held up by timber, blocked by a cave-in or two.
  // mine.galleries holds { column, row, length, room, floor, plugs } like the lairs do.
  // They come last, so that they never move a chest: saves count chests by number.
  function digGalleries(mine) {
    const random = createRandom(mine.seed + 9001);
    LAYERS.forEach(({ toRow }, layer) => {
      const top = Math.max(12, layer ? LAYERS[layer - 1].toRow + 2 : 0);
      const bottom = Math.min(toRow, mine.rows) - 5;
      for (let count = 0, attempt = 0; count < GALLERIES_PER_LAYER && attempt < 40 && bottom > top; attempt += 1) {
        const length = random.whole(GALLERY.shortest, GALLERY.longest);
        const column = random.whole(4, mine.columns - length - 5);
        const gallery = planRoom(mine, column, random.whole(top, bottom), length, GALLERY.height);
        if (gallery) {
          addCaveIns(mine, random, gallery, layer);
          openGallery(mine, gallery);
          mine.galleries.push(gallery);
          count += 1;
        }
      }
    });
  }

  // A room for a gallery or a hall: { column, row of its lowest blocks, length, height, room,
  // floor }. Null where it would meet the shaft, a lair, a chest or another such room.
  function planRoom(mine, column, row, length, height) {
    const nearShaft = column < mine.shaft.left + mine.shaft.width + 4 && column + length > mine.shaft.left - 4;
    const meets = (left, right, upper, lower) => column <= right && column + length >= left && row - height <= lower && row + 2 >= upper;
    const taken = nearShaft
      || mine.lairs.some((lair) => meets(lair.column - 8, lair.column + 8, lair.row - 6, lair.row + 2))
      || mine.chests.some((chest) => meets(chest.column - 3, chest.column + 3, chest.row - 3, chest.row + 2))
      || [...mine.galleries, ...mine.halls].some((other) => meets(other.column - 3, other.column + other.length + 3, other.row - other.height - 3, other.row + 4));
    if (taken) {
      return null;
    }
    const room = [];
    const floor = [];
    for (let x = column; x < column + length; x += 1) {
      for (let y = row - height + 1; y <= row; y += 1) {
        room.push(mine.indexOf(x, y));
      }
      floor.push(mine.indexOf(x, row + 1));
    }
    return { column, row, length, height, room, floor, plugs: [] };
  }

  // Where the roof came down: two blocks of rock with good ore in it, so digging through
  // pays off.
  function addCaveIns(mine, random, gallery, layer) {
    const plugs = gallery.length > 14 ? 2 : 1;
    for (let plug = 0; plug < plugs; plug += 1) {
      const from = gallery.column + random.whole(3, gallery.length - 5);
      for (const x of [from, from + 1]) {
        for (let y = gallery.row - GALLERY.height + 1; y <= gallery.row; y += 1) {
          gallery.plugs.push({ index: mine.indexOf(x, y), ore: random.next() < 0.6 ? LAYER_ORES[layer].medium : null });
        }
      }
    }
  }

  // One hall in every layer for a landmark, the largest things in a mine. Like a gallery it is
  // { column, row, length, height, room, floor, plugs }, and look: which of the three
  // landmarks of the region stands in it. `floor` includes the ceiling here. There is good ore
  // overhead and at both ends, but none under the landmark, or people would dig it away.
  function digHalls(mine) {
    const random = createRandom(mine.seed + 7007);
    LAYERS.forEach(({ toRow }, layer) => {
      const top = Math.max(14, layer ? LAYERS[layer - 1].toRow + 2 : 0) + HALL.height;
      const bottom = Math.min(toRow, mine.rows) - 4;
      for (let attempt = 0; attempt < 80 && bottom > top; attempt += 1) {
        const hall = planRoom(mine, random.whole(4, mine.columns - HALL.length - 5), random.whole(top, bottom), HALL.length, HALL.height);
        if (hall) {
          hall.look = LANDMARK_BY_LAYER[layer] ?? random.whole(0, 2);
          hall.floorOre = hall.floor.map((_, at) => ((at < 2 || at >= HALL.length - 2) && random.next() < 0.6 ? LAYER_ORES[layer].good : null));
          for (let x = hall.column; x < hall.column + HALL.length; x += 1) {
            hall.floor.push(mine.indexOf(x, hall.row - HALL.height));
            hall.floorOre.push(random.next() < 0.4 ? LAYER_ORES[layer].good : null);
          }
          openHall(mine, hall);
          mine.halls.push(hall);
          return;
        }
      }
    });
  }

  function openHall(mine, hall) {
    openGallery(mine, hall);
    hall.floor.forEach((index, at) => { mine.ores[index] = hall.floorOre[at]; });
  }

  function openGallery(mine, { room, floor, plugs }) {
    room.forEach((index) => { mine.quarters[index] = 0; });
    floor.forEach((index) => { mine.quarters[index] = WHOLE; });
    plugs.forEach(({ index, ore }) => {
      mine.quarters[index] = WHOLE;
      mine.ores[index] = ore;
    });
  }

  // Finds a place for every plant, stone and ruin. mine.decor is a list of rows, each a list
  // of { kind: "floor", "ceiling", "moss", "ruin" "rail" or "pool", what: a name from the lists
  // above, look: 0 to 3, column, row: the open block it is in, flip, glows, layer }.
  function decorate(mine) {
    const random = createRandom(mine.seed + 5309);
    mine.decor = Array.from({ length: mine.rows }, () => []);
    const add = (thing) => mine.decor[thing.row].push({ look: random.whole(0, 3), flip: random.next() < 0.5, glows: doesGlow(thing.what, mine.region), layer: mine.rocks[mine.indexOf(thing.column, thing.row)], ...thing });
    const busy = new Set(mine.chests.map(({ column, row }) => mine.indexOf(column, row)));
    mine.galleries.forEach((gallery) => furnish(mine, random, gallery, busy, add));
    // Nothing small stands in front of a landmark.
    mine.halls.forEach(({ column, row, length }) => { for (let x = column + 2; x < column + length - 2; x += 1) busy.add(mine.indexOf(x, row)); });
    for (let row = 2; row < mine.rows - 1; row += 1) {
      let patch = 0; // blocks of moss still to come
      for (let column = 1; column < mine.columns - 1; column += 1) {
        const index = mine.indexOf(column, row);
        if (mine.quarters[index] !== 0 || (column >= mine.shaft.left && column < mine.shaft.left + mine.shaft.width)) {
          patch = 0;
          continue;
        }
        const layer = mine.rocks[index];
        const onFloor = mine.quarters[index + mine.columns] === WHOLE;
        const underCeiling = mine.quarters[index - mine.columns] === WHOLE;
        if (onFloor) {
          patch = patch > 0 ? patch - 1 : random.next() < MOSS_SHARE ? random.whole(...MOSS_PATCH) : 0;
          if (patch > 0) {
            add({ kind: "moss", what: "moss", column, row, look: column % 4, flip: false });
          }
          if (!busy.has(index) && random.next() < FLOOR_SHARE) {
            add({ kind: "floor", what: random.pick(mine.region === "grassland" ? FLOOR_LIFE[layer] : FLOOR_KINDS), column, row });
          }
        }
        if (underCeiling && random.next() < CEILING_SHARE) {
          const what = random.pick(mine.region === "grassland" ? CEILING_LIFE[layer] : CEILING_KINDS);
          add({ kind: "ceiling", what, column, row, ...(what === "cobwebs" ? { look: cobwebLook(mine, index) } : {}) });
        }
      }
    }
  }

  // Pools on the floor of wide caves, shallow enough to wade through. Every block of one is a
  // thing of the kind "pool"; the middle one has `fall`: how many open blocks are above it,
  // if something pours down from the ceiling there. `end` is -1 at the left bank and 1 at the right one,
  // `hot` is lava.
  function fillPools(mine) {
    const random = createRandom(mine.seed + 6113);
    const from = POOLS_FROM_LAYER[mine.region];
    for (let row = 12; row < mine.rows - 2; row += 1) {
      for (let column = 2; column < mine.columns - 9; column += 1) {
        const length = random.whole(...POOL_LENGTH);
        const wet = random.next() < POOL_SHARE && mine.rocks[mine.indexOf(column, row)] >= from && isBasin(mine, column, row, length);
        if (!wet) {
          continue;
        }
        const middle = column + Math.floor(length / 2);
        const fall = ceilingAbove(mine, middle, row);
        for (let x = column; x < column + length; x += 1) {
          const things = mine.decor[row];
          mine.decor[row] = things.filter((thing) => thing.column !== x || thing.kind === "ceiling");
          mine.decor[row].push({ kind: "pool", what: "pool", look: 0, flip: false, column: x, row, end: x === column ? -1 : x === column + length - 1 ? 1 : 0, layer: mine.rocks[mine.indexOf(x, row)], glows: GLOWING_POOLS.includes(mine.region) && (x - column) % 2 === 1, hot: mine.region === "grassland", ...(x === middle && fall ? { fall } : {}) });
        }
        column += length + 6;
      }
    }
  }

  // Level ground without ore and with air above, that nobody has built on.
  function isBasin(mine, column, row, length) {
    for (let x = column; x < column + length; x += 1) {
      const index = mine.indexOf(x, row);
      if (mine.quarters[index] !== 0 || mine.quarters[index - mine.columns] !== 0 || mine.quarters[index + mine.columns] !== WHOLE || mine.ores[index + mine.columns]) {
        return false; // ore must stay in sight
      }
    }
    // Whether [left, right] of some row, with a block to spare, is part of this room.
    const meets = (left, right, upper, lower) => column + length >= left && column <= right + 1 && row >= upper && row <= lower;
    const { left, width } = mine.shaft;
    return !meets(left - 2, left + width + 1, 0, mine.rows)
      && ![...mine.galleries, ...mine.halls].some((room) => meets(room.column, room.column + room.length, room.row - 1, room.row + 1))
      && !mine.chests.some((chest) => meets(chest.column - 1, chest.column + 1, chest.row - 1, chest.row + 1))
      && !mine.lairs.some((lair) => meets(lair.column - 8, lair.column + 8, lair.row - 6, lair.row + 2)); // the boss needs its floor
  }

  // How many open blocks lie above this one, 0 if the ceiling is too low, too high or broken.
  function ceilingAbove(mine, column, row) {
    for (let up = 1; up <= HIGHEST_FALL; up += 1) {
      if (row - up < 1 || mine.quarters[mine.indexOf(column, row - up)] !== 0) {
        return up > 2 && row - up >= 1 && mine.quarters[mine.indexOf(column, row - up)] === WHOLE ? up - 1 : 0;
      }
    }
    return 0;
  }

  // The first two cobwebs are for the left and the right corner of a room.
  const cobwebLook = (mine, index) => (mine.quarters[index - 1] === WHOLE ? 0 : mine.quarters[index + 1] === WHOLE ? 1 : 2);

  // Timber at regular distances, rails on the floor, and one or two things left behind.
  function furnish(mine, random, gallery, busy, add) {
    const { column, row, length, plugs } = gallery;
    const blocked = new Set(plugs.map(({ index }) => index));
    const isFree = (x) => [x - 1, x, x + 1].every((near) => !blocked.has(mine.indexOf(near, row)));
    for (let x = column; x < column + length; x += 1) {
      if (!blocked.has(mine.indexOf(x, row))) {
        add({ kind: "rail", what: "rail", column: x, row, flip: false });
        busy.add(mine.indexOf(x, row)); // no mushrooms on the tracks
      }
    }
    for (let x = column + 1; x < column + length - 1; x += FRAME_EVERY) {
      // In the ice these are a sledge and a crate, and nobody loses one every five blocks.
      if (isFree(x) && !(mine.region === "frozen" && random.next() < 0.5)) {
        add({ kind: "ruin", what: random.next() < 0.6 ? "frame" : "brokenFrame", column: x, row });
      }
    }
    for (const { index } of plugs.filter((_, number) => number % 4 === 1)) { // the lower left block of each cave-in
      const x = index % mine.columns;
      if (x - 2 >= column && !blocked.has(mine.indexOf(x - 1, row))) {
        add({ kind: "ruin", what: "caveIn", column: x - 1, row, flip: false });
      }
    }
    const places = [];
    for (let x = column + 3; x < column + length - 2; x += FRAME_EVERY) {
      if (isFree(x)) {
        places.push(x);
      }
    }
    for (const what of ["minecart", "skeleton", "keepOut"]) {
      if (places.length > 0 && random.next() < 0.55) {
        const [x] = places.splice(random.whole(0, places.length - 1), 1);
        add({ kind: "ruin", what, column: x, row });
      }
    }
  }

  // Whether the rock a thing grows on, and the room it needs, are still as they were, and
  // nobody has picked it up.
  function decorHolds(mine, { kind, what, column, row }) {
    const index = mine.indexOf(column, row);
    if (mine.taken.has(index) && PocketMiner.findOf({ kind, what })) { // read late: hazards.js comes after this file
      return false;
    }
    const support = kind === "ceiling" ? index - mine.columns : index + mine.columns;
    const needed = kind === "ceiling" ? 0b1100 : 0b0011; // the half of the block that it touches
    return mine.quarters[index] === 0 && (mine.quarters[support] & needed) === needed && !mine.ladders[index];
  }

  // For mines saved before any of this: a gallery is only dug where he has never looked,
  // and things only stand where it is open now.
  function fitDecor(mine) {
    mine.galleries = mine.galleries.filter((gallery) => {
      const unseen = [...gallery.room, ...gallery.floor].every((index) => !mine.seen[index]);
      if (unseen) {
        openGallery(mine, gallery);
      }
      return unseen;
    });
    fitHalls(mine);
  }

  // The same for halls, which came later still.
  function fitHalls(mine) {
    mine.halls = mine.halls.filter((hall) => {
      const unseen = [...hall.room, ...hall.floor].every((index) => !mine.seen[index]);
      if (unseen) {
        openHall(mine, hall);
      }
      return unseen;
    });
    mine.decor = mine.decor.map((row) => row.filter((thing) => decorHolds(mine, thing)));
  }

  Object.assign(PocketMiner, { digHalls, fillPools, fitHalls, CEILING_KINDS, FLOOR_KINDS, RUIN_KINDS, decorHolds, decorate, digGalleries, fitDecor });
})();
