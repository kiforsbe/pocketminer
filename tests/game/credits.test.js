// The credits: they roll, end and can be left, and every line fits. How they look needs eyes.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROOT, loadGame } from "../helpers/loadGame.js";
import { memoryStorage, step } from "../helpers/session.js";

const { LANGUAGES, setLanguage, CREDITS_ROLL, STEP, chooseInMenu, createSession, hasLetter, lastScroll, menuItems, textWidth } = loadGame();

function rolling() {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "toCredits");
  return session;
}

function hold(session, seconds, input) {
  const from = session.credits.scroll;
  for (let time = 0; time < seconds; time += STEP) {
    step(session, input);
  }
  return session.credits.scroll - from;
}

test("the title has a button for the credits, and back leads to the title", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  assert.ok(menuItems(session, 768, 432).some(({ id }) => id === "toCredits"));
  chooseInMenu(session, "toCredits");
  assert.equal(session.screen, "credits");
  step(session, { menu: { back: true } });
  assert.equal(session.screen, "title");
  assert.equal(session.credits, null);
});

test("they roll by themselves, faster with confirm, down or the mouse, and back with up", () => {
  const slow = hold(rolling(), 2);
  assert.ok(slow > 40, `${slow}`);
  for (const input of [{ menu: { confirmHeld: true } }, { controls: { moveY: 1 } }, { mouse: { x: 5, y: 5, down: true } }]) {
    const session = rolling();
    step(session); // everything let go
    assert.ok(hold(session, 2, input) > slow * 3, JSON.stringify(input));
  }
  const session = rolling();
  hold(session, 6);
  assert.ok(hold(session, 1, { controls: { moveY: -1 } }) < 0);
  hold(session, 9, { controls: { moveY: -1 } });
  assert.equal(session.credits.scroll, session.credits.first, "not above the beginning");
});

test("the press that opened them does not make them race", () => {
  const session = rolling();
  assert.ok(hold(session, 1, { menu: { confirmHeld: true } }) < 60);
});

test("a click on Back leaves, a click elsewhere does not", () => {
  const session = rolling();
  step(session, { mouse: { x: 100, y: 100, clicked: true, down: true } });
  assert.equal(session.screen, "credits");
  const [back] = menuItems(session, session.picture.width, session.picture.height);
  step(session, { mouse: { x: back.x + 5, y: back.y + 5, clicked: true, down: true } });
  assert.equal(session.screen, "title");
});

test("the last words stay for a while, then the title comes back", () => {
  const session = rolling();
  session.credits.scroll = lastScroll(session.picture.height);
  hold(session, 3);
  assert.equal(session.screen, "credits");
  for (let time = 0; time < 5; time += STEP) {
    step(session);
  }
  assert.equal(session.screen, "title");
});

test("the blocks lie below each other, and every line fits and can be written", () => {
  for (const code of Object.keys(LANGUAGES)) {
    setLanguage(code);
    checkRoll(code);
  }
  setLanguage("en");
});

function checkRoll(code) {
  let y = 0;
  for (const block of CREDITS_ROLL) {
    assert.equal(block.y, y);
    assert.ok(block.height > 0);
    y += block.height;
    const { text = "", below = "", job = "", names = [], title = "", maker = "", name = "", as = "", notes = [], kind } = block;
    const all = [text, below, job, ...names, title, maker, name, as, ...notes];
    assert.ok([...all.join("")].every(hasLetter), `${code}: ${all.join(" ")}`);
    const scale = { logo: 4, heading: 3 }[kind] ?? 1;
    assert.ok(textWidth(text, { scale, bold: scale > 1 }) <= 740, text);
    [below, title].forEach((line) => assert.ok(textWidth(line, { bold: true }) <= 740, line));
    [job, ...names].forEach((line) => assert.ok(textWidth(line, { bold: true }) <= 360, line));
    // Beside a figure there is the room from 34 pixels off the middle, on his side, to the far edge.
    [as, ...notes].forEach((line) => assert.ok(textWidth(line) <= 410, line));
    assert.ok(textWidth(name, { scale: 2, bold: true }) <= 410, name);
  }
}

test("the credits and CREDITS.md name the same tunes and makers", () => {
  const rows = readFileSync(`${ROOT}CREDITS.md`, "utf8").split("\n");
  for (const { title, maker } of CREDITS_ROLL.filter(({ kind }) => kind === "song")) {
    const row = rows.find((line) => line.includes(title.replace("Pocket Miner Theme 2", "Theme 2")));
    assert.ok(row?.includes(maker), `${title} by ${maker}`);
  }
});
