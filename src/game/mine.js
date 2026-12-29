"use strict";

(() => {
  const { LAYERS, generateMine } = PocketMiner;

  const BLOCK = 32;
  const QUARTER = 16;
  const LIFT_STOPS = Object.freeze([10, 22, 36, 52, 70, 90, 112, 136, 162]);
  const WHOLE = 0b1111;
  const ORE_TOUGHNESS = 1.4;
  const SAVE_BASE = 48; // the character "0"

  const quarterBit = (qx, qy) => 1 << ((qx & 1) + (qy & 1) * 2);

  // The rock itself: whole blocks for planning, four quarters each for digging.
  // Quarter coordinates (qx, qy) count in 16-pixel steps from the top left.
  class Mine {
    constructor({ seed, columns = 192, rows = 180, liftStop = 0 }) {
      this.seed = seed;
      this.columns = columns;
      this.rows = rows;
      this.shaft = { left: Math.floor(columns / 2) - 1, width: 2 };
      this.rocks = new Uint8Array(columns * rows);
      this.quarters = new Uint8Array(columns * rows).fill(WHOLE);
      this.ores = new Array(columns * rows).fill(null);
      this.ladders = new Uint8Array(columns * rows);
      this.seen = new Uint8Array(columns * rows); // for the map
      this.damage = new Map();
      this.liftStop = liftStop;
      this.version = 0; // goes up when the rock changes, so drawings can be reused
      generateMine(this);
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

    shaftBottomRow() {
      return Math.min(LIFT_STOPS[this.liftStop], this.rows - 2);
    }

    applyLiftStop() {
      for (let row = 0; row < this.shaftBottomRow(); row += 1) {
        for (let column = this.shaft.left; column < this.shaft.left + this.shaft.width; column += 1) {
          this.quarters[this.indexOf(column, row)] = 0;
        }
      }
      this.version += 1;
    }

    setBlock(column, row, { rock, ore = null }) {
      const index = this.indexOf(column, row);
      this.rocks[index] = rock;
      this.ores[index] = ore;
      this.quarters[index] = WHOLE;
      this.version += 1;
    }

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

    // Ladders need a block the miner fits through.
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

    look(column, row) {
      if (this.inside(column, row)) {
        this.seen[this.indexOf(column, row)] = 1;
      }
    }

    canDig(qx, qy) {
      return qx >= 0 && qy >= 0 && qx < this.columns * 2 && qy < this.rows * 2 && this.isSolid(qx, qy);
    }

    toughnessAt(qx, qy) {
      const index = this.indexOf(qx >> 1, qy >> 1);
      return LAYERS[this.rocks[index]].toughness * (this.ores[index] ? ORE_TOUGHNESS : 1);
    }

    // How far a quarter is from breaking, from 0 (whole) to 1.
    damageAt(qx, qy) {
      const dealt = this.damage.get(qy * this.columns * 2 + qx);
      return dealt ? dealt / this.toughnessAt(qx, qy) : 0;
    }

    hit(qx, qy, power) {
      if (!this.canDig(qx, qy)) {
        return { broken: false, leftover: 0 };
      }
      const key = qy * this.columns * 2 + qx;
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

    // The rock is rebuilt from the seed, so only what changed is stored: one
    // letter per block for its remaining quarters, ladder and place on the map.
    toSave() {
      let blocks = "";
      for (let index = 0; index < this.quarters.length; index += 1) {
        blocks += String.fromCharCode(SAVE_BASE + this.quarters[index] + this.ladders[index] * 16 + this.seen[index] * 32);
      }
      return { seed: this.seed, columns: this.columns, rows: this.rows, liftStop: this.liftStop, blocks };
    }

    static fromSave({ blocks, ...options }) {
      const mine = new Mine(options);
      if (blocks?.length === mine.quarters.length) {
        for (let index = 0; index < blocks.length; index += 1) {
          const value = blocks.charCodeAt(index) - SAVE_BASE;
          mine.quarters[index] = value & WHOLE;
          mine.ladders[index] = (value >> 4) & 1;
          mine.seen[index] = (value >> 5) & 1;
        }
      }
      return mine;
    }
  }

  Object.assign(PocketMiner, { BLOCK, QUARTER, LIFT_STOPS, Mine });
})();
