"use strict";

// Random numbers that can be repeated. The rules must use this and never
// Math.random, otherwise saves, tests and the demo stop being repeatable.
(() => {
  // Small seeded generator (mulberry32). A mine is rebuilt from its seed when a save
  // is loaded, so changing the sequence would change every saved mine.
  //   next()               0 up to, but not including, 1
  //   between(low, high)   any number in the range
  //   whole(low, high)     a whole number, both ends included
  //   pick(items)          one of the items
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
