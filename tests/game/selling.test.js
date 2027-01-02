// Selling the mine as it is played: the screens, the save, and whether twists and
// perks really do something in a shift.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROOT, loadGame } from "../helpers/loadGame.js";
import { NO_CONTROLS, endShiftWith, memoryStorage, step } from "../helpers/session.js";

const {
  PERKS, Mine, SIREN_SECONDS, STEP, TWISTS, addToBag, bagCount, bankHaul, chooseInMenu, createDemo, createEconomy, createFeedback, keeperWords, createSession, createShift, perkEffect, exploreFrom, menuItems,
  mineOffers, updateShift, upgradePrice,
} = loadGame();

const ids = (session) => menuItems(session, 768, 432).map((item) => item.id);

// A session in the shop of its first mine, with this much money.
function inShop({ money = 1e6, storage = memoryStorage() } = {}) {
  const session = createSession({ storage, seed: 5 });
  chooseInMenu(session, "play");
  endShiftWith(session, { coal: money });
  chooseInMenu(session, "toShop");
  return session;
}

// The same, but the mine is paid for and "cleared" has been shown and left.
function paidOff(options) {
  const session = inShop(options);
  chooseInMenu(session, "payAll");
  chooseInMenu(session, "toShop");
  return session;
}

function sold(options) {
  const session = paidOff(options);
  for (const id of ["toAgent", "offer:1", "sign"]) {
    chooseInMenu(session, id);
  }
  return session;
}

// Out of the prestige shop, also when he could still buy something.
function leavePrestige(session) {
  while (session.economy.prestigeOpen) {
    chooseInMenu(session, "leavePrestige");
  }
}

// --- Screens ------------------------------------------------------------------

test("paying the last of the mortgage in the shop shows 'cleared' at once, and only once", () => {
  const session = inShop();
  assert.ok(!ids(session).includes("toAgent"));
  session.sounds = [];
  chooseInMenu(session, "payAll");
  assert.equal(session.screen, "cleared");
  const heard = [];
  for (let time = 0; time < 2; time += STEP) {
    step(session);
    heard.push(...session.sounds);
  }
  assert.deepEqual(heard, ["stamp"], "once, when the stamp comes down");
  assert.deepEqual([...ids(session)].sort(), ["toAgent", "toShop"]);
  step(session, { menu: { back: true } });
  assert.equal(session.screen, "shop");
  assert.ok(ids(session).includes("toAgent"));
  chooseInMenu(session, "nextShift");
  endShiftWith(session, { coal: 5 });
  chooseInMenu(session, "toShop");
  assert.equal(session.screen, "shop");
});

test("the automatic bill shows 'cleared' after the pay slip, also when the game was closed there", () => {
  const storage = memoryStorage();
  const session = createSession({ storage, seed: 5 });
  chooseInMenu(session, "play");
  Object.assign(session.economy, { mortgage: 30, shiftsUntilPayment: 1 });
  endShiftWith(session, { coal: 100 });
  assert.equal(session.screen, "result");
  assert.equal(session.economy.mortgage, 0);

  const reopened = createSession({ storage, seed: 99 });
  chooseInMenu(reopened, "play");
  assert.equal(reopened.screen, "cleared");
  chooseInMenu(reopened, "toShop");
  assert.equal(reopened.screen, "shop");
  chooseInMenu(createSession({ storage, seed: 99 }), "play");
  const third = createSession({ storage, seed: 99 });
  chooseInMenu(third, "play");
  assert.equal(third.screen, "shift", "seen once is enough");

  chooseInMenu(session, "toShop");
  assert.equal(session.screen, "cleared");
});

test("the agent shows three mines, asks before signing, and always lets you leave", () => {
  const session = paidOff();
  chooseInMenu(session, "toAgent");
  assert.equal(session.screen, "agent");
  assert.deepEqual(ids(session), ["offer:0", "offer:1", "offer:2", "toShop"]);
  chooseInMenu(session, "offer:2");
  assert.equal(session.chosenOffer, 2);
  assert.deepEqual([...ids(session)].sort(), ["sign", "unsign"]);
  step(session, { menu: { back: true } });
  assert.equal(session.chosenOffer, null);
  assert.equal(session.screen, "agent");
  step(session, { menu: { back: true } });
  assert.equal(session.screen, "shop");
  assert.equal(session.economy.minesSold, 0);
});

