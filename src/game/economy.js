"use strict";

// Money, upgrades and the mortgage: plain functions on one plain object, which
// is saved as it is. Nothing here knows about screens or shifts. The numbers and
// how to tune them are explained in docs/game-design.md.
(() => {
  const { ORES } = PocketMiner;

  const STARTING_MORTGAGE = 15000; // euros
  const PAYMENT_EVERY = 5; // shifts
  const FIRST_PAYMENT = 40; // euros; about one careful first shift
  const PAYMENT_GROWTH = 3; // each payment asks three times the last
  const PRICE_GROWTH = 1.15; // the usual growth of incremental games; upgrades may set their own
  const MILESTONES = [10, 25, 50]; // levels that double an effect, so there is always a next goal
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
    power: { label: "Pick power", joke: "Hit it. But more.", basePrice: 8, effect: (level) => 10 * (1 + level * 0.25) * doublings(level), show: (value) => `${Math.round(value)} per swing` },
    speed: { label: "Swing speed", joke: "Coffee, mostly.", basePrice: 14, maxLevel: 40, effect: (level) => 3 * (1 + level * 0.06), show: (value) => `${value.toFixed(1)} swings a second` },
    bag: { label: "Bag size", joke: "Deeper pockets, literally.", basePrice: 6, effect: (level) => Math.round((24 + level * 5) * doublings(level)), show: (value) => `${value} nuggets` },
    value: { label: "Haggling", joke: "Sigh loudly at every offer.", basePrice: 25, effect: (level) => (1 + level * 0.1) * doublings(level), show: (value) => `${value.toFixed(1)} times ore price` },
    boots: { label: "Boots", joke: "Now with both soles.", basePrice: 15, maxLevel: 20, effect: (level) => BARE_FEET * (1 + level * 0.04), show: (value) => `${Math.round((value / BARE_FEET) * 100)}% speed` },
    ladders: { label: "Ladders", joke: "The real career ladder.", basePrice: 10, maxLevel: 30, effect: (level) => 12 + level * 3, show: (value) => `${value} pieces a shift` },
    jump: { label: "Strong Legs", joke: "Previous owner: a goat.", basePrice: 30, growth: 1.5, maxLevel: 10, effect: (level) => FIRST_HOP + level * HIGHER, show: showLegs },
    gloves: { label: "Climbing gloves", joke: "Walls hate him.", basePrice: 600, growth: 2.5, maxLevel: 2, effect: (level) => level, show: (value) => ["no climbing", "climb rock: hold up at a wall", "climb rock, and jump off walls"][value] },
    time: { label: "Shift length", joke: "Unpaid overtime, but yours.", basePrice: 20, maxLevel: 20, effect: (level) => 60 + level * 3, show: (value) => `${value} seconds` },
    lift: { label: "Lift depth", joke: "Going down?", basePrice: 60, growth: 3.4, maxLevel: 8, effect: (level) => level, show: (value) => `stop ${value + 1}` },
  });

  // A new game. New fields need a value here: saves from before they existed get it
  // from this function when they are loaded.
  function createEconomy() {
    return {
      money: 0,
      totalEarned: 0, // euros ever banked, never goes down
      levels: Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0])),
      mortgage: STARTING_MORTGAGE, // euros still owed
      bombs: {}, // { id: level } of the bombs he owns, see bombs.js
      chosenBomb: null, // the kind he throws next
      twoGloves: true, // made after the gloves got a second level, see load in session.js
      arrears: 0, // euros of missed payments
      paidAhead: 0, // euros already paid towards bills that are not due yet
      paymentsAsked: 0, // decides how big the next payment is
      shiftsUntilPayment: PAYMENT_EVERY,
      repossessed: [], // belongings the Bailiff holds now
      shiftsWorked: 0,
      depthRecord: 0, // block rows
      teeth: 0, // gold teeth from bosses and golden chests, see skills.js
      skills: {}, // { id: level } of the big skills he has unlocked
      chosenSkill: null, // the one on the skill button
      relics: {}, // { id: level } from golden chests, see relics.js
      fusions: {}, // { id: true } for relics that have melted together
      skillUsed: false, // he has found the skill button; until then it is explained
    };
  }

  // The value of an upgrade at a level, in the units listed above.
  const effectOf = (id, level) => UPGRADES[id].effect(level);
  // Euros to go from `level` to the next.
  const priceOf = (id, level) => Math.ceil(UPGRADES[id].basePrice * (UPGRADES[id].growth ?? PRICE_GROWTH) ** level);
  const isMaxed = (economy, id) => economy.levels[id] >= (UPGRADES[id].maxLevel ?? Infinity);

  // Buys one level. Returns false, and changes nothing, if it is sold out or too dear.
  function buyUpgrade(economy, id) {
    const price = priceOf(id, economy.levels[id]);
    if (isMaxed(economy, id) || economy.money < price) {
      return false;
    }
    economy.money -= price;
    economy.levels[id] += 1;
    return true;
  }

  // Sells a haul of { ore: count } and adds the money. Returns { lines: [{ ore,
  // count, money }], total } for the result screen.
  function bankHaul(economy, haul) {
    const haggling = effectOf("value", economy.levels.value);
    const lines = Object.entries(haul)
      .filter(([, count]) => count > 0)
      .map(([ore, count]) => ({ ore, count, money: Math.round(count * ORES[ore].value * haggling) }));
    const total = lines.reduce((sum, line) => sum + line.money, 0);
    economy.money += total;
    economy.totalEarned += total;
    return { lines, total };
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

  const regularPayment = (economy) => FIRST_PAYMENT * PAYMENT_GROWTH ** economy.paymentsAsked;

  // What the bank wants next time: the arrears plus the regular payment, less what was
  // paid ahead. 0 when the next bill is already covered.
  function nextPayment(economy) {
    return Math.min(economy.mortgage, economy.arrears + Math.max(0, regularPayment(economy) - economy.paidAhead));
  }

  // Runs once after every shift. Missing a payment never ends the game: the
  // Bailiff takes a belonging instead, and brings it back once you catch up.
  // Returns { due: false }, { due, missed: false, paid, returned } or { due, missed: true,
  // amount, taken }; `taken` is null when there is nothing left to take.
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
    const taken = BELONGINGS.find((belonging) => !economy.repossessed.includes(belonging)) ?? null;
    if (taken) {
      economy.repossessed.push(taken);
    }
    return { due: true, missed: true, amount, taken };
  }

  // The bank is happy to lend a ladder, so nobody is ever stuck in a hole. It grows
  // dearer with the depth of the lift, or it would soon cost nothing. Returns the
  // price. With the mortgage paid off it comes out of your own money, down to zero.
  function chargeLadder(economy) {
    const price = 2 * 3 ** economy.levels.lift;
    if (economy.mortgage > 0) {
      economy.mortgage += price;
    } else {
      economy.money = Math.max(0, economy.money - price);
    }
    return price;
  }

  Object.assign(PocketMiner, { chargeLadder, loadSlowdown, STARTING_MORTGAGE, PAYMENT_EVERY, UPGRADES, createEconomy, effectOf, priceOf, isMaxed, buyUpgrade, bankHaul, payMortgage, nextPayment, settlePayment });
})();
