// What can go wrong underground, and what lies about there: hearts and passing out, traps,
// lost things and the monsters. Each is tried out in a real shift.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const {
  FINDS, MONSTERS, Mine, NO_CONTROLS, REGIONS, STEP, addMonster, bagCount, createEconomy, createShift, effectOf, findOf, heal, hurt, strikeMonster, tuneFor, updateShift,
} = loadGame();

const BLOCK = 32;
const [COLUMN, ROW] = [40, 30];

// A tunnel 21 blocks long and `high` blocks high in whole topsoil, with him in the middle and nobody else.
function inTunnel({ levels = {}, high = 2, seconds = 60 } = {}) {
  const mine = new Mine({ seed: 4 });
  for (let y = ROW - 12; y <= ROW + 12; y += 1) {
    mine.decor[y] = [];
    for (let x = COLUMN - 14; x <= COLUMN + 14; x += 1) {
      mine.setBlock(x, y, { rock: 0, ore: null });
      if (y > ROW - high && y <= ROW && Math.abs(x - COLUMN) <= 10) {
        mine.quarters[mine.indexOf(x, y)] = 0;
      }
    }
  }
  mine.traps = [];
  const economy = createEconomy();
  economy.shiftsWorked = 3;
  Object.assign(economy.levels, levels);
  const shift = createShift({ mine, economy, seed: 1 });
  for (const kind of ["grub", "treasure", "boss", "monster"]) {
    shift.entities.with(kind).forEach((entity) => shift.entities.remove(entity));
  }
  shift.timeLeft = seconds;
  const { miner } = shift;
  miner.position = { x: COLUMN * BLOCK + 10, y: (ROW + 1) * BLOCK - miner.size.height };
  const events = [];
  const run = (time, controls = {}) => {
    for (let gone = 0; gone < time && !shift.over; gone += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...(typeof controls === "function" ? controls() : controls) }).map((event) => ({ ...event })));
    }
  };
  const count = (type) => events.filter((event) => event.type === type).length;
  const set = (kind, column, more = {}) => {
    mine.traps.push({ kind, column, row: ROW, ...more });
    shift.traps.push({ kind, column, row: ROW, mood: "set", left: 0, ...more });
  };
  const meet = (kind, column, y = (ROW + 1) * BLOCK) => addMonster(shift, kind, column * BLOCK + 16, y);
  return { mine, economy, shift, miner, events, run, count, set, meet };
}

test("he starts with three hearts, and every level adds one", () => {
  assert.equal(effectOf("hearts", 0), 3);
  assert.equal(inTunnel().shift.hearts.left, 3);
  assert.equal(inTunnel({ levels: { hearts: 2 } }).shift.hearts.left, 5);
});

test("a hit takes one heart and then leaves him alone for a moment", () => {
  const { shift, run, count } = inTunnel();
  assert.equal(hurt(shift, { x: 0, by: "rock" }), true);
  assert.equal(hurt(shift, { x: 0, by: "rock" }), false);
  assert.equal(shift.hearts.left, 2);
  run(2);
  assert.equal(hurt(shift, { x: 0, by: "rock" }), true);
  assert.equal(shift.hearts.left, 1);
  assert.equal(count("faint"), 0);
});

test("without hearts he passes out, the shift ends and half the bag is gone, but no money", () => {
  const { economy, shift, miner, run } = inTunnel();
  economy.money = 100;
  miner.bag = { coal: 10 };
  for (let hit = 0; hit < 3; hit += 1) {
    hurt(shift, { x: 0, by: "rock" });
    run(1.7);
  }
  run(3, { moveX: 1 });
  assert.equal(shift.over, true);
  assert.equal(shift.result.reason, "fainted");
  assert.equal(shift.result.lost, 5);
  assert.ok(economy.money >= 100);
});

test("nothing hurts him in the lift or while the cheat is on, and a heart can come back", () => {
  const { shift, miner } = inTunnel();
  assert.equal(heal(shift), false);
  shift.unhurt = true;
  hurt(shift, { x: 0, by: "rock" });
  assert.equal(shift.hearts.left, 3);
  Object.assign(shift, { unhurt: false });
  shift.hearts.safe = 0;
  hurt(shift, { x: 0, by: "rock" });
  assert.equal(heal(shift), true);
  assert.equal(shift.hearts.left, 3);
  shift.hearts.safe = 0;
  miner.position = { x: (shift.mine.shaft.left + shift.mine.shaft.width / 2) * BLOCK - miner.size.width / 2, y: shift.lift.floor - miner.size.height };
  miner.contact.grounded = true;
  assert.equal(hurt(shift, { x: 0, by: "rock" }), false);
});

