"use strict";

// Draws what is worth picking up, the traps, the monsters and what they do to him: the slug on
// his helmet and the spores around his head. Whatever it shows is decided in src/game/hazards.js
// and src/game/systems/{monsters,traps,health}.js; nothing here changes the game.
(() => {
  const { BLOCK, FINDS, centreOf, decorHolds, findOf, isFainting, trapHolds } = PocketMiner;

  const FIND_CELL = 24;
  const TRAP_CELL = 32;
  // Cell of traps.png for each kind and mood; see docs/art-guide.md.
  const TRAP_LOOK = Object.freeze({
    boards: ({ mood }) => (mood === "set" ? 0 : mood === "creaking" ? 1 : 2),
    stone: ({ mood }) => (mood === "set" ? 3 : 4),
    puffball: ({ mood }) => (mood === "set" ? 5 : 6),
    bearTrap: ({ mood }) => (mood === "set" ? 7 : 8),
  });
  const GLINT_EVERY = 2.6; // seconds between two glints of one thing

  const cellAt = (context, image, width, height, frame, x, y, flip = false) => {
    if (!flip) {
      context.drawImage(image, frame * width, 0, width, height, x, y, width, height);
      return;
    }
    context.save();
    context.translate(x + width, y);
    context.scale(-1, 1);
    context.drawImage(image, frame * width, 0, width, height, 0, 0, width, height);
    context.restore();
  };
  // A repeatable number from 0 to 1 for a place, so neighbours do not glint together.
  const oddity = (column, row) => ((column * 73 + row * 151) % 97) / 97;

  // Everything in the picture that can be picked up.
  function* findsIn(mine, view) {
    for (let row = Math.max(0, Math.floor(view.y / BLOCK)); row <= Math.min(mine.rows - 1, Math.floor((view.y + view.height) / BLOCK)); row += 1) {
      for (const thing of mine.decor[row]) {
        if (thing.column * BLOCK > view.x - BLOCK && thing.column * BLOCK < view.x + view.width && findOf(thing) && decorHolds(mine, thing)) {
          yield thing;
        }
      }
    }
  }

  function drawFinds(context, art, mine, view) {
    for (const { kind, what, column, row, flip } of findsIn(mine, view)) {
      if (kind === "find" && art.ready("finds")) { // crystals and bones are drawn with the plants
        cellAt(context, art.images.finds, FIND_CELL, FIND_CELL, Object.keys(FINDS).indexOf(what), column * BLOCK + 4, (row + 1) * BLOCK - FIND_CELL + 1, flip);
      }
    }
  }

  // A small star now and then, drawn after the darkness: this one is worth bending down for.
  function drawFindGlints(context, mine, view, time) {
    for (const { column, row } of findsIn(mine, view)) {
      const age = (time + oddity(column, row) * GLINT_EVERY) % GLINT_EVERY;
      if (age < 0.36 && mine.seen[mine.indexOf(column, row)]) {
        const arm = age < 0.12 || age > 0.24 ? 1 : 3;
        const [x, y] = [column * BLOCK + 12 + Math.round(oddity(row, column) * 10), (row + 1) * BLOCK - 14];
        context.fillStyle = "#fff6c8";
        context.fillRect(x - arm, y, arm * 2 + 1, 1);
        context.fillRect(x, y - arm, 1, arm * 2 + 1);
      }
    }
  }

  function drawTraps(context, art, { mine, traps }, view) {
    if (!art.ready("traps")) {
      return;
    }
    for (const trap of traps) {
      const { kind, column, row, mood } = trap;
      const [x, y] = [column * BLOCK, (kind === "boards" ? row + 1 : row) * BLOCK];
      if (x < view.x - BLOCK || x > view.x + view.width || y < view.y - BLOCK || y > view.y + view.height) {
        continue;
      }
      // What has gone off stays to be seen for this shift; what was dug away is gone.
      const below = mine.quarters[mine.indexOf(column, row + 1)];
      if ((kind === "boards" ? below !== 0 : (below & 0b0011) !== 0b0011) || mine.ladders[mine.indexOf(column, row)]) {
        continue;
      }
      if (kind === "boards" && mood !== "sprung" && !trapHolds(mine, trap)) {
        continue; // nothing holds them up any more
      }
      cellAt(context, art.images.traps, TRAP_CELL, TRAP_CELL, TRAP_LOOK[kind](trap), x + (mood === "creaking" ? (Math.floor(trap.left * 30) % 2) : 0), y + (kind === "boards" ? 0 : 1));
    }
  }

  // --- Monsters ------------------------------------------------------------------------

  // Sheet, size of a cell and which cell for every kind; `lift` is how far the picture floats.
  const LOOKS = Object.freeze({
    hatSlug: { sheet: "hatSlug", width: 24, height: 24, frame: ({ mood, age }) => (mood === "falling" ? 1 : mood === "calm" ? 0 : 2 + (Math.floor(age * 2) % 2)) },
    pickpocket: {
      sheet: "pickpocket", width: 32, height: 24,
      frame: ({ mood, walked, loot }) => (loot.length ? 4 : 0) + (mood === "sniffing" ? 0 : Math.floor(walked / 7) % 4),
    },
    rudeFlower: { sheet: "rudeFlower", width: 32, height: 40, frame: ({ mood, age }) => (mood === "breathing" ? 2 : mood === "spitting" ? 3 : Math.floor(age * 1.6) % 2) },
    notAChest: {
      sheet: "notAChest", width: 40, height: 36,
      frame: ({ mood, age, bitten = -9 }, { contact }) => (mood === "calm" ? 0 : mood === "peeking" ? 1 : mood === "opening" ? 2 : age - bitten < 0.5 ? 4 : contact.grounded ? 2 : 3),
    },
    previousOwner: { sheet: "previousOwner", width: 40, height: 48, frame: ({ mood, age }) => (mood === "shy" || mood === "calm" ? 0 : 2) + (Math.floor(age * 3) % 2) },
  });

  function drawMonster(context, art, entity) {
    const { monster, position, size, contact } = entity;
    const { sheet, width, height, frame } = LOOKS[monster.kind];
    if (!art.ready(sheet)) {
      return;
    }
    const x = Math.round(position.x + size.width / 2 - width / 2);
    // A slug hangs by the top of its picture; everybody else stands on the last row.
    const hangs = monster.kind === "hatSlug" && monster.mood === "calm";
    const floats = monster.kind === "previousOwner" ? Math.round(Math.sin(monster.age * 2.4) * 3) + 6 : 0;
    const y = Math.round(hangs ? position.y : position.y + size.height - height + contact.stepOffset + floats);
    const shudder = monster.flash > 0 ? (Math.floor(monster.flash * 12) % 2) * 2 - 1 : 0;
    cellAt(context, art.images[sheet], width, height, frame(monster, entity), x + shudder, y, monster.facing < 0);
  }

  // Everybody who lives by the light of his lamp. The ghost shines by itself, see below.
  function drawMonsters(context, art, shift) {
    for (const entity of shift.entities.with("monster")) {
      if (entity.monster.kind !== "previousOwner" && entity !== shift.hat) {
        drawMonster(context, art, entity);
      }
    }
    for (const { position, seed } of shift.entities.with("seed")) {
      if (art.ready("seed")) {
        cellAt(context, art.images.seed, 10, 10, Math.floor(seed.age * 12) % 2, Math.round(position.x - 5), Math.round(position.y - 5), seed.speed < 0);
      }
    }
  }

  // On top of him: the slug, and spores that circle his head when he has breathed the wrong air.
  function drawMishaps(context, art, shift, time) {
    const { hat, miner } = shift;
    if (hat) {
      drawMonster(context, art, hat);
    }
    const { x } = centreOf(miner);
    if (shift.woozy > 0 && !isFainting(shift)) {
      const y = miner.position.y - 8;
      for (let spore = 0; spore < 4; spore += 1) {
        const turn = time * 4 + (spore * Math.PI) / 2;
        const [sx, sy] = [Math.round(x + Math.cos(turn) * 13), Math.round(y + Math.sin(turn) * 4)];
        context.fillStyle = "#160d14";
        context.fillRect(sx - 2, sy - 2, 5, 5);
        context.fillStyle = "#c8f06a";
        context.fillRect(sx - 1, sy, 3, 1);
        context.fillRect(sx, sy - 1, 1, 3);
      }
    }
  }

  function drawGhosts(context, art, shift) {
    for (const entity of shift.entities.with("monster")) {
      if (entity.monster.kind === "previousOwner") {
        drawMonster(context, art, entity);
      }
    }
  }

  Object.assign(PocketMiner, { drawFindGlints, drawFinds, drawGhosts, drawMishaps, drawMonsters, drawTraps });
})();
