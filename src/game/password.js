"use strict";

// Passwords, as old consoles had them: a game in four times four letters, to write on a
// piece of paper, carry to another computer or give to a friend. The normal save goes on
// beside them.
//
// They hold 80 bits, so a password is a sketch of a game and no copy. FIELDS lists what is in
// it. High levels and money are rounded, and `complete` makes up the rest from that: how
// strong skills and bombs are, how far the bills have come, how deep he has been. Perks come
// back as the teeth they have cost, so the prestige shop is open to spend them. Unspent diamonds are lost. Holes are not in it: the mine is dug from the password itself, so
// everybody who enters the same one gets the same, untouched mine.
//
// Changing FIELDS changes what every password means. Then change SALT as well, and old ones
// are refused instead of read wrongly.
(() => {
  const { BOMBS, LIFT_STOPS, PAYMENT_EVERY, RELICS, SKILLS, UPGRADES, REGIONS, TWISTS, FUSIONS, createEconomy, giveFusion, gradeScale, mortgageFor, priceOf } = PocketMiner;

  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // without I, O, 0 and 1, which look like others
  const LOOKALIKES = Object.freeze({ I: "L", 1: "L", O: "Q", 0: "Q" });
  const LENGTH = 16;
  const BASE = BigInt(LETTERS.length);
  const ALL = BASE ** BigInt(LENGTH); // how many passwords there are
  const SALT = 20261230n;

  const REGION_LIST = Object.keys(REGIONS);
  const TWIST_LIST = Object.keys(TWISTS);
  const SKILL_LIST = Object.keys(SKILLS);
  const BOMB_LIST = Object.keys(BOMBS); // the cheapest first
  const PAIRS = Object.values(FUSIONS).map(({ parts }) => parts); // every relic is in exactly one
  const FUSION_LIST = Object.keys(FUSIONS);
  // The grades a password knows, by their number in it. Others are rounded down, never up: he
  // must not wake up in a mine that is too good for him. The thirds came later and took the last
  // places, so that older passwords still mean what they did.
  const GRADES = Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 1 / 3, 2 / 3, 4 / 3, 5 / 3]);

  // The steps to which numbers are rounded.
  const POWER = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 17, 20, 23, 27, 31, 35, 40];
  const LONG = [0, 2, 4, 6, 9, 13, 19, 28, 40];
  const SHORT = [0, 2, 5, 9, 14, 20];
  const LEGS = [0, 1, 3, 6, 10];
  const upTo = (most) => Array.from({ length: most + 1 }, (_, value) => value);
  const MONEY = [0, 20, 60, 200, 600, 2000, 6000, 20000, 60000, 200000]; // in the first mine; later ones pay more
  const OWED = [1, 0.8, 0.6, 0.4, 0.2, 0.08, 0.01]; // of the loan; one step further is "paid"
  const MOST_RELIC = 3; // levels

  // The steps for his teeth: a few in the first mine, later parts of what his sales have
  // brought, about 7.5 times as much for every whole grade.
  function teethSteps(grade) {
    const sales = Math.ceil(grade);
    const fromSales = upTo(sales).slice(0, -1).reduce((sum, sale) => sum + 8 * 7.5 ** ((sale * grade) / sales), 0);
    return grade === 0 ? [0, 1, 2, 4, 6] : [0, 0.25, 0.5, 1, 1.6].map((part) => Math.floor(part * fromSales));
  }
  const gradeStep = (grade) => GRADES.reduce((best, step, index) => (step <= grade + 0.01 && step > GRADES[best] ? index : best), 0);
  const teethInPerks = ({ perkLevels }) => Object.entries(perkLevels).reduce((sum, [id, levels]) => sum + upTo(levels).slice(0, -1).reduce((cost, at) => cost + PocketMiner.perkPriceOf(id, at), 0), 0);

  // The relics that have not melted together with their partner.
  const loose = ({ relics, fusions }) => PAIRS.flatMap((pair, index) => (fusions[FUSION_LIST[index]] ? [] : pair.filter((id) => relics[id])));

  const nearest = (steps, value) => steps.reduce((best, step, index) => (Math.abs(step - value) <= Math.abs(steps[best] - value) ? index : best), 0);
  const below = (steps, value) => Math.max(0, steps.findLastIndex((step) => step <= value * (1 + 1e-9))); // large sums are not exact to the last cent

  const level = (id, steps) => ({ size: steps.length, write: ({ levels }) => nearest(steps, levels[id]), read: (step, economy) => { economy.levels[id] = Math.min(steps[step], UPGRADES[id].maxLevel ?? Infinity); } });

  // Each field is a number from 0 to size - 1. `write` finds it in an economy, `read` puts it into a
  // new one, in this order.
  const FIELDS = Object.freeze([
    { size: GRADES.length, write: ({ grade }) => gradeStep(grade), read: (step, economy) => { economy.grade = GRADES[step]; economy.minesSold = Math.ceil(GRADES[step]); } },
    { size: REGION_LIST.length, write: ({ region }) => REGION_LIST.indexOf(region), read: (step, economy) => { economy.region = REGION_LIST[step]; } },
    { size: TWIST_LIST.length, write: ({ twist }) => TWIST_LIST.indexOf(twist), read: (step, economy) => { economy.twist = TWIST_LIST[step]; } },
    level("power", POWER), level("speed", LONG), level("bag", LONG), level("value", LONG),
    level("boots", SHORT), level("ladders", SHORT), level("time", SHORT), level("jump", LEGS),
    level("gloves", upTo(2)), level("lift", upTo(8)), level("hearts", upTo(5)),
    {
      size: OWED.length + 1,
      write: ({ mortgage, grade, twist }) => (mortgage <= 0 ? OWED.length : nearest(OWED, mortgage / mortgageFor(grade, twist))),
      read(step, economy) {
        economy.loan = mortgageFor(economy.grade, economy.twist);
        economy.mortgage = Math.round(economy.loan * (OWED[step] ?? 0));
      },
    },
    { size: MONEY.length, write: ({ money, grade }) => below(MONEY, money / gradeScale(grade)), read: (step, economy) => { economy.money = Math.ceil(MONEY[step] * gradeScale(economy.grade)); } },
    {
      size: 2 ** SKILL_LIST.length,
      write: ({ skills }) => SKILL_LIST.reduce((sum, id, bit) => sum + (skills[id] ? 2 ** bit : 0), 0),
      read(step, economy) {
        SKILL_LIST.filter((_, bit) => Math.floor(step / 2 ** bit) % 2).forEach((id) => { economy.skills[id] = Math.min(SKILLS[id].maxLevel, 1 + Math.floor(economy.levels.power / 4)); });
      },
    },
    {
      size: BOMB_LIST.length + 1, // the dearest one he owns; the cheaper ones come with it
      write: ({ bombs }) => BOMB_LIST.findLastIndex((id) => bombs[id]) + 1,
      read(step, economy) {
        BOMB_LIST.slice(0, step).forEach((id) => { economy.bombs[id] = Math.min(BOMBS[id].maxLevel ?? Infinity, 1 + Math.floor(economy.levels.power / 8)); });
      },
    },
    { // his teeth, with those he has put into perks
      size: teethSteps(0).length,
      write: (economy) => below(teethSteps(GRADES[gradeStep(economy.grade)]), economy.teeth + teethInPerks(economy)),
      read: (step, economy) => { economy.teeth = teethSteps(economy.grade)[step]; },
    },
    ...PAIRS.map(([first, second], index) => ({ // which of two relics he has: none, the first, the second, both, or both melted together
      size: 5,
      write: ({ relics, fusions }) => (fusions[FUSION_LIST[index]] ? 4 : Number(Boolean(relics[first])) + 2 * Number(Boolean(relics[second]))),
      read(step, economy) {
        if (step === 4) {
          giveFusion(economy, FUSION_LIST[index]);
          return;
        }
        [first, second].filter((_, bit) => Math.floor(step / 2 ** bit) % 2).forEach((id) => { economy.relics[id] = 1; });
      },
    })),
    { // one level for all relics that are not melted: the usual one
      size: MOST_RELIC,
      write(economy) {
        const levels = loose(economy).map((id) => economy.relics[id]);
        return levels.length ? Math.round(levels.reduce((sum, value) => sum + value, 0) / levels.length) - 1 : 0;
      },
      read: (step, economy) => loose(economy).forEach((id) => { economy.relics[id] = step + 1; }),
    },
  ]);
  const GAMES = FIELDS.reduce((product, { size }) => product * BigInt(size), 1n);
  const CHECKS = ALL / GAMES; // what is left over catches typing errors: about one in CHECKS slips through

  // What follows from the fields.
  function complete(economy) {
    const spent = Object.entries(economy.levels).reduce((sum, [id, most]) => sum + upTo(most).slice(0, -1).reduce((cost, at) => cost + priceOf(id, at, economy.grade), 0), 0);
    economy.earnedHere = Math.round(spent + economy.loan - economy.mortgage + economy.money); // or the mine would be worth nothing
    economy.totalEarned = economy.earnedHere;
    economy.depthRecord = spent > 0 ? LIFT_STOPS[Math.min(LIFT_STOPS.length - 1, economy.levels.lift + 2)] : 0; // he digs below his lift
    economy.bestDepth = economy.depthRecord;
    economy.paymentsAsked = Math.min(8, Math.floor(Object.values(economy.levels).reduce((sum, value) => sum + value, 0) / (economy.grade ? 70 : 25))); // later mines go faster;
    economy.shiftsHere = economy.paymentsAsked * PAYMENT_EVERY + (spent > 0 ? 1 : 0);
    economy.shiftsWorked = economy.shiftsHere + economy.minesSold * PAYMENT_EVERY * 3;
    economy.number = economy.minesSold;
    economy.prestigeOpen = economy.minesSold > 0;
    economy.bossKills = economy.bossKills.map(() => economy.minesSold); // one of each in every mine
    economy.regionsOwned = [...new Set([...(economy.minesSold > 0 ? ["grassland"] : []), economy.region])];
    economy.chosenBomb = Object.keys(economy.bombs).at(-1) ?? null;
    economy.chosenSkill = Object.keys(economy.skills).filter((id) => !SKILLS[id].always).at(-1) ?? null;
    economy.skillUsed = economy.chosenSkill !== null;
    economy.knobKnown = Boolean(economy.relics.doorknob);
    economy.signKnown = economy.knobKnown;
    return economy;
  }

  // --- Numbers and letters ---------------------------------------------------------

  const wrap = (value) => BigInt.asUintN(80, value);

  // Turns a number into another one, so that one more level changes all letters and not one.
  // Every step can be undone: multiplying by an odd number, and mixing the upper half
  // into the lower.
  const FACTORS = Object.freeze([0x9e3779b97f4a7c15f39dn, 0xc2b2ae3d27d4eb4f1657n]);
  const HALF = 40n;
  const inverse = (odd) => { // Newton's way; the number of right bits doubles every time
    let guess = odd;
    for (let round = 0; round < 6; round += 1) {
      guess = wrap(guess * (2n - odd * guess));
    }
    return guess;
  };
  const mix = (value) => FACTORS.reduce((mixed, factor) => { const next = wrap(mixed * factor); return next ^ (next >> HALF); }, value);
  const unmix = (value) => FACTORS.toReversed().reduce((mixed, factor) => wrap((mixed ^ (mixed >> HALF)) * inverse(factor)), value);

  const checkOf = (game) => mix(wrap(game * 31n + SALT)) % CHECKS;

  // The password of a game, letters only. inGroups makes it readable.
  function writePassword(economy) {
    const game = FIELDS.reduce((sum, { size, write }) => sum * BigInt(size) + BigInt(write(economy)), 0n);
    let number = mix(game * CHECKS + checkOf(game));
    let letters = "";
    for (let place = 0; place < LENGTH; place += 1) {
      letters = LETTERS[Number(number % BASE)] + letters;
      number /= BASE;
    }
    return letters;
  }

  // The letters of what somebody typed or pasted: capitals, without spaces and dashes.
  const cleanPassword = (text) => [...String(text).toUpperCase()].map((letter) => LOOKALIKES[letter] ?? letter).filter((letter) => LETTERS.includes(letter)).join("").slice(0, LENGTH);

  // Returns { economy, seed } of a game to go on with, or null if it is no password.
  function readPassword(text) {
    const letters = cleanPassword(text);
    if (letters.length !== LENGTH) {
      return null;
    }
    const whole = unmix([...letters].reduce((sum, letter) => sum * BASE + BigInt(LETTERS.indexOf(letter)), 0n));
    let game = whole / CHECKS;
    if (game >= GAMES || whole % CHECKS !== checkOf(game)) {
      return null;
    }
    const seed = Number(game % 999999937n) + 1;
    const steps = [];
    for (const { size } of FIELDS.toReversed()) {
      steps.unshift(Number(game % BigInt(size)));
      game /= BigInt(size);
    }
    const economy = createEconomy();
    FIELDS.forEach(({ read }, index) => read(steps[index], economy));
    return { economy: complete(economy), seed };
  }

  // "ABCD-EFGH-JKLM-NPQR"
  const inGroups = (letters) => (letters.match(/.{1,4}/g) ?? []).join("-");

  Object.assign(PocketMiner, { PASSWORD_LETTERS: LETTERS, PASSWORD_LENGTH: LENGTH, cleanPassword, inGroups, readPassword, writePassword });
})();
