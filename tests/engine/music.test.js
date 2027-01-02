// The music player, with a pretended Web Audio that only writes down what was started when.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { createMusic } = loadGame();
const LENGTHS = { intro: 5, loop: 16, outro: 8 };

function pretendBrowser() {
  const started = [];
  const clock = { now: 10 };
  const param = () => ({ value: 1, setValueAtTime(value) { this.value = value; }, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(value) { this.value = value; } });
  class AudioContext {
    state = "running";
    destination = {};
    get currentTime() { return clock.now; }
    createGain() { return { gain: param(), connect() {} }; }
    createBufferSource() {
      const node = { playbackRate: param(), loop: false, connect() {}, start(at, place = 0) { this.from = at; this.place = place; started.push(this); }, stop(at = 0) { this.until = at; } };
      return node;
    }
    async decodeAudioData(bytes) { const part = new TextDecoder().decode(bytes); return { part, duration: LENGTHS[part] }; }
    resume() {}
    suspend() {}
  }
  const asked = [];
  globalThis.AudioContext = AudioContext;
  globalThis.window = { addEventListener() {} };
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.fetch = async (address) => {
    asked.push(address);
    return { ok: !address.includes("missing"), arrayBuffer: async () => new TextEncoder().encode(address.match(/-(\w+)\.mp3$/)[1]).buffer };
  };
  return { started, clock, asked };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test("a tune is its intro and then, to the sample, its loop", async () => {
  const { started } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  music.play("one");
  await settle();
  assert.deepEqual(started.map((node) => [node.buffer.part, node.loop]), [["intro", false], ["loop", true]]);
  assert.equal(started[1].from, started[0].from + LENGTHS.intro);
  assert.deepEqual(music.lengthOf("one"), { intro: LENGTHS.intro, loop: LENGTHS.loop });
  assert.equal(music.lengthOf("two"), null);
});

test("names with spaces are found, and a tune that failed is asked for again", async () => {
  const { started, asked } = pretendBrowser();
  const music = createMusic();
  music.play("Some missing tune");
  await settle();
  assert.equal(started.length, 0, "silence, and nothing breaks");
  assert.ok(asked.includes("assets/music/Some%20missing%20tune-loop.mp3"));
  music.play("one");
  await settle();
  music.play("Some missing tune");
  await settle();
  assert.equal(asked.filter((address) => address.includes("missing")).length, 6);
});

test("a tune that did not load is asked for again after a while, less and less often", async () => {
  const { started, asked, clock } = pretendBrowser();
  const music = createMusic();
  const real = globalThis.fetch;
  globalThis.fetch = async (address) => { asked.push(address); throw new Error("no network"); };
  const wait = async (seconds) => { clock.now += seconds; music.play("one"); music.play("one"); await settle(); };
  await wait(0);
  await wait(1);
  assert.equal(asked.length, 3, "not in every frame");
  await wait(5);
  assert.equal(asked.length, 6);
  await wait(5);
  assert.equal(asked.length, 6, "the second pause is longer");
  globalThis.fetch = real;
  await wait(6);
  assert.deepEqual(started.map((node) => node.buffer.part), ["intro", "loop"]);
});

test("there and back while tunes still load starts nothing twice", async () => {
  const { started } = pretendBrowser();
  const music = createMusic();
  ["one", "two", "one"].forEach((name) => music.play(name));
  await settle();
  assert.equal(started.length, 2, "one intro and one loop");
  music.play("three");
  music.play("one");
  await settle();
  assert.equal(started.length, 2, "it never stopped");
  assert.equal(started[1].until, undefined);
});

test("when the siren comes during the intro, the loop moves along", async () => {
  const { started, clock } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  await settle();
  const [intro] = started;
  clock.now = intro.from + 1;
  music.play("one", { rate: 2 });
  assert.equal(started.at(-1).from, clock.now + (LENGTHS.intro - 1) / 2);
  assert.equal(started[1].until, 0, "the loop planned first is called off");
});

test("changing tunes fades the old one out; a calm change plays its outro first", async () => {
  const { started, clock } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  await settle();
  clock.now += 20;
  music.play("two");
  await settle();
  assert.ok(started[1].until > clock.now && started[1].until < clock.now + 2);
  assert.equal(started.length, 4, "no outro in the menus");
  clock.now += 20;
  music.play("three", { calm: true });
  await settle();
  assert.deepEqual(started.slice(4).map((node) => node.buffer.part), ["outro", "intro", "loop"]);
  assert.ok(started[5].from > clock.now + 1);
});

test("a tune that is no longer wanted when it has loaded never starts", async () => {
  const { started } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  music.play("two");
  await settle();
  assert.equal(started.length, 2);
});

test("at a seam the loop is played to its end, then its outro, then the next tune", async () => {
  const { started, clock } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  await settle();
  const loop = started[1];
  clock.now = loop.from + LENGTHS.loop * 2 + 3; // in the third round
  music.play("two", { calm: true, seam: true });
  await settle();
  const end = loop.from + LENGTHS.loop * 3;
  const [outro, intro] = started.slice(2);
  assert.equal(loop.until, end);
  assert.deepEqual([outro.buffer.part, outro.from], ["outro", end]);
  assert.equal(intro.buffer.part, "intro");
  assert.ok(intro.from > end);
});

test("when something else is wanted before the seam, the old tune leaves at once", async () => {
  const { started, clock } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  await settle();
  const loop = started[1];
  clock.now = loop.from + 3;
  music.play("two", { calm: true, seam: true });
  await settle();
  const [outro, intro] = started.slice(2);
  music.play("boss");
  await settle();
  assert.ok(loop.until < clock.now + 2 && intro.until < clock.now + 2);
  assert.equal(outro.until, 0);
  music.play("two", { calm: true, seam: true });
  await settle();
  const count = started.length;
  music.play("two", { rate: 1.2 }); // the siren sounds while "boss" finishes its loop
  await settle();
  assert.ok(started.length > count);
  assert.equal(started.at(-1).playbackRate.value, 1.2);
});

test("a tune goes on where it was left", async () => {
  const { started, clock } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  await settle();
  clock.now = started[1].from + LENGTHS.loop + 6;
  music.play("menu");
  await settle();
  clock.now += 30;
  music.play("one", { resume: true });
  await settle();
  const again = started.at(-1);
  assert.deepEqual([again.buffer.part, again.loop], ["loop", true]);
  assert.ok(Math.abs(again.place - 6) < 0.01);
});

test("a fight fades into the loop and out of it, without intro and outro, and the tune before goes on", async () => {
  const { started, clock } = pretendBrowser();
  const music = createMusic();
  music.play("one");
  await settle();
  clock.now = started[1].from + 6;
  music.play("boss", { loopOnly: true });
  await settle();
  const fight = started[2];
  assert.deepEqual([fight.buffer.part, fight.loop, fight.place, started.length], ["loop", true, 0, 3]);
  assert.ok(fight.from < started[1].until, "both are heard for a moment");
  clock.now += 40;
  music.play("one", { calm: true, resume: true, seam: true });
  await settle();
  const after = started[3];
  assert.equal(started.length, 4, "no outro");
  assert.equal(after.buffer.part, "loop");
  assert.ok(Math.abs(after.place - 6) < 0.01);
  assert.ok(fight.until > after.from && fight.until < clock.now + 3, "it does not finish its round first");
});

test("the siren may sound in the moment a fight begins, and while the browser still holds the clock", async () => {
  const { started } = pretendBrowser(); // its clock stands still
  const music = createMusic();
  music.play("boss", { loopOnly: true });
  await settle();
  music.play("boss", { loopOnly: true, rate: 1.2 });
  assert.equal(started.length, 1);
  assert.equal(started[0].playbackRate.value, 1.2);
});

test("a tune fetched ahead is not fetched again when it is played", async () => {
  const { started, asked } = pretendBrowser();
  const music = createMusic();
  music.prefetch(["one", "Some missing tune"]);
  await settle();
  assert.equal(started.length, 0, "only fetched");
  assert.equal(asked.filter((address) => address.includes("/one-")).length, 3);
  music.play("one");
  await settle();
  assert.equal(asked.filter((address) => address.includes("/one-")).length, 3);
  assert.equal(started.length, 2);
});

test("a tune that came damaged is fetched anew", async () => {
  const { asked } = pretendBrowser();
  let damaged = true;
  globalThis.AudioContext.prototype.decodeAudioData = async () => {
    if (damaged) {
      throw new Error("not a tune");
    }
    return { duration: 1 };
  };
  const music = createMusic();
  music.play("one");
  await settle();
  damaged = false;
  music.play(null);
  music.play("one");
  await settle();
  assert.equal(asked.filter((address) => address.includes("/one-")).length, 6);
});

test("a page opened as a file fetches nothing ahead, and only a few tunes are kept", async () => {
  const { asked } = pretendBrowser();
  globalThis.window.location = { protocol: "file:" };
  createMusic().prefetch(["one"]);
  assert.equal(asked.length, 0);
  delete globalThis.window.location;
  const music = createMusic();
  music.prefetch(["a", "b", "c", "d", "e", "f", "g"]);
  music.prefetch(["g", "a"]);
  assert.equal(asked.length, 8 * 3, "the first one was let go of, the last one not");
});
