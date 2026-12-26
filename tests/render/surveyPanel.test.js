import test from "node:test";
import assert from "node:assert/strict";
import { TILE_SIZE, TILE_TYPES } from "../../src/core/tile.js";
import { World } from "../../src/core/world.js";
import { RendererUiSubsystem } from "../../src/render/rendererUiSubsystem.js";

function createElement() {
  const attributes = new Map();
  return {
    textContent: "",
    getAttribute: (name) => attributes.get(name) ?? null,
    setAttribute: (name, value) => attributes.set(name, value),
    addEventListener: () => {},
    replaceChildren: () => {},
    append: () => {},
  };
}

function getYieldText(luck) {
  const elements = new Map();
  globalThis.document = {
    getElementById: (id) => {
      if (!elements.has(id)) {
        elements.set(id, createElement());
      }
      return elements.get(id);
    },
    createElement,
  };
  const world = new World({ seed: 42 });
  const row = world.surfaceRow + 5;
  world.getTile(10, row).setType(TILE_TYPES.COAL);
  const ui = new RendererUiSubsystem({ world }, { paintIcon: () => {} });
  const player = {
    getCenter: () => ({ x: 10 * TILE_SIZE, y: row * TILE_SIZE }),
    progress: { bonuses: { luck } },
  };
  ui.drawSurveyPanel(player, { column: 10, row, distance: 32 });
  return elements.get("block-yield").textContent;
}

test("survey panel yield includes the player's luck bonus", () => {
  assert.doesNotMatch(getYieldText(0), /\(\+/);
  assert.match(getYieldText(1), /\(\+1\)$/);
});
