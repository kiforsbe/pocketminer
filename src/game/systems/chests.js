"use strict";

// Treasure chests. Where they stand is decided in generate.js and remembered by the
// mine; here they become things in a shift that can be hit open.
//
// A wooden chest bursts into ore, much of it from the next layer. A golden chest offers
// three upgrades for free: it only puts the offer in `shift.choice`, and session.js
// stops the clock and asks the player.
(() => {
  const { BLOCK, GRAVITY, LAYER_ORES, STEP, UPGRADES, dropNugget, effectOf, isMaxed, moveVertically } = PocketMiner;

  const SIZE = Object.freeze({ width: 26, height: 18 });
  const HITS_TO_OPEN = 3; // enough to build up a little excitement
  const PICK_REACH = 26; // the same as for grubs
  const NUGGETS = 10; // in a chest of the first layer
  const NUGGETS_PER_LAYER = 3;
  // Shares of the ore in a wooden chest; the rest is the layer's medium ore.
  const GOOD_SHARE = 0.35;
  const JACKPOT_SHARE = 0.15;
  // Free levels from a golden chest: more in deeper layers, where one level means less.
  const FREE_LEVELS = 2;
  const ONE_AT_A_TIME = Object.freeze(["lift", "gloves", "jump"]); // each level of these is a big step

  const layerOf = (mine, { column, row }) => mine.rocks[mine.indexOf(column, row)];

  // Puts every unopened chest into the shift. `treasure` is { chest, hitsLeft, flash }.
  function spawnChests({ mine, entities }) {
    for (const chest of mine.chests) {
      if (!chest.opened) {
        entities.add({
          position: { x: chest.column * BLOCK + (BLOCK - SIZE.width) / 2, y: (chest.row + 1) * BLOCK - SIZE.height },
          size: { ...SIZE },
          velocity: { x: 0, y: 0 },
          contact: { grounded: true, climbsLedges: false, stepOffset: 0, sinceGround: 0 },
          treasure: { chest, hitsLeft: HITS_TO_OPEN, flash: 0 },
        });
      }
    }
  }

  // Chests are heavy: dig away the ground and they fall.
  function chestSystem(shift) {
    for (const entity of shift.entities.with("treasure")) {
      entity.treasure.flash = Math.max(0, entity.treasure.flash - STEP * 5);
      entity.velocity.y += GRAVITY * STEP;
      moveVertically(shift.mine, entity, entity.velocity.y * STEP);
    }
  }

  // A blow of the pick, tried before digging. Returns true if it struck a chest.
  // Emits chestHit, or chestOpen when it gives way.
  function hitChest(shift, { position, size, digger }) {
    const reachX = digger.aim.x * PICK_REACH;
    const reachY = digger.aim.y * PICK_REACH;
    // From his body to the end of the pick, so a chest he stands in front of counts too.
    const left = position.x + Math.min(0, reachX);
    const right = position.x + size.width + Math.max(0, reachX);
    const top = position.y + Math.min(0, reachY);
    const bottom = position.y + size.height + Math.max(0, reachY);
    const struck = shift.entities.with("treasure").find((other) => other.position.x < right
      && other.position.x + other.size.width > left
      && other.position.y < bottom
      && other.position.y + other.size.height > top);
    if (struck) {
      strikeChest(shift, struck, 1);
    }
    return Boolean(struck);
  }

  // Hits a chest `blows` times at once. Opening a golden one also gives a gold tooth, see
  // ../skills.js.
  function strikeChest(shift, struck, blows) {
    const { treasure } = struck;
    const at = { x: struck.position.x + SIZE.width / 2, y: struck.position.y + SIZE.height / 2 };
    treasure.hitsLeft -= blows;
    treasure.flash = 1;
    if (treasure.hitsLeft > 0) {
      shift.emit("chestHit", at);
      return;
    }
    shift.entities.remove(struck);
    treasure.chest.opened = true;
    shift.emit("chestOpen", { ...at, kind: treasure.chest.kind });
    if (treasure.chest.kind === "gold") {
      shift.economy.teeth += 1;
      shift.choice = { options: freeUpgrades(shift, layerOf(shift.mine, treasure.chest)) };
    } else {
      burst(shift, layerOf(shift.mine, treasure.chest), at);
    }
  }

  function burst(shift, layer, { x, y }) {
    const { medium, good, jackpot } = LAYER_ORES[layer];
    const count = NUGGETS + layer * NUGGETS_PER_LAYER;
    for (let index = 0; index < count; index += 1) {
      const roll = shift.random.next();
      const ore = roll < JACKPOT_SHARE ? jackpot : roll < JACKPOT_SHARE + GOOD_SHARE ? good : medium;
      dropNugget(shift, ore, x, y);
    }
  }

  // Three different upgrades that are not sold out, as [{ id, levels }].
  function freeUpgrades({ economy, random }, layer) {
    const left = Object.keys(UPGRADES).filter((id) => !isMaxed(economy, id));
    const options = [];
    while (options.length < 3 && left.length > 0) {
      const [id] = left.splice(random.whole(0, left.length - 1), 1);
      const wanted = ONE_AT_A_TIME.includes(id) ? 1 : FREE_LEVELS + layer;
      options.push({ id, levels: Math.min(wanted, (UPGRADES[id].maxLevel ?? Infinity) - economy.levels[id]) });
    }
    return options;
  }

  // Takes one of the three. More ladders or a longer shift help at once, not only the
  // next time.
  function takeChestPrize(shift, index) {
    const { economy } = shift;
    const { id, levels } = shift.choice.options[index];
    const before = effectOf(id, economy.levels[id]);
    economy.levels[id] += levels;
    const gained = effectOf(id, economy.levels[id]) - before;
    if (id === "ladders") {
      shift.ladders += gained;
    } else if (id === "time") {
      shift.timeLeft += gained;
      shift.duration += gained;
    }
    shift.choice = null;
  }

  Object.assign(PocketMiner, { chestSystem, hitChest, spawnChests, strikeChest, takeChestPrize });
})();
