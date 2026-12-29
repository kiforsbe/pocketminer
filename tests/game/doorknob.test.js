// The Dodgy Doorknob, the Bottomless Lunchbox and the Revolving Door they melt into.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { BLOCK, Mine, NO_CONTROLS, STEP, createEconomy, createShift, dropNugget, inLift, overlapsRock, updateShift } = loadGame();

const COLUMN = 40;
const ROW = 30; // of the tunnel he stands in

// He stands in a long tunnel in whole topsoil, far from the lift.
function inTunnel(relics, { fusions = {}, seed = 1 } = {}) {
  const mine = new Mine({ seed: 4 });
  for (let y = ROW - 14; y <= ROW + 14; y += 1) {
    for (let x = COLUMN - 16; x <= COLUMN + 16; x += 1) {
      mine.setBlock(x, y, { rock: 0 });
      if (y === ROW && Math.abs(x - COLUMN) <= 9) {
        mine.quarters[mine.indexOf(x, y)] = 0;
      }
    }
  }
  const economy = createEconomy();
  Object.assign(economy, { relics, fusions });
  const shift = createShift({ mine, economy, seed });
  for (const kind of ["grub", "treasure", "boss", "critter"]) {
    shift.entities.with(kind).forEach((entity) => shift.entities.remove(entity));
  }
  const standAt = (column, row = ROW) => {
    shift.miner.position = { x: column * BLOCK + 10, y: (row + 1) * BLOCK - shift.miner.size.height };
    shift.miner.velocity = { x: 0, y: 0 };
  };
  standAt(COLUMN);
  const events = [];
  const run = (seconds, controls = {}) => {
    for (let time = 0; time < seconds && !shift.over; time += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }).map((event) => ({ ...event })));
    }
  };
  run(0.1);
  return {
    mine, economy, shift, events, run, standAt, home: () => inLift(shift, shift.miner),
    tap() { run(0.1, { knob: true }); run(0.05); },
    hold() { run(0.8, { knob: true }); run(0.05); },
    column: () => Math.floor((shift.miner.position.x + shift.miner.size.width / 2) / BLOCK),
    row: () => Math.floor((shift.miner.position.y + shift.miner.size.height - 1) / BLOCK),
    count: (type) => events.filter((event) => event.type === type).length,
  };
}

test("without the doorknob its button does nothing", () => {
  const game = inTunnel({});
  game.tap();
  game.hold();
  assert.equal(game.count("teleport") + game.count("signUp"), 0);
  assert.equal(game.column(), COLUMN);
});

test("level 1 throws him to some free spot nearby, now and then into the rock", () => {
  let stuck = 0;
  const places = new Set();
  for (let seed = 1; seed <= 120; seed += 1) {
    const game = inTunnel({ doorknob: 1 }, { seed });
    game.shift.miner.bag = { coal: 10 };
    game.tap();
    if (game.shift.over) {
      stuck += 1;
      assert.equal(game.shift.result.reason, "walled");
      assert.equal(game.shift.result.lost, 5, "it costs as much as missing the lift");
      continue;
    }
    assert.equal(game.count("teleport"), 1);
    assert.ok(!overlapsRock(game.mine, game.shift.miner.position, game.shift.miner.size), `seed ${seed}`);
    assert.ok(Math.hypot(game.column() - COLUMN, game.row() - ROW) <= 13);
    places.add(game.column());
  }
  assert.ok(stuck >= 3 && stuck <= 22, `${stuck} of 120 got stuck`);
  assert.ok(places.size >= 8, `${places.size} different places`);
});

test("the doorknob needs a rest after each turn", () => {
  const game = inTunnel({ doorknob: 3 });
  game.tap();
  assert.ok(game.home());
  game.standAt(COLUMN);
  game.tap();
  assert.ok(!game.home(), "still resting");
  assert.equal(game.count("notReady"), 1);
  game.run(9);
  game.tap();
  assert.ok(game.home());
});