test("leaving the agent or closing the game never rerolls the offers", () => {
  const storage = memoryStorage();
  const session = paidOff({ storage });
  chooseInMenu(session, "toAgent");
  const { offers } = session;
  chooseInMenu(session, "toShop");
  chooseInMenu(session, "nextShift");
  endShiftWith(session, { coal: 5 });
  chooseInMenu(session, "toShop");
  chooseInMenu(session, "toAgent");
  assert.deepEqual(session.offers, offers);
  const reopened = createSession({ storage, seed: 12345 });
  chooseInMenu(reopened, "toAgent");
  assert.deepEqual(reopened.offers, offers);
});

test("signing builds the new mine, saves it and opens the perks", () => {
  const storage = memoryStorage();
  const session = paidOff({ storage });
  chooseInMenu(session, "toAgent");
  const offer = session.offers[1];
  const old = session.mine;
  chooseInMenu(session, "offer:1");
  session.sounds = [];
  chooseInMenu(session, "sign");
  assert.equal(session.screen, "perks");
  assert.deepEqual(session.sounds, ["sold"]);
  assert.equal(session.sale.teeth, session.economy.teeth);
  assert.ok(session.sale.price > 0);
  assert.notEqual(session.mine, old);
  assert.deepEqual([session.mine.seed, session.mine.region, session.mine.twist, session.mine.grade], [offer.seed, offer.region, offer.twist, offer.grade]);
  assert.deepEqual(ids(session), [...Object.keys(PERKS).map((id) => `perk:${id}`), "toTitle", "leavePrestige"], "a place of its own, without tabs");

  const reopened = createSession({ storage, seed: 1 });
  assert.deepEqual(reopened.economy, session.economy);
  assert.deepEqual(reopened.mine.ores, session.mine.ores);
  chooseInMenu(reopened, "play");
  assert.equal(reopened.screen, "perks", "until he has left it");
});

test("holding or pressing the button again never signs a second time", () => {
  const session = paidOff();
  chooseInMenu(session, "toAgent");
  chooseInMenu(session, "offer:0");
  session.selected = "sign";
  step(session, { menu: { confirm: true, confirmHeld: true } });
  const after = structuredClone(session.economy);
  for (let time = 0; time < 2; time += STEP) {
    step(session, { menu: { confirmHeld: true } });
  }
  assert.deepEqual(session.economy, after);
  for (const id of ["sign", "toAgent", "offer:0", "sign"]) {
    chooseInMenu(session, id);
  }
  assert.deepEqual(session.economy, after);
  assert.notEqual(session.screen, "agent");
});

test("the agent and the perks are closed to those who may not go there", () => {
  const session = inShop({ money: 5 });
  chooseInMenu(session, "toAgent");
  chooseInMenu(session, "sign");
  chooseInMenu(session, "toPerks");
  assert.equal(session.screen, "shop");
  assert.equal(session.economy.teeth, 0);
});

test("perks are bought like upgrades, also by holding the button, and are saved", () => {
  const storage = memoryStorage();
  const session = sold({ storage });
  session.economy.teeth = 1e6;
  wait(session, 1);
  session.selected = "perk:biceps";
  step(session, { menu: { confirm: true, confirmHeld: true } });
  assert.equal(session.economy.perkLevels.biceps, 1);
  assert.deepEqual(session.sounds, ["buy"]);
  for (let time = 0; time < 1; time += STEP) {
    step(session, { menu: { confirmHeld: true } });
  }
  assert.ok(session.economy.perkLevels.biceps >= 3);
  assert.deepEqual(createSession({ storage }).economy.perkLevels, session.economy.perkLevels);
  session.economy.teeth = 0;
  session.sounds = [];
  chooseInMenu(session, "perk:biceps");
  assert.deepEqual(session.sounds, ["refuse"]);
  chooseInMenu(session, "leavePrestige");
  assert.equal(session.screen, "shop");
  assert.deepEqual([session.sale, session.economy.prestigeOpen], [null, false], "the news of the sale is told once");
});

test("a new game forgets everything, perks too", () => {
  const session = sold();
  chooseInMenu(session, "newGame");
  assert.deepEqual(session.economy, createEconomy());
  assert.deepEqual([session.mine.region, session.mine.twist, session.mine.grade], ["grassland", "ordinary", 0]);
});

