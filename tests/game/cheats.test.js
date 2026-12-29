// Cheat codes: recognising them, what they give, and that they stay out of the way.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";
import { memoryStorage, step } from "../helpers/session.js";

const { BOMBS, CHEATS, Mine, NO_CONTROLS, SKILLS, UPGRADES, chooseInMenu, createEconomy, createInput, createSession, createShift, hasLetter } = loadGame();

const DANCE = ["UP", "UP", "DOWN", "DOWN", "LEFT", "RIGHT", "LEFT", "RIGHT"];
const newSession = (storage = memoryStorage()) => createSession({ storage, seed: 5 });

// Types one key per step, or with a pause of so many steps after each.
function type(session, keys, pause = 0) {
  for (const key of keys) {
    step(session, { typed: [key] });
    for (let wait = 0; wait < pause; wait += 1) {
      step(session);
    }
  }
}

test("money codes pay, announce themselves and are heard", () => {
  const session = newSession();
  type(session, "ROSEBUD");
  assert.equal(session.economy.money, 10000);
  assert.ok(session.sounds.includes("cheat"));
  assert.match(session.notice.text, /10,000€/);
  assert.ok(session.notice.until > session.time + 2);
  type(session, "MOTHERLODE");
  assert.equal(session.economy.money, 60000);
});

test("a code may follow other keys, but not with long pauses or a wrong key in it", () => {
  const session = newSession();
  type(session, "XXROSEBUD", 30); // half a second between keys
  assert.equal(session.economy.money, 10000);
  type(session, "ROSEBUD", 50); // more than 0.75 seconds
  type(session, "ROSE?BUD");
  assert.equal(session.economy.money, 10000);
  type(session, ["UP", ...DANCE, "B", "A"]); // one UP too many
  assert.equal(session.economy.teeth, 30);
});

test("IDFA gives five levels, never more than the shop sells", () => {
  const session = newSession();
  session.economy.levels.power = 3;
  type(session, "IDFA");
  assert.equal(session.economy.money, 25000);
  for (const [id, { maxLevel = Infinity }] of Object.entries(UPGRADES)) {
    assert.equal(session.economy.levels[id], Math.min(maxLevel, id === "power" ? 8 : 5), id);
  }
  assert.deepEqual(session.economy.skills, {});
});

test("IDKFA gives ten levels, all bombs and skills, and lowers nothing", () => {
  const session = newSession();
  session.economy.skills.flop = 4;
  type(session, "IDKFA");
  assert.equal(session.economy.levels.power, 10);
  assert.equal(session.economy.skills.flop, 4);
  assert.ok(Object.keys(SKILLS).every((id) => session.economy.skills[id] >= 1));
  assert.ok(Object.keys(BOMBS).every((id) => session.economy.bombs[id] >= 1));
  assert.ok(session.economy.chosenBomb && session.economy.chosenSkill);
});

test("IDDQD is a switch", () => {
  const session = newSession();
  assert.equal(session.unhurt, false);
  type(session, "IDDQD");
  assert.equal(session.unhurt, true);
  type(session, "IDDQD");
  assert.equal(session.unhurt, false);
});

test("IDDQD works at once in a shift that is already going", () => {
  const session = newSession();
  session.shift = createShift({ mine: new Mine({ seed: 1 }), economy: session.economy, seed: 1 });
  type(session, "IDDQD");
  assert.equal(session.shift.unhurt, true);
});

test("A B after the dance gives nothing but a remark", () => {
  const session = newSession();
  type(session, [...DANCE, "A", "B"]);
  assert.deepEqual(session.economy, createEconomy());
  assert.match(session.notice.text, /Bailiff/);
});

test("A and B of a code press nothing, but without the dance they do", () => {
  for (const end of [["B", "A"], ["A", "B"]]) {
    const session = newSession();
    type(session, DANCE);
    for (const key of end) {
      step(session, { typed: [key], menu: key === "A" ? { confirm: true, confirmHeld: true } : { back: true } });
    }
    assert.equal(session.screen, "title", end.join(" "));
    assert.ok(session.notice);
  }
  const session = newSession();
  step(session, { typed: ["A"], menu: { confirm: true } });
  assert.equal(session.screen, "shift");
});

test("a cheat is saved with the mine, but never in the middle of a shift", () => {
  const storage = memoryStorage();
  const session = newSession(storage);
  type(session, "ROSEBUD");
  assert.equal(storage.getItem("pocket-miner"), null, "there is no mine yet");
  chooseInMenu(session, "play");
  type(session, "ROSEBUD");
  assert.equal(session.economy.money, 20000);
  assert.equal(storage.getItem("pocket-miner"), null, "the shift is still going");
  session.shift.timeLeft = 0;
  step(session);
  type(session, "ROSEBUD");
  assert.equal(JSON.parse(storage.getItem("pocket-miner")).economy.money, session.economy.money);
  assert.ok(session.economy.money >= 30000);
});

test("nothing can be typed into the demo", () => {
  const session = newSession();
  session.idle = 1e6;
  step(session);
  assert.equal(session.screen, "demo");
  type(session, "ROSEBUD");
  assert.equal(session.economy.money, 0);
  assert.equal(session.shift.economy.money, 0);
  assert.equal(session.notice, null);
});

test("every notice can be written with the game's letters", () => {
  for (const { apply } of CHEATS) {
    assert.ok([...apply(newSession())].every(hasLetter));
  }
});

test("poll tells what was typed since the last one, from keys and from the gamepad", () => {
  const listeners = {};
  const target = { addEventListener: (name, listener) => { (listeners[name] ??= []).push(listener); } };
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { getGamepads: () => [pad] } });
  globalThis.window = target;
  try {
    const input = createInput(target);
    const press = (event) => listeners.keydown.forEach((listener) => listener({ preventDefault() {}, ...event }));
    press({ code: "KeyQ", key: "a" }); // a French keyboard
    press({ code: "ShiftLeft", key: "Shift" });
    press({ code: "KeyB", key: "B" });
    press({ code: "KeyB", key: "B", repeat: true });
    press({ code: "ArrowUp", key: "ArrowUp" });
    press({ code: "Digit1", key: "1" });
    press({ code: "KeyR", key: "r", ctrlKey: true });
    assert.deepEqual(input.poll(1 / 60).typed, ["A", "B", "UP", "?"]);
    assert.deepEqual(input.poll(1 / 60).typed, []);
    pad.axes = [0.2, -1, 0, 0]; // the stick, not quite straight up
    assert.deepEqual(input.poll(1 / 60).typed, ["UP"]);
    assert.deepEqual(input.poll(1 / 60).typed, [], "still held");
    pad.axes = [0, 0, 0, 0];
    input.poll(1 / 60);
    pad.buttons[12] = { pressed: true, value: 1 }; // the cross
    assert.deepEqual(input.poll(1 / 60).typed, ["UP"]);
    pad.buttons[12] = { pressed: false, value: 0 };
    pad.buttons[1] = { pressed: true, value: 1 };
    assert.deepEqual(input.poll(1 / 60).typed, ["B"]);
  } finally {
    delete globalThis.window;
    Object.defineProperty(globalThis, "navigator", realNavigator);
  }
});

test("the E of ROSEBUD does not take him home from the lift", () => {
  const session = newSession();
  chooseInMenu(session, "play");
  for (const key of "ROSEBUD") {
    step(session, { typed: [key], controls: { ...NO_CONTROLS, use: key === "E" } });
  }
  assert.equal(session.screen, "shift");
  assert.equal(session.economy.money, 10000);
});
