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
      const node = { playbackRate: param(), loop: false, connect() {}, start(at) { this.from = at; started.push(this); }, stop(at = 0) { this.until = at; } };
      return node;
    }
    async decodeAudioData(bytes) { const part = new TextDecoder().decode(bytes); return { part, duration: LENGTHS[part] }; }
    resume() {}
    suspend() {}
  }
  const packed = Object.fromEntries(Object.keys(LENGTHS).map((part) => [part, btoa(part)]));
  globalThis.AudioContext = AudioContext;
  globalThis.window = { addEventListener() {} };
  globalThis.document = {
    hidden: false, addEventListener() {}, createElement: () => ({}),
    head: { append(script) { (globalThis.PocketMiner.packedMusic ??= {})[script.src.match(/music\/(.*)\.js/)[1]] = packed; queueMicrotask(script.onload); } },
  };
  return { started, clock };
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