test("earnings and depth start again in the new mine, the best depth stays", () => {
  const session = sold();
  session.economy.bestDepth = 77;
  chooseInMenu(session, "nextShift");
  endShiftWith(session, { coal: 3 });
  const { economy } = session;
  assert.ok(economy.earnedHere > 0 && economy.earnedHere < economy.totalEarned);
  assert.ok(economy.depthRecord > 0 && economy.depthRecord < 77);
  assert.equal(economy.bestDepth, 77);
});

test("the new buttons stay inside every picture and do not overlap", () => {
  const states = {
    cleared: (session) => { session.screen = "cleared"; },
    agent: (session) => { session.screen = "agent"; session.offers = mineOffers(session.economy, 5); session.chosenOffer = null; },
    signing: (session) => { session.screen = "agent"; session.offers = mineOffers(session.economy, 5); session.chosenOffer = 0; },
    perks: (session) => { session.screen = "perks"; },
    "shop to sell": (session) => { session.screen = "shop"; Object.assign(session.economy, { mortgage: 0, minesSold: 1 }); },
    "shop with perks": (session) => { session.screen = "shop"; Object.assign(session.economy, { minesSold: 1 }); },
  };
  for (const [state, prepare] of Object.entries(states)) {
    for (const [width, height] of [[768, 432], [768, 480], [768, 576]]) {
      const session = createSession({ storage: memoryStorage(), seed: 5 });
      prepare(session);
      const items = menuItems(session, width, height);
      items.forEach((item, index) => {
        const where = `${state} at ${width}x${height}: ${item.id}`;
        assert.ok([item.x, item.y, item.width, item.height].every(Number.isInteger), where);
        assert.ok(item.x >= 0 && item.y >= 0 && item.x + item.width <= width && item.y + item.height <= height, where);
        for (const other of items.slice(index + 1)) {
          const apart = item.x + item.width <= other.x || other.x + other.width <= item.x || item.y + item.height <= other.y || other.y + other.height <= item.y;
          assert.ok(apart, `${where} lies on ${other.id}`);
        }
      });
    }
  }
});

test("sound and music work on the new screens, also right after opening the game", () => {
  const audio = { settings: {}, played: [], play: (name) => audio.played.push(name), playMusic() {}, prefetchMusic() {}, duckMusic() {}, stop() {}, speak() {}, hush() {} };
  const feedback = createFeedback(audio);
  for (const screen of ["cleared", "agent", "perks", "password", "enterPassword", "replaceGame"]) {
    const session = createSession({ storage: memoryStorage(), seed: 5 });
    Object.assign(session, { screen, sounds: ["sold", "stamp"] });
    audio.played = [];
    feedback.update(session, null, STEP);
    assert.ok(audio.played.length >= 2);
  }
});

// --- Old saves ----------------------------------------------------------------

test("a save from before mines could be sold keeps its mine, money and levels", () => {
  const text = readFileSync(`${ROOT}tests/helpers/old-save.json`, "utf8");
  const old = JSON.parse(text);
  const storage = memoryStorage();
  storage.setItem("pocket-miner", text);
  const { economy, mine } = createSession({ storage, seed: 1 });
  for (const [field, value] of Object.entries(old.economy)) {
    assert.deepEqual(economy[field], field === "levels" ? { ...value, hearts: 0 } : value, field); // hearts came later
  }
  assert.equal(economy.earnedHere, old.economy.totalEarned);
  assert.equal(economy.bestDepth, old.economy.depthRecord);
  assert.deepEqual([economy.grade, economy.region, economy.twist, economy.loan, economy.teeth, economy.minesSold], [0, "grassland", "ordinary", 15000, 0, 0]);
  // What he has dug, built and seen is as he left it. Rooms for chests and bosses may only
  // appear where he has never been.
  const known = Mine.fromSave({ ...old.mine, opened: [], beaten: [] });
  mine.seen.forEach((seen, index) => {
    if (seen) {
      assert.equal(mine.quarters[index], known.quarters[index]);
    }
  });
  assert.deepEqual([mine.ladders, mine.seen], [known.ladders, known.seen]);
});

test("an old save whose mortgage was already paid gets to see 'cleared'", () => {
  const old = JSON.parse(readFileSync(`${ROOT}tests/helpers/old-save.json`, "utf8"));
  old.economy.mortgage = 0;
  const storage = memoryStorage();
  storage.setItem("pocket-miner", JSON.stringify(old));
  const session = createSession({ storage, seed: 1 });
  chooseInMenu(session, "play");
  assert.equal(session.screen, "cleared");
});

