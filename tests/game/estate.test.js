// Selling a mine: the price, the offers, what is lost and kept, perks and twists.
// Playing it through the screens is tested in selling.test.js.

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { loadGame } from "../helpers/loadGame.js";

const {
  PERKS, LAYERS, LIFT_STOPS, Mine, ORES, REGIONS, STARTING_MORTGAGE, TWISTS, UPGRADES, bankHaul, buyPerk, buyUpgrade, canSell, chargeLadder, createEconomy, perkEffect, perkPriceOf, teethFor,
  digPower, addChips, closePrestige, hasSkill, keepsakesLeft, toggleKeepsake, isPerkMaxed, mineOffers, mortgageFor, nextPayment, oreValue, payMortgage, priceOf, salePrice, priceScale, skillPrice, teethFound, createShift, settlePayment, signDeal, upgradePrice, buySkill, leaveBehind, moveInto
} = loadGame();

// An economy that has paid for its mine and may sell it.
function readyToSell({ earned = 1e6, depth = 60 } = {}) {
  const economy = createEconomy();
  bankHaul(economy, { coal: earned });
  economy.depthRecord = depth;
  economy.bestDepth = depth;
  payMortgage(economy, 1e9);
  return economy;
}

const offerWith = (economy, changes) => ({ ...mineOffers(economy, 5)[0], ...changes });

function untilBill(economy) {
  let result;
  do {
    result = settlePayment(economy);
  } while (!result.due);
  return result;
}

test("a mine with a mortgage cannot be sold, and trying changes nothing", () => {
  const economy = createEconomy();
  bankHaul(economy, { coal: 5000 });
  const before = structuredClone(economy);
  assert.equal(canSell(economy), false);
  assert.equal(signDeal(economy, mineOffers(economy, 5)[0]), null);
  assert.deepEqual(economy, before);
});

test("selling takes the money and the levels, and keeps teeth, perks, records and what was earned", () => {
  const economy = readyToSell();
  Object.assign(economy.levels, { power: 12, gloves: 1, lift: 3 });
  economy.repossessed = ["lamp"];
  Object.assign(economy, { teeth: 3, diamonds: 4, chips: 2, bossKills: [1, 0, 1, 0], skills: { flop: 5, pick: 1 }, chosenSkill: "flop", relics: { kevin: 3 }, fusions: { midas: true } });
  economy.perkLevels.charm = 2;
  economy.knobKnown = true;
  Object.assign(economy, { paymentsAsked: 4, paidAhead: 7, arrears: 3, shiftsWorked: 20, forgiven: true, clearedSeen: true });
  const price = salePrice(economy);
  const offer = offerWith(economy, { region: "desert", twist: "solid", grade: 1 });
  assert.deepEqual(signDeal(economy, offer), { price, teeth: teethFor(price) });

  assert.equal(economy.money, 0);
  assert.ok(Object.values(economy.levels).every((level) => level === 0));
  assert.deepEqual([economy.earnedHere, economy.depthRecord, economy.arrears, economy.paidAhead, economy.paymentsAsked], [0, 0, 0, 0, 0]);
  assert.deepEqual([economy.repossessed, economy.forgiven, economy.clearedSeen], [[], false, false]);
  assert.deepEqual([economy.grade, economy.minesSold, economy.region, economy.twist], [1, 1, "desert", "solid"]);
  assert.equal(economy.mortgage, offer.mortgage);
  assert.equal(economy.loan, offer.mortgage);

  assert.equal(economy.teeth, 3 + teethFor(price));
  assert.deepEqual([economy.skills, economy.chosenSkill, economy.diamonds, economy.chips], [{}, null, 0, 0], "big skills start over");
  assert.deepEqual([economy.perkLevels.charm, economy.bossKills], [2, [1, 0, 1, 0]]);
  assert.deepEqual([economy.relics, economy.fusions], [{}, {}]);
  assert.deepEqual([economy.knobKnown, economy.twoGloves], [true, true], "what he has learned, he knows");
  assert.equal(economy.totalEarned, 1e6);
  assert.equal(economy.bestDepth, 60);
  assert.equal(economy.shiftsWorked, 20);
});

