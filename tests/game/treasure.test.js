// What makes the ground worth exploring: ore from the next layer, clusters and chests.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { CHEST_SHOW, FUSIONS, LAYERS, LAYER_ORES, LIFT_STOPS, Mine, NO_CONTROLS, RELICS, STEP, autopilotControls, bagCount, chooseInMenu, createAutopilot, createEconomy, createSession, createShift, menuItems, takeChestPrize, updateSession, updateShift } = loadGame();

const memory = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};

test("every layer has a junk ore, a medium ore and some ore from the next layer", () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    const mine = new Mine({ seed });
    const found = LAYERS.map(() => ({}));
    const blocks = LAYERS.map(() => 0);
    mine.ores.forEach((ore, index) => {
      blocks[mine.rocks[index]] += 1;
      if (ore && mine.quarters[index]) {
        found[mine.rocks[index]][ore] = (found[mine.rocks[index]][ore] ?? 0) + 1;
      }
    });
    LAYER_ORES.forEach(({ junk, medium, good, jackpot }, layer) => {
      const share = (ore) => (found[layer][ore] ?? 0) / blocks[layer];
      const where = `seed ${seed}, ${LAYERS[layer].name}`;
      assert.ok(share(junk) > 0.03, `${where}: ${junk} ${share(junk)}`);
      assert.ok(share(medium) > 0.02, `${where}: ${medium} ${share(medium)}`);
      assert.ok(share(good) > 0.003, `${where}: ${good} ${share(good)}`);
      assert.ok(share(jackpot) > 0.0008, `${where}: ${jackpot} ${share(jackpot)}`);
    });
  }
});

test("wherever you dig, something good is never far away", () => {
  const mine = new Mine({ seed: 3 });
  let far = 0;
  let places = 0;
  for (let row = 14; row < 126; row += 7) {
    for (let column = 14; column < mine.columns - 14; column += 7) {
      const { good, jackpot, medium } = LAYER_ORES[mine.rocks[mine.indexOf(column, row)]];
      let near = false;
      for (let dy = -9; dy <= 9 && !near; dy += 1) {
        for (let dx = -12; dx <= 12 && !near; dx += 1) {
          near = [good, jackpot, medium].includes(mine.ores[mine.indexOf(column + dx, row + dy)]);
        }
      }
      places += 1;
      far += near ? 0 : 1;
    }
  }
  assert.ok(far / places < 0.05, `${far} of ${places} places have nothing good nearby`);
});

test("chests stand on solid ground, in the open, and one is close to every lift stop", () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const mine = new Mine({ seed });
    assert.ok(mine.chests.length > 20 && mine.chests.length < 70, `seed ${seed}: ${mine.chests.length} chests`);
    assert.ok(mine.chests.filter((chest) => chest.kind === "gold").length >= 4, `seed ${seed}: golden chests`);
    for (const { column, row } of mine.chests) {
      assert.equal(mine.quarters[mine.indexOf(column, row)], 0, `seed ${seed}: ${column},${row} is not open`);
      assert.ok(mine.quarters[mine.indexOf(column, row + 1)], `seed ${seed}: nothing below ${column},${row}`);
    }
    for (const stop of LIFT_STOPS) {
      const near = mine.chests.some(({ column, row }) => Math.abs(column - mine.shaft.left) <= 26 && Math.abs(row - stop) <= 8);
      assert.ok(near, `seed ${seed}: no chest near stop ${stop}`);
    }
    const first = mine.chests.some(({ column, row }) => Math.abs(column - mine.shaft.left) <= 11 && row === LIFT_STOPS[0] - 1);
    assert.ok(first, `seed ${seed}: the first shift needs one right beside the lift`);
  }
});

// A miner standing left of a chest of the given kind, looking at it.
function besideChest(kind) {
  const mine = new Mine({ seed: 5 });
  const chest = mine.chests.find((candidate) => candidate.kind === kind);
  mine.quarters[mine.indexOf(chest.column - 1, chest.row)] = 0;
  mine.quarters[mine.indexOf(chest.column - 1, chest.row + 1)] = 15;
  const shift = createShift({ mine, economy: createEconomy(), seed: 1 });
  shift.miner.position = { x: chest.column * 32 - 14, y: (chest.row + 1) * 32 - shift.miner.size.height };
  const events = [];
  const run = (seconds, controls) => {
    for (let time = 0; time < seconds; time += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }));
    }
  };
  return { mine, chest, shift, events, run };
}

test("a wooden chest bursts open with better ore and stays empty afterwards", () => {
  const { mine, chest, shift, events, run } = besideChest("wood");
  run(2, { dig: true, aimX: 1 });
  run(2.5, {});
  assert.equal(events.filter((event) => event.type === "chestOpen").length, 1);
  assert.equal(chest.opened, true);
  assert.ok(bagCount(shift.miner.bag) >= 8, `${bagCount(shift.miner.bag)} nuggets`);
  const saved = Mine.fromSave(JSON.parse(JSON.stringify(mine.toSave())));
  assert.equal(saved.chests[mine.chests.indexOf(chest)].opened, true);
  assert.equal(saved.chests.filter((other) => other.opened).length, 1);
});

