// The relics from golden chests: each one is tried out in a real shift.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { FUSIONS, Mine, NO_CONTROLS, ORES, RELICS, STEP, bagCount, canFuse, createEconomy, createShift, giveRelic, ownedRelics, relicLevel, strikeBoss, takeChestPrize, updateShift } = loadGame();

// A miner in a small hole in the middle of whole topsoil, with these relics.
function withRelics(relics, { ore = null, levels = {} } = {}) {
  const mine = new Mine({ seed: 4 });
  const [column, row] = [40, 30];
  for (let y = row - 14; y <= row + 14; y += 1) {
    for (let x = column - 14; x <= column + 14; x += 1) {
      mine.setBlock(x, y, { rock: 0, ore });
      mine.look(x, y);
    }
  }
  mine.quarters[mine.indexOf(column, row)] = 0;
  const economy = createEconomy();
  Object.assign(economy.levels, levels);
  economy.relics = relics;
  const shift = createShift({ mine, economy, seed: 1 });
  for (const kind of ["grub", "treasure", "boss"]) {
    shift.entities.with(kind).forEach((entity) => shift.entities.remove(entity));
  }
  shift.miner.position = { x: column * 32 + 10, y: (row + 1) * 32 - shift.miner.size.height };
  const events = [];
  const run = (seconds, controls = {}) => {
    for (let time = 0; time < seconds; time += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }).map((event) => ({ ...event })));
    }
  };
  const count = (type) => events.filter((event) => event.type === type).length;
  return { mine, economy, shift, events, run, count, column, row };
}

test("every relic has words and three strengths", () => {
  for (const [id, { label, joke, levels, tell }] of Object.entries(RELICS)) {
    assert.equal(levels.length, 3, id);
    assert.ok(label && joke && levels.every((strength) => !/undefined|NaN/.test(tell(strength))), id);
  }
  const economy = createEconomy();
  for (let time = 0; time < 5; time += 1) {
    giveRelic(economy, "cat");
  }
  assert.deepEqual(ownedRelics(economy), [{ id: "cat", level: 3 }]);
});

test("Grandma's Matches blow up the rock around every so many pieces", () => {
  const plain = withRelics({});
  const hot = withRelics({ matches: 3 });
  for (const game of [plain, hot]) {
    game.run(6, { aimX: 1, moveX: 1, dig: true });
  }
  assert.equal(plain.count("bang"), 0);
  assert.ok(hot.count("bang") >= 2, `${hot.count("bang")} bangs`);
  assert.ok(hot.count("break") > plain.count("break") * 1.5);
});

test("the Echo Pick breaks more of the same vein, and an echo never echoes", () => {
  const { run, count, economy } = withRelics({ echo: 1 }, { ore: "copper" });
  run(0.6, { aimX: 1, dig: true });
  run(1);
  const own = count("break");
  const [most] = RELICS.echo.levels;
  assert.ok(own > most && own <= most * 3 + 3, `${own} pieces`);
  assert.equal(relicLevel(economy, "echo"), 1);
});

test("the Fridge Magnet calls ore from further away", () => {
  const reach = (relics) => {
    const { shift, run, column, row } = withRelics(relics);
    shift.entities.add({ position: { x: (column + 4.5) * 32, y: row * 32 + 20 }, velocity: { x: 0, y: 0 }, nugget: { ore: "coal", age: 1, floating: 0, look: 0 } });
    run(3);
    return bagCount(shift.miner.bag);
  };
  assert.equal(reach({}), 0);
  assert.equal(reach({ magnet: 1 }), 1);
});

test("Bouncy Boots jump again in mid-air, as often as they say", () => {
  const { mine, events, run, column, row } = withRelics({ springs: 2 });
  for (let y = row - 12; y <= row; y += 1) {
    mine.quarters[mine.indexOf(column, y)] = 0;
  }
  for (let press = 0; press < 5; press += 1) {
    run(0.1, { jump: true });
    run(0.05);
  }
  const boings = events.filter((event) => event.type === "boing");
  assert.equal(boings.length, 2);
  assert.ok(boings.every(({ y }) => y < (row + 1) * 32 - 8), "in mid-air");
});

test("Lead Slippers smash the floor after a long fall, once, and not after a hop", () => {
  const { mine, shift, run, count, column, row } = withRelics({ slippers: 2 }, { levels: { power: 4 } });
  run(0.2, { jump: true });
  run(1);
  assert.equal(count("stomp"), 0);
  for (let y = row - 5; y <= row; y += 1) {
    mine.quarters[mine.indexOf(column, y)] = 0;
  }
  shift.miner.position.y -= 5 * 32;
  run(2);
  assert.equal(count("stomp"), 1);
  for (const x of [column - 1, column, column + 1]) {
    assert.equal(mine.quarters[mine.indexOf(x, row + 1)], 0);
  }
});

