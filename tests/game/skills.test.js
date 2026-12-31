// The big skills, the bosses and the gold teeth that connect them.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { LAYERS, Mine, NO_CONTROLS, SKILLS, STEP, autopilotControls, bagCount, buySkill, canBuySkill, createAutopilot, createEconomy, createShift, nextSkill, skillEffect, skillPrice, strikeBoss, updateShift } = loadGame();

// A miner in the middle of whole topsoil, far from everything, in a hole of two blocks.
// Every skill is unlocked.
function inRock({ rock = 0, skill = "punch" } = {}) {
  const mine = new Mine({ seed: 4 });
  const [column, row] = [40, 30];
  for (let y = row - 14; y <= row + 14; y += 1) {
    for (let x = column - 14; x <= column + 14; x += 1) {
      mine.setBlock(x, y, { rock });
    }
  }
  mine.quarters[mine.indexOf(column, row)] = 0;
  const economy = createEconomy();
  Object.keys(SKILLS).filter((id) => id !== "pick").forEach((id) => { economy.skills[id] = 1; });
  economy.chosenSkill = skill;
  const shift = createShift({ mine, economy, seed: 1 });
  shift.entities.with("grub").forEach((grub) => shift.entities.remove(grub));
  shift.entities.with("treasure").forEach((chest) => shift.entities.remove(chest));
  shift.miner.position = { x: column * 32 + 10, y: (row + 1) * 32 - shift.miner.size.height };
  const events = [];
  const run = (seconds, controls = {}) => {
    for (let time = 0; time < seconds; time += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }));
    }
  };
  const press = (controls) => events.push(...updateShift(shift, { ...NO_CONTROLS, skill: true, ...controls }));
  const isOpen = (x, y) => mine.quarters[mine.indexOf(x, y)] === 0;
  return { mine, economy, shift, events, run, press, isOpen, column, row };
}

test("a skill is unlocked with diamonds, then raised with money", () => {
  const economy = createEconomy();
  assert.equal(canBuySkill(economy, "punch"), false);
  assert.equal(buySkill(economy, "punch"), false);
  economy.diamonds = 2;
  assert.equal(buySkill(economy, "punch"), true);
  assert.deepEqual([economy.diamonds, economy.skills.punch, economy.chosenSkill], [0, 1, "punch"]);
  assert.equal(buySkill(economy, "punch"), false, "no money");
  economy.money = skillPrice(economy, "punch").money;
  assert.equal(buySkill(economy, "punch"), true);
  assert.deepEqual([economy.money, economy.skills.punch], [0, 2]);
  economy.skills.punch = SKILLS.punch.maxLevel;
  assert.equal(skillPrice(economy, "punch"), null);
});

test("the button goes round the unlocked skills and leaves out the ones that work by themselves", () => {
  const economy = createEconomy();
  assert.equal(nextSkill(economy), null);
  economy.skills = { drill: 1, flop: 2, pick: 1 };
  assert.deepEqual([nextSkill(economy), nextSkill(economy), nextSkill(economy)], ["flop", "drill", "flop"]);
});

test("the punch makes a tunnel he can walk through, and needs time to recharge", () => {
  const { shift, events, run, press, isOpen, column, row, economy } = inRock();
  press({ moveX: 1 });
  run(1.5);
  const length = skillEffect(economy, "punch");
  for (let step = 1; step < length; step += 1) {
    assert.ok(isOpen(column + step, row), `block ${step}`);
  }
  assert.ok(!isOpen(column + length + 2, row));
  assert.ok(shift.miner.position.x > (column + length - 1) * 32);
  press();
  assert.equal(events.filter((event) => event.type === "stunt").length, 1);
  assert.ok(events.some((event) => event.type === "notReady"));
  run(SKILLS.punch.recharge);
  press();
  assert.equal(events.filter((event) => event.type === "stunt").length, 2);
});

const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

test("the punch goes left, right, up and down, with the stick, the keys or by aiming", () => {
  for (const [way, [x, y]] of Object.entries(WAYS)) {
    for (const controls of [{ moveX: x, moveY: y }, { aimX: x * 0.9 + y * 0.2, aimY: y * 0.9 + x * 0.2 }]) {
      const { run, press, isOpen, column, row, economy } = inRock();
      press(controls);
      run(1.5);
      for (let step = 1; step < skillEffect(economy, "punch"); step += 1) {
        assert.ok(isOpen(column + x * step, row + y * step), `${way}, block ${step}`);
      }
      assert.ok(!isOpen(column - x * 2, row - y * 2), `${way}: only one way`);
    }
  }
});

