// Gamepad reading and menu steering. Uses hand-made gamepad objects, because Node
// has no real ones.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { createInput, readGamepad, createMenuRepeat, moveSelection } = loadGame();

// Buttons by number, 0 to 1: 0 A, 1 B, 2 X, 3 Y, 7 right trigger, 8 View, 9 Menu,
// 12 to 15 the D-pad.
const pad = ({ axes = [0, 0, 0, 0], buttons = {} } = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: Boolean(buttons[index]), value: buttons[index] ?? 0 })),
});

test("the left stick walks slowly when pushed gently, and small wobbles do nothing", () => {
  assert.equal(readGamepad(pad({ axes: [0.1, 0.05, 0, 0] })).moveX, 0);
  const gentle = readGamepad(pad({ axes: [0.45, 0, 0, 0] })).moveX;
  assert.ok(gentle > 0.1 && gentle < 0.6, `gentle ${gentle}`);
  assert.equal(readGamepad(pad({ axes: [1, 0, 0, 0] })).moveX, 1);
});

test("the right stick digs on its own while the left stick keeps moving", () => {
  const { moveX, aimX, aimY, dig } = readGamepad(pad({ axes: [-1, 0, 0, -1] }));
  assert.equal(moveX, -1);
  assert.deepEqual([Math.round(aimX), Math.round(aimY), dig], [0, -1, true]);
});

test("every button of the layout does its job", () => {
  assert.equal(readGamepad(pad({ buttons: { 0: 1 } })).jump, true);
  assert.equal(readGamepad(pad({ buttons: { 2: 1 } })).dig, true);
  assert.equal(readGamepad(pad({ buttons: { 7: 0.5 } })).dig, true);
  assert.equal(readGamepad(pad({ buttons: { 1: 1 } })).use, true);
  assert.equal(readGamepad(pad({ buttons: { 3: 1 } })).ladder, true);
  assert.equal(readGamepad(pad({ buttons: { 8: 1 } })).map, true);
  assert.equal(readGamepad(pad({ buttons: { 9: 1 } })).pause, true);
  assert.equal(readGamepad(pad({ buttons: { 14: 1 } })).moveX, -1);
});

test("holding a direction in a menu moves once, waits, then repeats", () => {
  const repeat = createMenuRepeat();
  const moves = [];
  for (let frame = 0; frame < 60; frame += 1) {
    if (repeat(true, 1 / 60)) {
      moves.push(frame);
    }
  }
  assert.equal(moves[0], 0);
  assert.ok(moves[1] > 15, `second move at frame ${moves[1]}`);
  assert.ok(moves.length > 4 && moves.length < 12);
});

test("menu selection goes to the nearest item in that direction", () => {
  const items = [
    { id: "a", x: 0, y: 0, width: 100, height: 20 }, { id: "b", x: 120, y: 0, width: 100, height: 20 },
    { id: "c", x: 0, y: 30, width: 100, height: 20 }, { id: "d", x: 120, y: 60, width: 100, height: 20 },
  ];
  assert.equal(moveSelection(items, "a", 1, 0), "b");
  assert.equal(moveSelection(items, "a", 0, 1), "c");
  assert.equal(moveSelection(items, "b", 0, 1), "d");
  assert.equal(moveSelection(items, "a", -1, 0), "a", "stays at the edge");
  assert.equal(moveSelection(items, "missing", 0, 1), "a", "starts at the first item");
});

test("a key tapped between two looks at the keyboard still counts once", () => {
  const listeners = {};
  const target = { addEventListener: (type, listener) => { (listeners[type] ??= []).push(listener); } };
  globalThis.window = target;
  const input = createInput(target);
  const send = (type, code) => listeners[type].forEach((listener) => listener({ code, preventDefault() {} }));
  send("keydown", "Space");
  send("keyup", "Space");
  assert.equal(input.poll(1 / 60).controls.jump, true);
  assert.equal(input.poll(1 / 60).controls.jump, false);
  delete globalThis.window;
});