test("nothing can be sold twice", () => {
  const economy = readyToSell();
  const offers = mineOffers(economy, 5);
  assert.ok(signDeal(economy, offers[0]));
  const { teeth } = economy;
  assert.equal(signDeal(economy, offers[1]), null);
  assert.equal(economy.teeth, teeth);
});

test("earning more and digging deeper raise the price, and teeth follow its square root", () => {
  assert.ok(salePrice(readyToSell({ earned: 2e6 })) > salePrice(readyToSell()));
  assert.ok(salePrice(readyToSell({ depth: 120 })) > salePrice(readyToSell()));
  assert.equal(teethFor(0), 1);
  for (const price of [1e6, 3e9]) {
    assert.ok(Number.isInteger(teethFor(price)));
    assert.ok(Math.abs(teethFor(price * 4) - teethFor(price) * 2) <= 1);
  }
});

test("only what was earned in this mine counts for its price", () => {
  const economy = readyToSell();
  signDeal(economy, mineOffers(economy, 5)[0]);
  assert.equal(salePrice(economy), 0);
  bankHaul(economy, { coal: 10 });
  assert.equal(economy.earnedHere, 10 * oreValue(economy, "coal"));
});

test("three offers: varied, richer, and the same every time you ask", () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    const economy = createEconomy();
    economy.region = Object.keys(REGIONS)[seed % 4];
    economy.regionsOwned = [economy.region];
    const offers = mineOffers(economy, seed);
    assert.deepEqual(mineOffers(structuredClone(economy), seed), offers);
    assert.equal(offers.length, 3);
    assert.ok(new Set(offers.map((offer) => offer.region)).size >= 2);
    assert.equal(new Set(offers.map((offer) => offer.twist)).size, 3);
    assert.equal(new Set(offers.map((offer) => offer.name)).size, 3);
    assert.ok(offers.some((offer) => offer.region !== economy.region));
    for (const { region, twist, seed: mineSeed, grade, mortgage } of offers) {
      assert.ok(REGIONS[region] && TWISTS[twist] && Number.isInteger(mineSeed) && Number.isInteger(mortgage));
      assert.ok(grade > 0 && grade <= 1);
      assert.ok(mortgage > STARTING_MORTGAGE * 1.5 && mortgage <= STARTING_MORTGAGE * 50);
    }
  }
});

test("a region he has never owned is on offer as long as there is one", () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const economy = createEconomy();
    economy.regionsOwned = ["grassland", "desert", "jungle"];
    economy.region = "jungle";
    assert.ok(mineOffers(economy, seed).some((offer) => offer.region === "frozen"));
  }
});

test("the offers change after a sale, even with the same seed", () => {
  const economy = readyToSell();
  const before = mineOffers(economy, 5);
  signDeal(economy, before[0]);
  assert.notDeepEqual(mineOffers(economy, 5).map((offer) => offer.seed), before.map((offer) => offer.seed));
});

test("grade, twist, haggling and charm all raise the value of ore", () => {
  const economy = createEconomy();
  assert.equal(oreValue(economy, "gold"), ORES.gold.value);
  economy.levels.value = 10;
  assert.equal(oreValue(economy, "gold"), ORES.gold.value * UPGRADES.value.effect(10));
  economy.levels.value = 0;
  economy.grade = 1;
  assert.equal(oreValue(economy, "gold"), ORES.gold.value * 50);
  economy.grade = 0;
  economy.perkLevels.charm = 3;
  assert.equal(oreValue(economy, "gold"), ORES.gold.value * PERKS.charm.effect(3));
  economy.perkLevels.charm = 0;
  economy.twist = "solid";
  assert.equal(oreValue(economy, "gold"), ORES.gold.value * TWISTS.solid.value);
});

