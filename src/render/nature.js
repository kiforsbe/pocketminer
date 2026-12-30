"use strict";

// Draws the life in the mine: moss, plants, stones and old timber from decor.js, and the
// small creatures from systems/critters.js. Fireflies, falling drops and eyes in the dark
// exist only here; they follow from the time and the place, so nothing is remembered.
(() => {
  const { BLOCK, CEILING_KINDS, FLOOR_KINDS, QUARTER, RUIN_KINDS, decorHolds, hasFusion, regional, signPlace } = PocketMiner;

  const CELL = 32;
  const MOSS = Object.freeze({ width: 32, height: 12, above: 4 }); // rows of the picture above the floor line
  const MOSS_ROW = Object.freeze([0, 1, 1, 2]); // by layer: green, grey-blue, glowing violet
  const RUIN = Object.freeze({ width: 96, height: 64 });
  const LANDMARK = Object.freeze({ width: 224, height: 128 });
  // A pool lies in the floor: its surface is a little above it and the rest covers the rock.
  const POOL = Object.freeze({ surface: 10, above: 4, pace: 6, bank: [0, 0, 1, 1, 2, 3, 4, 6, 8, 11, 15, 20] });
  const FLOW = Object.freeze({ width: 32, height: 64, pace: 9 });
  const LAVA_PACE = 4; // frames per second; it is thick
  // What shines in the large pictures: [x, y, radius] by region and by number of the picture.
  const LANDMARK_LIGHTS = Object.freeze({
    grassland: { 0: [[112, 70, 90]] },
    desert: { 0: [[60, 74, 60], [163, 74, 60]], 1: [[112, 60, 90]] },
    frozen: { 2: [[112, 80, 80]] },
    jungle: { 0: [[112, 70, 60]] },
  });
  const RUIN_LIGHTS = Object.freeze({ desert: [18, 13, 60], frozen: [43, 52, 50], jungle: [48, 12, 60] }); // all in the last ruin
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

  // Goes between the rock and everything that moves. The largest things first, plants in
  // front of them.
  function drawDecor(context, art, mine, view, time) {
    drawLandmarks(context, art, mine, view);
    const things = [...decorIn(mine, view)];
    for (const kind of ["ruin", "rail", "ceiling", "floor", "moss", "pool"]) {
      for (const thing of things) {
        if (thing.kind === kind) {
          PAINTERS[kind](context, art, thing, mine, time);
        }
      }
    }
  }

  // Where the picture of a landmark begins; it stands in the middle of its hall.
  const landmarkCorner = ({ column, row, length }) => ({ x: (column + length / 2) * BLOCK - LANDMARK.width / 2, y: (row + 1) * BLOCK - LANDMARK.height });

  function drawLandmarks(context, art, mine, view) {
    const name = regional("landmarks", mine.region);
    for (const hall of mine.halls) {
      const { x, y } = landmarkCorner(hall);
      if (art.ready(name) && x < view.x + view.width && x + LANDMARK.width > view.x && y < view.y + view.height && y + LANDMARK.height > view.y) {
        drawPicture(context, art.images[name], hall.look * LANDMARK.width, 0, LANDMARK.width, LANDMARK.height, x, y + 1, false);
      }
    }
  }

  // The surface of the pools once more, in front of the feet of whoever wades through.
  function drawPoolFronts(context, art, mine, view, time) {
    const name = regional("pool", mine.region);
    if (!art.ready(name)) {
      return;
    }
    for (const { kind, column, row, hot } of decorIn(mine, view)) {
      if (kind === "pool") {
        const frame = Math.floor(time * (hot ? LAVA_PACE : POOL.pace)) % 4;
        drawPicture(context, art.images[name], frame * CELL, POOL.surface + 1, CELL, POOL.above, column * BLOCK, (row + 1) * BLOCK - POOL.above + 1, false);
      }
    }
  }

  const PAINTERS = {
    ruin(context, art, { what, column, row, flip }, { region }) {
      const name = regional("ruins", region);
      if (art.ready(name)) {
        // Letters must not be mirrored.
        drawPicture(context, art.images[name], RUIN_KINDS.indexOf(what) * RUIN.width, 0, RUIN.width, RUIN.height, column * BLOCK + 16 - RUIN.width / 2, (row + 1) * BLOCK - RUIN.height, flip && what !== "keepOut");
      }
    },
    rail(context, art, { look, column, row }) {
      if (art.ready("rails")) {
        drawPicture(context, art.images.rails, look * CELL, 0, CELL, RAIL_HEIGHT, column * BLOCK, (row + 1) * BLOCK - RAIL_HEIGHT + 1, false);
      }
    },
    ceiling(context, art, { what, look, column, row, flip }, { region }) {
      const name = regional("decorCeiling", region);
      if (art.ready(name)) {
        drawPicture(context, art.images[name], look * CELL, CEILING_KINDS.indexOf(what) * CELL, CELL, CELL, column * BLOCK, row * BLOCK, flip && what !== "cobwebs");
      }
    },
    floor(context, art, { what, look, column, row, flip }, { region }) {
      const name = regional("decorFloor", region);
      if (art.ready(name)) {
        drawPicture(context, art.images[name], look * CELL, FLOOR_KINDS.indexOf(what) * CELL, CELL, CELL, column * BLOCK, row * BLOCK + 1, flip);
      }
    },
    moss(context, art, { look, column, row, layer }, { region }) {
      const name = regional("moss", region);
      if (art.ready(name)) {
        drawPicture(context, art.images[name], look * MOSS.width, MOSS_ROW[layer] * MOSS.height, MOSS.width, MOSS.height, column * BLOCK, (row + 1) * BLOCK - MOSS.above, false);
      }
    },
    pool(context, art, { column, row, end, fall, hot }, { region, columns, quarters }, time) {
      const [pool, flow] = [regional("pool", region), regional("flow", region)];
      const [left, ground] = [column * BLOCK, (row + 1) * BLOCK];
      // Something only pours down as long as the ceiling has not been dug away.
      if (fall && art.ready(flow) && quarters[(row - fall - 1) * columns + column] === 15) {
        const frame = Math.floor(time * (hot ? LAVA_PACE : FLOW.pace)) % 4;
        for (let y = (row - fall) * BLOCK - 2; y < ground; y += FLOW.height) {
          drawPicture(context, art.images[flow], frame * FLOW.width, 0, FLOW.width, Math.min(FLOW.height, ground - y), left, y, false);
        }
      }
      if (!art.ready(pool)) {
        return;
      }
      const frame = Math.floor(time * (hot ? LAVA_PACE : POOL.pace)) % 4;
      const top = ground - POOL.above - POOL.surface;
      const straight = POOL.surface + POOL.above;
      drawPicture(context, art.images[pool], frame * CELL, 0, CELL, straight, left, top, false);
      // Below the floor line both ends get narrower, like a bowl.
      POOL.bank.forEach((inset, step) => {
        const [from, to] = [end < 0 ? inset : 0, end > 0 ? CELL - inset : CELL];
        drawPicture(context, art.images[pool], frame * CELL + from, straight + step, to - from, 1, left + from, ground + step, false);
      });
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

  function drawCritters(context, art, { entities, mine }, view) {
    const picture = regional("critters", mine.region);
    for (const { position, size, critter } of entities.with("critter")) {
      const { kind, layer, mood, facing, age } = critter;
      if (position.x < view.x - 40 || position.x > view.x + view.width + 40 || position.y < view.y - 40 || position.y > view.y + view.height + 40) {
        continue;
      }
      if (kind === "bat") {
        drawBat(context, art, position, size, critter);
        continue;
      }
      if (!art.ready(picture) || (kind === "worm" && mood === "hiding" && critter.moodLeft < 1.4)) {
        continue; // it has gone into its hole
      }
      const x = Math.round(position.x + size.width / 2 - CRITTER.width / 2);
      const y = Math.round(position.y + size.height - CRITTER.height) + (kind === "jelly" ? Math.round(Math.sin(age * 2.4) * 2) : 1);
      drawPicture(context, art.images[picture], FRAMES[kind](critter) * CRITTER.width, CRITTER_ROWS[kind] * CRITTER.height, CRITTER.width, CRITTER.height, x, y, facing < 0);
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

  // Light from mushrooms, crystals, glow-worms, lava, torches and landmarks, for light.js:
  // the ones nearest to the middle of the picture.
  function natureLights(mine, view) {
    const [middleX, middleY] = [view.x + view.width / 2, view.y + view.height / 2];
    const seen = [...decorIn(mine, view)].filter(({ column, row }) => mine.hasSeen(column, row));
    const small = seen.filter(({ glows }) => glows).map(({ column, row }) => ({ x: column * BLOCK + 16, y: row * BLOCK + 16, radius: GLOW_RADIUS }));
    const [x, y, radius] = RUIN_LIGHTS[mine.region] ?? [];
    const torches = radius ? seen.filter(({ what }) => what === "keepOut").map(({ column, row }) => ({ x: column * BLOCK + 16 - RUIN.width / 2 + x, y: (row + 1) * BLOCK - RUIN.height + y, radius })) : [];
    const large = mine.halls.filter(({ column, row, length }) => mine.hasSeen(column + Math.floor(length / 2), row)).flatMap((hall) => {
      const corner = landmarkCorner(hall);
      return (LANDMARK_LIGHTS[mine.region]?.[hall.look] ?? []).map(([dx, dy, reach]) => ({ x: corner.x + dx, y: corner.y + dy, radius: reach }));
    }).filter((light) => Math.abs(light.x - middleX) < view.width / 2 + light.radius && Math.abs(light.y - middleY) < view.height / 2 + light.radius);
    return [...small, ...torches, ...large]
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
      if (thing.glows && (what === "glowshrooms" || what === "crystals")) {
        drawFireflies(context, column * BLOCK + 16, row * BLOCK + 10, oddity(column, row), time, what === "crystals" ? "#c9a8ff" : "#9ff5e0");
      } else if (what === "stalactites" && mine.region !== "desert") {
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

  Object.assign(PocketMiner, { decorIn, drawPoolFronts, drawSign, drawCritters, drawDecor, drawNatureLights, natureLights });
})();