test("a region, twist or perk from another version does not break a save", () => {
  const old = JSON.parse(readFileSync(`${ROOT}tests/helpers/old-save.json`, "utf8"));
  Object.assign(old.economy, { region: "moon", twist: "haunted", perkLevels: { luggage: 2 } });
  Object.assign(old.mine, { region: "moon", twist: "haunted" });
  const storage = memoryStorage();
  storage.setItem("pocket-miner", JSON.stringify(old));
  const session = createSession({ storage, seed: 1 });
  assert.equal(session.economy.perkLevels.luggage, 2);
  assert.equal(session.economy.perkLevels.biceps, 0);
  assert.deepEqual([session.economy.region, session.mine.region, session.economy.twist, session.mine.twist], ["grassland", "grassland", "ordinary", "ordinary"]);
  chooseInMenu(session, "play");
  assert.equal(session.screen, "shift");
});

// --- In the shift ---------------------------------------------------------------

// A shift in solid ground; `open` blocks are empty.
function newShift({ twist = "ordinary", perks = {}, levels = {}, open = [] } = {}) {
  const mine = new Mine({ seed: 4, twist });
  const economy = createEconomy();
  economy.twist = twist;
  Object.assign(economy.perkLevels, perks);
  Object.assign(economy.levels, levels);
  for (const [column, row] of open) {
    mine.quarters[mine.indexOf(column, row)] = 0;
  }
  return createShift({ mine, economy, seed: 1 });
}

function run(shift, seconds, controls = {}) {
  const events = [];
  for (let time = 0; time < seconds && !shift.over; time += STEP) {
    events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }));
  }
  return events;
}

// Puts the miner in a closed room beside the shaft, away from the lift.
function putInRoom(shift) {
  const { mine, miner } = shift;
  const [column, row] = [mine.shaft.left - 6, 6];
  mine.quarters[mine.indexOf(column, row)] = 0;
  miner.position = { x: column * 32 + 10, y: row * 32 + 32 - miner.size.height };
}

test("the length of a shift and the number of grubs follow the twist", () => {
  const plain = newShift();
  for (const [twist, { grubs = 1, seconds = 0 }] of Object.entries(TWISTS)) {
    const shift = newShift({ twist });
    assert.equal(shift.duration, plain.duration + seconds, twist);
    assert.equal(shift.timeLeft, shift.duration);
    if (grubs !== 1) {
      assert.equal(shift.entities.with("grub").length, Math.round(plain.entities.with("grub").length * grubs), twist);
    }
  }
});

test("the Bailiff walks as fast as the twist says", () => {
  const walked = (twist) => {
    const shift = newShift({ twist });
    putInRoom(shift);
    shift.timeLeft = SIREN_SECONDS + STEP / 2;
    run(shift, STEP);
    const start = shift.entities.first("bailiff").position.x;
    run(shift, 1);
    return Math.abs(shift.entities.first("bailiff").position.x - start);
  };
  const plain = walked("ordinary");
  for (const [twist, { bailiff = 1 }] of Object.entries(TWISTS)) {
    assert.ok(Math.abs(walked(twist) / plain - bailiff) < 0.03, twist);
  }
});

test("biceps make the miner dig faster, and the AI knows it", () => {
  const strong = { biceps: 4 };
  const dig = (perks) => run(newShift({ perks }), 4, { moveX: 1, dig: true }).filter((event) => event.type === "break").length;
  assert.ok(dig(strong) > dig({}));
  const seconds = (perks) => {
    const shift = newShift({ perks });
    const { mine } = shift;
    const start = { column: mine.shaft.left, row: 5 };
    // Two blocks beside the shaft: the walk is the same, so the rest is digging.
    return exploreFrom(shift, start).cost.get(mine.indexOf(start.column - 1, 5)) - 0.38;
  };
  assert.ok(Math.abs(seconds({}) / seconds(strong) - PERKS.biceps.effect(4)) < 0.01);
});

