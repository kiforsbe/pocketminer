// How loud music and sounds are, and the key that silences both.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";
import { memoryStorage, step } from "../helpers/session.js";

const { MOST_VOLUME, SLIDER, SOUNDS, USUAL_VOLUME, chooseInMenu, createFeedback, createSession, menuItems } = loadGame();
const atOptions = (storage = memoryStorage()) => { const session = createSession({ storage, seed: 5 }); chooseInMenu(session, "options"); step(session); return session; };

function heardIn(session) {
  const audio = { settings: {}, play() {}, playMusic() {}, duckMusic() {}, stop() {}, speak() {}, hush() {} };
  createFeedback(audio).update(session, null, 1 / 60);
  return audio.settings;
}

test("left and right turn a slider, not further than its ends, and it is kept", () => {
  const storage = memoryStorage();
  const session = atOptions(storage);
  session.selected = "volume:music";
  for (let turn = 0; turn < 12; turn += 1) {
    step(session, { menu: { x: -1 } });
  }
  assert.equal(session.settings.music, 0);
  assert.equal(session.settings.sound, MOST_VOLUME, "the other one stays");
  assert.equal(session.selected, "volume:music");
  step(session, { menu: { x: 1 } });
  assert.equal(createSession({ storage }).settings.music, 1);
});

test("a slider can be dragged with the mouse", () => {
  const session = atOptions();
  const { width, height } = session.picture;
  const slider = menuItems(session, width, height).find(({ id }) => id === "volume:sound");
  const right = slider.x + slider.width - SLIDER.right;
  const mouse = (x, more) => ({ x, y: slider.y + 5, moved: true, down: true, clicked: false, ...more });
  step(session, { mouse: mouse(right, { clicked: true }) });
  assert.equal(session.settings.sound, MOST_VOLUME);
  step(session, { mouse: mouse(right - SLIDER.width / 2) });
  assert.equal(session.settings.sound, MOST_VOLUME / 2);
  step(session, { mouse: mouse(slider.x + 4) });
  assert.equal(session.settings.sound, 0);
});

test("a new game starts with music as loud as it was made, and sounds a little above it", () => {
  const session = atOptions();
  assert.deepEqual([session.settings.music, session.settings.sound], [USUAL_VOLUME, MOST_VOLUME]);
  const { music, sound } = heardIn(session);
  assert.equal(music, 1);
  assert.ok(sound > 1 && Object.values(SOUNDS).every(({ volume }) => volume * sound <= 1), "no sound hits the ceiling");
});

test("the old on and off become the starting volume and silence", () => {
  const storage = memoryStorage();
  storage.setItem("pocket-miner-settings", JSON.stringify({ music: true, sound: false }));
  const { settings } = createSession({ storage });
  assert.deepEqual([settings.music, settings.sound], [USUAL_VOLUME, 0]);
  storage.setItem("pocket-miner-settings", JSON.stringify({ sound: true }));
  assert.equal(createSession({ storage }).settings.sound, MOST_VOLUME);
});

test("one key silences everything, leaves the sliders alone, and turning one brings sound back", () => {
  const session = atOptions();
  step(session, { mute: true });
  assert.deepEqual(heardIn(session), { sound: 0, music: 0 });
  assert.equal(session.settings.music, USUAL_VOLUME);
  step(session, { mute: true });
  assert.ok(heardIn(session).music > 0);
  step(session, { mute: true });
  session.selected = "volume:music";
  step(session, { menu: { x: -1 } });
  assert.ok(heardIn(session).music > 0);
});
