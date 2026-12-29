// Everything that goes off: buying bombs, throwing them, what a blast does, and Dolly.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const PocketMiner = loadGame();
const { BLOCK, BOMBS, Mine, NO_CONTROLS, STEP, bombLevel, buyBomb, chooseInMenu, createEconomy, createSession, createShift, menuItems, overlapsRock, updateShift } = PocketMiner;

const COLUMN = 40;
const ROW = 30;

// He stands in a hall of topsoil, `high` blocks high and 21 long, with these bombs.
function inHall(bombs, { high = 1, seed = 1, power = 3 } = {}) {
  const mine = new Mine({ seed: 4 });
  for (let row = ROW - 14; row <= ROW + 14; row += 1) {
    for (let column = COLUMN - 16; column <= COLUMN + 16; column += 1) {
      mine.setBlock(column, row, { rock: 0 });
      if (row <= ROW && row > ROW - high && Math.abs(column - COLUMN) <= 10) {
        mine.quarters[mine.indexOf(column, row)] = 0;
      }
    }
  }
  const economy = createEconomy();
  economy.levels.power = power;
  economy.bombs = bombs;
  economy.chosenBomb = Object.keys(bombs)[0] ?? null;
  const shift = createShift({ mine, economy, seed });
  for (const kind of ["grub", "treasure", "boss", "critter"]) {
    shift.entities.with(kind).forEach((entity) => shift.entities.remove(entity));
  }
  shift.miner.position = { x: COLUMN * BLOCK + 10, y: (ROW + 1) * BLOCK - shift.miner.size.height };
  const events = [];
  const run = (seconds, controls = {}, each = () => {}) => {
    for (let time = 0; time < seconds; time += STEP) {
      events.push(...updateShift(shift, { ...NO_CONTROLS, ...controls }).map((event) => ({ ...event })));
      each();
    }
  };
  run(0.1);
  const step = (controls) => run(STEP / 2, controls);
  return { mine, economy, shift, events, run, step, use: () => step({ use: true }), count: (type) => events.filter((event) => event.type === type).length, lit: () => shift.entities.with("bomb") };
}

test("bombs are bought with money, and every level of every bomb is better in some way", () => {
  const economy = createEconomy();
  assert.equal(buyBomb(economy, "dynamite"), false);
  economy.money = 1000;
  assert.equal(buyBomb(economy, "dynamite"), true);
  assert.equal(bombLevel(economy, "dynamite"), 1);
  assert.equal(economy.chosenBomb, "dynamite");
  assert.equal(economy.money, 1000 - BOMBS.dynamite.price);
  for (const [id, { count, radius, maxLevel, label, joke }] of Object.entries(BOMBS)) {
    assert.ok(label && joke, id);
    for (let level = 1; level < maxLevel; level += 1) {
      assert.ok(count(level + 1) + radius(level + 1) > count(level) + radius(level), `${id} ${level}`);
    }
  }
});

test("a thrown stick of dynamite goes off, breaks rock and is used up until the next shift", () => {
  const game = inHall({ dynamite: 1 });
  const stock = game.shift.bombs.dynamite;
  assert.equal(stock, BOMBS.dynamite.count(1));
  game.use();
  assert.equal(game.lit().length, 1);
  assert.equal(game.shift.bombs.dynamite, stock - 1);
  game.run(3);
  assert.equal(game.count("blast"), 1);
  assert.ok(game.count("break") > 8, `${game.count("break")} pieces`);
  assert.equal(game.lit().length, 0);
  for (let more = 0; more < stock + 2; more += 1) {
    game.use();
  }
  assert.equal(game.shift.bombs.dynamite, 0);
  assert.equal(game.count("throw"), stock);
});

test("in the lift the button still ends the shift instead of throwing a bomb", () => {
  const game = inHall({ dynamite: 1 });
  const { miner, mine, lift } = game.shift;
  miner.position = { x: (mine.shaft.left + 1) * BLOCK - 6, y: lift.floor - miner.size.height };
  game.run(0.1);
  game.use();
  assert.ok(game.shift.over);
  assert.equal(game.count("throw"), 0);
});

test("a blast throws him through the air but takes nothing away", () => {
  const game = inHall({ dynamite: 1 }, { high: 5 });
  game.shift.miner.bag = { coal: 5 };
  const start = { ...game.shift.miner.position };
  game.step({ use: true, moveY: 1 }); // dropped at his feet
  let highest = start.y;
  game.run(3, {}, () => { highest = Math.min(highest, game.shift.miner.position.y); });
  assert.equal(game.count("blown"), 1);
  assert.ok(start.y - highest > 20, `rose ${start.y - highest}px`);
  assert.equal(game.shift.miner.bag.coal, 5);
});

