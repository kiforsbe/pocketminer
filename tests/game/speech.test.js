// The mole's mumbling follows the words he says.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { lettersSaid, mouthOpen, speechPlan } = loadGame();

test("there is about one grunt per syllable, low as a mole", () => {
  const { grunts } = speechPlan("Hit it. But more.");
  assert.equal(grunts.length, 4); // hit, it, but, more
  for (const { pitch } of grunts) {
    assert.ok(pitch > 70 && pitch < 200, `${pitch} Hz`);
  }
});

test("the same line always sounds the same, different lines differ", () => {
  assert.deepEqual(speechPlan("Coffee, mostly."), speechPlan("Coffee, mostly."));
  assert.notDeepEqual(speechPlan("Going down?").grunts.map((grunt) => grunt.pitch), speechPlan("Going down.").grunts.map((grunt) => grunt.pitch));
});

test("grunts do not overlap, sentences start with a snuffle, and pauses follow full stops", () => {
  const { grunts, snuffles, seconds } = speechPlan("Hit it. But more.");
  for (let index = 1; index < grunts.length; index += 1) {
    assert.ok(grunts[index].at >= grunts[index - 1].at + grunts[index - 1].seconds - 0.001);
  }
  assert.equal(snuffles.length, 2);
  assert.ok(grunts[2].at - grunts[1].at > grunts[1].at - grunts[0].at + 0.1);
  assert.ok(seconds < 2);
});

test("letters appear one after another and the mouth moves only while he talks", () => {
  const text = "Deeper pockets, literally.";
  assert.equal(lettersSaid(text, 0), 0);
  assert.ok(lettersSaid(text, 0.4) > 3 && lettersSaid(text, 0.4) < text.length);
  assert.equal(lettersSaid(text, 30), text.length);
  const { grunts } = speechPlan(text);
  assert.equal(mouthOpen(text, grunts[0].at + 0.01), true);
  assert.equal(mouthOpen(text, 30), false);
});
