// Life in the mine: old galleries, plants and small creatures.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { CEILING_KINDS, FLOOR_KINDS, LAYERS, Mine, NO_CONTROLS, RUIN_KINDS, STEP, createEconomy, createShift, decorHolds, updateShift } = loadGame();

test("every mine has plants in all layers, and old galleries with something left behind", () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    const mine = new Mine({ seed });
    const things = mine.decor.flat();
    assert.ok(things.length > 300, `seed ${seed}: ${things.length} things`);
    LAYERS.forEach((_, layer) => assert.ok(things.filter((thing) => thing.layer === layer).length > 40, `seed ${seed}, layer ${layer}`));
    assert.ok(mine.galleries.length >= 7, `seed ${seed}: ${mine.galleries.length} galleries`);
    assert.ok(things.some((thing) => ["minecart", "skeleton", "keepOut"].includes(thing.what)), `seed ${seed}`);
    for (const thing of things) {
      const known = { floor: FLOOR_KINDS, ceiling: CEILING_KINDS, ruin: RUIN_KINDS, moss: ["moss"], rail: ["rail"] }[thing.kind];
      assert.ok(known.includes(thing.what) && thing.look >= 0 && thing.look <= 3);
      assert.ok(decorHolds(mine, thing), `seed ${seed}: ${thing.what} at ${thing.column},${thing.row} hangs in the air`);
    }
  }
});

test("galleries never swallow a chest or a lair, and digging away the ground removes a plant", () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const mine = new Mine({ seed });
    for (const { column, row } of mine.chests) {
      assert.ok(mine.quarters[mine.indexOf(column, row)] === 0 && mine.quarters[mine.indexOf(column, row + 1)], `seed ${seed}: chest at ${column},${row}`);
    }
    for (const { room, floor } of mine.lairs) {
      assert.ok(room.every((index) => mine.quarters[index] === 0) && floor.every((index) => mine.quarters[index] === 15), `seed ${seed}: a lair`);
    }
  }
  const mine = new Mine({ seed: 1 });
  const plant = mine.decor.flat().find((thing) => thing.kind === "floor");
  mine.hit(plant.column * 2, plant.row * 2 + 2, Infinity);
  assert.equal(decorHolds(mine, plant), false);
});

test("a mine saved before there were plants gets them only where they fit, and keeps its chests", () => {
  const mine = new Mine({ seed: 9 });
  const save = JSON.parse(JSON.stringify(mine.toSave()));
  delete save.decorated;
  const half = [...save.blocks].map((letter, index) => (index % mine.columns < 96 ? String.fromCharCode(48 + ((letter.charCodeAt(0) - 48) | 32)) : letter)).join("");
  const loaded = Mine.fromSave({ ...save, blocks: half });
  assert.ok(loaded.galleries.every((gallery) => gallery.column + gallery.length > 95));
  assert.ok(loaded.decor.flat().every((thing) => decorHolds(loaded, thing)));
  assert.equal(loaded.chests.length, mine.chests.length);
});

// A miner in a long low hall in plain rock, alone.
function hall() {
  const mine = new Mine({ seed: 4 });
  for (let row = 24; row <= 36; row += 1) {
    for (let column = 30; column <= 60; column += 1) {
      mine.setBlock(column, row, { rock: 0 });
    }
  }
  for (let column = 34; column <= 54; column += 1) {
    for (const row of [28, 29, 30]) {
      mine.quarters[mine.indexOf(column, row)] = 0;
    }
  }
  const shift = createShift({ mine, economy: createEconomy(), seed: 3 });
  for (const kind of ["grub", "treasure", "boss", "critter"]) {
    shift.entities.with(kind).forEach((entity) => shift.entities.remove(entity));
  }
  shift.miner.position = { x: 36 * 32, y: 31 * 32 - shift.miner.size.height };
  const events = [];
  const run = (seconds, controls = {}) => {
    for (let time = 0; time < seconds; time += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }).map((event) => ({ ...event })));
    }
  };
  const count = (type) => events.filter((event) => event.type === type).length;
  return { mine, shift, events, run, count, floor: 31 * 32, addCritter: globalThis.PocketMiner.addCritter };
}

test("a mine is full of small creatures, and they never end up inside rock", () => {
  const mine = new Mine({ seed: 6 });
  const shift = createShift({ mine, economy: createEconomy(), seed: 6 });
  const critters = shift.entities.with("critter");
  assert.ok(critters.length > 60 && critters.length <= 170, `${critters.length} creatures`);
  assert.ok(new Set(critters.map(({ critter }) => critter.kind)).size >= 6);
  const spot = critters.find(({ critter }) => critter.kind === "bat").position;
  shift.miner.position = { x: spot.x, y: spot.y + 10 };
  for (let time = 0; time < 12; time += STEP) {
    updateShift(shift, NO_CONTROLS);
  }
  for (const { position, size, critter } of critters) {
    const solid = mine.isSolid(Math.floor((position.x + size.width / 2) / 16), Math.floor((position.y + size.height / 2) / 16));
    assert.equal(solid, false, `${critter.kind} at ${Math.round(position.x)},${Math.round(position.y)}`);
  }
});

test("stepping on a blob makes it go flat, and it gets up again", () => {
  const { shift, run, count, floor, addCritter } = hall();
  const blob = addCritter(shift, "blob", 38.5 * 32, floor);
  run(1.2, { moveX: 1 });
  assert.equal(count("squish"), 1);
  assert.equal(blob.critter.mood, "flat");
  run(4);
  assert.equal(count("unsquish"), 1);
  assert.equal(shift.miner.walker.stun, 0);
});

test("every tenth blob leaves a piece of good ore", () => {
  const { shift, run, count, floor, addCritter } = hall();
  shift.squished = 9;
  addCritter(shift, "blob", 38 * 32, floor);
  run(1, { moveX: 1 });
  assert.equal(count("squishPrize"), 1);
});

test("a mouse runs away from him", () => {
  const { shift, run, count, floor, addCritter } = hall();
  const mouse = addCritter(shift, "mouse", 39.5 * 32, floor);
  const before = mouse.position.x;
  run(0.8);
  assert.ok(mouse.position.x > before + 40, `${mouse.position.x - before}`);
  assert.equal(count("scurry"), 1);
});

test("bats wake up when he comes near or something explodes, and hang themselves up again", () => {
  const { shift, run, count, addCritter } = hall();
  const bat = addCritter(shift, "bat", 50 * 32, 28 * 32 + 12);
  run(2);
  assert.equal(count("batWakes"), 0);
  shift.miner.position.x = 49 * 32;
  run(1);
  assert.equal(count("batWakes"), 1);
  assert.equal(bat.critter.mood, "flying");
  shift.miner.position.x = 35 * 32;
  shift.timeLeft = 60;
  run(25);
  assert.ok(["asleep", "peeking"].includes(bat.critter.mood), bat.critter.mood);
});