test("keyboard buttons still work while the gamepad is being used", () => {
  const listeners = {};
  const target = { addEventListener: (type, listener) => { (listeners[type] ??= []).push(listener); } };
  const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { getGamepads: () => [{ ...pad({ axes: [1, 0, 0, 0] }), connected: true }] } });
  globalThis.window = target;
  const input = createInput(target);
  input.poll(1 / 60);
  listeners.keydown.forEach((listener) => listener({ code: "KeyM", preventDefault() {} }));
  const result = input.poll(1 / 60);
  assert.equal(result.map, true);
  assert.equal(result.controls.moveX, 1, "the stick still steers");
  delete globalThis.window;
  Object.defineProperty(globalThis, "navigator", realNavigator);
});

test("typed letters and pasted text arrive once, and N asks for silence", () => {
  const listeners = {};
  const target = { addEventListener: (type, listener) => { (listeners[type] ??= []).push(listener); } };
  globalThis.window = target;
  const input = createInput(target);
  const send = (type, event) => listeners[type].forEach((listener) => listener({ preventDefault() {}, ...event }));
  send("keydown", { code: "KeyN", key: "n" });
  send("keydown", { code: "Digit7", key: "7" });
  send("keyup", { code: "Digit7", key: "7" });
  send("keydown", { code: "Backspace", key: "Backspace" });
  const { written, writing, mute } = input.poll(1 / 60);
  assert.deepEqual([written, writing, mute], [["N", "7", "BACKSPACE"], true, true]);
  send("keyup", { code: "KeyN", key: "n" });
  send("keyup", { code: "Backspace", key: "Backspace" });
  send("keydown", { code: "KeyV", key: "v", ctrlKey: true });
  send("paste", { clipboardData: { getData: () => "ABCD" } });
  const pasting = input.poll(1 / 60);
  assert.deepEqual([pasting.written, pasting.pasted, pasting.mute], [[], "ABCD", false]);
  send("keydown", { code: "KeyC", key: "c", ctrlKey: true });
  const after = input.poll(1 / 60);
  assert.deepEqual([after.pasted, after.copy, after.written], [null, true, []]);
  assert.equal(input.poll(1 / 60).copy, false);
  send("keyup", { code: "KeyV" });
  send("keyup", { code: "KeyC" });
  send("keydown", { code: "KeyV", key: "v", metaKey: true }); // a Mac, where no keyup follows
  input.poll(1 / 60);
  assert.equal(input.poll(1 / 60).writing, false);
  delete globalThis.window;
});

// The real shop, because its buttons differ so much in width.
test("in the shop the stick goes where the eye expects", () => {
  const { createSession, menuItems } = globalThis.PocketMiner;
  const session = createSession({ storage: { getItem: () => null, setItem() {} }, seed: 5 });
  session.screen = "shop";
  session.economy.money = 1000;
  const [left, right, up, down] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const height of [432, 480, 576]) {
    const items = menuItems(session, 768, height);
    const go = (from, [dx, dy]) => moveSelection(items, from, dx, dy);
    const expect = (from, direction, to) => assert.equal(go(from, direction), to, `from ${from} by ${direction} at height ${height}`);
    expect("nextShift", left, "toTitle");
    expect("toTitle", right, "nextShift");
    expect("toTitle", up, "buy:ladders"); // straight up, past the words about the mortgage
    expect("payNext", right, "payAll");
    expect("payAll", left, "payNext");
    expect("payAll", down, "nextShift");
    expect("payNext", down, "nextShift"); // both payments lie above it
    expect("buy:ladders", down, "toTitle");
    expect("toSkills", right, "toBombs"); // the tabs at the top
    expect("toBombs", left, "toSkills");
    expect("buy:speed", up, "toSkills");
    expect("buy:lift", down, "payAll");
    expect("payAll", up, "buy:lift");
    expect("nextShift", up, "payNext"); // the nearer of the two
    expect("nextShift", right, "nextShift");
    expect("buy:boots", right, "buy:boots"); // the end of the shelf, not a jump to the counter
    expect("buy:power", right, "buy:speed");
    expect("buy:power", down, "buy:ladders");
    expect("buy:lift", up, "buy:boots");
    // Nothing is out of reach, wherever you start.
    for (const start of items) {
      const reached = new Set([start.id]);
      for (const id of reached) {
        [left, right, up, down].forEach((direction) => reached.add(go(id, direction)));
      }
      assert.equal(reached.size, items.length, `from ${start.id}`);
    }
  }
});
