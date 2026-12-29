"use strict";

// Draws the life in the mine: moss, plants, stones and old timber from decor.js, and the
// small creatures from systems/critters.js. Fireflies, falling drops and eyes in the dark
// exist only here; they follow from the time and the place, so nothing is remembered.
(() => {
  const { BLOCK, CEILING_KINDS, FLOOR_KINDS, QUARTER, RUIN_KINDS, decorHolds, hasFusion, signPlace } = PocketMiner;

  const CELL = 32;
  const MOSS = Object.freeze({ width: 32, height: 12, above: 4 }); // rows of the picture above the floor line
  const MOSS_ROW = Object.freeze([0, 1, 1, 2]); // by layer: green, grey-blue, glowing violet
  const RUIN = Object.freeze({ width: 96, height: 64 });
  const RAIL_HEIGHT = 8;
  const CRITTER_ROWS = Object.freeze({ blob: 0, beetle: 1, mouse: 2, worm: 3, salamander: 4, jelly: 5 });
  const CRITTER = Object.freeze({ width: 24, height: 16 });
  const BAT = Object.freeze({ width: 32, height: 24 });
  const MOST_LIGHTS = 9; // every light costs time
  const GLOW_RADIUS = 54;
  const DRIP_EVERY = 5.5; // seconds between two drops of one stalactite, roughly

  // A repeatable number from 0 to 1 for a place, so that neighbours do not move alike.
  const oddity = (column, row) => ((column * 73 + row * 151) % 97) / 97;

  // Everything of mine.decor in the picture that is still there, and has been seen.
  function* decorIn(mine, view) {
    const lastRow = Math.min(mine.rows - 1, Math.floor((view.y + view.height) / BLOCK) + 1);
    const [left, right] = [view.x / BLOCK - 3, (view.x + view.width) / BLOCK + 2];
    for (let row = Math.max(0, Math.floor(view.y / BLOCK)); row <= lastRow; row += 1) {
      for (const thing of mine.decor[row]) {
        if (thing.column > left && thing.column < right && decorHolds(mine, thing)) {
          yield thing;
        }
      }
    }
  }

  function drawPicture(context, image, sourceX, sourceY, width, height, x, y, flip) {
    if (!flip) {
      context.drawImage(image, sourceX, sourceY, width, height, x, y, width, height);
      return;
    }
    context.save();
    context.translate(x + width, y);
    context.scale(-1, 1);
    context.drawImage(image, sourceX, sourceY, width, height, 0, 0, width, height);
    context.restore();
  }

  // Goes between the rock and everything that moves. Ruins first, plants in front of them.
  function drawDecor(context, art, mine, view) {
    const things = [...decorIn(mine, view)];
    for (const kind of ["ruin", "rail", "ceiling", "floor", "moss"]) {
      for (const thing of things) {
        if (thing.kind === kind) {
          PAINTERS[kind](context, art, thing);
        }
      }
    }
  }

  const PAINTERS = {
    ruin(context, art, { what, column, row, flip }) {
      if (art.ready("ruins")) {
        // Letters must not be mirrored.
        drawPicture(context, art.images.ruins, RUIN_KINDS.indexOf(what) * RUIN.width, 0, RUIN.width, RUIN.height, column * BLOCK + 16 - RUIN.width / 2, (row + 1) * BLOCK - RUIN.height, flip && what !== "keepOut");
      }
    },
    rail(context, art, { look, column, row }) {
      if (art.ready("rails")) {
        drawPicture(context, art.images.rails, look * CELL, 0, CELL, RAIL_HEIGHT, column * BLOCK, (row + 1) * BLOCK - RAIL_HEIGHT + 1, false);
      }
    },
    ceiling(context, art, { what, look, column, row, flip }) {
      if (art.ready("decorCeiling")) {
        drawPicture(context, art.images.decorCeiling, look * CELL, CEILING_KINDS.indexOf(what) * CELL, CELL, CELL, column * BLOCK, row * BLOCK, flip && what !== "cobwebs");
      }
    },
    floor(context, art, { what, look, column, row, flip }) {
      if (art.ready("decorFloor")) {
        drawPicture(context, art.images.decorFloor, look * CELL, FLOOR_KINDS.indexOf(what) * CELL, CELL, CELL, column * BLOCK, row * BLOCK + 1, flip);
      }
    },
    moss(context, art, { look, column, row, layer }) {
      if (art.ready("moss")) {
        drawPicture(context, art.images.moss, look * MOSS.width, MOSS_ROW[layer] * MOSS.height, MOSS.width, MOSS.height, column * BLOCK, (row + 1) * BLOCK - MOSS.above, false);
      }
    },
  };

  // The picture of each creature: [frame, x offset, y offset].
  const FRAMES = {
    blob: ({ mood, moodLeft, walked }) => (mood === "flat" ? (moodLeft > 3.2 ? 2 : 3) : Math.floor(walked / 4) % 2),
    beetle: ({ mood, walked }) => (mood === "cornered" ? 3 : mood === "resting" ? 2 : Math.floor(walked / 5) % 2),
    mouse: ({ mood, walked, age }) => (mood === "resting" ? (Math.floor(age / 2) % 2 ? 3 : 2) : mood === "cornered" ? 2 : Math.floor(walked / 7) % 2),
    worm: ({ mood, age }) => (mood === "wiggling" ? 2 + (Math.floor(age * 4) % 2) : Math.floor(age * 2) % 2),
    salamander: ({ mood, walked, age }) => (mood === "resting" ? (Math.floor(age * 1.5) % 4 === 0 ? 3 : 2) : Math.floor(walked / 6) % 2),
    jelly: ({ age }) => Math.floor(age * 4) % 4,
  };

  function drawCritters(context, art, { entities }, view) {
    for (const { position, size, critter } of entities.with("critter")) {
      const { kind, layer, mood, facing, age } = critter;
      if (position.x < view.x - 40 || position.x > view.x + view.width + 40 || position.y < view.y - 40 || position.y > view.y + view.height + 40) {
        continue;
      }
      if (kind === "bat") {
        drawBat(context, art, position, size, critter);
        continue;
      }
      if (!art.ready("critters") || (kind === "worm" && mood === "hiding" && critter.moodLeft < 1.4)) {
        continue; // it has gone into its hole
      }
      const x = Math.round(position.x + size.width / 2 - CRITTER.width / 2);
      const y = Math.round(position.y + size.height - CRITTER.height) + (kind === "jelly" ? Math.round(Math.sin(age * 2.4) * 2) : 1);
      drawPicture(context, art.images.critters, FRAMES[kind](critter) * CRITTER.width, CRITTER_ROWS[kind] * CRITTER.height, CRITTER.width, CRITTER.height, x, y, facing < 0);
      if (layer === 3 && kind === "blob" && mood !== "flat") { // down there even blobs glow a little
        context.fillStyle = "#c9a8ff";
        context.fillRect(x + 11, y + 6, 2, 1);
      }
    }
  }

  function drawBat(context, art, position, size, { layer, mood, age, facing, moodLeft }) {
    if (!art.ready("bat")) {
      return;
    }
    const flying = mood === "flying";
    const frame = flying ? 2 + [0, 1, 2, 1][Math.floor(age * 14) % 4] : mood === "peeking" ? 1 : 0;
    const x = Math.round(position.x + size.width / 2 - BAT.width / 2);
    const y = Math.round(flying ? position.y - 6 : position.y);
    drawPicture(context, art.images.bat, (flying && moodLeft > 8.6 ? 5 : frame) * BAT.width, layer >= 2 ? BAT.height : 0, BAT.width, BAT.height, x, y, facing < 0);
  }

  // Light from mushrooms, crystals and glow-worms, for light.js: the ones nearest to the
  // middle of the picture.
  function natureLights(mine, view) {
    const [middleX, middleY] = [view.x + view.width / 2, view.y + view.height / 2];
    return [...decorIn(mine, view)]
      .filter((thing) => thing.glows && mine.hasSeen(thing.column, thing.row))
      .map(({ column, row }) => ({ x: column * BLOCK + 16, y: row * BLOCK + 16, radius: GLOW_RADIUS }))
      .sort((a, b) => Math.hypot(a.x - middleX, a.y - middleY) - Math.hypot(b.x - middleX, b.y - middleY))
      .slice(0, MOST_LIGHTS);
  }

  // On top of the darkness: what shines by itself.
  function drawNatureLights(context, shift, view, time) {
    const { mine } = shift;
    for (const thing of decorIn(mine, view)) {
      const { what, column, row } = thing;
      if (!mine.hasSeen(column, row)) {
        continue;
      }
      if (what === "glowshrooms" || what === "crystals") {
        drawFireflies(context, column * BLOCK + 16, row * BLOCK + 10, oddity(column, row), time, what === "crystals" ? "#c9a8ff" : "#9ff5e0");
      } else if (what === "stalactites") {
        drawDrip(context, mine, column, row, time);
      }
    }
    drawEyes(context, shift, view, time);
  }

  function drawFireflies(context, x, y, odd, time, colour) {
    for (let fly = 0; fly < 2; fly += 1) {
      const turn = time * (0.5 + odd * 0.5) + fly * 3 + odd * 20;
      if (Math.sin(turn * 2.3) > -0.3) { // they blink
        context.fillStyle = colour;
        context.fillRect(Math.round(x + Math.sin(turn) * 17), Math.round(y - 4 + Math.sin(turn * 1.7) * 11), fly ? 1 : 2, fly ? 1 : 2);
      }
    }
  }

  // A drop gathers, falls to the ground and splashes.
  function drawDrip(context, mine, column, row, time) {
    const odd = oddity(column, row);
    const age = (time + odd * 40) % (DRIP_EVERY + odd * 4);
    const x = column * BLOCK + 14 + Math.round(odd * 5);
    const top = row * BLOCK + 24;
    if (age < 0.8) {
      context.fillStyle = "#9fd8ff";
      context.fillRect(x, top, 1, age > 0.4 ? 2 : 1);
      return;
    }
    let floor = row + 1;
    while (floor < row + 9 && !mine.isSolid(Math.floor(x / QUARTER), floor * 2)) {
      floor += 1;
    }
    const ground = floor * BLOCK;
    const y = top + 230 * (age - 0.8) ** 2;
    const landed = 0.8 + Math.sqrt((ground - top) / 230);
    context.fillStyle = "#9fd8ff";
    if (y < ground) {
      context.fillRect(x, Math.round(y), 1, 3);
    } else if (age < landed + 0.2) {
      const spread = Math.round((age - landed) * 25);
      context.fillRect(x - spread - 1, ground - 2 - spread, 1, 1);
      context.fillRect(x + spread + 1, ground - 2 - spread, 1, 1);
    }
  }

  // Somebody watches from where the lamp has not been yet.
  function drawEyes(context, { entities, mine }, view, time) {
    for (const { position, critter } of entities.with("critter")) {
      const inside = position.x > view.x && position.x < view.x + view.width && position.y > view.y && position.y < view.y + view.height;
      const watches = critter.kind === "bat" ? critter.mood === "peeking" || critter.mood === "flying" : critter.kind === "mouse";
      if (!inside || !watches || mine.hasSeen(Math.floor(position.x / BLOCK), Math.floor(position.y / BLOCK)) || (time + critter.home.x) % 3.1 < 0.15) {
        continue;
      }
      context.fillStyle = critter.layer >= 2 ? "#c9a8ff" : "#ffe27a";
      const [x, y] = [Math.round(position.x + 5), Math.round(position.y + 6)];
      context.fillRect(x, y, 1, 2);
      context.fillRect(x + 3, y, 1, 2);
    }
  }

  const DOOR = Object.freeze({ width: 40, height: 44, frames: 4, pace: 7 });

  // His sign, or the Revolving Door that it turns into: one there and one in the lift.
  function drawSign(context, art, { mine, lift, economy }, time) {
    if (!mine.sign) {
      return;
    }
    const { x, y } = signPlace(mine.sign);
    if (!hasFusion(economy, "revolving")) {
      if (art.ready("knobSign")) {
        context.drawImage(art.images.knobSign, x - 16, y - 39);
      }
      return;
    }
    if (art.ready("revolvingDoor")) {
      const frame = Math.floor(time * DOOR.pace) % DOOR.frames;
      for (const [middle, floor] of [[x, y], [(mine.shaft.left + 1) * BLOCK, Math.round(lift.floor)]]) {
        drawPicture(context, art.images.revolvingDoor, frame * DOOR.width, 0, DOOR.width, DOOR.height, middle - DOOR.width / 2, floor - DOOR.height + 1, false);
      }
    }
  }

  Object.assign(PocketMiner, { drawSign, drawCritters, drawDecor, drawNatureLights, natureLights });
})();
