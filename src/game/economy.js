"use strict";

// Money, upgrades and the mortgage: plain functions on one plain object, which
// is saved as it is. Nothing here knows about screens or shifts. The numbers and
// how to tune them are explained in docs/game-design.md.
(() => {
  const { ORES } = PocketMiner;

  const STARTING_MORTGAGE = 500000; // euros
  const PAYMENT_EVERY = 5; // shifts
  const FIRST_PAYMENT = 60; // euros; about half of an early shift
  const PAYMENT_GROWTH = 3; // each payment asks three times the last: slower than he learns to earn, so the bills fall behind
  const PRICE_GROWTH = 1.4; // steep, because the next layer pays eight times as much; upgrades may set their own
  const MILESTONES = [10, 25, 50]; // levels that double an effect, so there is always a next goal
  const VALUE_PER_GRADE = 50; // how much more ore, and the loan, are worth in each next mine
  // Upgrades get dearer faster than ore, to make up for what the perks gain with every sale.
  // Found with tools/economy-sim.mjs: much lower and later mines are over in no time, much
  // higher and he cannot get going in mine 8.
  const PRICE_PER_GRADE = 130;
  // From the second mine on upgrades are cheaper by this factor: he knows the shop by now.
  // It is given once and not per mine, or later mines would be over in no time.
  const REGULAR_CUSTOMER = 0.33;
  const BELONGINGS = ["lamp", "trousers"]; // what the Bailiff takes, in this order

  const doublings = (level) => 2 ** MILESTONES.filter((milestone) => level >= milestone).length;

  const BARE_FEET = 92; // pixels per second, walking and climbing, without any boots
  const FULL_BAG_SLOWDOWN = 0.12; // a full bag is felt, but is no punishment
  const LOAD_GONE_FROM = 8; // level of his legs that carries any bag

  // Which share of his speed a full bag costs, for the level of his legs (`jump`).
  const loadSlowdown = (level) => FULL_BAG_SLOWDOWN * Math.max(0, 1 - level / LOAD_GONE_FROM);
  // The shop only knows how high he jumps, so the level is worked out from that.
  const FIRST_HOP = 22; // pixels
  const HIGHER = 3.6; // pixels per level
  const showLegs = (height) => {
    const load = Math.round(loadSlowdown((height - FIRST_HOP) / HIGHER) * 100);
    const jump = height < 35 ? `${Math.round((height / 32) * 100)}% of a block` : `jumps ${(height / 32).toFixed(1)} blocks`;
    return `${jump}, ${load ? `full bag: ${load}% slower` : "no bag too heavy"}`;
  };

  // What the shop sells, in shop order (the icons picture uses the same order).
  //   label, joke   shown on the card
  //   basePrice     euros for the first level
  //   growth        price factor per level, PRICE_GROWTH if left out
  //   maxLevel      last level, endless if left out
  //   effect(level) the value the rules use; level 0 is the start of the game
  //   show(value)   that value in words for the card
  // The keys are stored in saves: never rename one.
  // Units of effect: power = digging power per swing, speed = swings per second,
  // bag = nuggets, value = price factor, boots = pixels per second, jump = pixels,
  // time = seconds, lift = index into LIFT_STOPS.
  const UPGRADES = Object.freeze({
    power: { label: "Pick power", joke: "Hit it. But more.", basePrice: 12, growth: 1.35, effect: (level) => 10 * (1 + level * 0.25) * doublings(level), show: (value) => `${Math.round(value)} per swing` },
    speed: { label: "Swing speed", joke: "Coffee, mostly.", basePrice: 14, maxLevel: 40, effect: (level) => 3 * (1 + level * 0.06), show: (value) => `${value.toFixed(1)} swings a second` },
    bag: { label: "Bag size", joke: "Deeper pockets, literally.", basePrice: 6, effect: (level) => Math.round((24 + level * 5) * doublings(level)), show: (value) => `${value} nuggets` },
    value: { label: "Haggling", joke: "Sigh loudly at every offer.", basePrice: 40, growth: 1.35, effect: (level) => (1 + level * 0.1) * doublings(level), show: (value) => `${value.toFixed(1)} times ore price` },
    boots: { label: "Boots", joke: "Now with both soles.", basePrice: 15, maxLevel: 20, effect: (level) => BARE_FEET * (1 + level * 0.04), show: (value) => `${Math.round((value / BARE_FEET) * 100)}% speed` },
    ladders: { label: "Ladders", joke: "The real career ladder.", basePrice: 20, maxLevel: 30, effect: (level) => 12 + level * 3, show: (value) => `${value} pieces a shift` },
    jump: { label: "Strong Legs", joke: "Previous owner: a goat.", basePrice: 30, growth: 1.5, maxLevel: 10, effect: (level) => FIRST_HOP + level * HIGHER, show: showLegs },
    gloves: { label: "Climbing gloves", joke: "Walls hate him.", basePrice: 600, growth: 2.5, maxLevel: 2, effect: (level) => level, show: (value) => ["no climbing", "climb rock: hold up at a wall", "climb rock, and jump off walls"][value] },
    time: { label: "Shift length", joke: "Unpaid overtime, but yours.", basePrice: 20, maxLevel: 20, effect: (level) => 60 + level * 3, show: (value) => `${value} seconds` },
    lift: { label: "Lift depth", joke: "Going down?", basePrice: 250, growth: 6.5, maxLevel: 8, effect: (level) => level, show: (value) => `stop ${value + 1}` },
    hearts: { label: "Extra heart", joke: "Second-hand. Beats like new.", basePrice: 90, growth: 4, maxLevel: 5, effect: (level) => 3 + level, show: (value) => `${value} hearts` },
  });

  // A new game. New fields need a value here: saves from before they existed get it
  // from this function when they are loaded.
  function createEconomy() {
    return {
      money: 0,
      totalEarned: 0, // euros ever banked, never goes down
      levels: Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0])),
      mortgage: STARTING_MORTGAGE, // euros still owed
      knobKnown: false, signKnown: false, // he has used the Dodgy Doorknob, and put up its sign; they only end hints
      bombs: {}, // { id: level } of the bombs he owns, see bombs.js
      chosenBomb: null, // the kind he throws next
      twoGloves: true, // made after the gloves got a second level, see load in session.js
      arrears: 0, // euros of missed payments
      paidAhead: 0, // euros already paid towards bills that are not due yet
      paymentsAsked: 0, // decides how big the next payment is
      shiftsUntilPayment: PAYMENT_EVERY,
      repossessed: [], // belongings the Bailiff holds now
      shiftsWorked: 0,
      teeth: 0, // gold teeth not spent yet: from sold mines, and now and then a lucky find, see luck.js
      diamonds: 0, // diamonds not spent yet, from the golden chests and bosses of this mine; they buy big skills
      chips: 0, // chips of diamond, 0 to 4; the fifth makes a whole one, see luck.js
      bossKills: [0, 0, 0, 0], // how often he has beaten the boss of each layer, in all his mines
      skills: {}, // { id: level } of the big skills he has unlocked in this mine
      chosenSkill: null, // the one on the skill button
      relics: {}, // { id: level } from golden chests, see relics.js
      fusions: {}, // { id: true } for relics that have melted together
      skillUsed: false, // he has found the skill button; until then it is explained
      depthRecord: 0, // block rows, in this mine
      bestDepth: 0, // block rows, in any mine
      grade: 0, // how good this mine is: 0 for the first, up to one more per sale, in thirds; see SIZES in estate.js
      region: "grassland", twist: "ordinary", // keys of REGIONS and TWISTS in estate.js
      loan: STARTING_MORTGAGE, // euros the mortgage of this mine started at
      earnedHere: 0, // euros banked in this mine; decides what it sells for
      clearedSeen: false, // whether the "cleared" screen was shown for this mine
      forgiven: false, // whether the lawyer has been used in this mine
      minesSold: 0,
      number: 0, // which of his mines this is: 0 for the first, one more for every one he bought
      sold: false, // he has sold this mine and is only visiting
      mineName: "", // what the agent called this mine; the first one has no name
      shiftsHere: 0, // shifts worked in this mine
      regionsOwned: ["grassland"], // so the agent can offer something new
      perkLevels: { biceps: 0, charm: 0, luggage: 0, lift: 0, tube: 0, lawyer: 0, keepsake: 0, geology: 0, fingers: 0 }, // bought with teeth, see PERKS in estate.js
      prestigeOpen: false, // the prestige shop is open: from the sale until he goes to his new mine
      leftRelics: {}, // { id: level } of the mine just sold, to choose keepsakes from; only while that shop is open
    };
  }

  // The value of an upgrade at a level, in the units listed above.
  const effectOf = (id, level) => UPGRADES[id].effect(level);
  // Factor on ore, bills and ladders on credit in a mine of this grade. The loan begins with it,
  // see mortgageFor in estate.js.
  const gradeScale = (grade) => VALUE_PER_GRADE ** grade;
  // Factor on everything he buys to get better, upgrades and levels of big skills, in a mine
  // of this grade.
  const priceScale = (grade) => PRICE_PER_GRADE ** grade * (grade > 0 ? REGULAR_CUSTOMER : 1);
  // Euros to go from `level` to the next in a mine of this grade.
  const priceOf = (id, level, grade = 0) => Math.ceil(UPGRADES[id].basePrice * (UPGRADES[id].growth ?? PRICE_GROWTH) ** level * priceScale(grade));
  // Euros for the next level of an upgrade in the mine he has now.
  const upgradePrice = (economy, id) => priceOf(id, economy.levels[id], economy.grade);
  const isMaxed = (economy, id) => economy.levels[id] >= (UPGRADES[id].maxLevel ?? Infinity);

  // Buys one level. Returns false, and changes nothing, if it is sold out or too dear.
  function buyUpgrade(economy, id) {
    const price = upgradePrice(economy, id);
    if (isMaxed(economy, id) || !(economy.money >= price)) { // written so that a price that is no number buys nothing
      return false;
    }
    economy.money -= price;
    economy.levels[id] += 1;
    return true;
  }

  // Euros one nugget brings now. The only place that knows; everything that shows or pays
  // money for ore must use it.
  function oreValue(economy, ore) {
    const { perkEffect, twistOf } = PocketMiner; // read late: estate.js is loaded after this file
    return ORES[ore].value * effectOf("value", economy.levels.value) * gradeScale(economy.grade) * (twistOf(economy).value ?? 1) * perkEffect(economy, "charm");
  }

  // Digging power of one swing. The pathfinding of the AI must use this too.
  const digPower = (economy) => effectOf("power", economy.levels.power) * PocketMiner.perkEffect(economy, "biceps");

  // Sells a haul of { ore: count } and adds the money. Returns { lines: [{ ore,
  // count, money }], total } for the result screen.
  function bankHaul(economy, haul) {
    const lines = Object.entries(haul)
      .filter(([, count]) => count > 0)
      .map(([ore, count]) => ({ ore, count, money: Math.round(count * oreValue(economy, ore)) }));
    const total = lines.reduce((sum, line) => sum + line.money, 0);
    earn(economy, total);
    return { lines, total };
  }

  // Money he has made in this mine, from ore or from what others have lost.
  function earn(economy, money) {
    economy.money += money;
    economy.totalEarned += money;
    economy.earnedHere += money;
  }

  // Pays off up to `amount`, limited to what there is and what is owed. Returns what
  // was really paid. Clearing the arrears brings the belongings back at once, and what
  // is left over counts towards the next bills.
  function payMortgage(economy, amount) {
    const paid = Math.max(0, Math.min(Math.floor(amount), economy.money, economy.mortgage));
    economy.money -= paid;
    economy.mortgage -= paid;
    economy.paidAhead += Math.max(0, paid - economy.arrears);
    economy.arrears = Math.min(Math.max(0, economy.arrears - paid), economy.mortgage);
    if (economy.arrears === 0) {
      economy.repossessed = [];
    }
    return paid;
  }

  // Bills grow with the loan, so a dearer mine asks more from the start. Loans from
  // old saves are tiny, but the bank does not send a letter for 2 euros.
  const firstPayment = (economy) => Math.max(FIRST_PAYMENT, Math.round((FIRST_PAYMENT * economy.loan) / STARTING_MORTGAGE));
  const regularPayment = (economy) => firstPayment(economy) * PAYMENT_GROWTH ** economy.paymentsAsked;

  // The most he can be behind: every bill so far. In saves from when the bills grew faster it
  // can be more, and what is too much is forgiven.
  const fairArrears = (economy) => Math.min(economy.arrears, (firstPayment(economy) * (PAYMENT_GROWTH ** economy.paymentsAsked - 1)) / (PAYMENT_GROWTH - 1));

  // What the bank wants next time: the arrears plus the regular payment, less what was
  // paid ahead. 0 when the next bill is already covered.
  function nextPayment(economy) {
    return Math.min(economy.mortgage, economy.arrears + Math.max(0, regularPayment(economy) - economy.paidAhead));
  }

  // Runs once after every shift. Missing a payment never ends the game: the
  // Bailiff takes a belonging instead, and brings it back once you catch up.
  // Returns { due: false }, { due, missed: false, paid, returned } or { due, missed: true,
  // amount, taken }; `taken` is null when there is nothing left to take. The lawyer perk
  // saves the belongings once per mine: then `taken` is null and `forgiven` is true. The
  // money is still owed.
  function settlePayment(economy) {
    if (economy.mortgage <= 0) {
      return { due: false };
    }
    economy.shiftsUntilPayment -= 1;
    if (economy.shiftsUntilPayment > 0) {
      return { due: false };
    }
    economy.shiftsUntilPayment = PAYMENT_EVERY;
    const amount = nextPayment(economy);
    const stillAhead = Math.max(0, economy.paidAhead - regularPayment(economy));
    economy.paymentsAsked += 1;
    if (economy.money >= amount) {
      const returned = [...economy.repossessed]; // paying the bill brings these back
      const paid = payMortgage(economy, amount);
      economy.paidAhead = stillAhead; // this was the bill itself, nothing extra
      return { due: true, missed: false, paid, returned };
    }
    economy.paidAhead = stillAhead;
    economy.arrears = amount; // already includes the old arrears, see nextPayment
    if (!economy.forgiven && PocketMiner.perkEffect(economy, "lawyer") > 0) {
      economy.forgiven = true;
      return { due: true, missed: true, amount, taken: null, forgiven: true };
    }
    const taken = BELONGINGS.find((belonging) => !economy.repossessed.includes(belonging)) ?? null;
    if (taken) {
      economy.repossessed.push(taken);
    }
    return { due: true, missed: true, amount, taken };
  }

  // The bank is happy to lend a ladder, so nobody is ever stuck in a hole. It grows
  // dearer with the depth of the lift and the grade of the mine, or it would soon cost nothing. Returns the
  // price. With the mortgage paid off it comes out of your own money, down to zero.
  function chargeLadder(economy) {
    const price = Math.round(2 * 3 ** economy.levels.lift * gradeScale(economy.grade)); // whole euros, or cents would stay owed for ever
    if (economy.mortgage > 0) {
      economy.mortgage += price;
    } else {
      economy.money = Math.max(0, economy.money - price);
    }
    return price;
  }

  Object.assign(PocketMiner, { chargeLadder, digPower, earn, fairArrears, gradeScale, loadSlowdown, oreValue, priceScale, upgradePrice, STARTING_MORTGAGE, PAYMENT_EVERY, UPGRADES, createEconomy, effectOf, priceOf, isMaxed, buyUpgrade, bankHaul, payMortgage, nextPayment, settlePayment });
})();
