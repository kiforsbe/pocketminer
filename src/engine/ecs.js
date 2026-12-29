"use strict";

(() => {
  // Entity component system. An entity is a plain object whose properties are its
  // components, such as { position, velocity, bag }. Systems ask for every entity
  // that has the components they need, so behaviour comes from what a thing is
  // made of and never from a class it belongs to.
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
