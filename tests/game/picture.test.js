// The page with the settings for the picture: how it is reached, left, and kept.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";
import { memoryStorage, step } from "../helpers/session.js";

const { CHOICES, chooseInMenu, createFeedback, createSession, menuItems } = loadGame();
const atOptions = (storage = memoryStorage()) => { const session = createSession({ storage, seed: 5 }); chooseInMenu(session, "options"); step(session); return session; };
const atPicture = (storage) => { const session = atOptions(storage); chooseInMenu(session, "toPicture"); step(session); return session; };

test("it starts without an old screen, with sharp pixels and with effects", () => {
  const { settings } = createSession({ storage: memoryStorage() });
  assert.deepEqual([settings.monitor, settings.edges, settings.effects], [0, 0, true]);
});

test("left and right choose a word and stop at the ends, and it is kept", () => {
  const storage = memoryStorage();
  const session = atPicture(storage);
  session.selected = "turn:monitor";
  for (let turn = 0; turn < 6; turn += 1) {
    step(session, { menu: { x: 1 } });
  }
  assert.equal(session.selected, "turn:monitor");
  assert.equal(CHOICES.monitor[session.settings.monitor], "Strong");
  step(session, { menu: { x: -1 } });
  assert.equal(CHOICES.monitor[createSession({ storage }).settings.monitor], "Medium");
});

test("pressing the button goes round all words", () => {
  const session = atPicture();
  const seen = CHOICES.monitor.map(() => { chooseInMenu(session, "turn:monitor"); return session.settings.monitor; });
  assert.deepEqual(seen, [1, 2, 3, 0]);
});

test("nonsense in the saved settings becomes the usual look", () => {
  for (const nonsense of [9, -1, 1.5, "Strong", null, true]) {
    const storage = memoryStorage();
    storage.setItem("pocket-miner-settings", JSON.stringify({ monitor: nonsense, edges: nonsense }));
    const { monitor, edges } = createSession({ storage }).settings;
    assert.deepEqual([monitor, edges], [0, 0], String(nonsense));
  }
});

test("only an old screen has a kind", () => {
  const session = atPicture();
  chooseInMenu(session, "turn:tube");
  assert.equal(session.settings.tube, 0);
  chooseInMenu(session, "turn:monitor");
  chooseInMenu(session, "turn:tube");
  assert.equal(CHOICES.tube[session.settings.tube], "Television");
});

test("without a graphics card the menu says so, and keeps what was chosen", () => {
  const session = atPicture();
  session.settings.monitor = 2;
  session.picture.isPlain = true;
  const items = menuItems(session, 768, 432);
  assert.equal(items.find(({ id }) => id === "turn:monitor").choice, "Not here");
  session.selected = "turn:monitor";
  step(session, { menu: { x: 1 } });
  chooseInMenu(session, "turn:monitor");
  chooseInMenu(session, "toggle:effects");
  assert.deepEqual([session.settings.monitor, session.settings.effects], [2, true]);
  chooseInMenu(session, "turn:edges");
  assert.equal(session.settings.edges, 1, "soft edges need no graphics card");
});

test("back leads to where it was opened, with that button chosen", () => {
  const fromOptions = atPicture();
  step(fromOptions, { menu: { back: true } });
  assert.deepEqual([fromOptions.screen, fromOptions.selected], ["options", "toPicture"]);

  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "newGame");
  step(session);
  step(session, { pause: true });
  const { timeLeft } = session.shift;
  chooseInMenu(session, "toPicture");
  step(session);
  assert.equal(session.screen, "picture");
  step(session, { menu: { back: true } });
  assert.deepEqual([session.screen, session.selected], ["pause", "toPicture"]);
  assert.equal(session.shift.timeLeft, timeLeft, "the clock stood still");
});

test("in a break the tune of the mine goes on softly; in the options it is that of the title", () => {
  const played = [];
  let level = 1;
  const audio = { settings: {}, play() {}, playMusic: (name) => played.push(name), prefetchMusic() {}, duckMusic: (part) => { level = part; }, stop() {}, speak() {}, hush() {}, silence() {}, lengthOf: () => 60 };
  createFeedback(audio).update(atPicture(), null, 1 / 60);
  assert.deepEqual([played.at(-1), level], ["Pocket Miner Theme", 1]);

  const session = createSession({ storage: memoryStorage(), seed: 5 });
  const feedback = createFeedback(audio);
  chooseInMenu(session, "newGame");
  step(session);
  feedback.update(session, null, 1 / 60);
  const tune = played.at(-1);
  step(session, { pause: true });
  chooseInMenu(session, "toPicture");
  feedback.update(session, null, 1 / 60);
  assert.equal(played.at(-1), tune);
  assert.ok(level < 1);
});