test("bills, ladders on credit and upgrades cost more in a better mine", () => {
  const first = createEconomy();
  const second = readyToSell();
  signDeal(second, offerWith(second, { twist: "ordinary", grade: 1, mortgage: STARTING_MORTGAGE * 50 }));
  assert.equal(nextPayment(second), nextPayment(first) * 50);
  assert.equal(chargeLadder(first), 2);
  assert.equal(chargeLadder(second), 2 * 50);
  assert.equal(upgradePrice(first, "power"), priceOf("power", 0));
  assert.ok(upgradePrice(second, "power") > priceOf("power", 0) * 5);
  second.money = upgradePrice(second, "power");
  assert.equal(buyUpgrade(second, "power"), true);
  assert.equal(second.money, 0);
});

test("perks are paid in teeth only, up to the last one", () => {
  const economy = createEconomy();
  economy.prestigeOpen = true;
  economy.money = 1e9;
  assert.equal(buyPerk(economy, "biceps"), false);
  assert.equal(economy.perkLevels.biceps, 0);
  economy.teeth = perkPriceOf("biceps", 0);
  assert.equal(buyPerk(economy, "biceps"), true);
  assert.equal(economy.teeth, 0);
  assert.equal(economy.money, 1e9);
  assert.ok(digPower(economy) > digPower(createEconomy()));
  economy.teeth = 1e9;
  for (let time = 0; time < 9; time += 1) {
    buyPerk(economy, "lift");
    buyPerk(economy, "lawyer");
  }
  assert.equal(economy.perkLevels.lift, 3);
  assert.equal(economy.perkLevels.lawyer, 1);
  assert.equal(isPerkMaxed(economy, "lawyer"), true);
  assert.equal(buyPerk(economy, "nonsense"), false);
});

test("a level 0 perk does nothing, and every level does more and costs more", () => {
  const economy = createEconomy();
  assert.deepEqual(Object.keys(PERKS), ["biceps", "charm", "luggage", "lift", "tube", "lawyer", "keepsake", "geology", "fingers"]);
  assert.deepEqual([perkEffect({ perkLevels: { biceps: 1 } }, "biceps"), perkEffect({ perkLevels: { charm: 3 } }, "charm")], [2, 8], "these double");
  assert.deepEqual(Object.keys(PERKS).map((id) => perkEffect(economy, id)), [1, 1, 0, 0, 0, 0, 0, 0, 0]);
  for (const [id, perk] of Object.entries(PERKS)) {
    assert.ok(perk.label && perk.joke && perk.show(perk.effect(1)), id);
    for (let level = 1; level < Math.min(8, perk.maxLevel ?? 8); level += 1) {
      assert.ok(perk.effect(level + 1) > perk.effect(level), id);
      assert.ok(perkPriceOf(id, level) > perkPriceOf(id, level - 1), id);
    }
  }
});

test("luggage and lift give every new mine a head start, within the last levels", () => {
  const economy = readyToSell();
  Object.assign(economy.perkLevels, { luggage: 1, lift: 2 });
  signDeal(economy, mineOffers(economy, 5)[0]);
  const levels = PERKS.luggage.effect(1);
  assert.ok(levels > 0);
  assert.deepEqual([economy.levels.power, economy.levels.speed, economy.levels.bag, economy.levels.lift, economy.levels.value], [levels, levels, levels, 2, 0]);
  payMortgage(Object.assign(economy, { money: 1e12 }), 1e12);
  economy.perkLevels.luggage = 1000;
  signDeal(economy, mineOffers(economy, 5)[0]);
  assert.equal(economy.levels.speed, UPGRADES.speed.maxLevel);
});

