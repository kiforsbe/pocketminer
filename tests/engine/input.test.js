import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { readGamepad, createMenuRepeat, moveSelection } = loadGame();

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
