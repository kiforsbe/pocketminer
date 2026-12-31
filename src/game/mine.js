"use strict";

// The mine's rock, ore, ladders and map, and how they are saved. It lasts from
// shift to shift; everything that moves lives in shift.js instead.
//
// Two grids are used. Blocks (column, row) are 32 pixels and carry the rock, ore
// and ladder. Quarters (qx, qy) are 16 pixels and are what gets dug: block
// (c, r) holds quarters (2c, 2r) to (2c+1, 2r+1). Row 0 is just under the grass.
(() => {
  const { LAYERS, LIFT_STOPS, decorate, digGalleries, digHalls, digOldShafts, fillPools, fitDecor, fitHalls, generateMine, openLair, placeHazards } = PocketMiner;

  const BLOCK = 32; // pixels
  const QUARTER = 16; // pixels
  const WHOLE = 0b1111; // all four quarters of a block
  // Rock is this much tougher in each next mine: as much as one level of the biceps perk gains,
  // and the sale of a large mine pays for one. More, and the first shift of a late mine finds
  // nothing he can dig.
  const TOUGHNESS_PER_GRADE = 2;
  const ORE_TOUGHNESS = 1.4; // ore is a bit harder than the rock around it
  const SAVE_BASE = 48; // the character "0"

  // Bits 1, 2, 4, 8: top left, top right, bottom left, bottom right.
  const quarterBit = (qx, qy) => 1 << ((qx & 1) + (qy & 1) * 2);

  // The rock itself: whole blocks for planning, four quarters each for digging.
  // Quarter coordinates (qx, qy) count in 16-pixel steps from the top left.
  class Mine {
    // Builds the whole mine at once. columns and rows are in blocks; liftStop is an
    // index into LIFT_STOPS. region and twist are keys of REGIONS and TWISTS in estate.js,
    // grade is how good the mine is; without them it is the first mine. oldShafts is false for
    // mines saved before there were any, see hazards.js. The arrays hold one value per block, see indexOf:
    //   rocks     index into LAYERS, also for dug blocks (the wall behind them)
    //   quarters  one bit per quarter that is still there, 0 when the block is empty
    //   ores      a key of ORES or null; stays after digging, so check quarters too
    //   ladders, seen   0 or 1
    //   damage    quarter -> power dealt so far; not saved, cracks are gone after a reload
    constructor({ seed, columns = 192, rows = 180, liftStop = 0, region = "grassland", twist = "ordinary", grade = 0, oldShafts = true }) {
      const { REGIONS, TWISTS } = PocketMiner; // read late: estate.js is loaded after this file
      this.seed = seed;
      this.region = Object.hasOwn(REGIONS, region) ? region : "grassland"; // a save may come from a newer game
      this.twist = Object.hasOwn(TWISTS, twist) ? twist : "ordinary";
      this.grade = grade;
      this.hardness = TOUGHNESS_PER_GRADE ** grade * (TWISTS[this.twist].toughness ?? 1); // factor on all toughness
      this.columns = columns;
      this.rows = rows;
      this.shaft = { left: Math.floor(columns / 2) - 1, width: 2 };
      this.rocks = new Uint8Array(columns * rows);
      this.quarters = new Uint8Array(columns * rows).fill(WHOLE);
      this.ores = new Array(columns * rows).fill(null);
      this.ladders = new Uint8Array(columns * rows);
      this.seen = new Uint8Array(columns * rows); // for the map
      this.damage = new Map();
      this.chests = []; // see hideChests in generate.js
      this.lairs = []; // see digLairs in generate.js
      this.galleries = []; // these three: see decor.js
      this.halls = [];
      this.decor = [];
      this.oldShafts = oldShafts;
      this.oldShaftsAt = []; // these three: see hazards.js
      this.traps = [];
      this.taken = new Set(); // numbers of the blocks where a find was picked up or a trap went off
      this.sign = null; // { column, row } where the Dodgy Doorknob leads, see systems/doorknob.js
      this.liftStop = liftStop;
      this.version = 0; // goes up when the rock changes, so drawings can be reused (ladders and damage do not count)
      generateMine(this);
      digGalleries(this);
      digHalls(this);
      digOldShafts(this);
      decorate(this);
      fillPools(this);
      placeHazards(this);
      this.applyLiftStop();
    }

    indexOf(column, row) {
      return row * this.columns + column;
    }

    get width() {
      return this.columns * BLOCK;
    }

    get height() {
      return this.rows * BLOCK;
    }

    // The first solid row under the shaft. The lift's floor rests on top of it.
    shaftBottomRow() {
      return Math.min(LIFT_STOPS[this.liftStop], this.rows - 2);
    }

    // Opens the shaft down to the current stop. Call it after changing liftStop.
    applyLiftStop() {
      for (let row = 0; row < this.shaftBottomRow(); row += 1) {
        for (let column = this.shaft.left; column < this.shaft.left + this.shaft.width; column += 1) {
          this.quarters[this.indexOf(column, row)] = 0;
        }
      }
      this.version += 1;
    }

    // Makes a block whole again with this rock and ore. For building test mines.
    setBlock(column, row, { rock, ore = null }) {
      const index = this.indexOf(column, row);
      this.rocks[index] = rock;
      this.ores[index] = ore;
      this.quarters[index] = WHOLE;
      this.version += 1;
    }

    // Takes quarters. Above the ground is open sky; the sides and bottom of the world
    // are solid, so nothing can fall out.
    isSolid(qx, qy) {
      if (qy < 0) {
        return false;
      }
      if (qx < 0 || qx >= this.columns * 2 || qy >= this.rows * 2) {
        return true;
      }
      return (this.quarters[this.indexOf(qx >> 1, qy >> 1)] & quarterBit(qx, qy)) !== 0;
    }

    inside(column, row) {
      return column >= 0 && row >= 0 && column < this.columns && row < this.rows;
    }

    hasLadder(column, row) {
      return this.inside(column, row) && this.ladders[this.indexOf(column, row)] === 1;
    }

    // Returns whether a piece was placed. A block that is still whole has no room.
    addLadder(column, row) {
      if (!this.inside(column, row) || this.hasLadder(column, row) || this.quarters[this.indexOf(column, row)] === WHOLE) {
        return false;
      }
      this.ladders[this.indexOf(column, row)] = 1;
      return true;
    }

    hasSeen(column, row) {
      return this.inside(column, row) && this.seen[this.indexOf(column, row)] === 1;
    }

    // Puts a block on the map.
    look(column, row) {
      if (this.inside(column, row)) {
        this.seen[this.indexOf(column, row)] = 1;
      }
    }

    // Solid and inside the world: the edges are solid but cannot be dug.
    canDig(qx, qy) {
      return qx >= 0 && qy >= 0 && qx < this.columns * 2 && qy < this.rows * 2 && this.isSolid(qx, qy);
    }

    // Digging power needed to break this quarter.
    toughnessAt(qx, qy) {
      const index = this.indexOf(qx >> 1, qy >> 1);
      return LAYERS[this.rocks[index]].toughness * (this.ores[index] ? ORE_TOUGHNESS : 1) * this.hardness;
    }

    // How far a quarter is from breaking, from 0 (whole) to 1.
    damageAt(qx, qy) {
      const dealt = this.damage.get(qy * this.columns * 2 + qx);
      return dealt ? dealt / this.toughnessAt(qx, qy) : 0;
    }

    // Deals `power` to one quarter. Returns { broken, leftover, rock, ore }, where
    // leftover is the power not needed, to be spent on the next quarter. rock and ore
    // are missing if there was nothing to dig. Dropping the ore is up to the caller.
    hit(qx, qy, power) {
      if (!this.canDig(qx, qy)) {
        return { broken: false, leftover: 0 };
      }
      const key = qy * this.columns * 2 + qx; // the same key as in damageAt
      const index = this.indexOf(qx >> 1, qy >> 1);
      const dealt = (this.damage.get(key) ?? 0) + power;
      const toughness = this.toughnessAt(qx, qy);
      if (dealt < toughness) {
        this.damage.set(key, dealt);
        return { broken: false, leftover: 0, rock: this.rocks[index], ore: this.ores[index] };
      }
      this.damage.delete(key);
      this.quarters[index] &= ~quarterBit(qx, qy);
      this.version += 1;
      return { broken: true, leftover: dealt - toughness, rock: this.rocks[index], ore: this.ores[index] };
    }

    // Ore blocks within `near` columns of the shaft. Only the tests use this.
    countOre(ore, { fromRow, toRow, near }) {
      let count = 0;
      for (let row = fromRow; row <= toRow; row += 1) {
        for (let column = this.shaft.left - near; column <= this.shaft.left + near; column += 1) {
          const index = this.indexOf(column, row);
          count += this.ores[index] === ore && this.quarters[index] ? 1 : 0;
        }
      }
      return count;
    }

    // Blocks in the biggest connected open space, by flood fill. Only the tests use this.
    largestCave() {
      const seen = new Uint8Array(this.quarters.length);
      let largest = 0;
      for (let start = 0; start < seen.length; start += 1) {
        if (seen[start] || this.quarters[start]) {
          continue;
        }
        const queue = [start];
        seen[start] = 1;
        let size = 0;
        while (queue.length) {
          const index = queue.pop();
          const column = index % this.columns;
          size += 1;
          for (const [next, valid] of [
            [index - 1, column > 0], [index + 1, column < this.columns - 1],
            [index - this.columns, index >= this.columns], [index + this.columns, index < seen.length - this.columns],
          ]) {
            if (valid && !seen[next] && !this.quarters[next]) {
              seen[next] = 1;
              queue.push(next);
            }
          }
        }
        largest = Math.max(largest, size);
      }
      return largest;
    }

    // The rock is rebuilt from the seed, so only what changed is stored: one letter
    // per block for its remaining quarters (bits 0-3), ladder (4) and place on the map
    // (5). That is about 35 KB for a full mine, small enough for browser storage.
    toSave() {
      let blocks = "";
      for (let index = 0; index < this.quarters.length; index += 1) {
        blocks += String.fromCharCode(SAVE_BASE + this.quarters[index] + this.ladders[index] * 16 + this.seen[index] * 32);
      }
      return {
        seed: this.seed, region: this.region, twist: this.twist, grade: this.grade, columns: this.columns, rows: this.rows, liftStop: this.liftStop, blocks,
        opened: this.chests.flatMap((chest, index) => (chest.opened ? [index] : [])), beaten: this.lairs.flatMap((lair, index) => (lair.beaten ? [index] : [])),
        decorated: true, halls: true, oldShafts: this.oldShafts, taken: [...this.taken], sign: this.sign,
      };
    }

    // Rebuilds a mine from toSave(). Blocks of the wrong length are ignored, which
    // gives an undug mine instead of a crash.
    static fromSave({ blocks, opened, beaten, decorated, halls, sign = null, taken = [], oldShafts = false, ...options }) {
      const mine = new Mine({ ...options, oldShafts });
      mine.sign = sign;
      mine.taken = new Set(taken);
      if (blocks?.length === mine.quarters.length) {
        for (let index = 0; index < blocks.length; index += 1) {
          const value = blocks.charCodeAt(index) - SAVE_BASE;
          mine.quarters[index] = value & WHOLE;
          mine.ladders[index] = (value >> 4) & 1;
          mine.seen[index] = (value >> 5) & 1;
        }
      }
      if (opened) {
        opened.forEach((index) => { mine.chests[index].opened = true; });
      } else {
        mine.fitChests();
      }
      if (beaten) {
        beaten.forEach((index) => { mine.lairs[index].beaten = true; });
      } else {
        mine.fitLairs();
      }
      if (!decorated) {
        fitDecor(mine);
      } else if (!halls) {
        fitHalls(mine);
      }
      return mine;
    }

    // The same for bosses: a lair cannot appear where he has already been.
    fitLairs() {
      for (const lair of this.lairs) {
        lair.beaten = [...lair.room, ...lair.floor].some((index) => this.seen[index]);
        if (!lair.beaten) {
          openLair(this, lair);
        }
      }
    }

    // For mines saved before there were chests. Where he has never looked, a room is
    // hollowed out for the chest as if it had always been there. A chest in a part he
    // knows is left out: it cannot appear out of nowhere.
    fitChests() {
      for (const chest of this.chests) {
        chest.opened = chest.room.some((index) => this.seen[index]) || !this.quarters[this.indexOf(chest.column, chest.row + 1)];
        if (!chest.opened) {
          chest.room.forEach((index) => { this.quarters[index] = 0; });
        }
      }
    }
  }

  Object.assign(PocketMiner, { BLOCK, QUARTER, Mine });
})();
