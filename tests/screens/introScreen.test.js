import test from "node:test";
import assert from "node:assert/strict";
import { createIntroScreenController } from "../../src/screens/introScreen.js";

function createIntro() {
  const attributes = new Map([["data-visible", "true"]]);
  globalThis.Element ??= class {};
  globalThis.document = {
    getElementById: (id) => (id === "intro-overlay"
      ? { getAttribute: (name) => attributes.get(name), hasAttribute: (name) => attributes.has(name) }
      : null),
    querySelector: () => null,
  };
  let starts = 0;
  const controller = createIntroScreenController({ onStartAttempt: () => { starts += 1; } });
  return { controller, getStarts: () => starts };
}

test("T is left for the attract demo instead of starting a game, with or without caps lock", () => {
  const { controller, getStarts } = createIntro();
  controller.handleKeydown({ key: "t" });
  controller.handleKeydown({ key: "T" });
  assert.equal(getStarts(), 0);
});

test("other keys still start a game", () => {
  const { controller, getStarts } = createIntro();
  controller.handleKeydown({ key: "g" });
  assert.equal(getStarts(), 1);
});