test("the pneumatic tube empties the bag far from the lift, and nothing is counted twice", () => {
  const shift = newShift({ perks: { tube: 2 } });
  putInRoom(shift);
  addToBag(shift, shift.miner.bag, "coal", 12);
  addToBag(shift, shift.miner.bag, "gold", 6);
  const events = run(shift, 4);
  const sent = bagCount(shift.delivered);
  assert.ok(Math.abs(sent - 4 * perkEffect(shift.economy, "tube")) <= 1, `sent ${sent}`);
  assert.equal(events.filter((event) => event.type === "tube").length, sent);
  assert.equal(sent + bagCount(shift.miner.bag), 18);

  // Back in the lift both the tube and the lift unload the same bag.
  shift.miner.position = { x: (shift.mine.shaft.left + 1) * 32 - 6, y: shift.lift.floor - shift.miner.size.height };
  run(shift, 3);
  assert.deepEqual(shift.delivered, { coal: 12, gold: 6 });
  run(shift, STEP, { use: true });
  assert.deepEqual(shift.result.haul, { coal: 12, gold: 6 });
});

test("what the tube has sent is safe from the Bailiff and from being late", () => {
  const shift = newShift({ perks: { tube: 2 } });
  putInRoom(shift);
  addToBag(shift, shift.miner.bag, "coal", 20);
  run(shift, 3);
  const [sent, carried] = [bagCount(shift.delivered), bagCount(shift.miner.bag)];
  shift.timeLeft = 0;
  run(shift, STEP);
  assert.equal(shift.result.reason, "missed");
  assert.ok(Math.abs(shift.result.haul.coal - (sent + carried / 2)) <= 1);
});

test("without a tube the bag stays full until the lift", () => {
  const shift = newShift();
  putInRoom(shift);
  addToBag(shift, shift.miner.bag, "coal", 5);
  run(shift, 5);
  assert.equal(bagCount(shift.miner.bag), 5);
});

test("the lift perk opens the new shaft that deep", () => {
  const session = paidOff();
  session.economy.perkLevels.lift = 2;
  for (const id of ["toAgent", "offer:0", "sign"]) {
    chooseInMenu(session, id);
  }
  assert.equal(session.mine.liftStop, 2);
  chooseInMenu(session, "nextShift");
  assert.equal(session.shift.lift.floor, 36 * 32);
});

test("upgrades in the shop are sold and shown at the price of this mine", () => {
  const session = sold();
  leavePrestige(session);
  const price = upgradePrice(session.economy, "bag");
  session.economy.money = price - 1;
  assert.equal(menuItems(session, 768, 432).find((item) => item.id === "buy:bag").disabled, true);
  session.economy.money = price;
  assert.equal(menuItems(session, 768, 432).find((item) => item.id === "buy:bag").disabled, false);
  chooseInMenu(session, "buy:bag");
  assert.equal(session.economy.money, 0);
});

test("the demo also plays in other regions", () => {
  const regions = new Set();
  for (let seed = 1; seed <= 12; seed += 1) {
    const { economy, mine } = createDemo(seed);
    assert.equal(mine.region, economy.region);
    regions.add(mine.region);
  }
  assert.ok(regions.size >= 2 && regions.has("grassland"));
});

// --- Pressing too fast, and coming back -------------------------------------------------

const press = (session) => step(session, { menu: { confirm: true, confirmHeld: true } });
const wait = (session, seconds) => { for (let time = 0; time < seconds; time += STEP) step(session); };

test("a second press on 'Sign here' or 'Pay all' does not skip what comes next", () => {
  const seller = sold();
  assert.equal(seller.screen, "perks");
  press(seller);
  press(seller);
  assert.equal(seller.screen, "perks");
  assert.equal(seller.selected, "leavePrestige", "so that the news of the sale is told");
  wait(seller, 1);
  seller.economy.teeth = 0;
  seller.selected = "leavePrestige";
  press(seller);
  assert.equal(seller.screen, "shop", "later the button works");
  const payer = inShop();
  chooseInMenu(payer, "payAll");
  press(payer);
  press(payer);
  assert.equal(payer.screen, "cleared");
  wait(payer, 2);
  press(payer);
  assert.notEqual(payer.screen, "cleared");
});

test("whoever stops right after a sale comes back to the perks, not to a running shift", () => {
  const storage = memoryStorage();
  sold({ storage });
  const session = createSession({ storage, seed: 5 });
  chooseInMenu(session, "play");
  assert.equal(session.screen, "perks");
  leavePrestige(session);
  chooseInMenu(session, "nextShift");
  endShiftWith(session, {});
  const later = createSession({ storage, seed: 5 });
  chooseInMenu(later, "play");
  assert.equal(later.screen, "shift");
});

