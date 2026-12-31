// What turns up besides ore: gold teeth and chips of diamond, from bosses, chests, monsters,
// grubs and lost things. The dice are loaded here, so nothing depends on luck.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { CHIPS, Mine, TOOTH_CHANCES, bossToothChance, createEconomy, createShift, maybeTooth, takeChestPrize, tryLuck } = loadGame();

// A shift in which every throw of the dice gives `roll`, from 0 up to 1.
function withDice(roll, economy = createEconomy()) {
  const shift = createShift({ mine: new Mine({ seed: 5 }), economy, seed: 1 });
  shift.random.next = () => roll;
  return shift;
}

test("a boss surely loses a tooth the first time, then half as often, but never quite never", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 50].map(bossToothChance), [1, 0.5, 0.25, 0.125, 0.0625, 0.05, 0.05]);
  assert.equal(maybeTooth(withDice(0.999), bossToothChance(0), { x: 0, y: 0 }), 1);
});

test("everything else gives a tooth very seldom, and creatures least of all", () => {
  assert.ok(Object.values(TOOTH_CHANCES).every((chance) => chance > 0 && chance <= 0.02));
  assert.ok(Math.max(TOOTH_CHANCES.monster, TOOTH_CHANCES.grub) < Math.min(TOOTH_CHANCES.goldenChest, TOOTH_CHANCES.woodenChest, TOOTH_CHANCES.find));
  for (const source of Object.keys(TOOTH_CHANCES)) {
    const lucky = withDice(TOOTH_CHANCES[source] * 0.99);
    tryLuck(lucky, source, { x: 1, y: 2 });
    assert.equal(lucky.economy.teeth, 1, source);
    assert.ok(lucky.events.some(({ type, teeth }) => type === "tooth" && teeth === 1), source);
    const unlucky = withDice(TOOTH_CHANCES[source]);
    tryLuck(unlucky, source, { x: 1, y: 2 });
    assert.equal(unlucky.economy.teeth, 0, source);
  }
});

test("a tooth found in a better mine counts for more", () => {
  const shift = withDice(0, { ...createEconomy(), grade: 2 });
  assert.equal(maybeTooth(shift, 1, { x: 0, y: 0 }), 25);
  assert.ok(Number.isInteger(maybeTooth(withDice(0, { ...createEconomy(), grade: 1 / 3 }), 1, { x: 0, y: 0 })));
});

test("a wooden chest always holds a chip, and the fifth chip is announced as a diamond", () => {
  assert.equal(CHIPS.woodenChest.chance, 1);
  const shift = withDice(0.9);
  for (let chest = 0; chest < 5; chest += 1) {
    tryLuck(shift, "woodenChest", { x: 0, y: 0 });
  }
  assert.deepEqual([shift.economy.diamonds, shift.economy.chips], [1, 0]);
  assert.deepEqual(shift.events.filter(({ type }) => type === "chips").map(({ made }) => made), [0, 0, 0, 0, 1]);
});

test("sticky fingers take two of the three prizes, one after the other", () => {
  const shift = withDice(0.5);
  const options = [{ relic: "kevin" }, { relic: "magnet" }, { id: "power", levels: 2 }];
  shift.choice = { options, all: false, picks: 2 };
  takeChestPrize(shift, 1);
  assert.deepEqual(shift.choice, { options: [options[0], options[2]], all: false, picks: 1 });
  takeChestPrize(shift, 1);
  assert.equal(shift.choice, null);
  assert.deepEqual([shift.economy.relics, shift.economy.levels.power], [{ magnet: 1 }, 2]);
});

test("a golden chest tells its screen about the tooth it held", () => {
  const { spawnChests, strikeChest } = globalThis.PocketMiner;
  const shift = withDice(0.01);
  shift.mine.chests = [{ column: 20, row: 20, kind: "gold", opened: false, room: [] }];
  spawnChests(shift);
  strikeChest(shift, shift.entities.with("treasure").at(-1), Infinity);
  assert.equal(shift.choice.teeth, 1);
});