test("a chest he stands in front of can be opened whichever way he aims", () => {
  const { chest, shift, events, run } = besideChest("wood");
  shift.miner.position.x = chest.column * 32 + 10;
  run(2, { dig: true, aimX: 1 });
  assert.equal(events.filter((event) => event.type === "chestOpen").length, 1);
});

test("the AI miner goes for chests", () => {
  let opened = 0;
  for (let seed = 1; seed <= 4; seed += 1) {
    const mine = new Mine({ seed });
    const shift = createShift({ mine, economy: createEconomy(), seed });
    const pilot = createAutopilot();
    while (!shift.over) {
      opened += updateShift(shift, autopilotControls(pilot, shift)).filter((event) => event.type === "chestOpen").length;
      if (shift.choice) {
        takeChestPrize(shift, 0);
      }
    }
  }
  assert.ok(opened >= 3, `${opened} chests in 4 shifts`);
});

test("a golden chest offers three different relics and a gold tooth", () => {
  const { shift, run } = besideChest("gold");
  run(2, { dig: true, aimX: 1 });
  const { options } = shift.choice;
  assert.equal(new Set(options.map((option) => option.relic)).size, 3);
  assert.equal(shift.economy.teeth, 1);
  const { money } = shift.economy;
  takeChestPrize(shift, 0);
  assert.deepEqual(shift.economy.relics, { [options[0].relic]: 1 });
  assert.equal(shift.economy.money, money);
  assert.equal(shift.choice, null);
});

test("whoever owns every relic gets free upgrades instead", () => {
  const { shift, run } = besideChest("gold");
  Object.keys(RELICS).forEach((id) => { shift.economy.relics[id] = 3; });
  Object.keys(FUSIONS).forEach((id) => { shift.economy.fusions[id] = true; });
  run(2, { dig: true, aimX: 1 });
  const { options } = shift.choice;
  assert.equal(new Set(options.map((option) => option.id)).size, 3);
  const [{ id, levels }] = options;
  const before = shift.economy.levels[id];
  takeChestPrize(shift, 0);
  assert.equal(shift.economy.levels[id], before + levels);
});

// A session in which a golden chest has just been opened.
function chestSession(all = false) {
  const session = createSession({ storage: memory(), seed: 5 });
  chooseInMenu(session, "play");
  session.shift.choice = { options: [{ relic: "cat" }, { relic: "kevin" }, { relic: "echo" }], all };
  const sounds = [];
  const step = (menu = {}) => {
    updateSession(session, { controls: NO_CONTROLS, menu: { x: 0, y: 0, ...menu } });
    sounds.push(...session.sounds);
  };
  const wait = (seconds) => { for (let time = 0; time < seconds; time += STEP) step(); };
  step();
  return { session, sounds, step, wait };
}

test("the chest puts on its show while the clock stands still, and then you choose", () => {
  const { session, sounds, step, wait } = chestSession();
  assert.equal(session.screen, "chest");
  assert.equal(menuItems(session, 960, 540).length, 3);
  const { timeLeft } = session.shift;
  step({ confirm: true }); // still meant for the pick
  wait(CHEST_SHOW.seconds + 0.5);
  assert.deepEqual(sounds, ["chestShow", "chestLid", "reelStop", "reelStop", "reelStop", "reveal"]);
  assert.equal(session.shift.timeLeft, timeLeft);
  step({ x: 1 });
  step({ confirm: true });
  assert.equal(session.screen, "shift");
  assert.deepEqual(session.economy.relics, { kevin: 1 });
});

test("a press skips the show, but does not choose anything by accident", () => {
  const { session, sounds, step, wait } = chestSession();
  wait(0.6);
  step({ confirm: true });
  step({ confirm: true });
  assert.equal(session.screen, "chest");
  assert.ok(sounds.includes("chestSkip") && sounds.includes("reveal"));
  wait(0.4);
  step({ confirm: true });
  assert.equal(session.screen, "shift");
});

test("on a lucky day one button takes all three", () => {
  const { session, sounds, step, wait } = chestSession(true);
  wait(CHEST_SHOW.seconds + 0.5);
  assert.ok(sounds.includes("jackpot"));
  assert.deepEqual(menuItems(session, 768, 432).map((item) => item.id), ["pick:all"]);
  step({ confirm: true });
  assert.deepEqual(session.economy.relics, { cat: 1, kevin: 1, echo: 1 });
});

test("a mine saved before there were chests keeps its holes and gets chests only in unseen rock", () => {
  const mine = new Mine({ seed: 9 });
  const save = mine.toSave();
  delete save.opened;
  // Everything whole and one part seen, as an old save could be.
  const blocks = [...save.blocks].map((_, index) => (index % mine.columns < 100 ? 48 + 15 + 32 : 48 + 15));
  save.blocks = String.fromCharCode(...blocks.slice(0, 20000)) + String.fromCharCode(...blocks.slice(20000));
  const loaded = Mine.fromSave(save);
  for (const chest of loaded.chests) {
    const index = loaded.indexOf(chest.column, chest.row);
    assert.equal(chest.opened, chest.column < 100);
    assert.equal(loaded.quarters[index] === 0, chest.column >= 100);
  }
});
