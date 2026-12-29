"use strict";

// The miner's lamp as far as the rules care: what gets on the map. Drawing the
// darkness is render/light.js, which should use the same reach.
(() => {
  const { BLOCK, centreOf } = PocketMiner;

  const LAMP_REACH = 8; // blocks
  const DARK_REACH = 4; // after the Bailiff has taken the lamp

  // How far the lamp shines, in blocks.
  const lampReach = (economy) => (economy.repossessed.includes("lamp") ? DARK_REACH : LAMP_REACH);

  // Everything the lamp has shone on goes on the map.
  function sightSystem({ mine, miner, economy }) {
    const { x, y } = centreOf(miner);
    const column = Math.floor(x / BLOCK);
    const row = Math.floor(y / BLOCK);
    const reach = lampReach(economy);
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        if (dx * dx + dy * dy <= reach * reach + 1) { // + 1 rounds off the lonely tips of the circle
          mine.look(column + dx, row + dy);
        }
      }
    }
  }

  Object.assign(PocketMiner, { lampReach, sightSystem });
})();
