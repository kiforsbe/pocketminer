import test from "node:test";
import assert from "node:assert/strict";
import { showStartupError } from "../../src/screens/startupError.js";

test("a startup failure reveals the message with its cause", () => {
  const panel = { hidden: true };
  const detail = { textContent: "" };
  globalThis.document = {
    getElementById: (id) => ({ "startup-error": panel, "startup-error-detail": detail })[id] ?? null,
  };
  showStartupError(new Error("Failed to load image: ./assets/tiles/terrain-atlas.png"));
  assert.equal(panel.hidden, false);
  assert.equal(detail.textContent, "Failed to load image: ./assets/tiles/terrain-atlas.png");
});
