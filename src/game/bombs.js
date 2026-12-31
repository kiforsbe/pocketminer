"use strict";

// The bombs: names, prices and strengths. How they fly, wander and go off is in
// systems/bombs.js.
//
// A bomb is bought once with money and from then on he gets a handful for every shift in
// this mine, free of charge. More money makes them more and bigger. How hard they hit follows from his
// pick (`force`, in swings), so they stay useful and never open a layer too early.
(() => {
  const PRICE_GROWTH = 2; // steeper than upgrades, because each level is felt
  const MOST_LEVELS = 10;

  // count(level) bombs a shift, radius(level) in blocks, fuse in seconds. The order is the
  // order of the pictures. Never rename a key: it is stored in saves.
  const BOMBS = Object.freeze({
    dynamite: { label: "Dynamite", joke: "The instructions were on the fuse.", price: 40, basePrice: 25, force: 8, fuse: 1.7, count: (level) => 2 + level, radius: (level) => 1.8 + level * 0.1 },
    dolly: { label: "Dolly", joke: "She goes where she wants. Then she goes everywhere.", price: 300, basePrice: 150, force: 14, fuse: 7.5, count: (level) => 1 + Math.floor(level / 2), radius: (level) => 3 + level * 0.15 },
    gum: { label: "Chewing Gum", joke: "Mint. Sticks to walls, shoes and careers.", price: 900, basePrice: 400, force: 10, fuse: 2, count: (level) => 2 + Math.floor(level / 2), radius: (level) => 2.2 + level * 0.12 },
    melon: { label: "Cluster Melon", joke: "One of your five a day. Bang.", price: 4000, basePrice: 1500, force: 9, fuse: 1.6, slices: 6, count: (level) => 1 + Math.floor(level / 2), radius: (level) => 2 + level * 0.1 },
    big: { label: "The Big One", joke: "It has a moustache, so it must be serious.", price: 20000, basePrice: 7000, force: 22, fuse: 2.8, count: (level) => 1 + Math.floor(level / 3), radius: (level) => 5 + level * 0.25 },
  });

  const bombLevel = (economy, id) => economy.bombs[id] ?? 0;
  // Euros for the bomb itself or its next level, or null when there is nothing left to buy.
  function bombPrice(economy, id) {
    const level = bombLevel(economy, id);
    const { price, basePrice } = BOMBS[id];
    const scale = PocketMiner.priceScale(economy.grade); // better mines have dearer shops
    return level === 0 ? Math.ceil(price * scale) : level < MOST_LEVELS ? Math.ceil(basePrice * PRICE_GROWTH ** (level - 1) * scale) : null;
  }
  const canBuyBomb = (economy, id) => bombPrice(economy, id) !== null && economy.money >= bombPrice(economy, id);

  // Buys a bomb or a level. Returns false, and changes nothing, if that is not possible.
  // A new one is the next he throws.
  function buyBomb(economy, id) {
    if (!canBuyBomb(economy, id)) {
      return false;
    }
    economy.money -= bombPrice(economy, id);
    economy.bombs[id] = bombLevel(economy, id) + 1;
    if (economy.bombs[id] === 1) {
      economy.chosenBomb = id;
    }
    return true;
  }

  // What he takes along on a shift: { id: how many } of every kind he owns.
  const packBombs = (economy) => Object.fromEntries(Object.keys(BOMBS).filter((id) => bombLevel(economy, id)).map((id) => [id, BOMBS[id].count(bombLevel(economy, id))]));

  Object.assign(PocketMiner, { BOMBS: Object.fromEntries(Object.entries(BOMBS).map(([id, bomb]) => [id, Object.freeze({ ...bomb, maxLevel: MOST_LEVELS })])), bombLevel, bombPrice, buyBomb, canBuyBomb, packBombs });
})();
