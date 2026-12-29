"use strict";

(() => {
  const { ORES } = PocketMiner;

  const STARTING_MORTGAGE = 15000;
  const PAYMENT_EVERY = 5;
  const FIRST_PAYMENT = 40;
  const PAYMENT_GROWTH = 3;
  const PRICE_GROWTH = 1.15;
  const MILESTONES = [10, 25, 50];
  const BELONGINGS = ["lamp", "trousers"];

  const doublings = (level) => 2 ** MILESTONES.filter((milestone) => level >= milestone).length;

  const UPGRADES = Object.freeze({
    power: { label: "Pick power", joke: "Hit it. But more.", basePrice: 8, effect: (level) => 10 * (1 + level * 0.25) * doublings(level), show: (value) => `${Math.round(value)} per swing` },
    speed: { label: "Swing speed", joke: "Coffee, mostly.", basePrice: 14, maxLevel: 40, effect: (level) => 3 * (1 + level * 0.06), show: (value) => `${value.toFixed(1)} swings a second` },
    bag: { label: "Bag size", joke: "Deeper pockets, literally.", basePrice: 6, effect: (level) => Math.round((24 + level * 5) * doublings(level)), show: (value) => `${value} nuggets` },
    value: { label: "Haggling", joke: "Sigh loudly at every offer.", basePrice: 25, effect: (level) => (1 + level * 0.1) * doublings(level), show: (value) => `${value.toFixed(1)} times ore price` },
    boots: { label: "Boots", joke: "Now with both soles.", basePrice: 15, maxLevel: 20, effect: (level) => 92 * (1 + level * 0.04), show: (value) => `${Math.round((value / 92) * 100)}% speed` },
    ladders: { label: "Ladders", joke: "The real career ladder.", basePrice: 10, maxLevel: 30, effect: (level) => 12 + level * 3, show: (value) => `${value} pieces a shift` },
    jump: { label: "Knees", joke: "Previous owner: a goat.", basePrice: 30, growth: 1.5, maxLevel: 10, effect: (level) => 22 + level * 3.6, show: (value) => (value < 35 ? `${Math.round((value / 32) * 100)}% of a block` : `jumps ${(value / 32).toFixed(1)} blocks`) },
    gloves: { label: "Climbing gloves", joke: "Walls hate him.", basePrice: 600, maxLevel: 1, effect: (level) => level, show: (value) => (value ? "wall jumps" : "no wall jumps") },
    time: { label: "Shift length", joke: "Unpaid overtime, but yours.", basePrice: 20, maxLevel: 20, effect: (level) => 60 + level * 3, show: (value) => `${value} seconds` },
    lift: { label: "Lift depth", joke: "Going down?", basePrice: 60, growth: 3.4, maxLevel: 8, effect: (level) => level, show: (value) => `stop ${value + 1}` },
  });

  function createEconomy() {
    return {
      money: 0,
      totalEarned: 0,
      levels: Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0])),
      mortgage: STARTING_MORTGAGE,
      arrears: 0,
      paymentsAsked: 0,
      shiftsUntilPayment: PAYMENT_EVERY,
      repossessed: [],
      shiftsWorked: 0,
      depthRecord: 0,
    };
  }

  const effectOf = (id, level) => UPGRADES[id].effect(level);
  const priceOf = (id, level) => Math.ceil(UPGRADES[id].basePrice * (UPGRADES[id].growth ?? PRICE_GROWTH) ** level);
  const isMaxed = (economy, id) => economy.levels[id] >= (UPGRADES[id].maxLevel ?? Infinity);

  function buyUpgrade(economy, id) {
    const price = priceOf(id, economy.levels[id]);
    if (isMaxed(economy, id) || economy.money < price) {
      return false;
    }
    economy.money -= price;
    economy.levels[id] += 1;
    return true;
  }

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

  function payMortgage(economy, amount) {
    const paid = Math.max(0, Math.min(Math.floor(amount), economy.money, economy.mortgage));
    economy.money -= paid;
    economy.mortgage -= paid;
    economy.arrears = Math.min(Math.max(0, economy.arrears - paid), economy.mortgage);
    if (economy.arrears === 0) {
      economy.repossessed = [];
    }
    return paid;
  }

  function nextPayment(economy) {
    return Math.min(economy.mortgage, economy.arrears + FIRST_PAYMENT * PAYMENT_GROWTH ** economy.paymentsAsked);
  }

  // Runs once after every shift. Missing a payment never ends the game: the
  // Bailiff takes a belonging instead, and brings it back once you catch up.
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
    economy.paymentsAsked += 1;
    if (economy.money >= amount) {
      return { due: true, missed: false, paid: payMortgage(economy, amount) };
    }
    economy.arrears = amount;
    const taken = BELONGINGS.find((belonging) => !economy.repossessed.includes(belonging)) ?? null;
    if (taken) {
      economy.repossessed.push(taken);
    }
    return { due: true, missed: true, amount, taken };
  }

  // The bank is happy to lend a ladder. It grows dearer with the depth of the lift.
  function chargeLadder(economy) {
    const price = 2 * 3 ** economy.levels.lift;
    if (economy.mortgage > 0) {
      economy.mortgage += price;
    } else {
      economy.money = Math.max(0, economy.money - price);
    }
    return price;
  }

  Object.assign(PocketMiner, { chargeLadder, STARTING_MORTGAGE, PAYMENT_EVERY, UPGRADES, createEconomy, effectOf, priceOf, isMaxed, buyUpgrade, bankHaul, payMortgage, nextPayment, settlePayment });
})();
