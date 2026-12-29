"use strict";

// Passwords, as old consoles had them: a game in four times four letters, to write on a
// piece of paper, carry to another computer or give to a friend. The normal save goes on
// beside them.
//
// They hold 80 bits, so a password is a sketch of a game and no copy. FIELDS lists what is in
// it. High levels and money are rounded, and `complete` makes up the rest from that: how
// strong skills and bombs are, how far the bills have come. Perks come back as the teeth
// they may have cost. Holes are not in it: the mine is dug from the password itself, so
// everybody who enters the same one gets the same, untouched mine.
//
// Changing FIELDS changes what every password means. Then change SALT as well, and old ones
// are refused instead of read wrongly.
(() => {
  const { BOMBS, LIFT_STOPS, PAYMENT_EVERY, RELICS, SKILLS, UPGRADES, REGIONS, TWISTS, createEconomy, gradeScale, mortgageFor, priceOf } = PocketMiner;

  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // without I, O, 0 and 1, which look like others
  const LOOKALIKES = Object.freeze({ I: "L", 1: "L", O: "Q", 0: "Q" });
  const LENGTH = 16;
  const BASE = BigInt(LETTERS.length);
  const ALL = BASE ** BigInt(LENGTH); // how many passwords there are
  const SALT = 20261229n;

  const REGION_LIST = Object.keys(REGIONS);
  const TWIST_LIST = Object.keys(TWISTS);
  const SKILL_LIST = Object.keys(SKILLS);
  const BOMB_LIST = Object.keys(BOMBS); // the cheapest first
  const RELIC_LIST = Object.keys(RELICS);
  const MOST_GRADE = 15;

  // The steps to which numbers are rounded.
  const POWER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 23, 26, 30, 35, 40];
  const LONG = [0, 1, 2, 4, 6, 8, 11, 15, 20, 26];
  const SHORT = [0, 1, 3, 5, 8, 13];
  const LEGS = [0, 1, 2, 4, 7, 10];
  const upTo = (most) => Array.from({ length: most + 1 }, (_, value) => value);
  const MONEY = [0, 20, 60, 200, 600, 2000, 6000, 20000, 60000, 200000]; // in the first mine; later ones pay more
  const OWED = [1, 0.875, 0.75, 0.6, 0.45, 0.3, 0.15]; // of the loan; one step further is "paid"
  const MOST_RELIC = 3; // levels
  const TEETH = [0, 1, 3, 6]; // in the first mine, and more after every sale
  const TEETH_GROWTH = 7.5;

  // About what all his sales have brought.
  const teethFromSales = (sales) => upTo(sales).slice(0, -1).reduce((sum, sale) => sum + Math.round(8 * TEETH_GROWTH ** sale), 0);
  const teethInPerks = ({ perkLevels }) => Object.entries(perkLevels).reduce((sum, [id, levels]) => sum + upTo(levels).slice(0, -1).reduce((cost, at) => cost + PocketMiner.perkPriceOf(id, at), 0), 0);

  const nearest = (steps, value) => steps.reduce((best, step, index) => (Math.abs(step - value) <= Math.abs(steps[best] - value) ? index : best), 0);
  const below = (steps, value) => Math.max(0, steps.findLastIndex((step) => step <= value * (1 + 1e-9))); // large sums are not exact to the last cent

  const level = (id, steps) => ({ size: steps.length, write: ({ levels }) => nearest(steps, levels[id]), read: (step, economy) => { economy.levels[id] = Math.min(steps[step], UPGRADES[id].maxLevel ?? Infinity); } });

  // Each field is a number from 0 to size - 1. `write` finds it in an economy, `read` puts it into a
  // new one, in this order.
  const FIELDS = Object.freeze([
    { size: MOST_GRADE + 1, write: ({ grade }) => Math.min(MOST_GRADE, grade), read: (step, economy) => { economy.grade = step; economy.minesSold = step; } },
    { size: REGION_LIST.length, write: ({ region }) => REGION_LIST.indexOf(region), read: (step, economy) => { economy.region = REGION_LIST[step]; } },
    { size: TWIST_LIST.length, write: ({ twist }) => TWIST_LIST.indexOf(twist), read: (step, economy) => { economy.twist = TWIST_LIST[step]; } },
    level("power", POWER), level("speed", LONG), level("bag", LONG), level("value", LONG),
    level("boots", SHORT), level("ladders", SHORT), level("time", SHORT), level("jump", LEGS),
    level("gloves", upTo(2)), level("lift", upTo(8)), level("hearts", upTo(5)),
    {
      size: OWED.length + 1,
      write: ({ mortgage, loan }) => (mortgage <= 0 ? OWED.length : nearest(OWED, mortgage / loan)),
      read(step, economy) {
        economy.loan = mortgageFor(economy.grade, economy.twist);
        economy.mortgage = Math.round(economy.loan * (OWED[step] ?? 0));
      },
    },
    { size: MONEY.length, write: ({ money, grade }) => below(MONEY, money / gradeScale(grade)), read: (step, economy) => { economy.money = Math.round(MONEY[step] * gradeScale(economy.grade)); } },
    {
      size: 2 ** SKILL_LIST.length,
      write: ({ skills }) => SKILL_LIST.reduce((sum, id, bit) => sum + (skills[id] ? 2 ** bit : 0), 0),
      read(step, economy) {
        SKILL_LIST.filter((_, bit) => Math.floor(step / 2 ** bit) % 2).forEach((id) => { economy.skills[id] = Math.min(SKILLS[id].maxLevel, 1 + Math.floor(economy.levels.power / 4)); });
      },
    },
    {
      size: BOMB_LIST.length + 1,
      write: ({ bombs }) => Object.keys(bombs).length,
      read(step, economy) {
        BOMB_LIST.slice(0, step).forEach((id) => { economy.bombs[id] = Math.min(BOMBS[id].maxLevel ?? Infinity, 1 + Math.floor(economy.levels.power / 8)); });
      },
    },
    { // his teeth, those in perks too, beyond what his sales have brought
      size: TEETH.length,
      write: (economy) => below(TEETH, (economy.teeth + teethInPerks(economy) - teethFromSales(economy.grade)) / TEETH_GROWTH ** economy.grade + 0.01),
      read: (step, economy) => { economy.teeth = teethFromSales(economy.grade) + Math.round(TEETH[step] * TEETH_GROWTH ** economy.grade); },
    },
    { // which relics, and one level for all of them: the usual one
      size: 2 ** RELIC_LIST.length * MOST_RELIC,
      write({ relics }) {
        const owned = RELIC_LIST.filter((id) => relics[id]);
        const usual = owned.length ? Math.round(owned.reduce((sum, id) => sum + relics[id], 0) / owned.length) : 1;
        return RELIC_LIST.reduce((sum, id, bit) => sum + (relics[id] ? 2 ** bit : 0), 0) * MOST_RELIC + usual - 1;
      },
      read(step, economy) {
        const which = Math.floor(step / MOST_RELIC);
        RELIC_LIST.filter((_, bit) => Math.floor(which / 2 ** bit) % 2).forEach((id) => { economy.relics[id] = (step % MOST_RELIC) + 1; });
      },
    },
  ]);
  const GAMES = FIELDS.reduce((product, { size }) => product * BigInt(size), 1n);
  const CHECKS = ALL / GAMES; // what is left over catches typing errors: about one in CHECKS slips through

  // What follows from the fields.
  function complete(economy) {
    const spent = Object.entries(economy.levels).reduce((sum, [id, most]) => sum + upTo(most).slice(0, -1).reduce((cost, at) => cost + priceOf(id, at, economy.grade), 0), 0);
    economy.earnedHere = Math.round(spent + economy.loan - economy.mortgage + economy.money); // or the mine would be worth nothing
    economy.totalEarned = economy.earnedHere;
    economy.depthRecord = spent > 0 ? LIFT_STOPS[economy.levels.lift] : 0;
    economy.bestDepth = economy.depthRecord;
    economy.paymentsAsked = Math.min(8, Math.floor(Object.values(economy.levels).reduce((sum, value) => sum + value, 0) / 25));
    economy.shiftsHere = economy.paymentsAsked * PAYMENT_EVERY + (spent > 0 ? 1 : 0);
    economy.shiftsWorked = economy.shiftsHere + economy.minesSold * PAYMENT_EVERY * 3;
    economy.number = economy.minesSold;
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
