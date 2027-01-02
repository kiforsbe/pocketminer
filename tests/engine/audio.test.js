// Browsers refuse sound until a key press or click. The game must know, to say so.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { createAudio } = loadGame();

test("the game knows when the browser keeps it quiet, and when that is over", async () => {
  let allowed = false;
  globalThis.Audio = class {
    paused = true;
    async play() {
      if (!allowed) {
        throw Object.assign(new Error("no"), { name: "NotAllowedError" });
      }
      this.paused = false;
    }
    pause() { this.paused = true; }
  };
  const audio = createAudio({ boing: { src: "boing.wav", volume: 1 } });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  assert.equal(audio.blocked, false);
  audio.play("boing");
  await settle();
  assert.equal(audio.blocked, true);
  allowed = true;
  audio.play("boing");
  await settle();
  assert.equal(audio.blocked, false);
  delete globalThis.Audio;
});

test("sounds fetched ahead come one at a time, and tunes are not asked for before them", async () => {
  const made = [];
  globalThis.Audio = class {
    readyState = 0;
    constructor(src) {
      this.src = src;
      this.listeners = {};
      made.push(this);
    }
    addEventListener(type, call) { this.listeners[type] ??= call; }
  };
  const audio = createAudio({ one: { src: "one.wav", volume: 1 }, two: { src: "two.wav", volume: 1 } });
  const fetched = [];
  globalThis.fetch = async (address) => {
    fetched.push(address);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  };
  globalThis.window = {};
  audio.prefetchMusic(["tune"]);
  assert.equal(fetched.length, 0);
  audio.preload(["two"]);
  assert.equal(fetched.length, 3);
  assert.deepEqual([...new Set(made.map(({ src }) => src))], ["two.wav"]);
  made[0].listeners.error();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual([...new Set(made.map(({ src }) => src))], ["two.wav", "one.wav"]);
  made.at(-4).listeners.canplaythrough();
  delete globalThis.Audio;
  delete globalThis.window;
});
