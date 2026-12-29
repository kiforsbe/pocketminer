// Finding entities by component, and removing them safely while looping.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { createEntities } = loadGame();

test("systems find entities by the components they have", () => {
  const entities = createEntities();
  const rock = entities.add({ position: { x: 0 } });
  const grub = entities.add({ position: { x: 1 }, health: { left: 3 } });
  assert.deepEqual(entities.with("position"), [rock, grub]);
  assert.deepEqual(entities.with("position", "health"), [grub]);
  assert.equal(entities.first("bag"), null);
});

test("an entity can be removed while a system is going through them", () => {
  const entities = createEntities();
  for (let index = 0; index < 4; index += 1) {
    entities.add({ nugget: index });
  }
  const seen = [];
  for (const entity of entities.with("nugget")) {
    seen.push(entity.nugget);
    entities.remove(entity);
  }
  assert.deepEqual(seen, [0, 1, 2, 3]);
  assert.equal(entities.size, 0);
});
