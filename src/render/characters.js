"use strict";

// Draws everything that moves in the mine: the miner, the lift, grubs, ore
// lumps, falling rocks and the Bailiff. It only looks at the entities'
// components and never changes them.
(() => {
  const { BLOCK, ORE_ROWS, ROCK_COLOURS, effectOf, stuntPose } = PocketMiner;

  const WALK_FRAME_LENGTH = 7; // pixels walked per picture; longer looks like skating
  const STANDING_FRAME = 2;
  const CLIMB_FRAME_LENGTH = 9;
  const DIG_CELL = 64;
  const DIG_FEET = 52; // the soles stand on the row above this one in a dig cell
  const LUMP_CELL = 12;

  // Copies one cell of a sheet, mirrored when the character looks left.
  function drawCell(context, image, cellWidth, cellHeight, frame, x, y, flip = false) {
    const perRow = Math.floor(image.width / cellWidth);
    const sourceX = (frame % perRow) * cellWidth;
    const sourceY = Math.floor(frame / perRow) * cellHeight;
    if (!flip) {
      context.drawImage(image, sourceX, sourceY, cellWidth, cellHeight, x, y, cellWidth, cellHeight);
      return;
    }
    context.save();
    context.translate(x + cellWidth, y);
    context.scale(-1, 1);
    context.drawImage(image, sourceX, sourceY, cellWidth, cellHeight, 0, 0, cellWidth, cellHeight);
    context.restore();
  }

  // A cell turned by exactly a quarter around the middle of his body, so every pixel stays a
  // whole pixel.
  function drawTurned(context, image, { width, height, feet, frame, turn }, x, y) {
    const middle = feet - 16; // half of him, above his soles
    context.save();
    context.transform(0, turn, -turn, 0, x, y);
    context.drawImage(image, frame * width, 0, width, height, -width / 2, -middle, width, height);
    context.restore();
  }

  // Which picture the pick is at. The swing right after a hit starts on "hit",
  // pulls back, is raised, and comes down just before the next hit.
  function digFrame(digger, swingsPerSecond) {
    const sinceHit = 1 - Math.min(1, digger.cooldown * swingsPerSecond);
    if (sinceHit < 0.3) return 2;
    if (sinceHit < 0.5) return 3;
    return sinceHit < 0.82 ? 0 : 1;
  }

  function digSheet({ aim }) {
    if (aim.x !== 0) {
      return "minerDigSide"; // diagonal strikes use it too
    }
    return aim.y < 0 ? "minerDigUp" : "minerDigDown";
  }

  function minerPose(miner, swingsPerSecond) {
    const { walker, digger, contact, velocity, position } = miner;
    const stunt = stuntPose(miner);
    if (stunt) {
      return stunt;
    }
    if (digger.active) {
      return { sheet: digSheet(digger), frame: digFrame(digger, swingsPerSecond), width: DIG_CELL, height: DIG_CELL, feet: DIG_FEET };
    }
    const small = { width: 32, height: 40, feet: 40 };
    if (walker.climbing || walker.wall) {
      return { ...small, sheet: "minerClimb", frame: Math.abs(Math.floor(position.y / CLIMB_FRAME_LENGTH)) % 4 };
    }
    if (!contact.grounded && contact.sinceGround > 0.06) {
      return { ...small, sheet: "minerJump", frame: velocity.y < 0 ? 0 : 1 };
    }
    const walking = Math.abs(velocity.x) > 8;
    return { ...small, sheet: "minerWalk", frame: walking ? Math.floor(walker.walked / WALK_FRAME_LENGTH) % 6 : STANDING_FRAME };
  }

  // Out cold: he staggers, tips over and stays there; now and then his tongue hangs out.
  function faintPose({ fainting }) {
    const since = PocketMiner.FAINT_SECONDS - fainting;
    return { sheet: "minerFaint", frame: since < 0.45 ? 0 : since < 0.7 ? 1 : since % 1 < 0.6 ? 2 : 3, width: 48, height: 40, feet: 40 };
  }

  function drawMiner(context, art, { miner, economy, hearts }) {
    const swingsPerSecond = effectOf("speed", economy.levels.speed);
    let pose = hearts.fainting === null ? minerPose(miner, swingsPerSecond) : faintPose(hearts);
    const bare = economy.repossessed.includes("trousers") && art.ready(`${pose.sheet}Bare`) ? "Bare" : "";
    if (!art.ready(pose.sheet)) {
      pose = { sheet: "minerWalk", frame: STANDING_FRAME, width: 32, height: 40, feet: 40 };
    }
    if (!art.ready(pose.sheet)) {
      return;
    }
    const { position, size, contact, walker } = miner;
    // Climbing a ledge moves him at once; stepOffset lets the picture catch up.
    const x = Math.round(position.x + size.width / 2 - pose.width / 2);
    const y = Math.round(position.y + size.height + contact.stepOffset - pose.feet);
    const spared = hearts.fainting === null ? Math.max(walker.stun, hearts.safe) : 0; // he blinks while nothing can hurt him
    const blinks = spared > 0 && Math.floor(spared * 14) % 2 === 0;
    if (!blinks && pose.turn) {
      drawTurned(context, art.images[pose.sheet + bare], pose, Math.round(position.x + size.width / 2), Math.round(position.y + size.height / 2));
    } else if (!blinks) {
      drawCell(context, art.images[pose.sheet + bare], pose.width, pose.height, pose.frame, x, y, walker.facing < 0);
    }
  }

  // The shaft with its rope, then the cage. The miner is drawn after this.
  function drawShaft(context, art, { mine, lift }, view) {
    const left = mine.shaft.left * BLOCK;
    const bottom = mine.shaftBottomRow() * BLOCK;
    if (art.ready("shaft")) {
      for (let y = Math.max(0, Math.floor(view.y / 64) * 64); y < Math.min(bottom, view.y + view.height); y += 64) {
        const height = Math.min(64, bottom - y);
        context.drawImage(art.images.shaft, 0, 0, 64, height, left, y, 64, height);
      }
    }
    const roof = Math.round(lift.floor) - 58;
    const top = Math.max(view.y, -80);
    for (let y = Math.floor(top / 4) * 4; y < roof; y += 4) { // a twisted rope moves along with the cage
      context.fillStyle = (Math.floor((y - roof) / 4) & 1) === 0 ? "#d9b26a" : "#94692f";
      context.fillRect(left + BLOCK - 1, y, 2, 4);
    }
    if (art.ready("lift")) {
      context.drawImage(art.images.lift, left, Math.round(lift.floor) - 60);
    }
  }

  // The heap on the lift floor grows with what has been handed over.
  function drawDelivered(context, art, { mine, lift, delivered }) {
    if (!art.ready("nuggets")) {
      return;
    }
    const lumps = Object.entries(delivered).flatMap(([ore, count]) => Array(Math.min(6, Math.ceil(count / 8))).fill(ore));
    lumps.slice(0, 14).forEach((ore, index) => {
      const row = index < 6 ? 0 : index < 11 ? 1 : 2;
      const place = index - [0, 6, 11][row];
      drawLump(context, art, ore, index % 4, mine.shaft.left * BLOCK + 14 + place * 7 + row * 3, Math.round(lift.floor) - 4 - row * 5);
    });
  }

  function drawLump(context, art, ore, look, x, y) {
    if (art.ready("nuggets")) {
      context.drawImage(art.images.nuggets, ORE_ROWS.indexOf(ore) * LUMP_CELL, look * LUMP_CELL, LUMP_CELL, LUMP_CELL, Math.round(x) - 6, Math.round(y) - 6, LUMP_CELL, LUMP_CELL);
    } else {
      context.fillStyle = "#ffd84a";
      context.fillRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6);
    }
  }

  function drawNuggets(context, art, { entities }, time) {
    for (const { position, nugget } of entities.with("nugget")) {
      drawLump(context, art, nugget.ore, nugget.look, position.x, position.y);
      // A small star now and then says "pick me up".
      if (Math.floor(time * 6 + nugget.look * 3) % 9 === 0) {
        const x = Math.round(position.x) - 3;
        const y = Math.round(position.y) - 5;
        context.fillStyle = "#ffffff";
        context.fillRect(x, y - 1, 1, 3);
        context.fillRect(x - 1, y, 3, 1);
      }
    }
  }

  // A full belly makes a grub visibly rounder: it is drawn a little taller.
  function drawGrubs(context, art, { entities }) {
    if (!art.ready("grub")) {
      return;
    }
    for (const { position, size, grub, health } of entities.with("grub")) {
      const chewing = grub.biting > 0;
      const frame = chewing ? Math.floor(grub.biting * 8) % 2 : Math.floor(grub.crawled / 5) % 4;
      const jolt = health.flash > 0.4 ? (Math.floor(health.flash * 20) % 2) * 2 - 1 : 0; // shakes when hit
      const x = Math.round(position.x + size.width / 2 - 24) + jolt;
      drawCell(context, art.images.grub, 48, 32, frame, x, Math.round(position.y + size.height - 32) + 1, grub.facing < 0);
    }
  }

  const CHEST_CELL = Object.freeze({ width: 32, height: 24 });
  const CHEST_LOOKS = Object.freeze({ wood: { cell: 0, body: "#9a5a26", lid: "#c47a34" }, gold: { cell: 2, body: "#d99a1a", lid: "#ffe27a" } });

  function drawChests(context, art, { entities }) {
    for (const { position, size, treasure } of entities.with("treasure")) {
      const { cell, body, lid } = CHEST_LOOKS[treasure.chest.kind];
      const jolt = treasure.flash > 0.4 ? (Math.floor(treasure.flash * 20) % 2) * 2 - 1 : 0;
      const x = Math.round(position.x + size.width / 2 - CHEST_CELL.width / 2) + jolt;
      const y = Math.round(position.y + size.height - CHEST_CELL.height);
      if (art.ready("chest")) {
        drawCell(context, art.images.chest, CHEST_CELL.width, CHEST_CELL.height, cell, x, y);
      } else {
        context.fillStyle = "#160d14";
        context.fillRect(x + 3, y + 6, 26, 18);
        context.fillStyle = body;
        context.fillRect(x + 4, y + 13, 24, 10);
        context.fillStyle = lid;
        context.fillRect(x + 4, y + 7, 24, 5);
      }
    }
  }

  const GLINT_EVERY = 2.4; // seconds between two sparkles of one chest
  const GLINT_SECONDS = 0.5;

  // Drawn after the darkness: a sparkle in the dark tells that digging there is worth it.
  // Golden chests sparkle in gold and with a bigger star.
  function drawChestGlints(context, { entities }, time) {
    for (const { position, size, treasure } of entities.with("treasure")) {
      const gold = treasure.chest.kind === "gold";
      const age = (time + treasure.chest.column * 0.37) % GLINT_EVERY; // not all at once
      if (age > GLINT_SECONDS) {
        continue;
      }
      const arm = Math.round(Math.sin((age / GLINT_SECONDS) * Math.PI) * (gold ? 5 : 3));
      const x = Math.round(position.x + size.width / 2) + (treasure.chest.row % 2 ? 6 : -6);
      const y = Math.round(position.y) + 3;
      context.fillStyle = gold ? "#ffd84a" : "#ffe9b8";
      context.fillRect(x - arm, y, arm * 2 + 1, 1);
      context.fillRect(x, y - arm, 1, arm * 2 + 1);
      context.fillStyle = "#ffffff";
      context.fillRect(x - 1, y, 3, 1);
      context.fillRect(x, y - 1, 1, 3);
    }
  }

  const BOSS_CELL = Object.freeze({ width: 144, height: 108 });
  const BOSS_FRAMES = Object.freeze({ crouching: 2, leaping: 3, dizzy: 4, asleep: 5 });

  function drawBosses(context, art, { entities }, time) {
    for (const { position, size, contact, boss } of entities.with("boss")) {
      const jolt = boss.flash > 0.4 ? (Math.floor(boss.flash * 20) % 2) * 4 - 2 : 0;
      const x = Math.round(position.x + size.width / 2 - BOSS_CELL.width / 2) + jolt;
      const y = Math.round(position.y + size.height + contact.stepOffset - BOSS_CELL.height) + 1;
      const frame = BOSS_FRAMES[boss.mood] ?? Math.floor(boss.walked / 9) % 2;
      if (art.ready("boss")) {
        drawCell(context, art.images.boss, BOSS_CELL.width, BOSS_CELL.height, boss.layer * 6 + frame, x, y, boss.facing < 0);
      } else {
        context.fillStyle = "#160d14";
        context.fillRect(x + 25, y + 41, 95, 67);
        context.fillStyle = boss.flash > 0.5 ? "#ffffff" : "#ffe9b8";
        context.fillRect(x + 26, y + 42, 93, 65);
      }
      if (boss.mood === "asleep") {
        drawSnoring(context, x + BOSS_CELL.width / 2 + boss.facing * 44, y + 34, time);
      }
    }
  }

  // Letters that float up from a sleeper.
  function drawSnoring(context, x, y, time) {
    for (let mark = 0; mark < 3; mark += 1) {
      const age = (time * 0.5 + mark / 3) % 1;
      const sway = Math.round(Math.sin(time * 3 + mark * 2.1) * 2);
      PocketMiner.drawText(context, "z", x + mark * 5 + sway, y - Math.round(age * 24), { color: "#cfe0ff" });
    }
  }

  function drawKevin(context, art, { entities }, time) {
    const all = entities.with("kevin");
    for (const { position, kevin } of all) {
      const x = Math.round(position.x) - 16;
      const y = Math.round(position.y - 16 + Math.sin(time * 5 + kevin.place) * 2);
      const flutter = Math.floor(time * 16) % 2;
      const frame = kevin.biting > 0 ? 2 : kevin.wait > 0 && !kevin.target && Math.floor(time / 3) % 3 === 0 ? 3 : flutter;
      const sheet = all.length > 1 && art.ready("kevinPilot") ? "kevinPilot" : "kevin";
      if (art.ready(sheet)) {
        drawCell(context, art.images[sheet], 32, 32, frame, x, y, kevin.facing < 0);
      } else {
        context.fillStyle = "#160d14";
        context.fillRect(x + 7, y + 11, 18, 12);
        context.fillStyle = "#ffe9b8";
        context.fillRect(x + 8, y + 12, 16, 10);
        context.fillStyle = "#e84a4a";
        context.fillRect(x + (flutter ? 8 : 12), y + 7, flutter ? 16 : 8, 2);
      }
    }
  }

  function drawLooseRocks(context, { entities, mine }) {
    for (const { position, looseRock } of entities.with("looseRock")) {
      const shake = looseRock.warning > 0 ? Math.floor(looseRock.warning * 30) % 2 : 0;
      const x = Math.round(position.x) + shake;
      const y = Math.round(position.y);
      const row = Math.max(0, Math.min(mine.rows - 1, Math.floor(position.y / BLOCK)));
      const [mid, dark, light] = ROCK_COLOURS[mine.rocks[mine.indexOf(Math.floor(position.x / BLOCK), row)]];
      context.fillStyle = "#160d14";
      context.fillRect(x - 6, y - 4, 12, 9);
      context.fillRect(x - 4, y - 6, 8, 12);
      context.fillStyle = dark;
      context.fillRect(x - 5, y - 3, 10, 7);
      context.fillStyle = mid;
      context.fillRect(x - 5, y - 4, 8, 6);
      context.fillStyle = light;
      context.fillRect(x - 3, y - 4, 4, 2);
    }
  }

  // Drawn after the darkness: he glows, and seeing him come is half the fun.
  function drawBailiff(context, art, { entities }, time) {
    if (!art.ready("bailiff")) {
      return;
    }
    for (const { position, bailiff } of entities.with("bailiff")) {
      const x = Math.round(position.x - 20);
      const y = Math.round(position.y - 28 + Math.sin(time * 3) * 3);
      // Cold wisps trail behind him.
      for (let wisp = 0; wisp < 4; wisp += 1) {
        const age = (time * 1.3 + wisp / 4) % 1;
        context.fillStyle = age < 0.5 ? "#7fe8dc" : "#3b8f9a";
        const size = age < 0.5 ? 3 : 2;
        context.fillRect(x + 20 - bailiff.facing * Math.round(6 + age * 26) + Math.round(Math.sin(time * 5 + wisp * 2) * 3), y + 48 - Math.round(age * 14), size, size);
      }
      drawCell(context, art.images.bailiff, 40, 56, 0, x, y, bailiff.facing < 0);
    }
  }

  Object.assign(PocketMiner, { digFrame, drawCell, drawMiner, drawShaft, drawDelivered, drawLump, drawNuggets, drawGrubs, drawBosses, drawKevin, drawChests, drawChestGlints, drawLooseRocks, drawBailiff });
})();
