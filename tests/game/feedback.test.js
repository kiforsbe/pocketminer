import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { BOSS_MUSIC, LAYERS, REGIONS, STEP, createFeedback, createSession, updateSession } = loadGame();
const NOTHING = { controls: { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, menu: { x: 0, y: 0 } };

// Writes down what would have been heard.
function fakeAudio() {
  const heard = [];
  const audio = { settings: {}, heard, music: null, spoken: 0, quiet: 0, speak: () => { audio.spoken += 1; }, hush: () => { audio.quiet += 1; }, play: (name, options = {}) => heard.push({ name, ...options }), stop() {}, duckMusic() {}, prefetchMusic(names) { audio.ahead = names; }, playMusic: (name, options = {}) => { audio.music = { name, rate: 1, ...options }; } };
  return audio;
}

function shiftSession() {
  const session = createSession({ storage: { getItem: () => null, setItem() {} }, seed: 5 });
  session.screen = "title";
  updateSession(session, { ...NOTHING, menu: { x: 0, y: 0, confirm: true } });
  assert.equal(session.screen, "shift");
  session.sounds = [];
  return session;
}

test("ore picked up in a row climbs in pitch, and starts over after a pause", () => {
  const audio = fakeAudio();
  const feedback = createFeedback(audio);
  const session = shiftSession();
  const pickUp = () => {
    session.events = [{ type: "collect", ore: "coal", x: 0, y: 0, full: false }];
    feedback.update(session, null, STEP);
    return audio.heard.at(-1).rate;
  };
  const [first, second, third] = [pickUp(), pickUp(), pickUp()];
  assert.ok(first < second && second < third);
  session.events = [];
  feedback.update(session, null, 5);
  assert.equal(pickUp(), first);
});

test("the music of the layer plays, faster once the siren is on", () => {
  const audio = fakeAudio();
  const feedback = createFeedback(audio);
  const session = shiftSession();
  feedback.update(session, null, STEP);
  const { name, ...how } = audio.music;
  assert.ok(REGIONS.grassland.tunes[0].includes(name));
  assert.deepEqual(how, { rate: 1, calm: false, resume: false, seam: false });
  session.shift.timeLeft = 5;
  feedback.update(session, null, STEP);
  assert.ok(audio.music.rate > 1);
});

test("every boss has his own tune, and one with two changes it from shift to shift, not during a fight", () => {
  const audio = fakeAudio();
  const feedback = createFeedback(audio);
  const heard = [0, 1].map(() => {
    const session = shiftSession();
    feedback.update(session, null, STEP);
    const { boss } = session.shift.entities.with("boss").find((entity) => entity.boss.layer === 0);
    boss.mood = "walking";
    feedback.update(session, null, STEP);
    const { name, loopOnly } = audio.music;
    assert.ok(loopOnly && BOSS_MUSIC[0].includes(name), name);
    boss.mood = "asleep";
    feedback.update(session, null, STEP);
    assert.ok(REGIONS.grassland.tunes[0].includes(audio.music.name), "the tune of the layer comes back");
    boss.mood = "leaping";
    feedback.update(session, null, STEP);
    assert.equal(audio.music.name, name);
    return name;
  });
  assert.notEqual(heard[0], heard[1]);
  assert.equal(BOSS_MUSIC.length, LAYERS.length);
});

test("the controller stays still when vibration is off", () => {
  let shakes = 0;
  const gamepad = { vibrationActuator: { playEffect: async () => { shakes += 1; } } };
  const feedback = createFeedback(fakeAudio());
  const session = shiftSession();
  session.events = [{ type: "siren" }];
  session.settings.vibration = false;
  feedback.update(session, gamepad, STEP);
  assert.equal(shakes, 0);
  session.settings.vibration = true;
  feedback.update(session, gamepad, STEP);
  assert.equal(shakes, 1);
});

test("the shopkeeper talks once per choice and stops when you leave", () => {
  const audio = fakeAudio();
  const feedback = createFeedback(audio);
  const session = shiftSession();
  session.events = [];
  const look = (screen, selected) => {
    Object.assign(session, { screen, selected });
    feedback.update(session, null, STEP);
    feedback.update(session, null, STEP);
  };
  look("shop", "buy:power");
  assert.equal(audio.spoken, 1);
  look("shop", "buy:bag");
  assert.equal(audio.spoken, 2);
  look("title", "play");
  assert.equal(audio.quiet, 1);
});

test("the music changes only well inside another layer, and the same on the way back", () => {
  const audio = fakeAudio();
  const feedback = createFeedback(audio);
  const session = shiftSession();
  const [first, second] = [0, 1]; // layers
  const border = LAYERS[0].toRow;
  const stayAt = (row, seconds = 4) => {
    session.shift.miner.position.y = row * 32;
    for (let time = 0; time < seconds; time += STEP) {
      feedback.update(session, null, STEP);
    }
    return REGIONS.grassland.tunes.findIndex((tunes) => tunes.includes(audio.music.name));
  };
  assert.equal(stayAt(border - 1), first);
  assert.equal(stayAt(border + 3, 20), first); // over the line, however long
  assert.equal(stayAt(border + 6, 1), first); // deep enough, but only passing
  assert.equal(stayAt(border + 3), first);
  assert.equal(stayAt(border + 6), second);
  assert.equal(stayAt(border - 4, 20), second);
  assert.equal(stayAt(border - 7), first);
});

test("the tunes likely next are fetched ahead, once for each change", () => {
  const audio = fakeAudio();
  let asked = 0;
  audio.prefetchMusic = (names) => {
    audio.ahead = names;
    asked += 1;
  };
  audio.settings.music = 1;
  const feedback = createFeedback(audio);
  const session = shiftSession();
  feedback.update(session, null, STEP);
  feedback.update(session, null, STEP);
  assert.equal(asked, 1);
  const [boss, layerTune, slip, shop] = audio.ahead;
  assert.ok(BOSS_MUSIC[0].includes(boss), boss);
  assert.ok(REGIONS.grassland.tunes[1].includes(layerTune), layerTune);
  assert.deepEqual([slip, shop], ["Pickaxe_Waltz", "Underground_Hearth"]);
  // What was fetched for the fight and the next layer is what is played there.
  const entity = session.shift.entities.with("boss").find(({ boss: one }) => one.layer === 0);
  entity.boss.mood = "walking";
  feedback.update(session, null, STEP);
  assert.equal(audio.music.name, boss);
});

test("after a menu it is the tune that will be heard first in the mine", () => {
  for (let time = 0; time < 8; time += 1) {
    const audio = fakeAudio();
    audio.settings.music = 1;
    const feedback = createFeedback(audio);
    const session = createSession({ storage: { getItem: () => null, setItem() {} }, seed: 5 });
    session.screen = "title";
    feedback.update(session, null, STEP);
    const told = audio.ahead[1];
    updateSession(session, { ...NOTHING, menu: { x: 0, y: 0, confirm: true } });
    feedback.update(session, null, STEP);
    assert.equal(audio.music.name, told);
  }
});