test("an old save with its small loan still gets bills worth mentioning", () => {
  const economy = createEconomy();
  assert.equal(PocketMiner.nextPayment({ ...economy, loan: 15000, mortgage: 15000 }), PocketMiner.nextPayment(economy));
});

// --- Going back ---------------------------------------------------------------------

test("a sold mine is kept as it was, can be visited and dug in, and never sold again", () => {
  const storage = memoryStorage();
  const session = paidOff({ storage });
  Object.assign(session.economy, { money: 777, bombs: { dynamite: 2 }, skills: { flop: 4 }, relics: { kevin: 2 } });
  session.economy.levels.power = 9;
  session.mine.quarters[session.mine.indexOf(3, 5)] = 0;
  const [oldSeed, first] = [session.mine.seed, 0];
  for (const id of ["toAgent", "offer:1", "sign"]) {
    chooseInMenu(session, id);
  }
  const { teeth, mortgage } = session.economy;
  assert.equal(session.economy.number, 1);
  session.economy.money = 55;
  chooseInMenu(session, "toTitle");
  chooseInMenu(session, "toMines");
  assert.deepEqual(ids(session).filter((id) => id.startsWith("mine:")), ["mine:1", "mine:0"], "the newest first");
  chooseInMenu(session, `mine:${first}`);
  assert.equal(session.screen, "shop");
  assert.equal(session.mine.seed, oldSeed);
  assert.equal(session.mine.quarters[session.mine.indexOf(3, 5)], 0, "his holes are still there");
  assert.deepEqual([session.economy.money, session.economy.levels.power, session.economy.bombs, session.economy.skills, session.economy.relics], [777, 9, { dynamite: 2 }, { flop: 4 }, { kevin: 2 }]);
  assert.deepEqual([session.economy.teeth, session.economy.minesSold], [teeth, 1], "teeth come along");
  assert.ok(!ids(session).includes("toAgent") && ids(session).includes("toHome"));
  chooseInMenu(session, "toAgent");
  assert.equal(session.screen, "shop", "it is not his to sell");

  chooseInMenu(session, "nextShift");
  endShiftWith(session, { coal: 100 });
  session.economy.teeth += 3;
  const { money } = session.economy;
  const reopened = createSession({ storage, seed: 1 });
  assert.deepEqual([reopened.economy.number, reopened.economy.sold, reopened.economy.money], [0, true, money]);
  chooseInMenu(session, "toShop");
  chooseInMenu(session, "toHome");
  assert.deepEqual([session.economy.number, session.economy.money, session.economy.mortgage, session.economy.teeth, session.economy.skills], [1, 55, mortgage, teeth + 3, {}]);
  assert.equal(createSession({ storage, seed: 1 }).economy.number, 1);
  chooseInMenu(session, "toTitle");
  chooseInMenu(session, "toMines");
  chooseInMenu(session, "mine:0");
  assert.equal(session.economy.money, money, "and the other way round");
});

test("the prestige shop asks before he leaves teeth or relics behind, and then stays closed", () => {
  const session = paidOff();
  Object.assign(session.economy, { relics: { kevin: 2, magnet: 1 }, teeth: 50 });
  ["toAgent", "offer:1", "sign", "perk:keepsake", "leavePrestige"].forEach((id) => chooseInMenu(session, id));
  assert.deepEqual([session.screen, session.leaving], ["keepsakes", false], "choosing relics is not leaving, so nobody asks, whatever teeth are left");
  step(session);
  assert.equal(session.selected, "leavePrestige", "nothing is packed by accident");
  assert.deepEqual(ids(session), ["keep:kevin", "keep:magnet", "backToPerks", "leavePrestige"]);
  chooseInMenu(session, "leavePrestige");
  assert.deepEqual([session.screen, session.leaving, ids(session).slice(-2)], ["keepsakes", true, ["leavePrestige", "stayInPrestige"]]);
  assert.equal(session.selected, "stayInPrestige", "a button pressed twice loses nothing");
  step(session, { menu: { back: true } });
  assert.deepEqual([session.screen, session.leaving], ["keepsakes", false], "back means no");
  chooseInMenu(session, "leavePrestige");
  chooseInMenu(session, "keep:kevin");
  assert.equal(session.leaving, false, "packing answers the question");
  session.sounds = [];
  chooseInMenu(session, "keep:magnet");
  assert.deepEqual(session.sounds, ["refuse"], "one relic for one level");
  chooseInMenu(session, "leavePrestige");
  assert.equal(session.leaving, true, "he still has teeth to spend");
  session.selected = "leavePrestige";
  assert.match(keeperWords(session), /still have \d+ teeth/);
  chooseInMenu(session, "leavePrestige");
  assert.deepEqual([session.screen, session.economy.relics, session.economy.prestigeOpen], ["shop", { kevin: 2 }, false]);
  assert.ok(!ids(session).some((id) => /perk/i.test(id)), "no way back");
  const { teeth } = session.economy;
  chooseInMenu(session, "perk:charm");
  assert.equal(session.economy.teeth, teeth);
});

