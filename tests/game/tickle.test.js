// Poking the people behind the counters.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";
import { endShiftWith, memoryStorage, step } from "../helpers/session.js";

const { STEP, TICKLED, agentWords, bailiffWords, chooseInMenu, createSession, keeperWords, showTime, speechTopic, squirm, tickleWords } = loadGame();

const POKE = { menu: { poke: true } };

function inShop(money = 5) {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "play");
  endShiftWith(session, { coal: money });
  chooseInMenu(session, "toShop");
  step(session);
  return session;
}
const wait = (session, seconds) => { for (let time = 0; time < seconds; time += STEP) step(session); };

test("the shopkeeper is ticklish on every page, giggles on, and goes back to business", () => {
  const session = inShop();
  const business = keeperWords(session);
  const before = structuredClone(session.economy);
  const topic = speechTopic(session);
  const said = TICKLED.mole.map(() => {
    step(session, POKE);
    assert.ok(session.sounds.some((sound) => sound === "tickle:mole" || sound === "tickled:mole"));
    wait(session, 0.1);
    assert.notEqual(squirm(session), 0);
    return keeperWords(session);
  });
  assert.deepEqual(said, [...TICKLED.mole]);
  assert.notEqual(speechTopic(session), topic, "so his voice starts again");
  assert.ok(showTime(session) > 0, "the last one is a show");
  step(session, POKE);
  assert.equal(keeperWords(session), TICKLED.mole.at(-1), "and nobody can interrupt it");
  wait(session, 6);
  assert.equal(showTime(session), null);
  assert.equal(keeperWords(session), business);
  assert.deepEqual(session.economy, before, "it costs and earns nothing");
  chooseInMenu(session, "toBombs");
  step(session);
  wait(session, 10);
  step(session, POKE);
  assert.equal(keeperWords(session), TICKLED.mole[0]);
  step(session, { menu: { y: -1 } });
  step(session);
  assert.equal(tickleWords(session), null, "looking at something makes him serious");
});

test("a click on him is a poke, a click beside him is not", () => {
  const session = inShop();
  const click = (x, y) => step(session, { mouse: { x, y, clicked: true, down: true, moved: false } });
  click(740, 60);
  assert.equal(tickleWords(session), null);
  click(110, session.picture.height - 100);
  assert.equal(tickleWords(session), TICKLED.mole[0]);
});

test("the agent and the Bailiff have their own opinion about it", () => {
  const session = inShop(1e6);
  chooseInMenu(session, "payAll");
  step(session);
  step(session, POKE);
  assert.equal(bailiffWords(session), TICKLED.bailiff[0]);
  chooseInMenu(session, "toAgent");
  step(session);
  step(session, POKE);
  assert.equal(agentWords(session), TICKLED.agent[0]);
});

test("agent and Bailiff talk to themselves when nobody chooses, and stop in the end", () => {
  const session = inShop(1e6);
  chooseInMenu(session, "payAll");
  step(session);
  for (const [words, next] of [[bailiffWords, "toAgent"], [agentWords, null]]) {
    const said = new Set();
    const ordinary = words(session);
    for (let second = 0; second < 120; second += 1) {
      wait(session, 1);
      said.add(words(session));
    }
    assert.equal(said.size, 7, [...said].join(" | "));
    assert.equal(words(session), ordinary);
    if (next) {
      chooseInMenu(session, next);
      step(session);
    }
  }
});

test("nobody is poked in the mine", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  step(session, POKE);
  chooseInMenu(session, "play");
  step(session, POKE);
  assert.equal(tickleWords(session), null);
});
