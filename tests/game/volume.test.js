// How loud music and sounds are, and the key that silences both.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";
import { memoryStorage, step } from "../helpers/session.js";

const { MOST_VOLUME, SLIDER, SOUNDS, USUAL_VOLUME, chooseInMenu, createFeedback, createSession, menuItems } = loadGame();
const atOptions = (storage = memoryStorage()) => { const session = createSession({ storage, seed: 5 }); chooseInMenu(session, "options"); step(session); return session; };

function heardIn(session) {
  const audio = { settings: {}, play() {}, playMusic() {}, prefetchMusic() {}, duckMusic() {}, stop() {}, speak() {}, hush() {}, silence() {} };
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
  assert.equal(session.settings.sound, USUAL_VOLUME, "the other one stays");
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

test("a new game starts with sounds as loud as they were made, and quieter music", () => {
  const session = atOptions();
  assert.deepEqual([session.settings.music, session.settings.sound], [6, USUAL_VOLUME]);
  const { music, sound } = heardIn(session);
  assert.equal(sound, 1);
  assert.ok(music > 0.5 && music < 0.8, `${music}`);
  session.settings.sound = MOST_VOLUME;
  assert.ok(Object.values(SOUNDS).every(({ volume }) => volume * heardIn(session).sound <= 1), "even at the top no sound hits the ceiling");
});

test("only a click takes hold of a slider, and then no other one moves", () => {
  const session = atOptions();
  const { width, height } = session.picture;
  const [music, sound] = ["volume:music", "volume:sound"].map((id) => menuItems(session, width, height).find((item) => item.id === id));
  const x = music.x + music.width - SLIDER.right;
  const mouse = (y, more) => ({ x, y, moved: true, down: true, clicked: false, ...more });
  step(session, { mouse: mouse(music.y + 5) }); // held since before, for digging
  assert.equal(session.settings.music, 6);
  step(session, { mouse: mouse(music.y + 5, { clicked: true }) });
  step(session, { mouse: { ...mouse(sound.y + 5), x: x - SLIDER.width / 2 } });
  assert.deepEqual([session.settings.music, session.settings.sound], [MOST_VOLUME / 2, USUAL_VOLUME]);
  step(session, { mouse: mouse(sound.y + 5, { down: false }) });
  step(session, { mouse: mouse(music.y + 5) });
  assert.equal(session.settings.music, MOST_VOLUME / 2, "let go");
});

test("muting also cuts off what has begun, once", () => {
  let cuts = 0;
  const audio = { settings: {}, silence() { cuts += 1; }, play() {}, playMusic() {}, prefetchMusic() {}, duckMusic() {}, stop() {}, speak() {}, hush() {} };
  const feedback = createFeedback(audio);
  const session = atOptions();
  feedback.update(session, null, 1 / 60);
  session.muted = true;
  feedback.update(session, null, 1 / 60);
  feedback.update(session, null, 1 / 60);
  assert.equal(cuts, 1);
});

test("the old on and off become the starting volume and silence", () => {
  const storage = memoryStorage();
  storage.setItem("pocket-miner-settings", JSON.stringify({ music: true, sound: false }));
  const { settings } = createSession({ storage });
  assert.deepEqual([settings.music, settings.sound], [6, 0]);
  storage.setItem("pocket-miner-settings", JSON.stringify({ sound: true }));
  assert.equal(createSession({ storage }).settings.sound, USUAL_VOLUME);
});

test("one key silences everything, leaves the sliders alone, and turning one brings sound back", () => {
  const session = atOptions();
  step(session, { mute: true });
  assert.deepEqual(heardIn(session), { sound: 0, music: 0 });
  assert.equal(session.settings.music, 6);
  step(session, { mute: true });
  assert.ok(heardIn(session).music > 0);
  step(session, { mute: true });
  session.selected = "volume:music";
  step(session, { menu: { x: -1 } });
  assert.ok(heardIn(session).music > 0);
});
