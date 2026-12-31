// Passwords: what they keep, that typing errors are noticed, and the screens to enter them.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";
import { endShiftWith, memoryStorage, step } from "../helpers/session.js";

const { BOMBS, FUSIONS, PASSWORD_LENGTH, PASSWORD_LETTERS, RELICS, SKILLS, UPGRADES, buyPerk, chooseInMenu, cleanPassword, createEconomy, createRandom, createSession, gradeScale, inGroups, menuItems, readPassword, writePassword } = loadGame();

// A game in the middle, with a bit of everything.
function someGame() {
  const economy = createEconomy();
  Object.assign(economy, { money: 6500, mortgage: economy.loan * 0.6, teeth: 3, relics: { [Object.keys(RELICS)[0]]: 2, [Object.keys(RELICS)[5]]: 2 }, skills: { [Object.keys(SKILLS)[1]]: 2 }, bombs: { [Object.keys(BOMBS)[0]]: 1 } });
  Object.assign(economy.levels, { power: 8, speed: 6, bag: 4, lift: 3, gloves: 1, hearts: 2 });
  return economy;
}

const randomLetters = (random) => Array.from({ length: PASSWORD_LENGTH }, () => PASSWORD_LETTERS[random.whole(0, PASSWORD_LETTERS.length - 1)]).join("");

test("a password is four groups of four letters nobody can mix up", () => {
  const password = writePassword(createEconomy());
  assert.match(inGroups(password), /^(\w{4}-){3}\w{4}$/);
  assert.doesNotMatch(PASSWORD_LETTERS, /[IO01]/);
});

test("a password brings back levels, relics, skills, teeth, debt and about the money", () => {
  const before = someGame();
  const { economy } = readPassword(writePassword(before));
  assert.deepEqual({ ...economy.levels }, { ...before.levels });
  assert.deepEqual({ ...economy.relics }, before.relics);
  assert.deepEqual(Object.keys(economy.skills), Object.keys(before.skills));
  assert.deepEqual(Object.keys(economy.bombs), Object.keys(before.bombs));
  assert.equal(economy.teeth, 2, "rounded down");
  assert.equal(economy.mortgage, before.mortgage);
  assert.ok(economy.money <= before.money && economy.money > before.money / 4, `${economy.money}`);
});

test("money and teeth are rounded down, so writing and reading never makes him richer", () => {
  const economy = createEconomy();
  Object.assign(economy, { money: 19999, teeth: 5 });
  let read = readPassword(writePassword(economy)).economy;
  assert.ok(read.money <= 19999 && read.teeth <= 5);
  const { money, teeth } = read;
  read = readPassword(writePassword(read)).economy;
  assert.deepEqual([read.money, read.teeth], [money, teeth]);
});

test("a later mine keeps its number, region and twist, and the teeth his perks have cost", () => {
  const economy = Object.assign(createEconomy(), { grade: 3, minesSold: 3, region: "desert", mortgage: 0, money: 3 * gradeScale(3) * 1000, teeth: 200 });
  economy.perkLevels.biceps = 5;
  const read = readPassword(writePassword(economy)).economy;
  assert.deepEqual([read.grade, read.minesSold, read.region, read.twist, read.mortgage], [3, 3, "desert", economy.twist, 0]);
  assert.ok(read.teeth > 100 && read.teeth < 1000, `${read.teeth} teeth`);
  assert.equal(read.prestigeOpen, true, "or he could not spend them");
  economy.perkLevels.biceps = 0;
  economy.teeth = 2;
  economy.skills = { flop: 1 };
  assert.ok(readPassword(writePassword(economy)).economy.teeth <= 2, "no teeth, no gift");
});

test("melted relics stay melted, and do not change the level of the others", () => {
  const [fusion, other] = Object.keys(FUSIONS);
  const economy = createEconomy();
  FUSIONS[fusion].parts.forEach((id) => { economy.relics[id] = 3; });
  economy.fusions[fusion] = true;
  const [first, second] = FUSIONS[other].parts;
  economy.relics[second] = 1;
  const read = readPassword(writePassword(economy)).economy;
  assert.deepEqual([{ ...read.relics }, { ...read.fusions }], [economy.relics, economy.fusions]);
  assert.equal(read.relics[first], undefined);
});