test("a double click on the way to the new mine does not leave teeth behind", () => {
  const session = sold();
  session.economy.teeth = 50;
  wait(session, 1);
  const { x, y, width } = menuItems(session, 768, 432).find(({ id }) => id === "leavePrestige");
  session.picture = { width: 768, height: 432 };
  for (let click = 0; click < 2; click += 1) {
    step(session, { mouse: { x: x + width / 2, y: y + 5, clicked: true, down: true, moved: false } });
    step(session, { mouse: { x: x + width / 2, y: y + 5, clicked: false, down: false, moved: false } });
  }
  assert.deepEqual([session.screen, session.economy.prestigeOpen], ["perks", true]);
});

test("a mine sold while its own prestige shop was open keeps no open shop", () => {
  const session = paidOff();
  session.economy.prestigeOpen = true; // as after a password
  ["toAgent", "offer:1", "sign"].forEach((id) => chooseInMenu(session, id));
  leavePrestige(session);
  ["toTitle", "toMines", "mine:0"].forEach((id) => chooseInMenu(session, id));
  assert.equal(session.screen, "shop");
});

test("an old game of a later mine gets its teeth back for the perks that now double, at home", () => {
  const storage = memoryStorage();
  const session = sold({ storage });
  leavePrestige(session);
  Object.assign(session.economy, { teeth: 25, shiftsHere: 3 });
  ["toTitle", "toMines", "mine:0"].forEach((id) => chooseInMenu(session, id));
  chooseInMenu(session, "nextShift");
  endShiftWith(session, {}); // saves, while he visits the old mine
  const [game, album] = ["pocket-miner", "pocket-miner-mines"].map((key) => JSON.parse(storage.getItem(key)));
  const strip = (economy) => ["diamonds", "chips", "bossKills", "prestigeOpen", "leftRelics"].forEach((field) => { delete economy[field]; });
  Object.assign(game.economy, { teeth: 25, skills: { flop: 2, drill: 1 }, perkLevels: { biceps: 2, charm: 1, luggage: 1, lift: 0, tube: 0, lawyer: 0 } });
  strip(game.economy);
  album.forEach(({ here }) => { strip(here); delete here.skills; here.skillLevels = { flop: 5 }; });
  storage.setItem("pocket-miner", JSON.stringify(game));
  storage.setItem("pocket-miner-mines", JSON.stringify(album));
  const later = createSession({ storage });
  assert.equal(later.economy.teeth, 25 + 2 + 5 + 2);
  assert.deepEqual([later.economy.perkLevels.biceps, later.economy.perkLevels.charm, later.economy.perkLevels.luggage], [0, 0, 1]);
  assert.deepEqual([later.economy.diamonds, later.economy.prestigeOpen], [0, false], "not in the mine he visits");
  chooseInMenu(later, "toShop");
  chooseInMenu(later, "toHome");
  assert.equal(later.screen, "perks");
  assert.deepEqual([later.economy.diamonds, later.economy.skills], [5, { flop: 5, drill: 1 }]);
  assert.equal(createSession({ storage }).economy.teeth, 34, "only once");
});

test("the prestige shop waits while he visits an old mine", () => {
  const session = sold();
  ["toTitle", "toMines", "mine:0"].forEach((id) => chooseInMenu(session, id));
  assert.equal(session.screen, "shop");
  chooseInMenu(session, "toHome");
  assert.equal(session.screen, "perks");
});