test("one bomb sets off the next", () => {
  const game = inHall({ dynamite: 3 });
  game.use();
  game.run(1);
  game.use();
  game.run(1);
  assert.equal(game.count("blast"), 2, "the second did not wait for its own fuse");
});

test("the chewing gum sticks to the first wall it touches", () => {
  const game = inHall({ gum: 1 }, { high: 6 });
  game.shift.miner.position.x = (COLUMN + 9) * BLOCK;
  game.step({ use: true, moveX: 1 });
  game.run(0.8);
  const [bomb] = game.lit();
  assert.ok(bomb.bomb.stuck);
  const place = { ...bomb.position };
  game.run(0.5);
  assert.deepEqual({ ...bomb.position }, place);
  assert.ok(place.y + bomb.size.height < (ROW + 1) * BLOCK - 2, "it hangs above the floor");
});

test("the melon bursts into slices, which go off as well", () => {
  const game = inHall({ melon: 1 }, { high: 3 });
  game.use();
  game.run(4);
  assert.ok(game.count("blast") >= 5, `${game.count("blast")} blasts`);
  assert.equal(game.lit().length, 0);
});

test("Dolly wanders about on her own, takes breaks, and then explodes with a big bang", () => {
  const places = new Set();
  for (let seed = 1; seed <= 8; seed += 1) {
    const game = inHall({ dolly: 1 }, { seed });
    game.use();
    const [dolly] = game.lit();
    assert.ok(dolly.sheep);
    const moods = new Set();
    let walked = 0;
    let before = dolly.position.x;
    game.run(12, {}, () => {
      moods.add(dolly.sheep.mood);
      walked += Math.abs(dolly.position.x - before);
      before = dolly.position.x;
    });
    assert.ok(moods.has("walking") && moods.has("grazing") && moods.has("puffed"), [...moods].join());
    assert.ok(walked > 60, `walked ${walked}px`);
    assert.equal(game.count("blast"), 1);
    const { radius } = game.events.find(({ type }) => type === "blast");
    assert.ok(radius > BOMBS.dynamite.radius(1) * BLOCK * 1.4);
    places.add(Math.round(dolly.position.x / BLOCK));
  }
  assert.ok(places.size >= 4, `ended in ${places.size} different places`);
});

test("Dolly jumps onto ledges far higher than he can, and never gets into the rock", () => {
  let climbed = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const game = inHall({ dolly: 1 }, { high: 6, seed });
    for (const side of [-1, 1]) { // a block of rock three high on either side of him
      for (let column = 3; column <= 10; column += 1) {
        for (let up = 0; up < 3; up += 1) {
          game.mine.setBlock(COLUMN + side * column, ROW - up, { rock: 0 });
        }
      }
    }
    game.use();
    const [dolly] = game.lit();
    game.run(6.5, {}, () => {
      assert.ok(!overlapsRock(game.mine, dolly.position, dolly.size));
      climbed += dolly.contact.grounded && dolly.position.y + dolly.size.height <= (ROW - 2) * BLOCK + 1 ? 1 : 0;
    });
    assert.ok(game.count("sheepJump") > 0);
  }
  assert.ok(climbed > 60, "stood on top of a ledge");
});

test("every wooden chest may hold a wild Dolly, and now and then one does", () => {
  let found = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    const game = inHall({}, { seed, high: 3 });
    game.shift.entities.add({ position: { x: COLUMN * BLOCK, y: ROW * BLOCK - 20 }, velocity: { x: 0, y: 0 }, size: { width: 28, height: 24 }, contact: { grounded: true, stepOffset: 0 }, treasure: { chest: { kind: "wood", column: COLUMN, row: ROW }, hitsLeft: 1, flash: 0 } });
    PocketMiner.strikeChest(game.shift, game.shift.entities.with("treasure")[0], 1);
    found += game.lit().length;
  }
  assert.ok(found >= 6 && found <= 36, `${found} in 200`);
});

test("the switch button goes through the bombs he has left", () => {
  const game = inHall({ dynamite: 1, dolly: 1 });
  game.step({ switchBomb: true });
  assert.equal(game.economy.chosenBomb, "dolly");
  game.use();
  assert.equal(game.economy.chosenBomb, "dynamite", "she was the only one, so dynamite is next");
});

test("the page with the bombs sells them and is one of the pages of the shop", () => {
  const session = createSession({ storage: { getItem: () => null, setItem() {}, removeItem() {} }, seed: 5 });
  chooseInMenu(session, "play");
  session.screen = "bombs";
  session.economy.money = 1000;
  chooseInMenu(session, "bomb:dolly");
  assert.equal(session.economy.bombs.dolly, 1);
  assert.equal(menuItems(session, 768, 432).filter((item) => item.bomb).length, Object.keys(BOMBS).length);
  assert.deepEqual([...PocketMiner.pagesAround(session)], ["skills", "relics"]);
});
