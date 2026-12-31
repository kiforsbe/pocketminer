"use strict";

// Treasure chests. Where they stand is decided in generate.js and remembered by the
// mine; here they become things in a shift that can be hit open.
//
// A wooden chest bursts into ore, much of it from the next layer. A golden chest offers
// three relics: it only puts the offer in `shift.choice`, and session.js stops the clock
// and asks the player. Every beaten boss leaves such a chest too, which opens by itself.
(() => {
  const { BLOCK, FUSIONS, GRAVITY, LAYER_ORES, RELICS, STEP, UPGRADES, canFuse, dropNugget, effectOf, giveFusion, giveRelic, isMaxed, isRelicMaxed, relicLevel, moveVertically, perkEffect, tryLuck } = PocketMiner;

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
  const ALL_THREE = 0.12; // chance that he may keep all three
  const WILD_DOLLY = 0.08; // chance that a sheep with a fuse was asleep in a wooden chest
  const ONE_AT_A_TIME = Object.freeze(["lift", "gloves", "jump", "hearts"]); // each level of these is a big step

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

  const BOSS_CHEST_OPENS = 1.4; // seconds after it popped out

  // The golden chest a boss had swallowed, at x, y in pixels.
  function dropBossChest(shift, x, y) {
    const chest = { column: Math.floor(x / BLOCK), row: Math.floor(y / BLOCK), kind: "gold", opened: false, room: [] };
    shift.entities.add({
      position: { x: x - SIZE.width / 2, y: y - SIZE.height },
      size: { ...SIZE },
      velocity: { x: 0, y: -260 },
      contact: { grounded: false, climbsLedges: false, stepOffset: 0, sinceGround: 0 },
      treasure: { chest, hitsLeft: HITS_TO_OPEN, flash: 0, opensIn: BOSS_CHEST_OPENS },
    });
  }

  // Chests are heavy: dig away the ground and they fall.
  function chestSystem(shift) {
    for (const entity of shift.entities.with("treasure")) {
      entity.treasure.flash = Math.max(0, entity.treasure.flash - STEP * 5);
      entity.velocity.y += GRAVITY * STEP;
      moveVertically(shift.mine, entity, entity.velocity.y * STEP);
      if (entity.treasure.opensIn !== undefined) {
        entity.treasure.opensIn -= STEP;
        entity.treasure.flash = Math.max(entity.treasure.flash, 0.5); // it rattles
        if (entity.treasure.opensIn <= 0) {
          strikeChest(shift, entity, Infinity);
        }
      }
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

  // Hits a chest `blows` times at once. Opening a golden one also gives a diamond and a
  // wooden one a chip of one, see ../luck.js.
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
    const isGold = treasure.chest.kind === "gold";
    shift.emit("chestOpen", { ...at, kind: treasure.chest.kind, diamonds: isGold ? 1 : 0 });
    const teeth = tryLuck(shift, isGold ? "goldenChest" : "woodenChest", at);
    if (isGold) {
      shift.economy.diamonds += 1;
      // `picks` is how many of the options he may still take. The screen of the chest hides the
      // mine, so it has to tell about the tooth itself.
      shift.choice = { options: prizes(shift, layerOf(shift.mine, treasure.chest)), all: shift.random.next() < ALL_THREE, picks: 1 + perkEffect(shift.economy, "fingers"), teeth };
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
    // Read late: bombs.js is loaded after this file.
    if (shift.random.next() < WILD_DOLLY && PocketMiner.addBomb(shift, "dolly", x, y + SIZE.height / 2)) {
      shift.emit("wildDolly", { x, y });
    }
  }

  // Three relics he does not have at full strength yet. Once he owns nearly everything,
  // free upgrades fill the gaps.
  function prizes(shift, layer) {
    const { economy, random } = shift;
    // Relics he already has come up twice as often, so that he can finish what he began.
    const left = Object.keys(RELICS).filter((id) => !isRelicMaxed(economy, id)).flatMap((id) => (relicLevel(economy, id) ? [id, id] : [id]));
    // A fusion that is ready always lies on top.
    const options = Object.keys(FUSIONS).filter((id) => canFuse(economy, id)).slice(0, 1).map((fusion) => ({ fusion }));
    while (options.length < 3 && left.length > 0) {
      const relic = random.pick(left);
      options.push({ relic });
      left.splice(0, left.length, ...left.filter((id) => id !== relic));
    }
    return [...options, ...freeUpgrades(shift, layer)].slice(0, 3);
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

  // Takes one of the three, or everything with "all" on a lucky day. With sticky fingers the
  // choice stays, without what he took, until he has had both.
  function takeChestPrize(shift, index) {
    const { options, picks } = shift.choice;
    (index === "all" ? options : [options[index]]).forEach((option) => {
      if (option.fusion) {
        giveFusion(shift.economy, option.fusion);
      } else if (option.relic) {
        giveRelic(shift.economy, option.relic);
      } else {
        giveUpgrade(shift, option);
      }
    });
    const rest = options.filter((option, at) => at !== index && !(option.relic && isRelicMaxed(shift.economy, option.relic))); // a fusion makes its parts as strong as they get
    shift.choice = index !== "all" && picks > 1 && rest.length > 0 ? { ...shift.choice, options: rest, picks: picks - 1 } : null;
  }

  // More ladders, more hearts or a longer shift help at once, not only the next time.
  function giveUpgrade(shift, { id, levels }) {
    const { economy } = shift;
    const before = effectOf(id, economy.levels[id]);
    economy.levels[id] += levels;
    const gained = effectOf(id, economy.levels[id]) - before;
    if (id === "ladders") {
      shift.ladders += gained;
    } else if (id === "time") {
      shift.timeLeft += gained;
      shift.duration += gained;
    } else if (id === "hearts") {
      shift.hearts.most += gained;
      shift.hearts.left += gained;
    }
  }

  Object.assign(PocketMiner, { chestSystem, dropBossChest, hitChest, spawnChests, strikeChest, takeChestPrize });
})();