test("a game saved when teeth still paid for skills keeps them, and gets as many diamonds once", () => {
  const storage = memoryStorage();
  const session = inShop({ storage });
  Object.assign(session.economy, { teeth: 7, skills: { flop: 3 } });
  chooseInMenu(session, "buy:bag"); // saves
  const saved = JSON.parse(storage.getItem("pocket-miner"));
  for (const field of ["diamonds", "chips", "bossKills", "prestigeOpen", "leftRelics"]) {
    delete saved.economy[field];
  }
  delete saved.economy.perkLevels.keepsake;
  storage.setItem("pocket-miner", JSON.stringify(saved));
  const { economy } = createSession({ storage });
  assert.deepEqual([economy.teeth, economy.diamonds, economy.chips, economy.skills, economy.bossKills], [7, 7, 0, { flop: 3 }, [0, 0, 0, 0]]);
  assert.deepEqual([economy.prestigeOpen, economy.perkLevels.keepsake], [false, 0]);
});

test("he can look at the offers before the mortgage is paid, but not take one", () => {
  const session = inShop({ money: 5 });
  chooseInMenu(session, "toTitle");
  chooseInMenu(session, "toMines");
  chooseInMenu(session, "lookAtOffers");
  assert.equal(session.screen, "agent");
  const { offers } = session;
  chooseInMenu(session, "offer:1");
  assert.equal(session.chosenOffer, null);
  session.chosenOffer = 1; // even if it were
  chooseInMenu(session, "sign");
  assert.equal(session.economy.minesSold, 0);
  session.chosenOffer = null;
  step(session, { menu: { back: true } });
  assert.equal(session.screen, "mines");
  chooseInMenu(session, "mine:0");
  session.economy.money = 1e7;
  chooseInMenu(session, "payAll");
  chooseInMenu(session, "toShop");
  chooseInMenu(session, "toAgent");
  assert.deepEqual(session.offers, offers, "what he saw is what he gets");
});

test("from an old mine he sees the offers for his own, and nothing changes hands", () => {
  const session = sold();
  chooseInMenu(session, "toTitle");
  chooseInMenu(session, "toMines");
  chooseInMenu(session, "lookAtOffers");
  const { offers } = session;
  assert.ok(offers[0].grade > session.economy.grade);
  chooseInMenu(session, "leaveAgent");
  chooseInMenu(session, "mine:0");
  chooseInMenu(session, "toTitle");
  chooseInMenu(session, "toMines");
  chooseInMenu(session, "lookAtOffers");
  assert.deepEqual(session.offers, offers);
  chooseInMenu(session, "offer:0");
  chooseInMenu(session, "sign");
  assert.equal(session.economy.minesSold, 1);
});

test("without a mine the album shows the world, and a new game empties it", () => {
  const storage = memoryStorage();
  const fresh = createSession({ storage, seed: 5 });
  chooseInMenu(fresh, "toMines");
  assert.deepEqual(ids(fresh), ["region:grassland", "region:desert", "region:frozen", "region:jungle", "leaveMines", "play"]);
  chooseInMenu(fresh, "region:desert");
  assert.equal(fresh.screen, "mines", "only to look at");
  step(fresh, { menu: { back: true } });
  assert.equal(fresh.screen, "title");
  const session = sold({ storage });
  chooseInMenu(session, "newGame");
  assert.deepEqual(session.album, []);
  assert.equal(createSession({ storage, seed: 1 }).album.length, 1, "closed in the first shift, the old game is still there");
  endShiftWith(session, { coal: 5 });
  assert.deepEqual(createSession({ storage, seed: 1 }).album, []);
});

test("more than four mines are turned over in pages", () => {
  const session = sold();
  const [{ here, mine }] = session.album;
  session.album = Array.from({ length: 9 }, (_, number) => ({ here: { ...here, number }, mine }));
  session.economy.number = 9;
  chooseInMenu(session, "toMines");
  const shown = () => ids(session).filter((id) => id.startsWith("mine:")).map((id) => Number(id.slice(5)));
  assert.deepEqual(shown(), [9, 8, 7, 6]);
  chooseInMenu(session, "olderMines");
  chooseInMenu(session, "olderMines");
  assert.deepEqual(shown(), [1, 0]);
  assert.ok(!ids(session).includes("olderMines"));
  chooseInMenu(session, "newerMines");
  assert.deepEqual(shown(), [5, 4, 3, 2]);
});
