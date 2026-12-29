"use strict";

// The screens between the digging: title, options, pause, pay slip and shop.
// src/game/menus.js decides where the buttons are; this file paints the scene
// around them and the buttons themselves.
//
// A few things only matter to the eye, such as which card was just bought or
// when the pay slip appeared. They are remembered here, beside the session, so
// the game's own data stays free of them.
(() => {
  const {
    BUBBLE_LINE, BUBBLE_TOP, COLOURS, GOODS_SIZE, MAP_COLOURS, ORES, STARTING_MORTGAGE, TITLE_STYLE, UPGRADES, box, bubbleHeight, drawBar, drawBeam, drawBolt, drawBrackets, drawBubbleBody, drawButton, drawChestChoice, drawGoods, drawHint, drawHints, drawPageTurns, drawIcon,
    drawPanel, drawPlate, drawRelicPage, drawSkills, drawText, drawTooth, effectOf, formatFullMoney, formatMoney, isMaxed, lettersSaid, menuItems, mouthOpen, nextPayment, priceOf, shopLayout, speckle, textWidth, wrapText,
  } = PocketMiner;

  function drawScreen(context, view) {
    const { session } = view;
    const { width, height } = context.canvas;
    const items = menuItems(session, width, height);
    if (session.screen !== "shop") {
      shopMemory.delete(session); // so the shopkeeper starts talking again on the next visit
    }
    SCREENS[session.screen]?.(context, { ...view, width, height, items });
  }

  const SCREENS = { title: drawTitle, options: drawOptions, pause: drawPause, result: drawResult, shop: drawShop, chest: drawChestChoice, skills: drawSkills, relics: drawRelicPage };

  function drawButtons(context, { items, session, time }) {
    const buttons = items.filter((item) => !item.upgrade); // the shop draws its own cards
    // The chosen button goes last, so its gold corners lie on top.
    buttons.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected));
    for (const item of buttons) {
      drawButton(context, item, { selected: item.id === session.selected, time });
    }
  }

  // --- Title and options ------------------------------------------------------

  const WALL_TILE = 128; // the dark rock texture repeats after this many pixels
  const BEAM = 8; // upper rows of the shop counter, used as a beam

  // The title picture fills a 16:9 screen exactly. On taller shapes it stands at the top
  // and the ground goes on below it, behind a beam, with room for the buttons.
  function drawBackdrop(context, art, width, height) {
    if (!art.ready("title")) {
      drawPlainBackdrop(context, width, height);
      return;
    }
    const picture = art.images.title;
    context.drawImage(picture, 0, 0);
    const below = picture.naturalHeight;
    if (height > below) {
      box(context, COLOURS.ink, 0, below, width, height - below);
      for (let x = 0; art.ready("wall") && x < width; x += WALL_TILE) {
        context.drawImage(art.images.wall, 0, 0, WALL_TILE, Math.min(WALL_TILE, height - below), x, below, WALL_TILE, Math.min(WALL_TILE, height - below));
      }
      for (let x = 0; art.ready("counter") && x < width; x += art.images.counter.naturalWidth) {
        context.drawImage(art.images.counter, 0, 0, art.images.counter.naturalWidth, BEAM, x, below - 2, art.images.counter.naturalWidth, BEAM);
      }
    }
  }

  function drawPlainBackdrop(context, width, height) {
    const ground = Math.round(height * 0.62);
    const band = Math.ceil(ground / 4);
    ["#0a4fe0", "#1c6cf0", "#3f8ff5", "#6fb4fa"].forEach((color, index) => box(context, color, 0, index * band, width, band));
    box(context, "#5cb832", 0, ground, width, 10);
    box(context, "#5e3a20", 0, ground + 10, width, height - ground - 10);
    drawText(context, "POCKET", width / 2, 50, { ...TITLE_STYLE, scale: 4, align: "center" });
    drawText(context, "MINER", width / 2, 90, { ...TITLE_STYLE, scale: 4, align: "center" });
  }

  const darken = (context, width, height, amount) => box(context, `rgba(8, 5, 18, ${amount})`, 0, 0, width, height);

  const TITLE_HINTS = [
    { action: "move", text: "move" }, { action: "jump", text: "jump" }, { action: "dig", text: "dig" },
    { action: "ladder", text: "ladder" }, { action: "use", text: "use" },
  ];

  function drawTitle(context, view) {
    const { art, device, items, session, width, height } = view;
    drawBackdrop(context, art, width, height);
    if (session.confirmingNewGame) {
      drawNewGameWarning(context, view);
      return;
    }
    // A dark strip keeps the controls readable on any picture.
    const top = height - 32;
    box(context, "rgba(8, 5, 18, 0.88)", 0, top, width, height - top);
    box(context, COLOURS.ink, 0, top - 1, width, 1);
    drawButtons(context, view);
    const waiting = "or just wait";
    const room = width - textWidth(waiting) - 32;
    drawHints(context, TITLE_HINTS, device, room / 2 + 6, height - 25, room);
    drawText(context, waiting, width - 14, height - 21, { align: "right", color: COLOURS.quiet });
  }

  function drawNewGameWarning(context, view) {
    const { art, items, session, width, height } = view;
    darken(context, width, height, 0.6);
    const panel = drawMenuPanel(context, art, items, "Start a new hole?", { above: 76, least: 440 });
    const lines = [
      ["This fills in your mine and takes back", COLOURS.text],
      [`every upgrade and all ${formatMoney(session.economy.money)}.`, COLOURS.text],
      ["There is no undo. Only regret.", COLOURS.bad],
    ];
    lines.forEach(([line, color], index) => drawText(context, line, panel.x + panel.width / 2, panel.y + 58 + index * 18, { align: "center", color }));
    drawButtons(context, view);
  }

  // A wooden panel big enough for the buttons, with a heading and `above` pixels
  // of extra room between the heading and the first button.
  function drawMenuPanel(context, art, items, heading, { above = 0, least = 0 } = {}) {
    const [first, last] = [items[0], items.at(-1)];
    const width = Math.max(least, first.width + 64);
    const y = first.y - 60 - above;
    const panel = { x: Math.round(first.x + (first.width - width) / 2), y, width, height: last.y + last.height + 26 - y };
    drawPanel(context, art, panel.x, panel.y, panel.width, panel.height);
    drawText(context, heading, panel.x + panel.width / 2, panel.y + 24, { ...TITLE_STYLE, scale: 3, align: "center" });
    return panel;
  }

  function drawOptions(context, view) {
    drawBackdrop(context, view.art, view.width, view.height);
    darken(context, view.width, view.height, 0.55);
    drawSettings(context, view, "Options", "back");
  }

  function drawPause(context, view) {
    darken(context, view.width, view.height, 0.6);
    drawSettings(context, view, "Tea break", "back to work");
  }

  function drawSettings(context, view, heading, backText) {
    const { art, device, items, width, height } = view;
    drawMenuPanel(context, art, items, heading);
    drawButtons(context, view);
    drawHints(context, [{ action: "confirm", text: "choose" }, { action: "back", text: backText }], device, width / 2, height - 28, width);
  }

  // --- The pay slip -----------------------------------------------------------

  const HEADINGS = Object.freeze({
    home: ["Home in one piece!", "Look who made it!", "Paid by the lump!"],
    missed: ["You missed the lift!", "The lift says goodbye!", "Stairs cost extra!"],
    walled: ["You are a wall now!", "Wrong door!", "Stuck. Literally."],
  });

  const LINE_SECONDS = 0.35; // how long one kind of ore takes to be counted
  const SLIP_WIDTH = 480;
  const SLIP_SIDE = 24; // the margins of the paper
  const SLIP_HEAD = 46; // its heading, down to the first kind of ore
  const SLIP_LINE = 18;
  const SLIP_TOTAL = 50; // the double line and the total
  const NOTE_LINE = 17;

  // When each pay slip was first shown. Kept by result, so a new one starts over.
  const slipStarts = new WeakMap();

  function secondsShown(result, time) {
    if (!slipStarts.has(result)) {
      slipStarts.set(result, time);
    }
    return time - slipStarts.get(result);
  }

  // The words about the mortgage, as {text, tone} lines. `returned` lists what
  // the Bailiff brought back, if the game tells.
  function paymentLines(payment, economy) {
    const lines = [];
    if (payment.due && !payment.missed && payment.paid === 0) {
      lines.push({ text: "This bill was already paid. The bank is confused.", tone: "good" });
    } else if (payment.due && !payment.missed) {
      lines.push({ text: `Mortgage payment: -${formatMoney(payment.paid)}`, tone: "plain" });
      lines.push(economy.mortgage > 0
        ? { text: "The bank sends its love. And another bill.", tone: "quiet" }
        : { text: "Mortgage paid off! The hole is all yours.", tone: "good" });
    } else if (payment.due) {
      lines.push({ text: `You could not pay the bank's ${formatMoney(payment.amount)}.`, tone: "bad" });
      lines.push({ text: payment.taken ? `The Bailiff took your ${payment.taken}.` : "The Bailiff found nothing left to take.", tone: "bad" });
    } else if (economy.mortgage > 0 && nextPayment(economy) <= 0) {
      lines.push({ text: "The next bill is already paid. Show-off.", tone: "good" });
    } else if (economy.mortgage > 0) {
      const shifts = economy.shiftsUntilPayment;
      lines.push({ text: `The bank wants ${formatMoney(nextPayment(economy))} ${shifts === 1 ? "after the next shift" : `in ${shifts} shifts`}.`, tone: "quiet" });
    } else {
      lines.push({ text: "No mortgage. The hole is all yours.", tone: "good" });
    }
    if (payment.returned?.length) {
      lines.push({ text: `You got your ${payment.returned.join(" and ")} back.`, tone: "good" });
    }
    return lines;
  }

  // How much of line number `index` has been counted, from 0 to 1.
  const countedPart = (index, seconds) => Math.max(0, Math.min(1, seconds / LINE_SECONDS - index));

  // Many kinds of ore are written in two columns, or the slip would be too tall.
  const slipColumns = (lines) => (lines.length > 5 ? 2 : 1);
  const slipRows = (lines) => Math.max(1, Math.ceil(lines.length / slipColumns(lines)));

  const countedMoney = (lines, seconds) => lines.reduce((sum, line, index) => sum + Math.round(line.money * countedPart(index, seconds)), 0);

  // All much darker than the paper, so they stay easy to read.
  const INK_TONES = Object.freeze({ plain: COLOURS.ink, quiet: "#6b4a34", good: "#1f6a1c", bad: "#b01420" });

  // The counting is only for show: the button works from the first moment.
  function drawResult(context, view) {
    const { art, session, time, width, height } = view;
    const { result, economy } = session;
    const seconds = secondsShown(result, time);
    const missed = result.reason !== "home";
    darken(context, width, height, 0.62);
    const notes = paymentLines(result.payment, economy);
    if (result.newDepth) {
      notes.push({ text: `New record: ${result.newDepth} metres down!`, tone: "good" });
    }
    const oreRows = slipRows(result.lines) + (result.lost > 0 ? 1 : 0);
    const slip = { width: SLIP_WIDTH, height: SLIP_HEAD + oreRows * SLIP_LINE + SLIP_TOTAL + notes.length * NOTE_LINE + 8 };
    slip.x = Math.round((width - slip.width) / 2);
    slip.y = Math.round(52 + (height - 52 - 62 - slip.height) / 2); // between the heading and the button
    const headings = HEADINGS[result.reason];
    const alarming = missed ? { color: "#ffb09a", shade: COLOURS.bad } : {};
    drawText(context, headings[economy.shiftsWorked % headings.length], width / 2, slip.y - 42, { ...TITLE_STYLE, ...alarming, scale: 4, align: "center" });
    drawPaper(context, slip);
    drawSlipText(context, art, slip, { result, economy, notes, seconds });
    drawButtons(context, view);
  }

  // Cream paper with a shadow and a torn lower edge.
  function drawPaper(context, { x, y, width, height }) {
    box(context, "rgba(0, 0, 0, 0.45)", x + 5, y + 5, width, height);
    box(context, COLOURS.ink, x - 1, y - 1, width + 2, height + 1);
    box(context, COLOURS.paper, x, y, width, height);
    box(context, "#fff6d8", x, y, width, 2);
    box(context, COLOURS.paperDark, x + width - 2, y, 2, height);
    for (let dx = 0; dx + 6 <= width; dx += 8) {
      box(context, COLOURS.ink, x + dx - 1, y + height, 8, 3);
      box(context, COLOURS.ink, x + dx + 1, y + height + 3, 4, 2);
      box(context, COLOURS.paper, x + dx, y + height, 6, 2);
      box(context, COLOURS.paper, x + dx + 2, y + height + 2, 2, 2);
    }
  }

  function drawSlipText(context, art, slip, { result, economy, notes, seconds }) {
    const left = slip.x + SLIP_SIDE;
    const right = slip.x + slip.width - SLIP_SIDE;
    const write = (text, x, y, options) => drawText(context, text, x, y, { color: COLOURS.ink, outline: null, ...options });
    write("PAY SLIP", left, slip.y + 13, { bold: true, scale: 2 });
    write(`Shift ${economy.shiftsWorked}`, right, slip.y + 16, { align: "right" });
    box(context, COLOURS.ink, left, slip.y + 33, right - left, 2);

    let y = slip.y + SLIP_HEAD;
    if (result.lines.length === 0) {
      write("Nothing. Not even a pebble.", left, y);
    }
    const rows = slipRows(result.lines);
    const between = 24; // the gap between two columns
    const columnWidth = slipColumns(result.lines) === 2 ? (right - left - between) / 2 : right - left;
    result.lines.forEach((line, index) => {
      if (seconds >= index * LINE_SECONDS) {
        const x = left + Math.floor(index / rows) * (columnWidth + between);
        drawOreLine(context, art, line, x, y + (index % rows) * SLIP_LINE, columnWidth, countedPart(index, seconds));
      }
    });
    y += rows * SLIP_LINE;
    if (result.lost > 0) {
      write(`The Bailiff's half: ${result.lost} nugget${result.lost === 1 ? "" : "s"}`, left, y, { color: INK_TONES.bad, bold: true });
      y += SLIP_LINE;
    }
    box(context, COLOURS.ink, left, y, right - left, 1);
    box(context, COLOURS.ink, left, y + 3, right - left, 1);
    write("Total", left, y + 14, { scale: 3, bold: true });
    write(formatMoney(countedMoney(result.lines, seconds)), right, y + 14, { scale: 3, bold: true, align: "right", color: INK_TONES.good });
    y += SLIP_TOTAL;
    for (const { text, tone } of notes) {
      write(text, left, y, { color: INK_TONES[tone], bold: tone !== "quiet" });
      y += NOTE_LINE;
    }
  }

  // One kind of ore on the pay slip: nugget, name, count and money counted so far.
  function drawOreLine(context, art, { ore, count, money }, x, y, width, part) {
    const ink = { color: COLOURS.ink, outline: null };
    const what = `${ORES[ore].label} ×${count}`;
    drawNugget(context, art, ore, x, y - 1);
    drawText(context, what, x + 18, y, ink);
    drawText(context, formatMoney(money * part), x + width, y, { ...ink, align: "right", bold: true });
    // The dots leave room for the full amount, so they stand still while it counts.
    drawDots(context, x + 24 + textWidth(what), x + width - 6 - textWidth(formatMoney(money), { bold: true }), y + 8);
  }

  function drawDots(context, from, to, y) {
    for (let x = from - (from % 6) + 6; x < to - 1; x += 6) {
      box(context, "#a97f4e", x, y, 2, 2);
    }
  }

  const NUGGET_SIZE = 12;

  function drawNugget(context, art, ore, x, y) {
    if (art.ready("nuggets")) {
      const column = Object.keys(ORES).indexOf(ore);
      context.drawImage(art.images.nuggets, column * NUGGET_SIZE, 0, NUGGET_SIZE, NUGGET_SIZE, x, y, NUGGET_SIZE, NUGGET_SIZE);
    } else {
      drawPlate(context, x + 1, y + 1, 10, 10, COLOURS.ink);
      drawPlate(context, x + 2, y + 2, 8, 8, MAP_COLOURS[ore]);
    }
  }

  // --- The shop ---------------------------------------------------------------

  // His picture, as parts of its size: rows that do not move when he breathes, and rows
  // that are empty above his hat.
  const KEEPER = { width: 240, height: 216, lap: 5 / 36, aboveHat: 1 / 4 };
  const BREATH = 2; // pixels his head sinks
  const CHEER_SECONDS = 0.7; // how long he is pleased about a sale
  const COUNTER_HEIGHT = 34; // how much of the counter can be seen
  const BEHIND_COUNTER = 12; // how far he goes on behind it
  const FLASH_SECONDS = 0.45;
  const POST = 8; // thickness of the upright beams
  const SHELF_THICKNESS = 14;
  const TAG_HEIGHT = 26; // a price tag hangs from the top of the shelf down
  const ROOM_FOR_LANTERN = 24; // free wall between a price tag and the next shelf's goods

  // What the shop screen remembers about each session: the levels it last drew,
  // when each upgrade was last bought, and what the shopkeeper began to say, about
  // which button and when. It is forgotten when the player leaves the shop.
  const shopMemory = new WeakMap();

  function rememberShop(session, time) {
    const { economy } = session;
    let memory = shopMemory.get(session);
    // A new game brings a new economy, whose lower levels are not purchases.
    if (memory?.economy !== economy) {
      memory = { economy, levels: { ...economy.levels }, boughtAt: {}, about: undefined, spoken: "", spokeAt: time };
      shopMemory.set(session, memory);
    }
    for (const [id, level] of Object.entries(economy.levels)) {
      if (level > memory.levels[id]) {
        memory.boughtAt[id] = time;
        memory.levels[id] = level;
      }
    }
    return memory;
  }

  // The next level that suddenly doubles an upgrade, or null. The rule itself is
  // private to economy.js, so this looks for the jump in the numbers. Low levels
  // are skipped: going from 1 to 2 also doubles, but is not a special reward.
  function nextMilestone(id, level) {
    const last = Math.min(UPGRADES[id].maxLevel ?? Infinity, level + 60);
    for (let next = Math.max(5, level + 1); next <= last; next += 1) {
      if (effectOf(id, next) / effectOf(id, next - 1) > 1.8) {
        return next;
      }
    }
    return null;
  }

  function drawShop(context, view) {
    const { art, items, session, time, width, height } = view;
    const layout = shopLayout(width, height);
    const memory = rememberShop(session, time);
    context.drawImage(shopRoom(art, layout, width, height), 0, 0);
    drawLanterns(context, art, layout, time);
    const cards = items.filter((item) => item.upgrade);
    // The chosen card last, so its gold corners lie on top of its neighbours.
    cards.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected));
    for (const card of cards) {
      const sinceBought = time - (memory.boughtAt[card.upgrade] ?? -Infinity);
      drawCard(context, art, session.economy, card, { selected: card.id === session.selected, sinceBought, time });
    }
    drawShopHeader(context, art, session.economy, layout);
    drawKeeper(context, view, layout, memory);
    drawLedger(context, art, session.economy, layout);
    drawButtons(context, view);
    drawPageTurns(context, session, view.device, layout.left + 10, layout.left + layout.inside - 196, 8);
    const go = items.find((item) => item.id === "nextShift");
    drawHint(context, { action: "back", text: "" }, view.device, go.x + 12, go.y + Math.round((go.height - 20) / 2) - (session.selected === go.id ? 1 : 0));
  }

  // The room itself never moves, so it is painted once per picture size, and
  // again when the rock picture has finished loading.
  const room = { canvas: null, key: "" };

  function shopRoom(art, layout, width, height) {
    const key = `${width}x${height} ${art.ready("wall")}`;
    if (room.key !== key) {
      room.canvas ??= document.createElement("canvas");
      room.canvas.width = width;
      room.canvas.height = height;
      room.key = key;
      paintRoom(room.canvas.getContext("2d"), art, layout, width, height);
    }
    return room.canvas;
  }

  const shelfTop = (layout, shelf) => layout.header + (shelf + 1) * layout.shelfPitch - TAG_HEIGHT;

  function paintRoom(context, art, layout, width, height) {
    context.imageSmoothingEnabled = false;
    paintCaveWall(context, art, width, height);
    const shelves = Array.from({ length: layout.shelves }, (_, shelf) => shelfTop(layout, shelf));
    const posts = [layout.left - POST - 2, layout.left + layout.inside];
    for (const y of shelves) {
      box(context, "rgba(5, 4, 14, 0.55)", posts[0], y + SHELF_THICKNESS, posts[1] - posts[0], 8);
      drawBeam(context, posts[0], y, posts[1] - posts[0], SHELF_THICKNESS);
    }
    for (const x of posts) {
      drawBeam(context, x, 0, POST, height);
      shelves.forEach((y) => drawBolt(context, x - 1, y - 1, 12));
    }
    drawBeam(context, 0, 0, width, 9);
    posts.forEach((x) => drawBolt(context, x - 1, -1, 12));
  }

  function paintCaveWall(context, art, width, height) {
    box(context, "#0c1232", 0, 0, width, height);
    if (art.ready("wall")) {
      const size = 128; // the second texture is the blue rock of the Shale Shelf
      for (let y = 0; y < height; y += size) {
        for (let x = 0; x < width; x += size) {
          context.drawImage(art.images.wall, 0, size, size, size, x, y, size, size);
        }
      }
      return;
    }
    for (let y = 0; y < height; y += 18) {
      for (let x = -((y / 18) % 2) * 14; x < width; x += 28) {
        const shade = speckle(x + 99, y);
        if (shade > 0.35) {
          drawPlate(context, x + 1, y + 1, 26, 16, shade > 0.75 ? "#1d2650" : "#151c42");
          box(context, "#2a3566", x + 4, y + 2, 14, 1);
        }
      }
    }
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

  function drawLanterns(context, art, layout, time) {
    // One hangs above the counter. In higher pictures more of them hang below the upper
    // shelf, where they light the goods without covering any.
    const spots = [[layout.left - LANTERN - 2, 9]];
    if (layout.shelfPitch - layout.cardHeight >= ROOM_FOR_LANTERN) {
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

  function drawShopHeader(context, art, economy, layout) {
    drawText(context, "Mole & Sons", 14, 16, { ...TITLE_STYLE, scale: 3 });
    const money = formatMoney(economy.money);
    const right = layout.left + layout.inside - 8;
    drawText(context, money, right, 14, { ...TITLE_STYLE, scale: 2, align: "right" });
    const coin = right - textWidth(money, { scale: 2, bold: true }) - 30;
    drawIcon(context, art, "coin", coin, 9);
    const teeth = String(economy.teeth);
    const toothX = coin - 50 - textWidth(teeth, { scale: 2, bold: true });
    drawTooth(context, art, toothX, 9);
    drawText(context, teeth, toothX + 28, 14, { ...TITLE_STYLE, scale: 2 });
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
    drawPriceTag(context, art, middle, y + boardHeight, { price: maxed ? null : priceOf(id, level), affordable: !card.disabled, selected });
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

  // Bright tag with a coin: can be bought. Dull tag without one: not yet. Green
  // "SOLD OUT": nothing left to buy. So it never depends on colour alone.
  function drawPriceTag(context, art, middle, y, { price, affordable, selected }) {
    const soldOut = price === null;
    const text = soldOut ? "SOLD OUT" : formatMoney(price);
    const scale = soldOut ? 1 : 2;
    const coinRoom = affordable ? 20 : 0;
    const inner = textWidth(text, { scale, bold: true });
    const width = Math.max(70, inner + 16 + coinRoom);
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
    drawText(context, text, textX, y + (soldOut ? 8 : 6), { scale, bold: true, outline: null, color: soldOut ? "#ffffff" : COLOURS.ink });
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

  const OTHER_WORDS = Object.freeze({
    nextShift: "Mind the step. It is rather a long one.",
    toSkills: "Ah, the special shelf. Teeth only. Do not ask whose.",
    payNext: "Paying the bank? On purpose?",
    toTitle: "Leaving? The hole will wait. Holes are patient.",
    payAll: "All of it? I sell nice things too, you know.",
  });

  // What the shopkeeper says about the thing being looked at.
  function keeperWords({ selected, economy }) {
    if (!selected?.startsWith("buy:")) {
      return OTHER_WORDS[selected] ?? OTHER_WORDS.nextShift;
    }
    const upgrade = selected.slice(4);
    if (isMaxed(economy, upgrade)) {
      return "You bought them all. I can retire.";
    }
    const { joke } = UPGRADES[upgrade];
    const missing = Math.ceil(priceOf(upgrade, economy.levels[upgrade]) - economy.money);
    return missing > 0 ? `${joke}\nYou are ${formatMoney(missing)} short.` : joke;
  }

  // What the chosen upgrade does now and after buying, as lines for the bubble.
  // Empty for the other buttons.
  function upgradeFacts({ selected, economy }) {
    if (!selected?.startsWith("buy:")) {
      return [];
    }
    const id = selected.slice(4);
    const { show } = UPGRADES[id];
    const level = economy.levels[id];
    const now = show(effectOf(id, level));
    return isMaxed(economy, id) ? [now] : [now, `→ ${show(effectOf(id, level + 1))}`];
  }

  // The heading of the bubble: which upgrade, how many he has and when it doubles. Null
  // for the other buttons.
  function aboutUpgrade({ selected, economy }) {
    if (!selected?.startsWith("buy:")) {
      return null;
    }
    const id = selected.slice(4);
    const level = economy.levels[id];
    const milestone = nextMilestone(id, level);
    return { name: UPGRADES[id].label, level: `Level ${level}${milestone ? `, ×2 at ${milestone}` : ""}` };
  }

  // How the shopkeeper sits still without looking stuffed. Returns the row of his picture
  // (0 smiling, 1 nose twitch, 2 eyes open, 3 hand up) and whether he has breathed out,
  // 0 or 1. The odd lengths keep it from looking like a pattern.
  function keeperPose(time, sinceBought) {
    const within = (every, length, offset) => (time + offset) % every < length;
    const breath = within(3.4, 1.5, 0) ? 1 : 0;
    if (sinceBought < CHEER_SECONDS) {
      return { row: 3, breath: Math.floor(sinceBought / 0.12) % 2 }; // a chuckle
    }
    if (within(5.3, 1.1, 2)) {
      return { row: 2, breath }; // a look at the customer
    }
    const twitching = within(7.1, 0.5, 4) && within(0.16, 0.08, 0);
    return { row: twitching ? 1 : 0, breath };
  }

  function drawKeeper(context, { art, session, time, width, height }, layout, memory) {
    const words = keeperWords(session);
    // He starts over only when another button is chosen, exactly like his voice in
    // src/game/feedback.js, so letters, mouth and grunts stay together.
    if (session.selected !== memory.about) {
      Object.assign(memory, { about: session.selected, spoken: words, spokeAt: time });
    }
    const seconds = time - memory.spokeAt;
    const talking = mouthOpen(memory.spoken, seconds);
    // A purchase can change his words. He does not say those aloud, so they show at once.
    const letters = words === memory.spoken ? lettersSaid(words, seconds) : words.length;
    const counterY = height - COUNTER_HEIGHT;
    const floor = counterY + BEHIND_COUNTER;
    const middle = layout.keeper.x + layout.keeper.width / 2;
    const name = ["shopkeeperHuge", "shopkeeperBig"].find((candidate) => art.ready(candidate));
    if (name) {
      const pose = keeperPose(time, time - Math.max(-Infinity, ...Object.values(memory.boughtAt)));
      drawKeeperPicture(context, art.images[name], middle, floor, pose, talking);
    } else {
      drawPlainKeeper(context, middle - 80, floor - 144, talking);
    }
    drawCounter(context, art, width, counterY);
    drawKeeperBubble(context, { words, letters, facts: upgradeFacts(session), about: aboutUpgrade(session) }, layout.keeper, keeperBubbleRoom(layout, height));
  }

  // Both his pictures have the same cells: mouth closed and open, four poses down. He is
  // never enlarged; a smaller picture stands on the same floor.
  function drawKeeperPicture(context, picture, middle, floor, { row, breath }, talking) {
    const [width, height] = [picture.naturalWidth / 2, picture.naturalHeight / 4];
    const [column, cell] = [talking ? width : 0, row * height];
    const [x, y] = [middle - width / 2, floor - height];
    // Breathing: everything above his lap sinks a little, the rest stays put.
    const lap = Math.round(height * KEEPER.lap);
    context.drawImage(picture, column, cell + height - lap, width, lap, x, floor - lap, width, lap);
    context.drawImage(picture, column, cell, width, height - lap, x, y + breath * BREATH, width, height - lap);
  }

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

  function drawCounter(context, art, width, y) {
    if (art.ready("counterBig")) {
      for (let x = 0; x < width; x += art.images.counterBig.naturalWidth) {
        context.drawImage(art.images.counterBig, x, y);
      }
      return;
    }
    box(context, "#5a2c12", 0, y, width, COUNTER_HEIGHT);
    for (let x = 0; x < width; x += 24) {
      drawBeam(context, x, y + 10, 24, COUNTER_HEIGHT - 8);
    }
    drawBeam(context, 0, y, width, 13);
  }

  // The part of each wrapped line that has been said after so many letters. The
  // space or line break between two lines counts as one letter.
  function saidLines(lines, letters) {
    let before = 0;
    return lines.map((line) => {
      const said = line.slice(0, Math.max(0, letters - before));
      before += line.length + 1;
      return said;
    });
  }

  const BUBBLE_SIDE = 8; // free space beside the bubble
  const BUBBLE_TAIL = 10;

  // Where his bubble may be: from below the shop's name down to his hat.
  function keeperBubbleRoom({ header }, height) {
    const hat = height - COUNTER_HEIGHT + BEHIND_COUNTER - Math.round(KEEPER.height * (1 - KEEPER.aboveHat));
    return { top: header + 14, bottom: hat - 3 - BUBBLE_TAIL };
  }

  // Divides what is in the bubble over lines: his own words, the strong lines about the
  // upgrade above them, and how high all of it is.
  function measureKeeperBubble({ words, facts, about }, width) {
    const lines = wrapText(words, width - 20);
    const strong = facts.flatMap((fact, index) => wrapText(fact, width - 20, { bold: true }).map((text) => ({ text, color: index ? INK_TONES.good : COLOURS.ink })));
    const headHeight = about ? 38 + strong.length * BUBBLE_LINE + 5 : 0;
    return { lines, strong, headHeight, height: headHeight + bubbleHeight(lines.length) };
  }

  // His bubble hangs above him, its tail at his hat, as high as it needs to be between
  // `top` and `bottom`. First the upgrade's name, level and what it does, then what he
  // thinks of it. It has its full size from the start and `letters` of the words are written.
  function drawKeeperBubble(context, { words, letters, facts, about }, place, { top, bottom }) {
    const width = place.width - BUBBLE_SIDE * 2;
    const middle = place.x + place.width / 2;
    const { lines, strong, headHeight, height } = measureKeeperBubble({ words, facts, about }, width);
    const y = Math.max(top, bottom - height);
    drawBubbleBody(context, { x: middle - width / 2, y, width, height });
    if (about) {
      drawText(context, about.name, middle, y + BUBBLE_TOP, { align: "center", bold: true, scale: 2, outline: null, color: "#8a3d08" });
      drawText(context, about.level, middle, y + 28, { align: "center", outline: null, color: INK_TONES.quiet });
      strong.forEach(({ text, color }, index) => drawText(context, text, middle, y + 46 + index * BUBBLE_LINE, { align: "center", bold: true, outline: null, color }));
      box(context, "#d5d3e6", middle - width / 2 + 14, y + headHeight + 2, width - 28, 1);
    }
    saidLines(lines, letters).forEach((said, index) => {
      // Each line starts where the whole line will, so the letters do not slide.
      const left = middle - textWidth(lines[index]) / 2;
      drawText(context, said, left, y + BUBBLE_TOP + headHeight + index * BUBBLE_LINE, { outline: null, color: INK_TONES.quiet });
    });
    for (let step = 0; step < BUBBLE_TAIL; step += 1) {
      const half = Math.floor((BUBBLE_TAIL - step) / 2);
      box(context, COLOURS.ink, middle - half - 2, y + height - 2 + step, half * 2 + 5, 1);
      box(context, "#ffffff", middle - half, y + height - 2 + step, half * 2 + 1, 1);
    }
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
    if (economy.mortgage <= 0) {
      drawText(context, "Mortgage paid! The hole is yours.", x + width / 2, y + 26, { ...TITLE_STYLE, scale: 2, align: "center" });
      return;
    }
    drawText(context, "Mortgage", left, y + 13, { bold: true });
    drawText(context, formatFullMoney(economy.mortgage), right, y + 13, { bold: true, align: "right", color: COLOURS.gold });
    const taken = economy.repossessed;
    if (taken.length) { // more urgent than how far he has come
      drawText(context, `Seized: ${taken.join(", ")}`, left, y + 27, { color: COLOURS.bad });
    } else {
      drawBar(context, left, y + 27, ledgerText, 9, 1 - economy.mortgage / STARTING_MORTGAGE, "#4fae34", "#a5ec6a");
    }
    const urgent = nextPayment(economy) > 0 && economy.shiftsUntilPayment <= 1;
    drawText(context, billWords(economy), left, y + 41, { color: urgent ? COLOURS.bad : COLOURS.text });
  }

  Object.assign(PocketMiner, { drawScreen, paymentLines, countedMoney, nextMilestone, aboutUpgrade, billWords, keeperBubbleRoom, measureKeeperBubble, keeperPose, keeperWords, saidLines, upgradeFacts });
})();