test("the cat doubles some ore, the sneeze improves some, and the espresso speeds him up", () => {
  const lucky = withRelics({ cat: 3 }, { ore: "copper" });
  lucky.run(6, { aimX: 1, moveX: 1, dig: true });
  assert.ok(lucky.count("lucky") > 0);
  const sneezy = withRelics({ sneeze: 3 }, { ore: "copper" });
  sneezy.run(6, { aimX: 1, moveX: 1, dig: true });
  assert.ok(sneezy.shift.miner.bag.tin > 0, JSON.stringify(sneezy.shift.miner.bag));
  const plain = withRelics({}, { ore: "copper", levels: { bag: 9 } });
  const awake = withRelics({ espresso: 3 }, { ore: "copper", levels: { bag: 9 } });
  for (const game of [plain, awake]) {
    game.run(8, { aimX: 1, moveX: 1, dig: true });
  }
  assert.ok(awake.count("break") > plain.count("break") * 1.2, `${plain.count("break")} and ${awake.count("break")}`);
});

test("the moustache fools the Bailiff for a while", () => {
  const caughtAfter = (relics) => {
    const { shift, run, count } = withRelics(relics);
    shift.timeLeft = 15.01;
    shift.miner.bag = { coal: 8 };
    let seconds = 0;
    while (count("caught") === 0 && seconds < 14) {
      run(0.25);
      seconds += 0.25;
    }
    return seconds;
  };
  assert.ok(caughtAfter({ moustache: 2 }) > caughtAfter({}) + 4);
});

test("the canary puts chests nearby on the map", () => {
  const mine = new Mine({ seed: 5 });
  const economy = createEconomy();
  economy.relics = { canary: 1 };
  const shift = createShift({ mine, economy, seed: 1 });
  const known = () => mine.chests.filter(({ column, row }) => mine.hasSeen(column, row)).length;
  const before = known();
  const sung = [];
  for (let time = 0; time < 1; time += STEP) {
    sung.push(...updateShift(shift, NO_CONTROLS).filter((event) => event.type === "song"));
  }
  assert.ok(known() > before && sung.length > 0);
});

test("Kevin fetches ore straight into the bag, but not into a full one", () => {
  const { shift, run } = withRelics({ kevin: 3 }, { ore: "copper" });
  run(8);
  const fetched = bagCount(shift.miner.bag);
  assert.ok(fetched >= 4, `${fetched} pieces`);
  shift.miner.bag = { coal: 24 };
  run(4);
  assert.equal(bagCount(shift.miner.bag), 24);
});

test("the Broken Clock gives time for a boss, and a boss leaves a golden chest", () => {
  const mine = new Mine({ seed: 2 });
  const economy = createEconomy();
  economy.relics = { clock: 1 };
  const shift = createShift({ mine, economy, seed: 1 });
  const boss = shift.entities.with("boss")[0];
  strikeBoss(shift, boss, 1e9);
  const before = shift.timeLeft;
  const down = [...shift.events];
  updateShift(shift, NO_CONTROLS); // clears the list, so the boss is struck again in a step below
  assert.ok(down.some((event) => event.type === "bossDown"));
  for (let time = 0; time < 2; time += STEP) {
    updateShift(shift, NO_CONTROLS);
  }
  assert.equal(shift.choice.options.length, 3);
  assert.ok(shift.timeLeft > before - 2 + 3, "the chest itself gives time too");
});

test("ore keeps its order from cheap to dear, which the sneeze relies on", () => {
  const values = Object.values(ORES).map(({ value }) => value);
  assert.deepEqual(values, [...values].sort((a, b) => a - b));
});

test("all three prizes at once on a lucky day", () => {
  const { shift, economy } = withRelics({});
  shift.choice = { options: [{ relic: "cat" }, { relic: "kevin" }, { id: "boots", levels: 2 }], all: true };
  takeChestPrize(shift, "all");
  assert.deepEqual([economy.relics, economy.levels.boots, shift.choice], [{ cat: 1, kevin: 1 }, 2, null]);
});

