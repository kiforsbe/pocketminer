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