test("he can still make up his mind while he draws back his fist, but not in flight", () => {
  for (const [way, [x, y]] of Object.entries(WAYS)) {
    const { shift, run, press, isOpen, column, row } = inRock();
    press(); // first the button, a moment later the direction
    run(0.1);
    run(0.1, { moveX: x, moveY: y });
    run(0.3); // letting go does not change it back
    assert.deepEqual([shift.miner.stunt.dx, shift.miner.stunt.dy], [x, y], way);
    run(1, { moveX: -x, moveY: -y });
    assert.ok(isOpen(column + x * 3, row + y * 3), way);
    assert.ok(!isOpen(column - x * 2, row - y * 2), way);
  }
});

test("rock far too hard for him stops the punch with a bump", () => {
  const { shift, events, run, press, column } = inRock({ rock: 3 });
  press({ moveX: 1 });
  run(1);
  assert.ok(events.some((event) => event.type === "bonk"));
  assert.ok(shift.miner.position.x < (column + 1) * 32);
  assert.equal(shift.miner.stunt, null);
});

test("the belly flop digs a shaft straight down that a ladder fits in", () => {
  const { events, run, press, isOpen, column, row, economy } = inRock({ skill: "flop" });
  press();
  run(1.5);
  for (let step = 1; step < skillEffect(economy, "flop") - 1; step += 1) {
    assert.ok(isOpen(column, row + step), `block ${step}`);
  }
  assert.ok(events.some((event) => event.type === "stuntEnd"));
});

test("the shout clears a circle, keeps his floor and frightens the Bailiff", () => {
  const { shift, events, run, press, isOpen, column, row } = inRock({ skill: "shout" });
  const bailiff = shift.entities.add({ position: { x: shift.miner.position.x + 60, y: shift.miner.position.y }, bailiff: { awake: 0, gloating: 0, facing: -1, waiting: false } });
  const before = bailiff.position.x;
  press();
  run(1.2);
  assert.ok(isOpen(column + 2, row) && isOpen(column - 2, row) && isOpen(column, row - 2));
  assert.ok(!isOpen(column, row + 1), "his floor is gone");
  assert.ok(!isOpen(column + 5, row));
  assert.ok(events.some((event) => event.type === "bailiffScared"));
  assert.ok(bailiff.position.x > before + 150);
});

test("the drill digs much faster than the pick and can carry him upwards", () => {
  const dug = (skill) => {
    const { mine, run, press, column, row, shift } = inRock({ skill: "drill" });
    if (skill) {
      press({ moveY: -1, dig: true });
    }
    run(2.5, { moveY: -1, aimY: -1, dig: true });
    let open = 0;
    for (let y = row - 14; y < row; y += 1) {
      open += mine.quarters[mine.indexOf(column, y)] === 0 ? 1 : 0;
    }
    return { open, y: shift.miner.position.y };
  };
  const [slow, fast] = [dug(false), dug(true)];
  assert.ok(fast.open >= slow.open + 3, `${slow.open} and ${fast.open} blocks`);
  assert.ok(fast.y < slow.y - 64);
});

test("the big pick also hits the rock around", () => {
  const plain = inRock();
  const big = inRock();
  big.economy.skills.pick = SKILLS.pick.maxLevel;
  const missing = ({ mine, column, row }) => {
    let quarters = 0;
    for (let y = row - 3; y <= row + 3; y += 1) {
      for (let x = column; x <= column + 4; x += 1) {
        quarters += 4 - [1, 2, 4, 8].filter((bit) => mine.quarters[mine.indexOf(x, y)] & bit).length;
      }
    }
    return quarters;
  };
  for (const game of [plain, big]) {
    game.run(3, { aimX: 1, dig: true });
  }
  assert.ok(missing(big) > missing(plain), `${missing(plain)} and ${missing(big)}`);
});

test("every layer has a lair with a floor, and a beaten boss stays beaten", () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const mine = new Mine({ seed });
    assert.equal(mine.lairs.length, LAYERS.length, `seed ${seed}`);
    for (const { room, floor } of mine.lairs) {
      assert.ok(room.every((index) => mine.quarters[index] === 0), `seed ${seed}: the room is not empty`);
      assert.ok(floor.every((index) => mine.quarters[index] === 15), `seed ${seed}: a hole in the floor`);
    }
  }
  const mine = new Mine({ seed: 2 });
  mine.lairs[1].beaten = true;
  const loaded = Mine.fromSave(JSON.parse(JSON.stringify(mine.toSave())));
  assert.deepEqual(loaded.lairs.map((lair) => lair.beaten), [false, true, false, false]);
  assert.equal(createShift({ mine: loaded, economy: createEconomy(), seed: 1 }).entities.with("boss").length, 3);
});