test("a head start bought right after the sale counts at once, and later nothing can be bought", () => {
  const economy = readyToSell();
  signDeal(economy, mineOffers(economy, 5)[0]);
  Object.assign(economy, { teeth: 100 });
  economy.levels.bag = 5;
  buyPerk(economy, "luggage");
  buyPerk(economy, "lift");
  assert.deepEqual([economy.levels.power, economy.levels.bag, economy.levels.lift], [PERKS.luggage.effect(1), 5, 1]);
  buyPerk(economy, "geology");
  assert.equal(economy.diamonds, 3);
  closePrestige(economy);
  assert.equal(buyPerk(economy, "luggage"), false, "the prestige shop is closed until the next sale");
  assert.equal(economy.perkLevels.luggage, 1);
});

test("the lawyer makes the first missed bill free, once in every mine", () => {
  const economy = readyToSell();
  economy.perkLevels.lawyer = 1;
  signDeal(economy, mineOffers(economy, 5)[0]);
  const bill = nextPayment(economy);
  const first = untilBill(economy);
  assert.deepEqual([first.missed, first.forgiven, first.taken, economy.arrears], [true, true, null, bill]);
  assert.deepEqual(economy.repossessed, []);
  const second = untilBill(economy);
  assert.equal(second.taken, "lamp");
  assert.ok(!second.forgiven);
  payMortgage(Object.assign(economy, { money: 1e12 }), 1e12);
  signDeal(economy, mineOffers(economy, 5)[0]);
  assert.equal(untilBill(economy).forgiven, true);
});

test("without a lawyer nobody is forgiven", () => {
  const missed = untilBill(createEconomy());
  assert.equal(missed.taken, "lamp");
  assert.ok(!missed.forgiven);
});

// Empty quarters and ore blocks of a mine.
function contents(mine) {
  const ores = Object.fromEntries(Object.keys(ORES).map((ore) => [ore, 0]));
  let open = 0;
  mine.quarters.forEach((quarters, index) => {
    open += quarters ? 0 : 1;
    if (quarters && mine.ores[index]) {
      ores[mine.ores[index]] += 1;
    }
  });
  return { open, ores };
}

test("the ground follows the twist and the grade: caves, ore and toughness", () => {
  const plain = new Mine({ seed: 5 });
  for (const [twist, { caves = 1, ores = {}, toughness = 1 }] of Object.entries(TWISTS)) {
    const mine = new Mine({ seed: 5, twist });
    assert.ok(Math.abs(mine.toughnessAt(0, 300) / plain.toughnessAt(0, 300) - toughness) < 1e-9 || mine.ores[mine.indexOf(0, 150)] !== plain.ores[mine.indexOf(0, 150)], twist);
    if (caves !== 1) {
      assert.equal(Math.sign(contents(mine).open - contents(plain).open), Math.sign(caves - 1), twist);
    }
    for (const [ore, factor] of Object.entries(ores)) {
      assert.equal(Math.sign(contents(mine).ores[ore] - contents(plain).ores[ore]), Math.sign(factor - 1), `${twist} ${ore}`);
    }
  }
  assert.ok(new Mine({ seed: 5, grade: 1 }).toughnessAt(0, 0) > LAYERS[0].toughness);
});

test("regions change no rock, and all have four layers with names", () => {
  assert.deepEqual(Object.keys(REGIONS), ["grassland", "desert", "frozen", "jungle"]);
  const plain = new Mine({ seed: 5 });
  for (const [region, { label, layers }] of Object.entries(REGIONS)) {
    assert.ok(label);
    assert.equal(new Set(layers).size, LAYERS.length);
    const mine = new Mine({ seed: 5, region });
    assert.equal(mine.region, region);
    assert.deepEqual(mine.quarters, plain.quarters);
    assert.deepEqual(mine.ores, plain.ores);
  }
  assert.deepEqual(REGIONS.grassland.layers, LAYERS.map((layer) => layer.name));
});

