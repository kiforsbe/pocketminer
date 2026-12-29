// The view should feel calm: still while he works, gliding when he moves on.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { Mine, NO_CONTROLS, STEP, createBetween, createCamera, createEconomy, createShift, createSnap, updateShift } = loadGame();

// Plays with the given controls and returns where the view was after every step.
function film(seconds, controls) {
  const shift = createShift({ mine: new Mine({ seed: 5 }), economy: createEconomy(), seed: 1 });
  const camera = createCamera(shift.miner);
  return Array.from({ length: Math.round(seconds / STEP) }, (_, step) => {
    updateShift(shift, { ...NO_CONTROLS, ...controls(step * STEP) });
    camera.follow(shift.miner, STEP);
    return { ...camera.position, miner: { ...shift.miner.position } };
  });
}
const steps = (path, axis) => path.slice(1).map((point, index) => point[axis] - path[index][axis]);
const turns = (path, axis) => {
  const moving = steps(path, axis).filter((step) => Math.abs(step) > 0.05);
  return moving.slice(1).filter((step, index) => Math.sign(step) !== Math.sign(moving[index])).length;
};

test("turning, aiming and hopping on the spot do not move the view", () => {
  const path = film(3, (time) => ({ dig: true, aimX: Math.floor(time * 2) % 2 ? 1 : -1, aimY: Math.floor(time) % 2 ? -1 : 0, jump: time % 1 < 0.2 }));
  assert.ok(Math.max(...steps(path, "x").map(Math.abs)) < 0.1);
  assert.ok(Math.max(...steps(path, "y").map(Math.abs)) < 0.1);
});

test("digging a tunnel lets the view glide one way, without jerks", () => {
  const path = film(12, () => ({ moveX: 1, dig: true }));
  assert.ok(path.at(-1).miner.x - path[0].miner.x > 60, "he did get somewhere");
  assert.equal(turns(path, "x"), 0);
  const speeds = steps(path, "x");
  const jerk = Math.max(...speeds.slice(1).map((speed, index) => Math.abs(speed - speeds[index])));
  assert.ok(jerk < 0.12, `speed changed by ${jerk.toFixed(2)} pixels per step`);
});

test("he never gets far from the middle, also when riding the lift", () => {
  for (const point of film(4, () => ({ moveY: -1 }))) {
    assert.ok(Math.abs(point.y - point.miner.y - 13) < 110);
  }
});

test("the miner does not wobble against the picture while the view follows him", () => {
  const snap = createSnap();
  const places = new Set();
  for (let step = 0; step < 200; step += 1) {
    const miner = 1000.3 + step * 1.533;
    places.add(Math.round(miner) - snap(miner - 317.45, miner));
  }
  assert.equal(places.size, 1);
});

test("the view stands still while he walks inside the calm box, and never steps back", () => {
  const still = createSnap();
  const views = Array.from({ length: 60 }, (_, step) => still(700.4, 1000.3 + step * 0.53));
  assert.equal(new Set(views).size, 1);
  const gliding = createSnap();
  let last = -Infinity;
  for (let step = 0; step < 200; step += 1) {
    const view = gliding(700.4 + step * 0.4, 1000.3 + step * 0.9);
    assert.ok(view >= last);
    last = view;
  }
});

test("between two steps things are drawn on the way from the old place to the new", () => {
  const thing = { position: { x: 10, y: 0 } };
  const between = createBetween();
  between.remember([thing]);
  thing.position.x = 20;
  between.show([thing], 0.25);
  assert.equal(thing.position.x, 12.5);
  between.restore();
  assert.equal(thing.position.x, 20);
  thing.position.x = 500; // a jump this far is not a movement
  between.show([thing], 0.25);
  assert.equal(thing.position.x, 500);
  between.restore();
});
