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
        const gallery = planGallery(mine, column, random.whole(top, bottom), length);
        if (gallery) {
          addCaveIns(mine, random, gallery, layer);
          openGallery(mine, gallery);
          mine.galleries.push(gallery);
          count += 1;
        }
      }
    });
  }

  // Returns null where it would meet the shaft, a lair, a chest or another gallery.
  function planGallery(mine, column, row, length) {
    const nearShaft = column < mine.shaft.left + mine.shaft.width + 4 && column + length > mine.shaft.left - 4;
    const meets = (left, right, upper, lower) => column <= right && column + length >= left && row - GALLERY.height <= lower && row + 2 >= upper;
    const taken = nearShaft
      || mine.lairs.some((lair) => meets(lair.column - 8, lair.column + 8, lair.row - 6, lair.row + 2))
      || mine.chests.some((chest) => meets(chest.column - 3, chest.column + 3, chest.row - 3, chest.row + 2))
      || mine.galleries.some((other) => meets(other.column - 3, other.column + other.length + 3, other.row - 5, other.row + 4));
    if (taken) {
      return null;
    }
    const room = [];
    const floor = [];
    for (let x = column; x < column + length; x += 1) {
      for (let y = row - GALLERY.height + 1; y <= row; y += 1) {
        room.push(mine.indexOf(x, y));
      }
      floor.push(mine.indexOf(x, row + 1));
    }
    return { column, row, length, room, floor, plugs: [] };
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

  function openGallery(mine, { room, floor, plugs }) {
    room.forEach((index) => { mine.quarters[index] = 0; });
    floor.forEach((index) => { mine.quarters[index] = WHOLE; });
    plugs.forEach(({ index, ore }) => {
      mine.quarters[index] = WHOLE;
      mine.ores[index] = ore;
    });
  }

  // Finds a place for every plant, stone and ruin. mine.decor is a list of rows, each a list
  // of { kind: "floor", "ceiling", "moss", "ruin" or "rail", what: a name from the lists
  // above, look: 0 to 3, column, row: the open block it is in, flip, glows, layer }.
  function decorate(mine) {
    const random = createRandom(mine.seed + 5309);
    mine.decor = Array.from({ length: mine.rows }, () => []);
    const add = (thing) => mine.decor[thing.row].push({ look: random.whole(0, 3), flip: random.next() < 0.5, glows: GLOWING.includes(thing.what), layer: mine.rocks[mine.indexOf(thing.column, thing.row)], ...thing });
    const busy = new Set(mine.chests.map(({ column, row }) => mine.indexOf(column, row)));
    mine.galleries.forEach((gallery) => furnish(mine, random, gallery, busy, add));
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
            add({ kind: "floor", what: random.pick(FLOOR_LIFE[layer]), column, row });
          }
        }
        if (underCeiling && random.next() < CEILING_SHARE) {
          const what = random.pick(CEILING_LIFE[layer]);
          add({ kind: "ceiling", what, column, row, ...(what === "cobwebs" ? { look: cobwebLook(mine, index) } : {}) });
        }
      }
    }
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
      if (isFree(x)) {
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

  // Whether the rock a thing grows on, and the room it needs, are still as they were.
  function decorHolds(mine, { kind, column, row }) {
    const index = mine.indexOf(column, row);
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
    mine.decor = mine.decor.map((row) => row.filter((thing) => decorHolds(mine, thing)));
  }

  Object.assign(PocketMiner, { CEILING_KINDS, FLOOR_KINDS, RUIN_KINDS, decorHolds, decorate, digGalleries, fitDecor });
})();
