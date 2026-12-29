"use strict";

// Draws bombs that have been lit, and Dolly. When and where they go off is decided in
// src/game/systems/bombs.js; the blast itself is in effects.js.
(() => {
  const { BOMBS } = PocketMiner;

  const CELL = 24;
  const ROWS = Object.keys(BOMBS); // of bombs.png
  const SLICE = 12;
  const DOLLY = Object.freeze({ width: 48, height: 40, stride: 7 }); // stride: pixels per frame
  const HOT_FROM = 0.55; // seconds before the bang a bomb begins to flash

  // Quicker and quicker, so everybody sees that it is time to leave.
  const flashes = (left, from) => left < from && Math.floor(left * (left < from / 2 ? 16 : 8)) % 2 === 0;

  function dollyFrame({ bomb, sheep, contact, velocity }) {
    if (sheep.mood === "puffed") {
      return 9;
    }
    if (!contact.grounded) {
      return velocity.y < 0 ? 5 : 6;
    }
    if (sheep.mood === "walking") {
      return Math.floor(sheep.walked / DOLLY.stride) % 4;
    }
    return Math.floor(bomb.fuse * 1.4) % 2 ? 7 : 8; // a bite of moss, a bleat
  }

  // Mirrored around its own middle when it looks to the left.
  function stamp(context, image, sourceX, sourceY, width, height, x, y, flip) {
    context.save();
    context.translate(flip ? x + width : x, y);
    context.scale(flip ? -1 : 1, 1);
    context.drawImage(image, sourceX, sourceY, width, height, 0, 0, width, height);
    context.restore();
  }

  function drawLitBombs(context, art, { entities }, time) {
    for (const entity of entities.with("bomb")) {
      const { position, size, bomb, sheep, contact } = entity;
      const middle = Math.round(position.x + size.width / 2);
      const feet = Math.round(position.y + size.height + (contact.stepOffset ?? 0));
      if (sheep) {
        if (art.ready("dolly")) {
          const hot = sheep.mood === "puffed" && flashes(bomb.fuse, 1.2);
          stamp(context, art.images.dolly, dollyFrame(entity) * DOLLY.width, hot ? DOLLY.height : 0, DOLLY.width, DOLLY.height, middle - DOLLY.width / 2, feet - DOLLY.height + 1, sheep.facing < 0);
        }
      } else if (bomb.kind === "slice") {
        if (art.ready("melonSlice")) {
          context.drawImage(art.images.melonSlice, (Math.floor(time * 14) % 4) * SLICE, 0, SLICE, SLICE, middle - SLICE / 2, feet - SLICE + 2, SLICE, SLICE);
        }
      } else if (art.ready("bombs")) {
        const onWall = bomb.stuck && bomb.side; // the gum is squashed against the wall
        const frame = flashes(bomb.fuse, HOT_FROM) ? 3 : onWall ? 2 : Math.floor(time * 10) % (bomb.kind === "gum" ? 2 : 3);
        stamp(context, art.images.bombs, frame * CELL, ROWS.indexOf(bomb.kind) * CELL, CELL, CELL, middle - CELL / 2 + (onWall ? bomb.side * -4 : 0), feet - CELL, onWall && bomb.side < 0);
      }
    }
  }

  // Burning fuses give a little light, for light.js.
  const bombLights = ({ entities }) => entities.with("bomb").slice(0, 6).map(({ position, size }) => ({ x: position.x + size.width / 2, y: position.y, radius: 46 }));

  Object.assign(PocketMiner, { bombLights, drawLitBombs });
})();
