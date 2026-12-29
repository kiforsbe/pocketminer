"use strict";

// The entity component system everything in a shift is built on. The components
// in use are listed in docs/architecture.md.
(() => {
  // Entity component system. An entity is a plain object whose properties are its
  // components, such as { position, velocity, bag }. Systems ask for every entity
  // that has the components they need, so behaviour comes from what a thing is
  // made of and never from a class it belongs to.
  // with(...names) returns a fresh array, so a system may add and remove entities
  // while it loops. first(...names) returns the oldest match or null.
  function createEntities() {
    const all = new Set();
    return {
      add(components) {
        all.add(components);
        return components;
      },
      remove(entity) {
        all.delete(entity);
      },
      with(...names) {
        return [...all].filter((entity) => names.every((name) => entity[name] !== undefined));
      },
      first(...names) {
        return this.with(...names)[0] ?? null;
      },
      get size() {
        return all.size;
      },
    };
  }

  Object.assign(PocketMiner, { createEntities });
})();