test("every twist is described, and only with fields the rules know", () => {
  const known = ["label", "pitch", "truth", "value", "toughness", "grubs", "seconds", "bailiff", "mortgage", "caves", "ores"];
  for (const twist of ["ordinary", "grubs", "solid", "airy", "hurried", "bank", "fixer"]) {
    assert.ok(TWISTS[twist], twist);
  }
  for (const [id, twist] of Object.entries(TWISTS)) {
    assert.ok(twist.label && twist.pitch && twist.truth, id);
    assert.deepEqual(Object.keys(twist).filter((field) => !known.includes(field)), [], id);
  }
});

test("a mine remembers where it is, what is odd about it and how good it is", () => {
  const mine = new Mine({ seed: 9, region: "frozen", twist: "airy", grade: 2, liftStop: 1 });
  mine.hit(20, 9, Infinity);
  const again = Mine.fromSave(JSON.parse(JSON.stringify(mine.toSave())));
  assert.deepEqual([again.region, again.twist, again.grade], ["frozen", "airy", 2]);
  assert.deepEqual(again.quarters, mine.quarters);
  assert.deepEqual(again.ores, mine.ores);
});

// Saves hold only the seed, region, twist and what was dug, so the rest must come back the same.
test("the same seed, region and twist always give the same mine", () => {
  const print = (mine) => createHash("sha256").update(mine.rocks).update(mine.quarters).update(mine.ores.join()).update(JSON.stringify([mine.chests, mine.lairs])).digest("hex");
  for (const options of [{ seed: 1 }, { seed: 42, region: "desert", twist: "airy" }, { seed: 42, twist: "fixer", grade: 3 }]) {
    assert.equal(print(new Mine(options)), print(new Mine(options)));
  }
  assert.notEqual(print(new Mine({ seed: 1 })), print(new Mine({ seed: 2 })));
  assert.notEqual(print(new Mine({ seed: 42 })), print(new Mine({ seed: 42, twist: "airy" })));
});

test("levels of big skills and the teeth in chests keep up with better mines", () => {
  const first = { ...createEconomy(), skills: { flop: 1 } };
  const third = { ...first, grade: 2 };
  assert.ok(Math.abs(skillPrice(third, "flop").money / skillPrice(first, "flop").money / priceScale(2) - 1) < 0.01);
  assert.equal(teethFound(first, 2), 2);
  assert.ok(teethFound(third, 2) > 2 && Number.isInteger(teethFound(third, 2)));
});

test("a boss is as tough as the rock around it", () => {
  const health = (options) => {
    const mine = new Mine({ seed: 5, ...options });
    return createShift({ mine, economy: createEconomy(), seed: 1 }).entities.first("boss").boss.most;
  };
  assert.ok(Math.abs(health({ twist: "solid" }) / health({}) - TWISTS.solid.toughness) < 1e-9);
  assert.ok(health({ grade: 1 }) > health({}));
});

test("money stays a number you can count with in the eighth mine and beyond", () => {
  const economy = createEconomy();
  for (let sale = 0; sale < 12; sale += 1) {
    bankHaul(economy, { sapphire: 5000 });
    payMortgage(economy, Infinity);
    assert.equal(canSell(economy), true, `mine ${sale + 1}`);
    assert.ok(signDeal(economy, mineOffers(economy, sale)[0]).teeth >= 1);
    for (const id of Object.keys(PERKS)) {
      while (buyPerk(economy, id)) { /* spend it all */ }
    }
    for (const number of [economy.mortgage, economy.teeth, oreValue(economy, "sapphire"), upgradePrice(economy, "lift"), digPower(economy)]) {
      assert.ok(Number.isFinite(number) && number >= 0);
    }
    assert.ok(LIFT_STOPS[economy.levels.lift]);
  }
});