test("a bomb he owns is never lost, and nobody is thrown far back at the end of a mine", () => {
  const economy = createEconomy();
  economy.bombs.big = 3;
  Object.assign(economy.levels, { boots: 20, ladders: 19, time: 20, speed: 38 });
  economy.mortgage = 5000;
  const read = readPassword(writePassword(economy)).economy;
  assert.ok(read.bombs.big);
  assert.ok(read.levels.boots === 20 && read.levels.ladders >= 18 && read.levels.time === 20 && read.levels.speed >= 36);
  assert.ok(read.mortgage > 0 && read.mortgage <= 10000, `${read.mortgage}`);
});

test("a mine between two known grades comes back as the easier one", () => {
  for (const [grade, expected] of [[1 / 3, 1 / 3], [5 / 3, 5 / 3], [7 / 3, 2], [8 / 3, 2], [3, 3], [9, 7]]) {
    const economy = Object.assign(createEconomy(), { grade, minesSold: 3 });
    assert.equal(readPassword(writePassword(economy)).economy.grade, expected);
  }
});

test("a password of his own game gives no diamonds", () => {
  const economy = Object.assign(createEconomy(), { grade: 1, minesSold: 1, teeth: 12 });
  economy.levels.power = 5;
  const again = readPassword(writePassword(economy)).economy;
  again.teeth = 12;
  assert.equal(buyPerk(again, "geology"), true);
  assert.equal(again.diamonds, 0);
});

test("whatever is accepted is a whole game with sensible numbers, and stays the same when written again", () => {
  const random = createRandom(7);
  let accepted = 0;
  while (accepted < 60) {
    const letters = randomLetters(random);
    const found = readPassword(letters);
    if (found) {
      accepted += 1;
      const { economy } = found;
      assert.deepEqual(readPassword(writePassword(economy)).economy, economy);
      for (const [id, level] of Object.entries(economy.levels)) {
        assert.ok(level >= 0 && level <= (UPGRADES[id].maxLevel ?? Infinity), `${id} ${level}`);
      }
      assert.ok([economy.money, economy.teeth, economy.mortgage, economy.earnedHere].every((value) => Number.isFinite(value) && value >= 0));
    }
  }
});

test("nearly every typing error is noticed", () => {
  const password = writePassword(someGame());
  let slips = 0;
  let tries = 0;
  for (let place = 0; place < PASSWORD_LENGTH; place += 1) {
    for (const letter of PASSWORD_LETTERS.replace(password[place], "")) {
      tries += 1;
      slips += Number(readPassword(password.slice(0, place) + letter + password.slice(place + 1)) !== null);
    }
  }
  assert.ok(slips / tries < 0.02, `${slips} of ${tries} got through`);
  assert.equal(readPassword(password.slice(1)), null);
  assert.equal(readPassword(""), null);
});

test("small letters, spaces, dashes and letters that look alike are forgiven", () => {
  assert.equal(cleanPassword(" ab-1i o0\n"), "ABLLQQ");
  const password = writePassword(someGame());
  assert.ok(readPassword(` ${inGroups(password).toLowerCase()} `));
});

// --- The screens -------------------------------------------------------------------------

function atLetters(storage = memoryStorage()) {
  const session = createSession({ storage, seed: 5 });
  ["options", "toPassword", "enterPassword"].forEach((id) => chooseInMenu(session, id));
  step(session);
  return session;
}

const write = (session, text) => [...text].forEach((letter) => { step(session, { written: [letter], writing: true, menu: { back: letter === "BACKSPACE" } }); step(session); });

test("without a game the typed password starts one at once, with an untouched mine", () => {
  const session = atLetters();
  write(session, writePassword(someGame()));
  step(session, { menu: { confirm: true } });
  assert.equal(session.screen, "shop");
  assert.equal(session.economy.levels.power, 8);
  assert.equal(session.password, null);
  chooseInMenu(session, "nextShift");
  step(session);
  assert.equal(session.screen, "shift");
});

test("the same password digs the same mine for everybody", () => {
  const mines = [1, 2].map(() => {
    const session = atLetters();
    step(session, { pasted: writePassword(someGame()) });
    chooseInMenu(session, "loadPassword");
    return JSON.stringify(session.mine);
  });
  assert.equal(mines[0], mines[1]);
});