test("level 2 lands him close to the lift, and from there close to his sign", () => {
  const game = inTunnel({ doorknob: 2 });
  game.hold();
  assert.equal(game.count("signUp"), 1);
  assert.equal(game.count("teleport"), 0, "holding only puts up the sign");
  assert.deepEqual({ ...game.mine.sign }, { column: COLUMN, row: ROW });
  game.tap();
  const middle = game.mine.shaft.left + 1;
  assert.ok(Math.abs(game.column() - middle) <= 8, `column ${game.column()}`);
  game.standAt(COLUMN); // back to the lift by hand, to try the other way
  const lift = game.shift.lift.floor;
  game.shift.miner.position = { x: middle * BLOCK - 6, y: lift - game.shift.miner.size.height };
  game.run(12);
  game.tap();
  assert.ok(Math.hypot(game.column() - COLUMN, game.row() - ROW) <= 5, `${game.column()}, ${game.row()}`);
});

test("level 3 goes exactly to the lift and exactly back to the sign", () => {
  const game = inTunnel({ doorknob: 3 });
  game.hold();
  game.standAt(COLUMN + 5);
  game.tap();
  assert.ok(game.home());
  game.run(9);
  game.tap();
  assert.equal(game.column(), COLUMN);
  assert.equal(game.row(), ROW);
});

test("in the lift, without a sign, the doorknob leads nowhere and is not used up", () => {
  const game = inTunnel({ doorknob: 3 });
  game.tap();
  game.run(9);
  game.events.length = 0;
  game.tap();
  assert.equal(game.count("teleport"), 0);
  assert.equal(game.count("noSign"), 1);
  assert.equal(game.shift.relics.knobRest, 0);
});

test("the sign stays in the mine, falls when its floor is dug away, and is only one", () => {
  const game = inTunnel({ doorknob: 2 });
  game.hold();
  assert.deepEqual({ ...Mine.fromSave(JSON.parse(JSON.stringify(game.mine.toSave()))).sign }, { column: COLUMN, row: ROW });
  game.mine.quarters[game.mine.indexOf(COLUMN, ROW + 1)] = 0;
  game.standAt(COLUMN + 3);
  game.run(0.5);
  assert.equal(game.mine.sign.row, ROW + 1);
  game.hold();
  assert.equal(game.mine.sign.column, COLUMN + 3);
  assert.equal(Mine.fromSave({ ...new Mine({ seed: 4 }).toSave() }).sign, null);
});

test("no sign goes up in the lift shaft or in mid-air", () => {
  const game = inTunnel({ doorknob: 3 });
  game.tap();
  game.hold();
  assert.equal(game.mine.sign, null);
});

test("the Bottomless Lunchbox sends some ore straight to the lift", () => {
  const game = inTunnel({ lunchbox: 3 });
  for (let piece = 0; piece < 20; piece += 1) {
    dropNugget(game.shift, "coal", game.shift.miner.position.x + 6, game.shift.miner.position.y + 10);
  }
  game.run(3);
  const [sent, carried] = [game.shift.delivered.coal ?? 0, game.shift.miner.bag.coal ?? 0];
  assert.equal(sent + carried, 20);
  assert.equal(sent, game.count("lunch"));
  assert.ok(sent >= 3 && sent <= 16, `${sent} sent`);
});

const DOOR = { fusions: { revolving: true } };

test("the Revolving Door: walk into it and stand in the lift, and back whenever you like", () => {
  const game = inTunnel({ doorknob: 3, lunchbox: 3 }, DOOR);
  game.hold();
  game.run(0.5);
  assert.equal(game.column(), COLUMN, "putting it up does not throw him through it");
  game.standAt(COLUMN + 3);
  game.run(1.5, { moveX: -1 });
  assert.ok(game.home());
  game.tap();
  assert.equal(game.column(), COLUMN);
  game.run(1);
  assert.equal(game.column(), COLUMN, "he can stand in the door after coming out");
  game.tap();
  assert.ok(game.home(), "no rest needed");
});

test("ore near the Revolving Door goes through by itself, and so does the bag", () => {
  const game = inTunnel({ doorknob: 3, lunchbox: 3 }, DOOR);
  game.hold();
  game.shift.miner.bag = { coal: 6 };
  game.run(1);
  assert.equal(game.shift.delivered.coal, 6);
  game.standAt(COLUMN + 9);
  dropNugget(game.shift, "gold", COLUMN * BLOCK, ROW * BLOCK + 20);
  game.run(2);
  assert.equal(game.shift.delivered.gold, 1);
});