test("big skills belong to the mine: gone in the next one, back when he visits, and always at the same price", () => {
  const economy = readyToSell();
  Object.assign(economy, { diamonds: 3, skills: { drill: 4 }, chosenSkill: "drill" });
  assert.equal(buySkill(economy, "flop"), true);
  const first = leaveBehind(economy);
  signDeal(economy, mineOffers(economy, 5)[0]);
  assert.deepEqual(skillPrice(economy, "flop"), { diamonds: 1 });
  assert.equal(hasSkill(economy, "flop"), false);
  moveInto(economy, first);
  assert.deepEqual([economy.skills, economy.chosenSkill, economy.diamonds], [{ flop: 1, drill: 4 }, "flop", 2]);
});

test("a ladder on credit costs whole euros in every mine, so the last bill clears everything", () => {
  const economy = { ...createEconomy(), grade: 1 / 3, mortgage: 100 };
  assert.ok(Number.isInteger(chargeLadder(economy)) && Number.isInteger(economy.mortgage) && Number.isInteger(nextPayment(economy)));
  payMortgage(Object.assign(economy, { money: 1e6 }), 1e6);
  assert.equal(economy.mortgage, 0);
});

test("a perk bought in the middle of a mine gives no head start there", () => {
  const economy = { ...createEconomy(), prestigeOpen: true, shiftsHere: 4, teeth: 100 };
  assert.ok(buyPerk(economy, "geology") && buyPerk(economy, "luggage"));
  assert.deepEqual([economy.diamonds, economy.levels.power], [0, 0]);
});

test("keepsakes: as many relics of the old mine as the perk allows, with their levels, until he leaves", () => {
  const economy = readyToSell();
  economy.relics = { kevin: 3, magnet: 1, cat: 2 };
  signDeal(economy, mineOffers(economy, 5)[0]);
  assert.deepEqual([economy.relics, keepsakesLeft(economy), toggleKeepsake(economy, "kevin")], [{}, 0, false], "none without the perk");
  economy.teeth = 1000;
  buyPerk(economy, "keepsake");
  buyPerk(economy, "keepsake");
  assert.equal(toggleKeepsake(economy, "echo"), false, "he never had that one");
  assert.ok(toggleKeepsake(economy, "kevin") && toggleKeepsake(economy, "magnet"));
  assert.deepEqual([keepsakesLeft(economy), toggleKeepsake(economy, "cat")], [0, false]);
  assert.ok(toggleKeepsake(economy, "magnet"), "putting one back");
  assert.ok(toggleKeepsake(economy, "cat"));
  assert.deepEqual(economy.relics, { kevin: 3, cat: 2 });
  closePrestige(economy);
  assert.equal(toggleKeepsake(economy, "cat"), false);
  assert.deepEqual([economy.relics, economy.leftRelics], [{ kevin: 3, cat: 2 }, {}]);
});

test("the first three sales offer a small, a medium and a large mine, later ones only large ones", () => {
  const economy = readyToSell();
  for (let sale = 0; sale < 5; sale += 1) {
    economy.minesSold = sale;
    const offers = mineOffers(economy, 9 + sale).sort((a, b) => a.grade - b.grade);
    assert.deepEqual(offers.map(({ size }) => size), sale < 3 ? ["small", "middling", "large"] : ["large", "large", "large"]);
    assert.ok(offers.every(({ grade }) => Math.abs(grade * 3 - Math.round(grade * 3)) < 1e-9));
  }
  const costs = [1 / 3, 2 / 3, 1].map((grade) => mortgageFor(grade, "ordinary"));
  assert.ok(costs[0] < 2.5e6 && costs[1] < 8e6 && costs[2] === 25e6, String(costs));
});

test("five chips make a diamond", () => {
  const economy = createEconomy();
  assert.deepEqual([addChips(economy, 4), economy.chips, economy.diamonds], [0, 4, 0]);
  assert.deepEqual([addChips(economy, 1), economy.chips, economy.diamonds], [1, 0, 1]);
  assert.deepEqual([addChips(economy, 12), economy.chips, economy.diamonds], [2, 2, 3]);
});
