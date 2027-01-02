"use strict";

// The relics from golden chests: strange things that change how he digs. They cannot be
// bought, which is what makes a chest exciting. What they do in the mine is in
// systems/relics.js; here are their names, words and strengths.
//
// He keeps them as long as he keeps the mine. Finding one again makes it stronger, up to
// MOST_LEVELS.
(() => {
  const { say, wordedTable, written } = PocketMiner;
  const MOST_LEVELS = 3;

  // `levels` holds the strength at level 1, 2 and 3; `tell` says what that means. The
  // order is the order of the pictures. Never rename a key: it is stored in saves.
  const RELICS = wordedTable("relic", ["label", "joke"], {
    canary: { levels: [18, 26, 40], tell: (blocks) => say("relic.canary.tell", blocks) },
    matches: { levels: [14, 10, 6], tell: (breaks) => say("relic.matches.tell", breaks) },
    magnet: { levels: [1.8, 2.6, 3.6], tell: (times) => say("relic.magnet.tell", written(times)) },
    echo: { levels: [8, 16, 40], tell: (pieces) => say("relic.echo.tell", pieces) },
    springs: { levels: [1, 2, 3], tell: (jumps) => say("relic.springs.tell", jumps) },
    cat: { levels: [0.12, 0.24, 0.4], tell: (chance) => say("relic.cat.tell", Math.round(chance * 100)) },
    moustache: { levels: [6, 9, 14], tell: (seconds) => say("relic.moustache.tell", seconds) },
    slippers: { levels: [1, 3, 5], tell: (blocks) => say("relic.slippers.tell", blocks) },
    sneeze: { levels: [0.1, 0.18, 0.3], tell: (chance) => say("relic.sneeze.tell", Math.round(chance * 100)) },
    espresso: { levels: [0.6, 1, 1.6], tell: (faster) => say("relic.espresso.tell", Math.round(faster * 100)) },
    kevin: { levels: [2.4, 1.6, 0.9], tell: (seconds) => say("relic.kevin.tell", written(seconds)) },
    clock: { levels: [1, 2, 3], tell: (times) => say("relic.clock.tell", times * 2, times * 4, times * 10) },
    doorknob: { levels: [1, 2, 3], tell: (level) => say("relic.doorknob.tell", level) },
    lunchbox: { levels: [0.12, 0.22, 0.35], tell: (chance) => say("relic.lunchbox.tell", Math.round(chance * 100)) },
  });

  // Two relics that melt into something far bigger. It takes one of them at level 3 and the
  // other at any level; then the next golden chest offers the fusion. Both parts count as
  // level 3 from then on. `tell` says what comes on top of them.
  const FUSIONS = wordedTable("fusion", ["label", "joke", "tell"], {
    revenge: { parts: ["matches", "echo"] },
    blackhole: { parts: ["magnet", "cat"] },
    meteor: { parts: ["springs", "slippers"] },
    squadron: { parts: ["kevin", "canary"] },
    midas: { parts: ["sneeze", "espresso"] },
    dayoff: { parts: ["moustache", "clock"] },
    revolving: { parts: ["doorknob", "lunchbox"] },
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
