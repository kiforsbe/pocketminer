"use strict";

// The demo behind the title screen: a mine of its own, the AI miner, and when
// everyone says what (the lines are in src/lang). session.js starts it and shows the lines.
(() => {
  const { live, say } = PocketMiner;
  const { Mine, REGIONS, createAutopilot, createEconomy, createRandom, createShift } = PocketMiner;

  // Three points in a game, so the demo also shows what upgrades do. Upgrades that
  // are left out are at level 0.
  const STAGES = Object.freeze([
    { id: "first", levels: { power: 2, speed: 1, bag: 2 }, liftStop: 0 },
    { id: "good", shiftsWorked: 12, levels: { power: 14, speed: 10, bag: 11, boots: 6, ladders: 6, jump: 5 }, skills: { flop: 3, punch: 3 }, relics: { kevin: 1, matches: 1 }, bombs: { dynamite: 2, dolly: 3 }, liftStop: 2 },
    { id: "unstoppable", shiftsWorked: 40, levels: { power: 30, speed: 24, bag: 25, boots: 14, ladders: 14, jump: 10, gloves: 2, hearts: 3 }, skills: { flop: 6, punch: 8, shout: 6, drill: 6, pick: 5 }, relics: { kevin: 3, canary: 3, echo: 3, matches: 3, magnet: 2, cat: 1 }, fusions: { squadron: true, revenge: true }, bombs: { dolly: 6, melon: 4, big: 3 }, liftStop: 4 },
  ]);
  STAGES.forEach((stage) => live(stage, "name", () => say(`demo.stage.${stage.id}`)));

  const ELSEWHERE = 0.5; // how often the demo is not in the grasslands

  // Seconds: the shortest pause between ordinary lines, the longest silence, and how long
  // a line stays up.
  const QUIET_SECONDS = 2.6; // between two lines
  const CHATTER_SECONDS = 9;
  const LINE_SECONDS = 2.8;

  // Everything one demo shift needs. sinceLine is seconds, said the current line and
  // spoken the lines already used.
  function createDemo(seed) {
    const random = createRandom(seed);
    const stage = random.pick(STAGES);
    const economy = createEconomy();
    Object.assign(economy.levels, stage.levels, { lift: stage.liftStop });
    economy.skills = { ...stage.skills };
    economy.relics = { ...stage.relics };
    economy.fusions = { ...stage.fusions };
    economy.bombs = { ...stage.bombs };
    economy.chosenBomb = Object.keys(economy.bombs)[0] ?? null;
    const seedOfMine = random.whole(1, 1e9);
    economy.shiftsWorked = stage.shiftsWorked ?? 0; // from the second shift on there are monsters
    economy.region = random.next() < ELSEWHERE ? random.pick(Object.keys(REGIONS)) : "grassland";
    const mine = new Mine({ seed: seedOfMine, region: economy.region, liftStop: stage.liftStop });
    return { random, stage, economy, mine, shift: createShift({ mine, economy, seed }), pilot: createAutopilot(), sinceLine: 0, said: null, spoken: new Set() };
  }

  // Events the miner always comments on, and the group of "demo.…" lines that fits.
  const REACTIONS = Object.freeze({
    siren: "siren", caught: "caught", grubPop: "grubPop", chestOpen: "chestOpen", bossWake: "bossWake", squish: "squish", hotFeet: "hotFeet", blown: "blown", wildDolly: "wildDolly", teleport: "teleport", walled: "walled", batWakes: "batWakes", creditLadder: "creditLadder",
  });

  function reactionTo(event) {
    if (event.type === "collect" && event.full) {
      return "fullBag";
    }
    if (event.type === "throw") {
      return event.kind === "dolly" ? "throwDolly" : null;
    }
    if (event.type === "over") {
      return event.reason === "home" || event.reason === "fainted" ? event.reason : "missed";
    }
    return REACTIONS[event.type] ?? null;
  }

  // Returns the line to show now, { who: "miner", "grub" or "bailiff", text }, or null
  // for silence. Call it once per step with that step's events.
  function demoSpeech(demo, events, seconds) {
    demo.sinceLine += seconds;
    // Big moments may interrupt; everything else waits for a quiet moment.
    const urgent = events.map(reactionTo).find(Boolean);
    if (urgent && demo.sinceLine > 0.8) {
      return utter(demo, "miner", say(`demo.${urgent}`));
    }
    if (demo.sinceLine > QUIET_SECONDS) {
      if (demo.spoken.size === 0) {
        return utter(demo, "miner", say("demo.start"));
      }
      if (events.some((event) => event.type === "ladder") && demo.random.next() < 0.5) {
        return utter(demo, "miner", say("demo.ladder"));
      }
      if (events.some((event) => event.type === "collect") && demo.random.next() < 0.12) {
        return utter(demo, "miner", say("demo.ore"));
      }
      if (events.some((event) => event.type === "grubBite")) {
        return utter(demo, "grub", say("demo.grub"));
      }
      if (demo.shift.entities.first("bailiff")) {
        return utter(demo, "bailiff", say("demo.bailiff"));
      }
    }
    if (demo.sinceLine > CHATTER_SECONDS) {
      return utter(demo, "miner", say("demo.digging"));
    }
    return demo.sinceLine > LINE_SECONDS ? null : demo.said;
  }

  // Picks a line that has not been used yet, as long as there is one.
  function utter(demo, who, lines) {
    const fresh = lines.filter((line) => !demo.spoken.has(line));
    const text = demo.random.pick(fresh.length ? fresh : lines);
    demo.spoken.add(text);
    demo.sinceLine = 0;
    demo.said = { who, text };
    return demo.said;
  }

  Object.assign(PocketMiner, { createDemo, demoSpeech });
})();
