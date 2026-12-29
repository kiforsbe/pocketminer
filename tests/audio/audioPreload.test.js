import test from "node:test";
import assert from "node:assert/strict";
import { AudioManager } from "../../src/audio/audio.js";

class FakeAudioContext {
  destination = {};

  createGain() {
    return { gain: { value: 0 }, connect() {} };
  }

  async decodeAudioData(arrayBuffer) {
    if (arrayBuffer.byteLength === 0) {
      throw new Error("Unable to decode audio data");
    }
    return { duration: arrayBuffer.byteLength };
  }
}

const RESPONSES = {
  "good.wav": () => new Response(new Uint8Array(3)),
  "missing.wav": () => new Response("<h1>Not found</h1>", { status: 404 }),
  "corrupt.wav": () => new Response(new Uint8Array(0)),
  "offline.wav": () => { throw new TypeError("Failed to fetch"); },
};

async function preload(t, sources, windowStub = { AudioContext: FakeAudioContext }) {
  const warn = t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async (src) => RESPONSES[src]());
  globalThis.window = windowStub;
  const audio = new AudioManager();
  await audio.preload(sources.map((src) => ({ id: src, src })));
  return { audio, warnings: warn.mock.calls.map((call) => call.arguments.join(" ")) };
}

for (const failing of ["missing.wav", "corrupt.wav", "offline.wav"]) {
  test(`${failing} is skipped with a warning and the other sounds still load`, async (t) => {
    const { audio, warnings } = await preload(t, [failing, "good.wav"]);
    assert.equal(audio.ready, true);
    assert.equal(audio.getBufferDuration("good.wav"), 3);
    assert.equal(audio.getBufferDuration(failing), 0);
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes(failing));
  });
}

test("a browser without Web Audio runs silently instead of failing", async (t) => {
  const { audio } = await preload(t, ["good.wav"], {});
  await audio.unlock();
  audio.playSound("good.wav");
  assert.equal(audio.playMusicSegment("good.wav"), null);
  assert.equal(audio.ready, false);
});
