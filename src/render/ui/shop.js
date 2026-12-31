"use strict";

// The shop: one room with the shopkeeper on the left and, on the right, whichever shelves
// the player is leafing through: the ordinary goods with the mortgage, the big skills, the
// bombs, the relics, and right after a sale the perks and the relics to keep. The shopkeeper, his sign, the tabs and the purse
// stay where they are on every page. Where cards and buttons are is decided in
// src/game/menus.js and what he says in keeper.js; nothing here changes the game.
(() => {
  const {
    BOMBS, CHIPS_PER_DIAMOND, COLOURS, GOODS_SIZE, PERKS, SKILLS, TITLE_STYLE, UPGRADES, aboutWare, bombLevel, bombPrice, box, bubbleRoom, counterPlace, drawBar, drawBeam, drawBolt, drawBomb, drawBrackets, drawButton, drawCounter, drawEmblemCard, drawDiamond, drawGoods, drawHint, drawKeepsakeCard, drawRelic, drawIcon, drawPageTurns, drawPlaceName,
    drawPanel, drawPlate, drawRecipes, drawSkill, drawTalkBubble, drawTalker, drawText, drawTooth, formatCount, formatFullMoney, formatMoney, isMaxed, isPerkMaxed, keeperPose, keeperWords, lettersSaid, mouthOpen, nextPayment, paintCaveWall, keepsakesLeft, perkPriceOf, relicLevel,
    salePrice, shopLayout, skillLevel, skillPrice, showTime, speechTopic, squirm, teethFor, tickled, textWidth, upgradePrice, wareFacts,
  } = PocketMiner;

  const FLASH_SECONDS = 0.45;
  const POST = 8; // thickness of the upright beams
  const SHELF_THICKNESS = 14;
  const TAG_HEIGHT = 26; // a price tag hangs from the top of the shelf down
  const ROOM_FOR_LANTERN = 24; // free wall between a price tag and the next shelf's goods

  // What the shop remembers about each session: the levels it last drew, when each thing was
  // last bought, and what the shopkeeper began to say and when. It is forgotten when the
  // player leaves, and kept from one page of the shop to the next.
  const memories = new WeakMap();

  // The level of everything that can be bought, by the id of its card.
  function levelsOf({ levels, skills, bombs, perkLevels, relics }) {
    const kinds = { buy: levels, skill: skills, bomb: bombs, perk: perkLevels, keep: relics };
    return Object.fromEntries(Object.entries(kinds).flatMap(([kind, all]) => Object.entries(all ?? {}).map(([id, level]) => [`${kind}:${id}`, level])));
  }

  function rememberShop(session, time) {
    const { economy } = session;
    let memory = memories.get(session);
    // A new game brings a new economy, whose lower levels are not purchases.
    if (memory?.economy !== economy || time - memory.drawnAt > 0.5) {
      memory = { economy, levels: levelsOf(economy), boughtAt: {}, topic: undefined, spoken: "", spokeAt: time };
      memories.set(session, memory);
    }
    memory.drawnAt = time;
    for (const [id, level] of Object.entries(levelsOf(economy))) {
      if (level > (memory.levels[id] ?? 0)) {
        memory.boughtAt[id] = time;
        memory.levels[id] = level;
      }
    }
    return memory;
  }

  const sinceBought = (memory, id, time) => time - (memory.boughtAt[id] ?? -Infinity);

  function drawShop(context, view) {
    const { art, items, session, time, width, height } = view;
    const layout = shopLayout(width, height);
    const memory = rememberShop(session, time);
    context.drawImage(shopRoom(art, layout, width, height, true), 0, 0);
    drawLanterns(context, art, layout, time, true);
    const cards = items.filter((item) => item.upgrade);
    // The chosen card last, so its gold corners lie on top of its neighbours.
    cards.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected));
    for (const card of cards) {
      drawCard(context, art, session.economy, card, { selected: card.id === session.selected, sinceBought: sinceBought(memory, card.id, time), time });
    }
    drawShopHeader(context, art, session.economy, layout);
    drawKeeper(context, view, layout, memory);
    drawLedger(context, art, session.economy, layout);
    for (const item of items.filter(({ label }) => label).sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected))) {
      drawButton(context, item, { selected: item.id === session.selected, time });
    }
    drawPageTurns(context, view);
    drawBackHint(context, view);
  }

  // The button that also goes on with the back button shows it.
  function drawBackHint(context, { device, items, session }) {
    const go = items.find((item) => item.id === "nextShift");
    drawHint(context, { action: "back", text: "" }, device, go.x + 12, go.y + Math.round((go.height - 20) / 2) - (session.selected === go.id ? 1 : 0));
  }

  // The rooms never move, so each is painted once per picture size, and again when the rock
  // picture has finished loading. There is one with shelves and one for the other pages.
  const rooms = { true: { canvas: null, key: "" }, false: { canvas: null, key: "" } };

  function shopRoom(art, layout, width, height, shelves) {
    const room = rooms[shelves];
    const key = `${width}x${height} ${art.ready("wall")}`;
    if (room.key !== key) {
      room.canvas ??= document.createElement("canvas");
      room.canvas.width = width;
      room.canvas.height = height;
      room.key = key;
      paintRoom(room.canvas.getContext("2d"), art, layout, width, height, shelves);
    }
    return room.canvas;
  }

  const shelfTop = (layout, shelf) => layout.header + (shelf + 1) * layout.shelfPitch - TAG_HEIGHT;

  function paintRoom(context, art, layout, width, height, hasShelves) {
    context.imageSmoothingEnabled = false;
    paintCaveWall(context, art, width, height);
    const shelves = Array.from({ length: hasShelves ? layout.shelves : 0 }, (_, shelf) => shelfTop(layout, shelf));
    const posts = [layout.left - POST - 2, layout.left + layout.inside];
    for (const y of shelves) {
      box(context, "rgba(5, 4, 14, 0.55)", posts[0], y + SHELF_THICKNESS, posts[1] - posts[0], 8);
      drawBeam(context, posts[0], y, posts[1] - posts[0], SHELF_THICKNESS);
    }
    if (!hasShelves) { // the good things stand in the dark
      box(context, "rgba(20, 8, 44, 0.6)", posts[0], 0, posts[1] - posts[0], height);
    }
    for (const x of posts) {
      drawBeam(context, x, 0, POST, height);
      shelves.forEach((y) => drawBolt(context, x - 1, y - 1, 12));
    }
    drawBeam(context, 0, 0, width, 9);
    posts.forEach((x) => drawBolt(context, x - 1, -1, 12));
  }

  // A lantern's light is three circles of thin orange on top of each other. The
  // picture of it is painted once and reused.
  const GLOW_RADIUS = 72;
  const LANTERN = 16; // width of its picture
  let glow = null;

  function glowPicture() {
    if (!glow) {
      glow = document.createElement("canvas");
      glow.width = GLOW_RADIUS * 2;
      glow.height = GLOW_RADIUS * 2;
      const context = glow.getContext("2d");
      context.fillStyle = "rgba(255, 150, 40, 0.13)";
      for (const radius of [GLOW_RADIUS, 52, 32]) {
        for (let y = -radius; y < radius; y += 1) {
          const half = Math.floor(Math.sqrt(radius * radius - (y + 0.5) * (y + 0.5)));
          context.fillRect(GLOW_RADIUS - half, GLOW_RADIUS + y, half * 2, 1);
        }
      }
    }
    return glow;
  }

  function drawLanterns(context, art, layout, time, hasShelves) {
    // One hangs above the counter. In higher pictures more of them hang below the upper
    // shelf, where they light the goods without covering any.
    const spots = [[layout.left - LANTERN - 2, 9]];
    if (hasShelves && layout.shelfPitch - layout.cardHeight >= ROOM_FOR_LANTERN) {
      const gap = (count) => layout.left + count * (layout.cardWidth + layout.gap) - (layout.gap + LANTERN) / 2;
      spots.push([gap(1), shelfTop(layout, 0) + SHELF_THICKNESS], [gap(4), shelfTop(layout, 0) + SHELF_THICKNESS]);
    }
    spots.forEach(([x, y], index) => {
      const flicker = Math.floor(time * 7 + index * 3) % 5 === 0 ? 2 : 0; // now and then, not all at once
      context.drawImage(glowPicture(), x + LANTERN / 2 - GLOW_RADIUS, y + 20 - GLOW_RADIUS + flicker);
      drawLantern(context, art, x, y);
    });
  }

  function drawLantern(context, art, x, y) {
    if (art.ready("lantern")) {
      context.drawImage(art.images.lantern, x, y);
      return;
    }
    const part = (color, dx, dy, width, height) => box(context, color, x + dx, y + dy, width, height);
    part(COLOURS.ink, 7, 0, 2, 8);
    part(COLOURS.ink, 1, 7, 14, 20);
    part(COLOURS.metal, 2, 8, 12, 3);
    part(COLOURS.amber, 3, 12, 10, 10);
    part("#fff2a0", 6, 14, 4, 6);
    part(COLOURS.metal, 2, 23, 12, 3);
  }

  const PURSE_ROOM = 178; // pixels right of the tabs

  // His money, and the currency of this place: diamonds in the shop, teeth in the prestige shop.
  // The page with the relics sells nothing, so it is where he can look up his teeth.
  function drawShopHeader(context, art, economy, layout, countTeeth = false) {
    const showsTeeth = economy.prestigeOpen || countTeeth;
    drawPlaceName(context, "Mole & Sons");
    const money = formatMoney(economy.money);
    const [rare, drawRare] = showsTeeth ? [formatCount(economy.teeth), drawTooth] : [formatCount(economy.diamonds), drawDiamond];
    const right = layout.left + layout.inside - 8;
    // Long numbers are written small, or the purse would lie on the tabs.
    const scale = 80 + textWidth(money, { scale: 2, bold: true }) + textWidth(rare, { scale: 2, bold: true }) <= PURSE_ROOM ? 2 : 1;
    const y = scale === 2 ? 14 : 17;
    drawText(context, money, right, y, { ...TITLE_STYLE, scale, align: "right" });
    const coin = right - textWidth(money, { scale, bold: true }) - 30;
    drawIcon(context, art, "coin", coin, 9);
    const rareX = coin - 36 - textWidth(rare, { scale, bold: true });
    drawRare(context, art, rareX, 9);
    drawText(context, rare, rareX + 28, y, { ...TITLE_STYLE, scale });
    if (!showsTeeth) { // the chips towards the next diamond, one square for each, from the bottom up
      for (let chip = 0; chip < CHIPS_PER_DIAMOND; chip += 1) {
        box(context, COLOURS.ink, rareX - 9, 25 - chip * 5, 6, 6);
        box(context, chip < economy.chips ? "#a8f0ff" : "#3a3560", rareX - 8, 26 - chip * 5, 4, 4);
      }
    }
  }

  // One upgrade: its name, its picture standing on the shelf with its level, and a price
  // tag. What it does is told by the shopkeeper, one upgrade at a time.
  function drawCard(context, art, economy, card, { selected, sinceBought, time }) {
    const id = card.upgrade;
    const level = economy.levels[id];
    const maxed = isMaxed(economy, id);
    const { x, width } = card;
    const y = card.y - (selected ? 2 : 0);
    const middle = x + Math.round(width / 2);
    const boardHeight = card.height - TAG_HEIGHT; // the part above the shelf
    const board = selected ? "#2b3f8f" : card.disabled ? "rgba(12, 12, 34, 0.8)" : "rgba(24, 32, 82, 0.9)";
    drawPlate(context, x, y, width, boardHeight, board);
    // What he cannot afford yet lies in the shade.
    context.globalAlpha = card.disabled && !maxed && !selected ? 0.55 : 1;
    drawGoods(context, art, id, middle - GOODS_SIZE / 2, y + boardHeight - GOODS_SIZE + 1);
    context.globalAlpha = 1;
    if (level > 0) {
      drawLevelBadge(context, x + 2, y + boardHeight - BADGE_HEIGHT - 2, level);
    }
    drawText(context, UPGRADES[id].label, middle, y + 4, { align: "center", color: selected ? COLOURS.gold : COLOURS.text });
    drawPriceTag(context, art, middle, y + boardHeight, { price: maxed ? null : upgradePrice(economy, id), affordable: !card.disabled, selected });
    if (selected) {
      drawBrackets(context, x, y, width, card.height, time);
    }
    if (sinceBought < FLASH_SECONDS) {
      drawPurchase(context, x, y, width, card.height, sinceBought / FLASH_SECONDS);
    }
  }

  const BADGE_HEIGHT = 17;

  // How many of it he already has, on a small plate in the corner.
  function drawLevelBadge(context, x, y, level) {
    const text = `Lv ${level}`;
    drawPlate(context, x, y, textWidth(text) + 10, BADGE_HEIGHT, COLOURS.ink);
    drawText(context, text, x + 5, y + 4, { color: COLOURS.gold, outline: null });
  }

  const WIDEST_TAG = 104; // as wide as a card; the prices of late mines need small letters to fit
  const priceTagWidth = (text, scale, coinRoom) => Math.max(70, textWidth(text, { scale, bold: true }) + 16 + coinRoom);

  // Bright tag with a coin: can be bought. Dull tag without one: not yet. Green
  // "SOLD OUT": nothing left to buy. So it never depends on colour alone.
  function drawPriceTag(context, art, middle, y, { price, affordable, selected }) {
    const soldOut = price === null;
    const text = soldOut ? "SOLD OUT" : formatMoney(price);
    const coinRoom = affordable ? 20 : 0;
    const scale = soldOut || priceTagWidth(text, 2, coinRoom) > WIDEST_TAG ? 1 : 2;
    const inner = textWidth(text, { scale, bold: true });
    const width = priceTagWidth(text, scale, coinRoom);
    const x = middle - Math.round(width / 2);
    const face = soldOut ? "#2f6e28" : !affordable ? "#8b84a3" : selected ? COLOURS.gold : COLOURS.paper;
    const edge = soldOut ? "#69b44f" : affordable ? "#fff8dc" : "#aaa4bf";
    for (const hook of [x + 9, x + width - 11]) {
      box(context, COLOURS.ink, hook - 1, y - 5, 4, 8);
      box(context, COLOURS.metalLight, hook, y - 4, 2, 6);
    }
    drawPlate(context, x, y, width, TAG_HEIGHT, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, TAG_HEIGHT - 2, face);
    box(context, edge, x + 3, y + 1, width - 6, 1);
    const textX = middle - Math.round((inner + coinRoom) / 2) + coinRoom;
    drawText(context, text, textX, y + (scale === 1 ? 8 : 6), { scale, bold: true, outline: null, color: soldOut ? "#ffffff" : COLOURS.ink });
    if (affordable) {
      drawIcon(context, art, "coin", textX - 25, y + 1);
    }
  }

  // The card lights up and "+1" jumps off it. `part` runs from 0 to 1.
  function drawPurchase(context, x, y, width, height, part) {
    drawPlate(context, x, y, width, height, `rgba(255, 246, 190, ${((1 - part) * 0.6).toFixed(2)})`);
    drawText(context, "+1", x + width - 26, y + 44 - Math.round(part * 24), { ...TITLE_STYLE, scale: 3, align: "center" });
  }

  // --- Behind the counter -------------------------------------------------------

  function drawKeeper(context, { art, session, time, width, height }, layout, memory) {
    const words = keeperWords(session);
    // He starts over only when there is something new to say, exactly like his voice in
    // src/game/feedback.js, so letters, mouth and grunts stay together.
    const topic = speechTopic(session);
    if (topic !== memory.topic) {
      Object.assign(memory, { topic, spoken: words, spokeAt: time });
    }
    const seconds = time - memory.spokeAt;
    const talking = mouthOpen(memory.spoken, seconds);
    // A purchase can change his words. He does not say those aloud, so they show at once.
    const letters = words === memory.spoken ? lettersSaid(words, seconds) : words.length;
    const { counterY, floor } = counterPlace(height);
    const middle = layout.keeper.x + layout.keeper.width / 2;
    drawWindow(context, art, layout, time);
    const name = ["shopkeeperHuge", "shopkeeperBig"].find((candidate) => art.ready(candidate));
    if (name) {
      const pose = keeperPose(time, time - Math.max(-Infinity, ...Object.values(memory.boughtAt)));
      const giggles = tickled(session) && time - tickled(session).at < 1.4;
      const watching = mouseAt(time) !== null && pose.row !== 3;
      const fallen = fallenBy(showTime(session));
      drawTalker(context, art.images[name], middle + squirm(session), floor + fallen, giggles ? { row: 3, breath: Math.floor(time / 0.09) % 2 } : watching ? { ...pose, row: 2 } : pose, talking);
    } else {
      drawPlainKeeper(context, middle - 80, floor - 144, talking);
    }
    drawCounter(context, art, width, counterY);
    drawMouse(context, art, counterY, time);
    drawSpilledCoins(context, art, middle, counterY, showTime(session));
    drawTalkBubble(context, { words, letters, facts: wareFacts(session), about: aboutWare(session) }, layout.keeper, bubbleRoom(layout.header, height));
  }

  const FALL = Object.freeze({ starts: 0.7, down: 1, up: 3.4, stands: 4.4, deep: 176 });

  // He laughs himself off his chair: how many pixels he is below his place, `since` seconds
  // after he lost control, or 0 when `since` is null.
  function fallenBy(since) {
    if (since === null || since < FALL.starts || since > FALL.stands) {
      return 0;
    }
    const part = since < FALL.down ? ((since - FALL.starts) / (FALL.down - FALL.starts)) ** 2 : since < FALL.up ? 1 : 1 - (since - FALL.up) / (FALL.stands - FALL.up);
    return Math.round(FALL.deep * part);
  }

  // The change from his pockets, thrown up where he hit the floor.
  function drawSpilledCoins(context, art, middle, counterY, since) {
    const age = since === null ? -1 : since - FALL.down;
    for (let coin = 0; coin < 9 && age >= 0; coin += 1) {
      const y = counterY - (190 + (coin * 47) % 90) * age + 260 * age * age;
      if (y < counterY - 8) { // then it is behind the counter
        drawIcon(context, art, "coin", Math.round(middle - 12 + (coin - 4) * 26 * age), Math.round(y - 12));
      }
    }
  }

  const PORTRAIT = Object.freeze({ x: 22, y: 58, width: 64, height: 58 });
  const LEDGE = Object.freeze({ x: 126, y: 104, width: 88 }); // a small shelf of his own
  const BAT = Object.freeze({ x: 104, width: 32, height: 24 });

  // What hangs on the wall behind him. He has room for it as long as his bubble is short.
  function drawWindow(context, art, { header }, time) {
    if (art.ready("bat")) { // asleep under the beam, one eye open now and then
      context.drawImage(art.images.bat, time % 9 < 0.7 ? BAT.width : 0, 0, BAT.width, BAT.height, BAT.x, header + 10, BAT.width, BAT.height);
    }
    const { x, y, width, height } = PORTRAIT;
    drawPlate(context, x - 4, y - 4, width + 8, height + 8, "#3a1c0a");
    drawPlate(context, x - 3, y - 3, width + 6, height + 6, "#b8702c");
    box(context, "#3b5aa8", x, y, width, height);
    box(context, "#5f86d6", x, y, width, 18);
    if (art.ready("minerWalk")) {
      context.drawImage(art.images.minerWalk, 64, 0, 32, 40, x + 16, y + height - 40, 32, 40);
    }
    drawText(context, "Best customer", x + width / 2, y + height + 8, { align: "center", color: COLOURS.gold });
    drawText(context, "(only)", x + width / 2, y + height + 21, { align: "center", color: COLOURS.quiet });
    box(context, "rgba(5, 4, 14, 0.5)", LEDGE.x, LEDGE.y + 8, LEDGE.width, 4);
    drawBeam(context, LEDGE.x, LEDGE.y, LEDGE.width, 8);
    if (art.ready("icons")) { // his coffee, an alarm clock and the till, all from the shelves
      [["speed", 4], ["time", 32], ["value", 60]].forEach(([id, across]) => drawIcon(context, art, id, LEDGE.x + across, LEDGE.y - 23));
    }
    for (let puff = 0; puff < 3; puff += 1) {
      const age = (time * 0.5 + puff / 3) % 1;
      box(context, "#b9b4d6", LEDGE.x + 15 + Math.round(Math.sin(age * 6 + puff) * 2), LEDGE.y - 25 - Math.round(age * 16), age < 0.6 ? 2 : 1, 2);
    }
  }

  // Now and then a mouse runs along the counter, stops for a look and runs on.
  const MOUSE = Object.freeze({ every: 23, first: 9, seconds: 5, stops: 0.4, waits: 0.25, row: 2, width: 24, height: 16 });

  // How far it has come, 0 to 1, and whether it stands still; null when it is not there.
  function mouseAt(time) {
    const part = ((time - MOUSE.first + MOUSE.every) % MOUSE.every) / MOUSE.seconds;
    if (part >= 1 || time < MOUSE.first) {
      return null;
    }
    const waiting = part > MOUSE.stops && part < MOUSE.stops + MOUSE.waits;
    const run = part <= MOUSE.stops ? part : waiting ? MOUSE.stops : part - MOUSE.waits;
    return { way: run / (1 - MOUSE.waits), waiting };
  }

  function drawMouse(context, art, counterY, time) {
    const mouse = mouseAt(time);
    if (!mouse || !art.ready("critters")) {
      return;
    }
    const x = Math.round(-MOUSE.width + mouse.way * (KEEPER_WALK + MOUSE.width));
    const frame = mouse.waiting ? 2 + (Math.floor(time * 2) % 2) : Math.floor(x / 7) & 1;
    context.save();
    context.beginPath();
    context.rect(0, 0, KEEPER_WALK, counterY + 8); // it disappears behind the post
    context.clip();
    context.drawImage(art.images.critters, frame * MOUSE.width, MOUSE.row * MOUSE.height, MOUSE.width, MOUSE.height, x, counterY - MOUSE.height + 2, MOUSE.width, MOUSE.height);
    context.restore();
  }

  const KEEPER_WALK = 222; // from the left edge to the post

  // A mole made of blocks, until the real picture has loaded.
  function drawPlainKeeper(context, x, y, talking) {
    drawPlate(context, x + 30, y + 74, 100, 70, COLOURS.ink);
    drawPlate(context, x + 32, y + 76, 96, 68, "#a83224");
    drawPlate(context, x + 40, y + 14, 80, 68, COLOURS.ink);
    drawPlate(context, x + 42, y + 16, 76, 64, "#6b4a3c");
    for (const eye of [x + 56, x + 88]) {
      box(context, "#ffffff", eye, y + 34, 12, 12);
      box(context, COLOURS.ink, eye + 6, y + 38, 6, 8);
    }
    box(context, "#ff9aa0", x + 74, y + 48, 14, 10);
    box(context, COLOURS.ink, x + 70, y + 64, 22, talking ? 10 : 4);
  }

  // What the bank wants next, short enough for the mortgage box.
  function billWords(economy) {
    const bill = nextPayment(economy);
    const shifts = economy.shiftsUntilPayment;
    return bill > 0 ? `Bill: ${formatMoney(bill)} ${shifts <= 1 ? "after this shift" : `in ${shifts} shifts`}` : "Next bill: paid";
  }

  // The mortgage: how much is left, how far he has come and what is due when. Its buttons
  // are on the right.
  function drawLedger(context, art, economy, { ledger: { x, y, width, height }, ledgerText }) {
    drawPanel(context, art, x, y, width, height);
    const left = x + 14;
    const right = left + ledgerText;
    if (economy.sold) {
      drawText(context, "Not your mine any more", left, y + 13, { bold: true, color: COLOURS.gold });
      drawText(context, "You are only visiting. What you", left, y + 27);
      drawText(context, "earn here is spent here.", left, y + 41);
      return;
    }
    if (economy.mortgage <= 0) {
      const price = salePrice(economy);
      const teeth = teethFor(price);
      drawText(context, "Paid! The hole is yours.", left, y + 13, { bold: true, color: COLOURS.good });
      drawText(context, `Offer: ${formatMoney(price)}`, left, y + 27, { bold: true, color: COLOURS.gold });
      drawText(context, `That is ${formatCount(teeth)} gold ${teeth === 1 ? "tooth" : "teeth"}. It grows.`, left, y + 41);
      return;
    }
    drawText(context, "Mortgage", left, y + 13, { bold: true });
    drawText(context, formatFullMoney(economy.mortgage), right, y + 13, { bold: true, align: "right", color: COLOURS.gold });
    const taken = economy.repossessed;
    if (taken.length) { // more urgent than how far he has come
      drawText(context, `Seized: ${taken.join(", ")}`, left, y + 27, { color: COLOURS.bad });
    } else {
      drawBar(context, left, y + 27, ledgerText, 9, 1 - economy.mortgage / economy.loan, "#4fae34", "#a5ec6a");
    }
    const urgent = nextPayment(economy) > 0 && economy.shiftsUntilPayment <= 1;
    drawText(context, billWords(economy), left, y + 41, { color: urgent ? COLOURS.bad : COLOURS.text });
  }

  // --- The other shelves -----------------------------------------------------------

  // Everything that is the same on the pages beside the ordinary shelves: the room, the
  // shopkeeper, the purse, the tabs and the heading. drawGoods(memory) puts out the goods.
  function drawShelfPage(context, view, title, drawGoods) {
    const { art, items, session, time, width, height } = view;
    const layout = shopLayout(width, height);
    const memory = rememberShop(session, time);
    context.drawImage(shopRoom(art, layout, width, height, false), 0, 0);
    drawLanterns(context, art, layout, time, false);
    drawText(context, title, layout.left + layout.inside / 2, layout.header + 6, { ...TITLE_STYLE, scale: 2, align: "center" });
    const cards = items.filter((item) => !item.label && !item.tab);
    cards.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected)); // the chosen one on top
    drawGoods(cards, memory);
    drawShopHeader(context, art, session.economy, layout, session.screen === "relics");
    drawKeeper(context, view, layout, memory);
    for (const item of items.filter(({ label }) => label)) {
      drawButton(context, item, { selected: item.id === session.selected, time });
    }
    drawPageTurns(context, view);
  }

  // A page of cards with an emblem. describe(id) gives { label, level, price }, and
  // drawEmblem(id, x, y) gets the middle of the niche.
  function drawEmblemPage(context, view, title, kind, describe, drawEmblem) {
    const { art, session, time } = view;
    drawShelfPage(context, view, title, (cards, memory) => {
      for (const card of cards) {
        drawEmblemCard(context, art, card, {
          ...describe(card[kind]), selected: card.id === session.selected, time, since: sinceBought(memory, card.id, time),
          drawPicture: (x, y) => drawEmblem(card[kind], x, y),
        });
      }
    });
  }

  function drawSkillShelf(context, view) {
    const { art, session: { economy } } = view;
    drawEmblemPage(context, view, "Showing off", "skill",
      (id) => (id === "gloves" ? { label: UPGRADES.gloves.label, level: economy.levels.gloves, price: isMaxed(economy, "gloves") ? null : { money: upgradePrice(economy, "gloves") } }
        : { label: SKILLS[id].label, level: skillLevel(economy, id), price: skillPrice(economy, id) }),
      (id, x, y) => (id === "gloves" ? drawGoods(context, art, id, x - 48, y - 48) : drawSkill(context, art, id, x - 32, y - 32, 64)));
  }

  function drawBombShelf(context, view) {
    const { art, session: { economy } } = view;
    drawEmblemPage(context, view, "Things that go boom", "bomb", (id) => {
      const money = bombPrice(economy, id);
      return { label: BOMBS[id].label, level: bombLevel(economy, id), price: money === null ? null : { money } };
    }, (id, x, y) => drawBomb(context, art, id, x - 48, y - 48, 96));
  }

  const PERK_IDS = Object.keys(PERKS);

  function drawPerkShelf(context, view) {
    const { art, session: { economy } } = view;
    drawEmblemPage(context, view, "Family matters", "perk", (id) => {
      const level = economy.perkLevels[id];
      return { label: PERKS[id].label, level, price: isPerkMaxed(economy, id) ? null : { teeth: perkPriceOf(id, level) } };
    }, (id, x, y) => art.ready("perks") && context.drawImage(art.images.perks, PERK_IDS.indexOf(id) * 80, 0, 80, 80, x - 40, y - 40, 80, 80));
  }

  // The relics of the mine he sold. He may take some of them along.
  function drawKeepsakeShelf(context, view) {
    const { art, session, time } = view;
    const { economy } = session;
    const left = keepsakesLeft(economy);
    drawShelfPage(context, view, left > 0 ? `Keep ${left}${Object.keys(economy.relics).length ? " more" : ""}` : "Packed and ready", (cards, memory) => {
      for (const card of cards) {
        drawKeepsakeCard(context, card, {
          level: economy.leftRelics[card.keep], packed: relicLevel(economy, card.keep) > 0,
          selected: card.id === session.selected, time, since: sinceBought(memory, card.id, time),
          drawPicture: (x, y) => drawRelic(context, art, card.keep, x - 32, y - 32),
        });
      }
    });
  }

  function drawRelicShelf(context, view) {
    drawShelfPage(context, view, "Things nobody sells", (cards) => drawRecipes(context, view, cards));
  }

  Object.assign(PocketMiner, { billWords, drawBombShelf, drawKeepsakeShelf, drawPerkShelf, drawRelicShelf, drawShop, drawSkillShelf, priceTagWidth });
})();