// A miner at the edge of Gary's lair.
function atGary() {
  const mine = new Mine({ seed: 2 });
  const [lair] = mine.lairs;
  const shift = createShift({ mine, economy: createEconomy(), seed: 1 });
  shift.miner.position = { x: (lair.column - 5) * 32, y: (lair.row + 1) * 32 - shift.miner.size.height };
  const events = [];
  const run = (seconds, controls = {}) => {
    for (let time = 0; time < seconds; time += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }));
    }
  };
  return { shift, events, run, gary: shift.entities.with("boss").find(({ boss }) => boss.layer === 0) };
}

test("Gary wakes, leaps, bumps the miner and shakes ore out of his bag, but takes nothing away", () => {
  const { shift, events, run, gary } = atGary();
  shift.miner.bag = { coal: 10 };
  run(9);
  const happened = (type) => events.some((event) => event.type === type);
  assert.ok(happened("bossWake") && happened("bossLeap") && happened("bossLand") && happened("bossBump"));
  assert.ok(gary.position.y < shift.mine.height);
  assert.ok(bagCount(shift.miner.bag) + shift.entities.with("nugget").length >= 10);
});

test("a dizzy boss takes double damage, and beating it gives diamonds and, the first time, a tooth", () => {
  const { shift, events, gary } = atGary();
  const { boss } = gary;
  boss.mood = "walking";
  strikeBoss(shift, gary, 10);
  assert.equal(boss.health, boss.most - 10);
  boss.mood = "dizzy";
  strikeBoss(shift, gary, 10);
  assert.equal(boss.health, boss.most - 30);
  strikeBoss(shift, gary, boss.most);
  assert.deepEqual([shift.economy.diamonds, shift.economy.teeth, shift.economy.bossKills], [2, 1, [1, 0, 0, 0]]);
  assert.equal(shift.mine.lairs[0].beaten, true);
  assert.equal(shift.entities.with("boss").length, 3);
  events.push(...shift.events);
  assert.ok(events.some((event) => event.type === "bossDown" && event.diamonds === 2));
});

test("a beginner can beat Gary in one shift", () => {
  const { shift, run, gary } = atGary();
  for (let time = 0; time < 45 && !gary.boss.lair.beaten; time += STEP * 2) {
    const dx = gary.position.x + 31 - shift.miner.position.x - 6;
    run(STEP * 1.5, { dig: true, aimX: Math.sign(dx), moveX: Math.abs(dx) > 40 ? Math.sign(dx) : 0 });
  }
  assert.equal(gary.boss.lair.beaten, true, `${Math.round(gary.boss.health)} of ${gary.boss.most} left`);
});

test("the AI miner shows off his skills and still gets home", () => {
  const used = new Set();
  let home = 0;
  for (let seed = 1; seed <= 4; seed += 1) {
    const economy = createEconomy();
    Object.assign(economy.levels, { power: 14, speed: 10, bag: 11, boots: 6, ladders: 6, jump: 5 });
    economy.skills = { flop: 3, punch: 3, shout: 3, drill: 3 };
    const shift = createShift({ mine: new Mine({ seed }), economy, seed });
    const pilot = createAutopilot();
    while (!shift.over) {
      updateShift(shift, autopilotControls(pilot, shift)).forEach((event) => event.type === "stunt" && used.add(event.id));
      shift.choice = null;
    }
    home += shift.result.reason === "home" ? 1 : 0;
  }
  assert.ok(used.size >= 3, [...used].join(", "));
  assert.ok(home >= 3, `${home} of 4 home`);
});

test("the shoulder buttons leaf through shop, skills, bombs and relics, and back in the shop goes digging", () => {
  const { createSession, updateSession, chooseInMenu } = globalThis.PocketMiner;
  const session = createSession({ storage: { getItem: () => null, setItem() {} }, seed: 5 });
  chooseInMenu(session, "play");
  chooseInMenu(session, "toShop");
  const step = (menu) => updateSession(session, { controls: NO_CONTROLS, menu: { x: 0, y: 0, page: 0, ...menu } });
  const pages = [1, 1, 1, 1, -1, -1].map((page) => { step({ page }); return session.screen; });
  assert.deepEqual(pages, ["skills", "bombs", "relics", "shop", "relics", "bombs"]);
  step({ page: 1 });
  step({ back: true });
  assert.equal(session.screen, "shop");
  step({ back: true });
  assert.equal(session.screen, "shift");
  // During a break the relics are only a look aside.
  chooseInMenu(session, "resume");
  session.screen = "pause";
  chooseInMenu(session, "toRelics");
  step({ page: 1 });
  assert.equal(session.screen, "relics");
  step({ back: true });
  assert.equal(session.screen, "pause");
});
