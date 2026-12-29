// Prices, milestones, selling, and the mortgage.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { UPGRADES, createEconomy, effectOf, priceOf, buyUpgrade, bankHaul, fairArrears, nextPayment, payMortgage, settlePayment, PAYMENT_EVERY, STARTING_MORTGAGE } = loadGame();

test("prices grow by a fixed factor with every level", () => {
  const { basePrice, growth } = UPGRADES.power;
  assert.equal(priceOf("power", 0), basePrice);
  assert.equal(priceOf("power", 20), Math.ceil(basePrice * growth ** 20));
});

test("levels 10, 25 and 50 double the effect of digging power", () => {
  for (const level of [10, 25, 50]) {
    const step = effectOf("power", level - 1) - effectOf("power", level - 2);
    assert.ok(effectOf("power", level) > effectOf("power", level - 1) * 1.9, `level ${level}, step ${step}`);
  }
});

test("buying takes the price and raises the level, and is refused when too dear", () => {
  const economy = createEconomy();
  economy.money = UPGRADES.power.basePrice;
  assert.equal(buyUpgrade(economy, "power"), true);
  assert.equal(economy.money, 0);
  assert.equal(economy.levels.power, 1);
  assert.equal(buyUpgrade(economy, "power"), false);
  assert.equal(economy.levels.power, 1);
});

test("an upgrade with a last level cannot be bought past it", () => {
  const economy = createEconomy();
  economy.money = 1e12;
  while (buyUpgrade(economy, "lift")) { /* buy them all */ }
  assert.equal(economy.levels.lift, UPGRADES.lift.maxLevel);
});

test("a haul is sold at ore prices", () => {
  const economy = createEconomy();
  const sale = bankHaul(economy, { coal: 10, copper: 2 });
  assert.ok(sale.total > 0);
  assert.equal(economy.money, sale.total);
  assert.equal(economy.totalEarned, sale.total);
});

test("a missed payment costs belongings, never the game, and paying up returns them", () => {
  const economy = createEconomy();
  for (let shift = 1; shift < PAYMENT_EVERY; shift += 1) {
    assert.equal(settlePayment(economy).due, false);
  }
  const missed = settlePayment(economy);
  assert.equal(missed.due, true);
  assert.equal(missed.missed, true);
  assert.equal(missed.taken, "lamp");
  assert.deepEqual(economy.repossessed, ["lamp"]);
  assert.equal(economy.mortgage, STARTING_MORTGAGE);

  economy.money = 1e6;
  payMortgage(economy, economy.arrears);
  assert.deepEqual(economy.repossessed, []);
  assert.equal(economy.arrears, 0);
});

test("a payment you can afford is taken automatically", () => {
  const economy = createEconomy();
  economy.money = 5000;
  let result;
  for (let shift = 0; shift < PAYMENT_EVERY; shift += 1) {
    result = settlePayment(economy);
  }
  assert.equal(result.missed, false);
  assert.ok(result.paid > 0);
  assert.equal(economy.money, 5000 - result.paid);
  assert.equal(economy.mortgage, STARTING_MORTGAGE - result.paid);
});

test("you never pay more than you have or owe", () => {
  const economy = createEconomy();
  economy.money = 100;
  assert.equal(payMortgage(economy, 1e9), 100);
  economy.money = 1e6;
  payMortgage(economy, 1e9);
  assert.equal(economy.mortgage, 0);
  assert.equal(economy.money, 1e6 - (STARTING_MORTGAGE - 100));
  assert.equal(settlePayment(economy).due, false);
});

test("paying the next bill brings the belongings back, and says which", () => {
  const economy = createEconomy();
  const bill = () => {
    let result;
    for (let shift = 0; shift < PAYMENT_EVERY; shift += 1) {
      result = settlePayment(economy);
    }
    return result;
  };
  bill(); // no money: the lamp goes
  economy.money = 5000;
  assert.deepEqual(bill().returned, ["lamp"]);
  assert.deepEqual(economy.repossessed, []);
});

test("money paid ahead counts towards the bills to come", () => {
  const economy = createEconomy();
  economy.money = 100;
  const bill = nextPayment(economy);
  payMortgage(economy, bill + 10);
  assert.equal(nextPayment(economy), 0);
  for (let shift = 0; shift < PAYMENT_EVERY; shift += 1) {
    settlePayment(economy);
  }
  assert.equal(economy.money, 100 - bill - 10, "nothing more is taken for a bill that was paid");
  assert.equal(nextPayment(economy), bill * 3 - 10);
});

test("bills triple, and whoever never pays owes exactly the bills so far", () => {
  const economy = createEconomy();
  const bills = [];
  let sum = 0;
  for (let bill = 0; bill < 6; bill += 1) {
    const regular = nextPayment(economy) - economy.arrears;
    bills.push(regular);
    sum += regular;
    for (let shift = 0; shift < PAYMENT_EVERY; shift += 1) {
      settlePayment(economy);
    }
    assert.equal(economy.arrears, sum);
    assert.equal(fairArrears(economy), sum);
  }
  assert.deepEqual(bills, [60, 180, 540, 1620, 4860, 14580]);
  assert.equal(fairArrears({ ...economy, arrears: 234360 }), sum, "debts from the time of the steep bills shrink");
});
