"use strict";

(() => {
  // Small seeded generator (mulberry32), so a mine can be rebuilt from its seed.
  function createRandom(seed) {
    let state = seed >>> 0;
    const next = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), state | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
    return {
      next,
      between: (low, high) => low + next() * (high - low),
      whole: (low, high) => Math.floor(low + next() * (high - low + 1)),
      pick: (items) => items[Math.floor(next() * items.length)],
    };
  }

  Object.assign(PocketMiner, { createRandom });
})();
