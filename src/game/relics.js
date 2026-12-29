"use strict";

// The relics from golden chests: strange things that change how he digs. They cannot be
// bought, which is what makes a chest exciting. What they do in the mine is in
// systems/relics.js; here are their names, words and strengths.
//
// He keeps them as long as he keeps the mine. Finding one again makes it stronger, up to
// MOST_LEVELS.
(() => {
  const MOST_LEVELS = 3;
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

  // The doorknob does something else at every level.
  const KNOB_TELLS = Object.freeze([
    "Throws you to some free spot nearby. Or into a wall",
    "Throws you close to the lift, or close to your sign",
    "Takes you to the lift and back to your sign",
  ]);

  // `levels` holds the strength at level 1, 2 and 3; `tell` says what that means. The
  // order is the order of the pictures. Never rename a key: it is stored in saves.
  const RELICS = Object.freeze({
    canary: { label: "Nervous Canary", joke: "Panics near treasure. And spoons.", levels: [18, 26, 40], tell: (blocks) => `Shows chests and lairs within ${blocks} blocks on the map` },
    matches: { label: "Grandma's Matches", joke: "She used them for the oven. Mostly.", levels: [14, 10, 6], tell: (breaks) => `Every ${breaks}th piece of rock explodes` },
    magnet: { label: "Fridge Magnet", joke: "Smells of cheese. Attracts gold.", levels: [1.8, 2.6, 3.6], tell: (times) => `Ore flies to you from ${times} times as far` },
    echo: { label: "Echo Pick", joke: "Hits things you did not even look at.", levels: [8, 16, 40], tell: (pieces) => `Breaking ore also breaks ${pieces} pieces of the same vein` },
    springs: { label: "Bouncy Boots", joke: "Property of a castle. A bouncy one.", levels: [1, 2, 3], tell: (jumps) => `${plural(jumps, "extra jump")} in mid-air` },
    cat: { label: "Lucky Cat", joke: "It waves. Things happen.", levels: [0.12, 0.24, 0.4], tell: (chance) => `${Math.round(chance * 100)}% luck: ore counts twice` },
    moustache: { label: "Fake Moustache", joke: "'I am looking for a man WITHOUT a moustache.'", levels: [6, 9, 14], tell: (seconds) => `Fools the Bailiff for ${seconds} seconds` },
    slippers: { label: "Lead Slippers", joke: "Comfortable. Deadly for floors.", levels: [1, 3, 5], tell: (blocks) => `A long fall smashes ${plural(blocks, "block")} of floor` },
    sneeze: { label: "Alchemist's Sneeze", joke: "Bless you. No, really.", levels: [0.1, 0.18, 0.3], tell: (chance) => `${Math.round(chance * 100)}% of ore turns into something better` },
    espresso: { label: "Mine Espresso", joke: "Legal in most countries.", levels: [0.6, 1, 1.6], tell: (faster) => `Collecting ore makes you dig up to ${Math.round(faster * 100)}% faster` },
    kevin: { label: "Kevin", joke: "Gary's nephew. We do not talk about Gary.", levels: [2.4, 1.6, 0.9], tell: (seconds) => `A tame grub fetches ore every ${seconds} seconds` },
    clock: { label: "Broken Clock", joke: "Wrong twice a day. In your favour.", levels: [1, 2, 3], tell: (times) => `+${times * 2} s for a grub, +${times * 4} for a chest, +${times * 10} for a boss` },
    doorknob: { label: "Dodgy Doorknob", joke: "Opens every door. Even where there is none.", levels: [1, 2, 3], tell: (level) => KNOB_TELLS[level - 1] },
    lunchbox: { label: "Bottomless Lunchbox", joke: "The sandwich fell in years ago.", levels: [0.12, 0.22, 0.35], tell: (chance) => `${Math.round(chance * 100)}% of ore drops straight into the lift` },
  });

  // Two relics that melt into something far bigger. It takes one of them at level 3 and the
  // other at any level; then the next golden chest offers the fusion. Both parts count as
  // level 3 from then on. `tell` says what comes on top of them.
  const FUSIONS = Object.freeze({
    revenge: { label: "Grandma's Revenge", joke: "She said NOT to touch the matches.", parts: ["matches", "echo"], tell: "Every piece an echo breaks explodes as well" },
    blackhole: { label: "Black Hole Cat", joke: "It waves goodbye to physics.", parts: ["magnet", "cat"], tell: "Every 5 seconds it sucks the ore around you out of the rock" },
    meteor: { label: "Meteor Boots", joke: "The dinosaurs would like a word.", parts: ["springs", "slippers"], tell: "Jump, fall, crater: 3 blocks all around" },
    squadron: { label: "Kevin's Squadron", joke: "Kevin made friends. They have goggles.", parts: ["kevin", "canary"], tell: "Three Kevins, in formation" },
    midas: { label: "Midas Flu", joke: "Highly contagious. Highly profitable.", parts: ["sneeze", "espresso"], tell: "While you are buzzing, 60% of ore turns into something better" },
    dayoff: { label: "The Bailiff's Day Off", joke: "He sends a postcard. With an invoice.", parts: ["moustache", "clock"], tell: "The Bailiff only waves, and the last 15 seconds last 25" },
    revolving: { label: "Revolving Door", joke: "Please do not go round twice.", parts: ["doorknob", "lunchbox"], tell: "Your sign is a door to the lift. Ore goes through by itself" },
  });

  const hasFusion = (economy, id) => Boolean(economy.fusions[id]);
  const fusionOf = (relic) => Object.keys(FUSIONS).find((id) => FUSIONS[id].parts.includes(relic));
  const partnerOf = (relic) => FUSIONS[fusionOf(relic)].parts.find((part) => part !== relic);

  // Whether the parts are ready to melt together and have not done so yet.
  function canFuse(economy, id) {
    const levels = FUSIONS[id].parts.map((part) => relicLevel(economy, part));
    return !hasFusion(economy, id) && Math.max(...levels) >= MOST_LEVELS && Math.min(...levels) > 0;
  }

  function giveFusion(economy, id) {
    economy.fusions[id] = true;
    FUSIONS[id].parts.forEach((part) => { economy.relics[part] = MOST_LEVELS; });
  }

  const relicLevel = (economy, id) => economy.relics[id] ?? 0;
  // The strength he has now, or `without` when he does not own the relic.
  const relicEffect = (economy, id, without = 0) => (relicLevel(economy, id) ? RELICS[id].levels[relicLevel(economy, id) - 1] : without);
  const isRelicMaxed = (economy, id) => relicLevel(economy, id) >= MOST_LEVELS;
  // Relics in the order he will see them, each { id, level }.
  const ownedRelics = (economy) => Object.keys(RELICS).filter((id) => relicLevel(economy, id)).map((id) => ({ id, level: relicLevel(economy, id) }));

  function giveRelic(economy, id) {
    economy.relics[id] = Math.min(MOST_LEVELS, relicLevel(economy, id) + 1);
  }

  Object.assign(PocketMiner, { FUSIONS, RELICS, canFuse, fusionOf, giveFusion, giveRelic, hasFusion, isRelicMaxed, ownedRelics, partnerOf, relicEffect, relicLevel });
})();
