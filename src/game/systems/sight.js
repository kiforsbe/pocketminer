"use strict";

(() => {
  const { BLOCK, centreOf } = PocketMiner;

  const LAMP_REACH = 6;
  const DARK_REACH = 3; // after the Bailiff has taken the lamp

  const lampReach = (economy) => (economy.repossessed.includes("lamp") ? DARK_REACH : LAMP_REACH);

  // Everything the lamp has shone on goes on the map.
  function sightSystem({ mine, miner, economy }) {
    const { x, y } = centreOf(miner);
    const column = Math.floor(x / BLOCK);
    const row = Math.floor(y / BLOCK);
    const reach = lampReach(economy);
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        if (dx * dx + dy * dy <= reach * reach + 1) {
          mine.look(column + dx, row + dy);
        }
      }
    }
  }

  Object.assign(PocketMiner, { lampReach, sightSystem });
})();