test("a game that is there is only replaced after a question, and then the new one is saved at once", () => {
  const storage = memoryStorage();
  const first = createSession({ storage, seed: 5 });
  chooseInMenu(first, "play");
  endShiftWith(first, { coal: 3 });
  const saved = storage.getItem("pocket-miner");
  assert.ok(saved);

  const session = atLetters(storage);
  step(session, { pasted: writePassword(someGame()) });
  chooseInMenu(session, "loadPassword");
  assert.equal(session.screen, "replaceGame");
  assert.equal(menuItems(session, 768, 432)[0].id, "keepGame", "the harmless answer comes first");
  chooseInMenu(session, "keepGame");
  assert.equal(session.economy.levels.power, 0);
  assert.equal(session.password.text.length, PASSWORD_LENGTH, "nothing has to be typed again");
  assert.equal(storage.getItem("pocket-miner"), saved);
  chooseInMenu(session, "loadPassword");
  chooseInMenu(session, "usePassword");
  assert.equal(session.economy.levels.power, 8);
  assert.equal(createSession({ storage }).economy.levels.power, 8);
});

test("a game the browser would not save is not replaced without asking either", () => {
  const session = createSession({ storage: { getItem: () => null, setItem() { throw new Error("full"); } }, seed: 5 });
  chooseInMenu(session, "play");
  endShiftWith(session, { coal: 3 });
  assert.equal(session.hasSave, false);
  ["toPassword", "enterPassword"].forEach((id) => chooseInMenu(session, id));
  step(session, { pasted: writePassword(someGame()) });
  chooseInMenu(session, "loadPassword");
  assert.equal(session.screen, "replaceGame");
});

test("Enter counts although the last letter is still held down", () => {
  const session = atLetters();
  step(session, { written: ["A"], writing: true });
  step(session, { writing: true, menu: { confirm: true } });
  assert.match(session.password.problem, /more to go/);
});

test("letters are only letters: no mute, no cheats, no steering", () => {
  const session = atLetters();
  step(session, { written: ["N"], writing: true, typed: ["N"], mute: true });
  assert.equal(session.muted, false);
  step(session, { written: ["W"], writing: true, menu: { y: -1 } });
  assert.equal(session.selected, "loadPassword");
  write(session, "IDDQD");
  "IDDQD".split("").forEach((key) => step(session, { typed: [key] }));
  assert.equal(session.unhurt, false);
  assert.equal(session.password.text, "NWLDDQD");
  step(session, { written: ["BACKSPACE"], menu: { back: true } });
  assert.equal(session.password.text, "NWLDDQ");
});

test("the block of letters works with a gamepad, and B takes letters back before it leaves", () => {
  const session = atLetters();
  session.selected = "letter:A";
  step(session, { menu: { x: 1 } });
  step(session, { menu: { confirm: true } });
  assert.equal(session.password.text, "B");
  step(session, { menu: { back: true } });
  assert.equal(session.password.text, "");
  assert.equal(session.screen, "enterPassword");
  step(session, { menu: { back: true } });
  assert.equal(session.screen, "password");
});

test("a wrong or unfinished password says so and changes nothing", () => {
  const session = atLetters();
  write(session, "ABCD");
  chooseInMenu(session, "loadPassword");
  assert.match(session.password.problem, /12 more/);
  write(session, "ABCDEFGHJKLM");
  assert.equal(session.password.problem, null);
  chooseInMenu(session, "loadPassword");
  assert.match(session.password.problem, /no password/);
  assert.equal(session.screen, "enterPassword");
  assert.equal(session.mine, null);
});

test("his own password is shown, but not that of a mine he has sold", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "options");
  chooseInMenu(session, "toPassword");
  assert.equal(session.password.own, null);
  assert.ok(!menuItems(session, 768, 432).some(({ id }) => id === "copyPassword"));
  chooseInMenu(session, "leavePassword");
  chooseInMenu(session, "play");
  endShiftWith(session, { coal: 3 });
  chooseInMenu(session, "toPassword");
  assert.equal(session.password.own, writePassword(session.economy));
  step(session);
  const copies = (input) => { step(session, input); return session.sounds.includes("copyPassword"); };
  const at = (x, y) => ({ mouse: { x, y, clicked: true, down: true, moved: true } });
  assert.ok(copies({ copy: true }), "Ctrl+C");
  assert.ok(copies(at(session.picture.width / 2, 150)), "a click on the letters");
  assert.ok(!copies(at(5, 5)));
  session.economy.sold = true;
  chooseInMenu(session, "toPassword");
  assert.deepEqual([session.password.own, session.password.visiting], [null, true]);
});