test("two relics can melt together once one is at full strength, and the chest offers it first", () => {
  const { shift, economy } = withRelics({ matches: 2, echo: 2 });
  assert.equal(canFuse(economy, "revenge"), false);
  giveRelic(economy, "echo");
  assert.equal(canFuse(economy, "revenge"), true);
  assert.equal(canFuse(economy, "blackhole"), false);
  shift.entities.add({
    position: { ...shift.miner.position }, size: { width: 26, height: 18 }, velocity: { x: 0, y: 0 }, contact: { grounded: true },
    treasure: { chest: { column: 40, row: 30, kind: "gold", opened: false }, hitsLeft: 1, flash: 0 },
  });
  updateShift(shift, { ...NO_CONTROLS, dig: true });
  assert.deepEqual(shift.choice.options[0], { fusion: "revenge" });
  assert.equal(shift.choice.options.length, 3);
  takeChestPrize(shift, 0);
  assert.deepEqual([economy.fusions, economy.relics], [{ revenge: true }, { matches: 3, echo: 3 }]);
  assert.equal(canFuse(economy, "revenge"), false);
});

test("every relic belongs to exactly one fusion", () => {
  const parts = Object.values(FUSIONS).flatMap((fusion) => fusion.parts);
  assert.deepEqual([...parts].sort(), Object.keys(RELICS).sort());
});

// The same game with the two parts at full strength, and with the fusion on top.
function partsAndFusion(id, options) {
  const relics = Object.fromEntries(FUSIONS[id].parts.map((part) => [part, 3]));
  const parts = withRelics({ ...relics }, options);
  const fused = withRelics({ ...relics }, options);
  fused.economy.fusions = { [id]: true };
  return { parts, fused };
}

test("Grandma's Revenge blows up what an echo breaks, and comes to an end", () => {
  const { parts, fused } = partsAndFusion("revenge", { ore: "copper" });
  for (const game of [parts, fused]) {
    game.run(0.5, { aimX: 1, dig: true });
    game.run(6);
  }
  assert.ok(fused.count("pop") > 10);
  assert.ok(fused.count("break") > parts.count("break"));
  assert.equal(fused.shift.relics.waiting.length, 0);
});

test("the Black Hole Cat takes ore out of the rock by itself", () => {
  const { parts, fused } = partsAndFusion("blackhole", { ore: "copper" });
  parts.run(8);
  fused.run(8);
  assert.equal(bagCount(parts.shift.miner.bag), 0);
  assert.ok(bagCount(fused.shift.miner.bag) >= 14, `${bagCount(fused.shift.miner.bag)}`);
});

test("Meteor Boots dig one crater for each jump", () => {
  const { fused } = partsAndFusion("meteor", { levels: { power: 10, jump: 6 } });
  const { mine, run, count, column, row } = fused;
  for (let y = row - 4; y <= row; y += 1) {
    mine.quarters[mine.indexOf(column, y)] = 0;
  }
  run(0.35, { jump: true });
  run(4);
  assert.equal(count("crater"), 1);
  assert.equal(mine.quarters[mine.indexOf(column + 2, row + 1)], 0);
});

test("Kevin's Squadron has three members who never want the same piece", () => {
  const { fused } = partsAndFusion("squadron", { ore: "copper" });
  let clash = false;
  for (let step = 0; step < 240; step += 1) {
    fused.run(STEP / 2);
    const targets = fused.shift.entities.with("kevin").map(({ kevin }) => kevin.target).filter(Boolean).map(({ qx, qy }) => `${qx},${qy}`);
    clash ||= new Set(targets).size < targets.length;
  }
  assert.equal(fused.shift.entities.with("kevin").length, 3);
  assert.equal(clash, false);
  assert.ok(bagCount(fused.shift.miner.bag) >= 6);
});

test("Midas Flu makes far more good ore while he is buzzing", () => {
  const { parts, fused } = partsAndFusion("midas", { ore: "copper", levels: { bag: 12 } });
  for (const game of [parts, fused]) {
    game.run(12, { aimX: 1, moveX: 1, dig: true });
  }
  assert.ok(fused.count("sneeze") > parts.count("sneeze") * 1.3, `${parts.count("sneeze")} and ${fused.count("sneeze")}`);
});

test("on the Bailiff's day off nobody is caught, and the end takes longer", () => {
  const { fused } = partsAndFusion("dayoff");
  fused.shift.timeLeft = 15.01;
  fused.shift.miner.bag = { coal: 8 };
  fused.shift.unhurt = true; // or the falling rocks would end it first
  fused.run(20);
  assert.equal(fused.count("caught"), 0);
  assert.equal(fused.shift.over, false);
  fused.run(6);
  assert.equal(fused.shift.over, true);
});