test("rotten boards creak, break and drop him into the old shaft; the hole stays", () => {
  const { mine, shift, miner, run, count, set } = inTunnel();
  for (let y = ROW + 1; y <= ROW + 5; y += 1) {
    mine.quarters[mine.indexOf(COLUMN + 2, y)] = 0;
  }
  set("boards", COLUMN + 2, { depth: 5 });
  run(2, () => ({ moveX: miner.position.x + 6 < (COLUMN + 2) * BLOCK + 12 ? 1 : 0 }));
  assert.equal(count("creak"), 1);
  assert.equal(count("boardsBreak"), 1);
  assert.ok(miner.position.y > (ROW + 4) * BLOCK);
  assert.ok(mine.taken.has(mine.indexOf(COLUMN + 2, ROW)));
  assert.equal(shift.hearts.left, 3);
});

test("the wrong stone brings the roof down on whoever stays, and not on whoever runs", () => {
  for (const [runs, hearts] of [[false, 2], [true, 3]]) {
    const { shift, miner, run, count, set } = inTunnel({ high: 4 });
    set("stone", COLUMN + 2);
    run(2.5, () => ({ moveX: runs || miner.position.x + 6 < (COLUMN + 2) * BLOCK + 10 ? 1 : 0 }));
    assert.equal(count("click"), 1);
    assert.ok(count("rockfall") >= 3);
    assert.equal(shift.hearts.left, hearts);
  }
});

test("a puffball turns left and right round for a while, but costs no heart", () => {
  const { shift, miner, run, set } = inTunnel();
  set("puffball", COLUMN);
  run(0.1);
  assert.ok(shift.woozy > 3);
  const before = miner.position.x;
  run(0.5, { moveX: 1 });
  assert.ok(miner.position.x < before);
  run(4);
  const later = miner.position.x;
  run(0.5, { moveX: 1 });
  assert.ok(miner.position.x > later);
  assert.equal(shift.hearts.left, 3);
});

test("a bear trap holds him, and wriggling gets him out sooner", () => {
  const held = (controls) => {
    const { shift, run, set } = inTunnel();
    set("bearTrap", COLUMN);
    run(0.1);
    let time = 0;
    while (shift.held > 0) {
      time += STEP;
      run(STEP / 2, controls(time));
    }
    return time;
  };
  const patient = held(() => ({ moveX: 1 }));
  assert.ok(patient > 2);
  assert.ok(held((time) => ({ jump: Math.floor(time * 8) % 2 === 0 })) < patient / 2);
});

test("lost things pay at once, only once, and are gone from the saved mine too", () => {
  const { mine, economy, shift, run, events, count } = inTunnel();
  mine.decor[ROW].push({ kind: "find", what: "wallet", look: 0, flip: false, glows: false, layer: 0, column: COLUMN, row: ROW });
  const before = economy.money;
  run(0.5);
  assert.equal(count("find"), 1);
  assert.ok(events.find(({ type }) => type === "find").money > 0);
  assert.equal(economy.money - before, shift.found);
  run(0.5);
  assert.equal(count("find"), 1);
  assert.ok(Mine.fromSave(JSON.parse(JSON.stringify(mine.toSave()))).taken.has(mine.indexOf(COLUMN, ROW)));
});

test("a sandwich is only eaten by somebody who needs it", () => {
  const { mine, shift, run, count } = inTunnel();
  mine.decor[ROW].push({ kind: "find", what: "sandwich", look: 0, flip: false, glows: false, layer: 0, column: COLUMN, row: ROW });
  run(0.2);
  assert.equal(count("find"), 0);
  hurt(shift, { x: 0, by: "rock", push: 0 });
  run(0.2);
  assert.equal(shift.hearts.left, 3);
});

test("every mine has traps and lost things in every layer, none near the lift", () => {
  for (const seed of [1, 2, 3]) {
    const mine = new Mine({ seed });
    const finds = mine.decor.flat().filter(findOf);
    for (let layer = 0; layer < 4; layer += 1) {
      const here = mine.traps.filter(({ column, row }) => mine.rocks[mine.indexOf(column, row)] === layer);
      assert.ok(here.length >= 6, `${here.length} traps in layer ${layer} of mine ${seed}`);
      assert.ok(finds.filter((thing) => thing.layer === layer).length >= 5, `finds in layer ${layer} of mine ${seed}`);
    }
    for (const { column } of mine.traps) {
      assert.ok(column < mine.shaft.left - 5 || column > mine.shaft.left + mine.shaft.width + 5);
    }
    assert.ok(finds.every(({ kind, what }) => kind !== "find" || FINDS[what]));
  }
});

test("a saved mine without old shafts gets none, and one with them keeps them", () => {
  const mine = new Mine({ seed: 6 });
  const copy = Mine.fromSave(JSON.parse(JSON.stringify(mine.toSave())));
  assert.deepEqual([...copy.quarters], [...mine.quarters]);
  assert.deepEqual(copy.traps, mine.traps);
  const { oldShafts, taken, ...older } = JSON.parse(JSON.stringify(new Mine({ seed: 6, oldShafts: false }).toSave()));
  assert.equal(Mine.fromSave(older).traps.filter(({ kind }) => kind === "boards").length, 0);
});

