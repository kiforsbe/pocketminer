"use strict";

// The demo behind the title screen: a mine of its own, the AI miner, and what
// everyone says. session.js starts it and shows the lines.
(() => {
  const { Mine, REGIONS, createAutopilot, createEconomy, createRandom, createShift } = PocketMiner;

  // What the AI miner says. Each group fits something that just happened.
  const LINES = Object.freeze({
    start: ["Another day, another hole.", "Down we go. Knees, be brave.", "The brochure said 'cosy'."],
    digging: ["It's not stealing if it's geology.", "I dig, therefore I owe.", "This rock looked at me funny.", "Left a bit. No, the other left.", "I should have been a baker.", "Dirt. Dirt. Dirt. Shiny!"],
    ore: ["Hello, gorgeous.", "Mine! Get it? Mine?", "That's one brick of the mortgage."],
    ladder: ["The career ladder. Finally.", "Built it myself. Don't lean on it.", "One rung closer to lunch."],
    fullBag: ["My pockets are full of regret. And coal.", "Heavy. Lovely, but heavy.", "I can hear my spine."],
    grubPop: ["Sorry, little fella. Business.", "Pop goes the savings account!"],
    chestOpen: ["Someone else's treasure. Was.", "It was like that when I got here.", "Pirates? Down here? Lovely."],
    teleport: ["I hate that part.", "Did I bring both legs?"],
    walled: ["Mmmpf mmpf. Mmpf!"],
    throwDolly: ["Go on, girl. Make me proud.", "Dolly, no. Dolly, YES."],
    blown: ["I meant to do that.", "I believe I can fl-", "Free ride!"],
    wildDolly: ["Why is there a sheep in the box?"],
    hotFeet: ["That is lava. I checked.", "The floor is lava. Really.", "Warm feet at last."],
    squish: ["Sorry! Sorry. Sorry.", "It winked at me.", "New boots. Were."],
    batWakes: ["Bats! Pretend to be furniture.", "Good evening, ladies and gentlemen."],
    bossWake: ["That is NOT a normal grub.", "Nice grub. Big grub. Leaving now."],
    creditLadder: ["Ladder on credit. What could go wrong?", "Put it on the mortgage!", "That much for a LADDER?"],
    siren: ["Lift! LIFT! Where's the lift?", "Oh no. Paperwork.", "Is that a bowler hat?"],
    caught: ["That was my lunch money!", "I want a receipt!", "He took the good half."],
    missed: ["I'll just walk home. Upwards.", "The lift left. Without me. Again.", "Overtime! Unpaid, but overtime."],
    fainted: ["Five more minutes, mum."],
    home: ["Home, and only slightly crushed.", "Same time tomorrow?", "Put it on my tab. All of it."],
  });
  const BAILIFF_LINES = ["Good evening. You owe us.", "Sign here. And here. And here.", "Running is a billable activity.", "The siren will be on your invoice."];
  const GRUB_LINES = ["nom", "nom nom", "burp"]; // grubs are not great talkers

  // Three points in a game, so the demo also shows what upgrades do. Upgrades that
  // are left out are at level 0.
  const STAGES = Object.freeze([
    { name: "First week", levels: { power: 2, speed: 1, bag: 2 }, liftStop: 0 },
    { name: "Getting good", shiftsWorked: 12, levels: { power: 14, speed: 10, bag: 11, boots: 6, ladders: 6, jump: 5 }, skills: { flop: 3, punch: 3 }, relics: { kevin: 1, matches: 1 }, bombs: { dynamite: 2, dolly: 3 }, liftStop: 2 },
    { name: "Unstoppable", shiftsWorked: 40, levels: { power: 30, speed: 24, bag: 25, boots: 14, ladders: 14, jump: 10, gloves: 2, hearts: 3 }, skills: { flop: 6, punch: 8, shout: 6, drill: 6, pick: 5 }, relics: { kevin: 3, canary: 3, echo: 3, matches: 3, magnet: 2, cat: 1 }, fusions: { squadron: true, revenge: true }, bombs: { dolly: 6, melon: 4, big: 3 }, liftStop: 4 },
  ]);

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

  // Events the miner always comments on, and the group of LINES that fits.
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
      return say(demo, "miner", LINES[urgent]);
    }
    if (demo.sinceLine > QUIET_SECONDS) {
      if (demo.spoken.size === 0) {
        return say(demo, "miner", LINES.start);
      }
      if (events.some((event) => event.type === "ladder") && demo.random.next() < 0.5) {
        return say(demo, "miner", LINES.ladder);
      }
      if (events.some((event) => event.type === "collect") && demo.random.next() < 0.12) {
        return say(demo, "miner", LINES.ore);
      }
      if (events.some((event) => event.type === "grubBite")) {
        return say(demo, "grub", GRUB_LINES);
      }
      if (demo.shift.entities.first("bailiff")) {
        return say(demo, "bailiff", BAILIFF_LINES);
      }
    }
    if (demo.sinceLine > CHATTER_SECONDS) {
      return say(demo, "miner", LINES.digging);
    }
    return demo.sinceLine > LINE_SECONDS ? null : demo.said;
  }

  // Picks a line that has not been used yet, as long as there is one.
  function say(demo, who, lines) {
    const fresh = lines.filter((line) => !demo.spoken.has(line));
    const text = demo.random.pick(fresh.length ? fresh : lines);
    demo.spoken.add(text);
    demo.sinceLine = 0;
    demo.said = { who, text };
    return demo.said;
  }

  Object.assign(PocketMiner, { createDemo, demoSpeech });
})();