test("nobody meets a monster in his very first shift", () => {
  const monstersIn = (shiftsWorked) => {
    const economy = createEconomy();
    economy.shiftsWorked = shiftsWorked;
    return createShift({ mine: new Mine({ seed: 1 }), economy, seed: 1 }).entities.with("monster").length;
  };
  assert.equal(monstersIn(0), 0);
  assert.ok(monstersIn(1) > 30);
});

test("the slug drops on his head, slows him down and is shaken off by three jumps", () => {
  const game = inTunnel({ high: 4 });
  const { shift, miner, run, count, meet } = game;
  meet("hatSlug", COLUMN, (ROW - 3) * BLOCK + 14);
  run(1);
  assert.equal(count("hatOn"), 1);
  const from = miner.position.x;
  run(0.5, { moveX: 1 });
  const slow = miner.position.x - from;
  let time = 0;
  run(4, () => { time += STEP; return { jump: Math.floor(time * 3) % 2 === 0 }; });
  assert.equal(count("hatOff"), 1);
  assert.equal(shift.hat, null);
  const later = miner.position.x;
  run(0.5, { moveX: -1 });
  assert.ok(later - miner.position.x > slow * 1.3);
  assert.equal(shift.hearts.left, 3);
});

test("the rat takes ore and runs; whoever catches it gets it back and more", () => {
  const { shift, miner, run, count, meet } = inTunnel();
  miner.bag = { coal: 20 };
  const rat = meet("pickpocket", COLUMN + 4);
  run(1.6);
  assert.equal(count("robbed"), 1);
  assert.equal(bagCount(miner.bag), 14);
  strikeMonster(shift, rat, 1);
  assert.equal(shift.entities.with("nugget").length, 9);
});

test("a rat that gets away keeps what it took, and ignores an empty bag", () => {
  const { shift, miner, run, count, meet } = inTunnel();
  meet("pickpocket", COLUMN + 4);
  run(2);
  assert.equal(count("robbed"), 0);
  miner.bag = { coal: 20 };
  run(14);
  assert.equal(count("ratGone"), 1);
  assert.equal(shift.entities.with("monster").length, 0);
  assert.ok(bagCount(miner.bag) < 20);
});

test("the flower takes a breath before it spits; a seed costs a heart, and the pick swats it", () => {
  const spat = (controls) => {
    const game = inTunnel();
    game.meet("rudeFlower", COLUMN + 5);
    game.run(4, controls);
    return game;
  };
  const idle = spat({});
  const types = idle.events.map(({ type }) => type);
  assert.ok(types.indexOf("deepBreath") >= 0 && types.indexOf("deepBreath") < types.indexOf("spit"));
  assert.ok(idle.shift.hearts.left < 3);
  const careful = spat({ dig: true, aimX: 1 });
  assert.ok(careful.count("swat") >= 1);
  assert.equal(careful.shift.hearts.left, 3);
});

test("the chest that is none wakes up beside him, bites, and gives up after a while", () => {
  const { shift, miner, run, count, meet } = inTunnel();
  const chest = meet("notAChest", COLUMN + 1);
  chest.position.x -= 12;
  run(3);
  assert.ok(count("chestWakes") >= 1 && count("bite") >= 1);
  shift.hearts.left = 3;
  miner.position.x -= 9 * BLOCK;
  shift.unhurt = true;
  run(7);
  assert.ok(["calm", "peeking"].includes(chest.monster.mood) || count("chestWakes") > 1);
});

test("the ghost comes nearer only behind his back, and no pick can hit it", () => {
  const { shift, miner, run, meet } = inTunnel();
  miner.walker.facing = 1;
  const ghost = meet("previousOwner", COLUMN + 5);
  run(1);
  const watched = ghost.position.x;
  miner.walker.facing = -1;
  run(1);
  assert.ok(ghost.position.x < watched - 10);
  strikeMonster(shift, ghost, 1);
  assert.equal(shift.entities.with("monster").length, 1);
  strikeMonster(shift, ghost, Infinity);
  assert.equal(shift.entities.with("monster").length, 0);
});

test("every monster lives somewhere in the mine", () => {
  const seen = new Set();
  const economy = createEconomy();
  economy.shiftsWorked = 5;
  for (const seed of [1, 2, 3]) {
    createShift({ mine: new Mine({ seed }), economy, seed }).entities.with("monster").forEach(({ monster }) => seen.add(monster.kind));
  }
  assert.deepEqual([...seen].sort(), [...MONSTERS].sort());
});

test("the tunes of a layer take turns", () => {
  for (const [region, { tunes }] of Object.entries(REGIONS)) {
    assert.equal(tunes.length, 4, region);
    tunes.forEach((choice, layer) => {
      const played = choice.map((_, shiftsWorked) => tuneFor({ region, shiftsWorked }, layer));
      assert.equal(new Set(played).size, choice.length, `${region} ${layer}`);
    });
  }
});
