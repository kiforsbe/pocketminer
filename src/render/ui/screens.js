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
    COLOURS, MAP_COLOURS, ORES, STARTING_MORTGAGE, TITLE_STYLE, UPGRADES, box, drawBar, drawBeam, drawBolt, drawBrackets, drawBubbleBody, drawButton, drawChestChoice, drawGoods, drawHints, drawIcon,
    drawPanel, drawPlate, drawSkills, drawText, drawTooth, effectOf, formatFullMoney, formatMoney, isMaxed, lettersSaid, menuItems, mouthOpen, nextPayment, priceOf, shopLayout, speckle, textWidth, wrapText,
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

  const SCREENS = { title: drawTitle, options: drawOptions, pause: drawPause, result: drawResult, shop: drawShop, chest: drawChestChoice, skills: drawSkills };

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
    drawText(context, "POCKET", width / 2, 30, { ...TITLE_STYLE, scale: 7, align: "center" });
    drawText(context, "MINER", width / 2, 94, { ...TITLE_STYLE, scale: 7, align: "center" });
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
    const top = height - 26;
    box(context, "rgba(8, 5, 18, 0.88)", 0, top, width, height - top);
    box(context, COLOURS.ink, 0, top - 1, width, 1);
    drawButtons(context, view);
    const waiting = "or wait for a demonstration";
    const room = width - textWidth(waiting) - 24;
    drawHints(context, TITLE_HINTS, device, room / 2 + 4, height - 20, room);
    drawText(context, waiting, width - 10, height - 17, { align: "right", color: COLOURS.quiet });
  }

  function drawNewGameWarning(context, view) {
    const { art, items, session, width, height } = view;
    darken(context, width, height, 0.6);
    const panel = drawMenuPanel(context, art, items, "Start a new hole?", { above: 52, least: 320 });
    const lines = [
      ["This fills in your mine and takes back", COLOURS.text],
      [`every upgrade and all ${formatMoney(session.economy.money)}.`, COLOURS.text],
      ["There is no undo. Only regret.", COLOURS.bad],
    ];
    lines.forEach(([line, color], index) => drawText(context, line, panel.x + panel.width / 2, panel.y + 40 + index * 13, { align: "center", color }));
    drawButtons(context, view);
  }

  // A wooden panel big enough for the buttons, with a heading and `above` pixels
  // of extra room between the heading and the first button.
  function drawMenuPanel(context, art, items, heading, { above = 0, least = 0 } = {}) {
    const [first, last] = [items[0], items.at(-1)];
    const width = Math.max(least, first.width + 48);
    const y = first.y - 40 - above;
    const panel = { x: Math.round(first.x + (first.width - width) / 2), y, width, height: last.y + last.height + 18 - y };
    drawPanel(context, art, panel.x, panel.y, panel.width, panel.height);
    drawText(context, heading, panel.x + panel.width / 2, panel.y + 16, { ...TITLE_STYLE, scale: 2, align: "center" });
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
    drawHints(context, [{ action: "confirm", text: "choose" }, { action: "back", text: backText }], device, width / 2, height - 20, width);
  }

  // --- The pay slip -----------------------------------------------------------

  const HEADINGS = Object.freeze({
    home: ["Home in one piece!", "Look who made it!", "Paid by the lump!"],
    missed: ["You missed the lift!", "The lift says goodbye!", "Stairs cost extra!"],
  });

  const LINE_SECONDS = 0.35; // how long one kind of ore takes to be counted
  const SLIP_WIDTH = 330;
  const SLIP_LINE = 13;
  const NOTE_LINE = 12;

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
    const missed = result.reason === "missed";
    darken(context, width, height, 0.62);
    const notes = paymentLines(result.payment, economy);
    if (result.newDepth) {
      notes.push({ text: `New record: ${result.newDepth} metres down!`, tone: "good" });
    }
    const oreRows = slipRows(result.lines) + (result.lost > 0 ? 1 : 0);
    const slip = { width: SLIP_WIDTH, height: 29 + oreRows * SLIP_LINE + 30 + notes.length * NOTE_LINE + 6 };
    slip.x = Math.round((width - slip.width) / 2);
    slip.y = Math.round(34 + (height - 34 - 46 - slip.height) / 2) // between the heading and the button;
    const headings = HEADINGS[missed ? "missed" : "home"];
    const alarming = missed ? { color: "#ffb09a", shade: COLOURS.bad } : {};
    drawText(context, headings[economy.shiftsWorked % headings.length], width / 2, slip.y - 30, { ...TITLE_STYLE, ...alarming, scale: 3, align: "center" });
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
    const left = slip.x + 16;
    const right = slip.x + slip.width - 16;
    const write = (text, x, y, options) => drawText(context, text, x, y, { color: COLOURS.ink, outline: null, ...options });
    write("PAY SLIP", left, slip.y + 9, { bold: true });
    write(`Shift ${economy.shiftsWorked}`, right, slip.y + 9, { align: "right" });
    box(context, COLOURS.ink, left, slip.y + 20, right - left, 1);

    let y = slip.y + 27;
    if (result.lines.length === 0) {
      write("Nothing. Not even a pebble.", left, y);
    }
    const rows = slipRows(result.lines);
    const between = 16; // the gap between two columns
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
    box(context, COLOURS.ink, left, y + 2, right - left, 1);
    write("Total", left, y + 9, { scale: 2, bold: true });
    write(formatMoney(countedMoney(result.lines, seconds)), right, y + 9, { scale: 2, bold: true, align: "right", color: INK_TONES.good });
    y += 32;
    for (const { text, tone } of notes) {
      write(text, left, y, { color: INK_TONES[tone], bold: tone !== "quiet" });
      y += NOTE_LINE;
    }
  }

  // One kind of ore on the pay slip: nugget, name, count and money counted so far.
  function drawOreLine(context, art, { ore, count, money }, x, y, width, part) {
    const ink = { color: COLOURS.ink, outline: null };
    const what = `${ORES[ore].label} ×${count}`;
    drawNugget(context, art, ore, x, y - 3);
    drawText(context, what, x + 16, y, ink);
    drawText(context, formatMoney(money * part), x + width, y, { ...ink, align: "right", bold: true });
    // The dots leave room for the full amount, so they stand still while it counts.
    drawDots(context, x + 20 + textWidth(what), x + width - 5 - textWidth(formatMoney(money), { bold: true }), y + 6);
  }

  function drawDots(context, from, to, y) {
    for (let x = from - (from % 4) + 4; x < to; x += 4) {
      box(context, "#a97f4e", x, y, 1, 1);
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

  const KEEPER = { width: 160, height: 144 };
  const KEEPER_LAP = 20; // rows at the bottom that do not move when he breathes
  const BREATH = 2; // pixels his head sinks
  const CHEER_SECONDS = 0.7; // how long he is pleased about a sale
  const EMPTY_ABOVE_KEEPER = 36; // rows of his picture above the hat
  const COUNTER_HEIGHT = 24; // how much of the counter can be seen
  const FLASH_SECONDS = 0.45;
  const SHELF_THICKNESS = 11;
  const ROOM_FOR_LANTERN = 700; // width inside the posts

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
    const cards = items.filter((item) => item.upgrade);
    // The chosen card last, so its gold corners lie on top of its neighbours.
    cards.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected));
    for (const card of cards) {
      const sinceBought = time - (memory.boughtAt[card.upgrade] ?? -Infinity);
      drawCard(context, art, session.economy, card, { selected: card.id === session.selected, sinceBought, time });
    }
    drawLanterns(context, art, layout, time);
    drawShopHeader(context, art, session.economy, layout);
    drawKeeper(context, view, layout, memory);
    drawLedger(context, art, session.economy, layout.ledger);
    drawButtons(context, view);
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

  const shelfTop = (layout, shelf) => layout.header + (shelf + 1) * layout.shelfPitch - 21;

  function paintRoom(context, art, layout, width, height) {
    context.imageSmoothingEnabled = false;
    paintCaveWall(context, art, width, height);
    const shelves = Array.from({ length: layout.shelves }, (_, shelf) => shelfTop(layout, shelf));
    const posts = [layout.left - 14, layout.left + layout.inside + 4];
    for (const y of shelves) {
      box(context, "rgba(5, 4, 14, 0.55)", posts[0], y + SHELF_THICKNESS, posts[1] - posts[0], 6);
      drawBeam(context, posts[0], y, posts[1] - posts[0], SHELF_THICKNESS);
    }
    // On a wide screen the cave goes on in the dark outside the posts.
    if (posts[0] > 0) {
      box(context, "rgba(5, 4, 14, 0.5)", 0, 0, posts[0], height);
      box(context, "rgba(5, 4, 14, 0.5)", posts[1], 0, width - posts[1], height);
    }
    for (const x of posts) {
      drawBeam(context, x, 0, 10, height);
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
    // Small ones hang from the beam in front of the two gaps nearest the middle,
    // clear of the sign, the money and the goods.
    const half = Math.floor(layout.columns / 2);
    [half, layout.columns - half].forEach((gap, index) => {
      const x = layout.left + gap * (layout.cardWidth + layout.gap) - layout.gap / 2;
      const flicker = Math.floor(time * 7 + index * 3) % 5 === 0 ? 2 : 0; // now and then, not both at once
      context.drawImage(glowPicture(), x - GLOW_RADIUS, 30 - GLOW_RADIUS + flicker);
      drawLantern(context, art, "lantern", x - 8, 9);
    });
    // With room to spare a big one hangs from the lowest shelf and lights the counter.
    if (layout.inside >= ROOM_FOR_LANTERN) {
      const x = layout.ledger.x - 44;
      const y = shelfTop(layout, layout.shelves - 1) + SHELF_THICKNESS;
      context.drawImage(glowPicture(), x + 16 - GLOW_RADIUS, y + 40 - GLOW_RADIUS);
      drawLantern(context, art, "lanternBig", x, y);
    }
  }

  function drawLantern(context, art, name, x, y) {
    if (art.ready(name)) {
      context.drawImage(art.images[name], x, y);
      return;
    }
    const zoom = name === "lanternBig" ? 2 : 1;
    const part = (color, dx, dy, width, height) => box(context, color, x + dx * zoom, y + dy * zoom, width * zoom, height * zoom);
    part(COLOURS.ink, 7, 0, 2, 8);
    part(COLOURS.ink, 1, 7, 14, 20);
    part(COLOURS.metal, 2, 8, 12, 3);
    part(COLOURS.amber, 3, 12, 10, 10);
    part("#fff2a0", 6, 14, 4, 6);
    part(COLOURS.metal, 2, 23, 12, 3);
  }

  function drawShopHeader(context, art, economy, layout) {
    drawText(context, "Mole & Sons", layout.left + 2, 11, { ...TITLE_STYLE, scale: 2 });
    const money = formatMoney(economy.money);
    const right = layout.left + layout.inside - 2;
    drawText(context, money, right, 11, { ...TITLE_STYLE, scale: 2, align: "right" });
    const coin = right - textWidth(money, { scale: 2, bold: true }) - 28;
    drawIcon(context, art, "coin", coin, 6);
    const teeth = String(economy.teeth);
    const toothX = coin - 46 - textWidth(teeth, { scale: 2, bold: true });
    drawTooth(context, art, toothX, 6);
    drawText(context, teeth, toothX + 27, 11, { ...TITLE_STYLE, scale: 2 });
  }

  // One upgrade: its name, its picture standing on the shelf, its level and a
  // price tag. What it does is told by the shopkeeper, one upgrade at a time.
  function drawCard(context, art, economy, card, { selected, sinceBought, time }) {
    const id = card.upgrade;
    const level = economy.levels[id];
    const maxed = isMaxed(economy, id);
    const { x, width } = card;
    const y = card.y - (selected ? 2 : 0);
    const middle = x + Math.round(width / 2);
    const boardHeight = card.height - 21; // the part above the shelf
    const board = selected ? "#2b3f8f" : card.disabled ? "rgba(12, 12, 34, 0.86)" : "rgba(24, 32, 82, 0.92)";
    drawPlate(context, x, y, width, boardHeight, board);
    drawShelf(context, art, id, middle, y + boardHeight, { level, shaded: card.disabled && !maxed });
    // After the picture: in the lowest pictures the two just touch.
    drawText(context, UPGRADES[id].label, middle, y + 5, { align: "center", bold: true, color: selected ? COLOURS.gold : COLOURS.text });
    drawPriceTag(context, art, middle, y + card.height - 21, { price: maxed ? null : priceOf(id, level), affordable: !card.disabled, selected });
    if (selected) {
      drawBrackets(context, x, y, width, card.height, time);
    }
    if (sinceBought < FLASH_SECONDS) {
      drawPurchase(context, x, y, width, card.height, sinceBought / FLASH_SECONDS);
    }
  }

  // The goods stand on the shelf, whose top is at `bottom`, with their level
  // beside them. What he cannot afford yet lies in the shade.
  function drawShelf(context, art, id, middle, bottom, { level, shaded }) {
    const size = 48;
    const x = middle - Math.round((size + 4 + 46) / 2); // 46 is the width of "×2 at 10"
    const y = bottom - size + 1;
    context.globalAlpha = shaded ? 0.5 : 1;
    drawGoods(context, art, id, x, y);
    context.globalAlpha = 1;

    const textX = x + size + 4;
    drawText(context, "Level", textX, y + 5, { color: COLOURS.quiet });
    drawText(context, String(level), textX, y + 15, { ...TITLE_STYLE, scale: 2 });
    const milestone = nextMilestone(id, level);
    if (milestone) {
      drawText(context, `×2 at ${milestone}`, textX, y + 35, { color: COLOURS.gold });
    }
  }

  // Bright tag with a coin: can be bought. Dull tag without one: not yet. Green
  // "SOLD OUT": nothing left to buy. So it never depends on colour alone.
  function drawPriceTag(context, art, middle, y, { price, affordable, selected }) {
    const soldOut = price === null;
    const text = soldOut ? "SOLD OUT" : formatMoney(price);
    const scale = soldOut ? 1 : 2;
    const coinRoom = affordable ? 20 : 0;
    const inner = textWidth(text, { scale, bold: true });
    const width = Math.max(58, inner + 18 + coinRoom);
    const x = middle - Math.round(width / 2);
    const face = soldOut ? "#2f6e28" : !affordable ? "#8b84a3" : selected ? COLOURS.gold : COLOURS.paper;
    const edge = soldOut ? "#69b44f" : affordable ? "#fff8dc" : "#aaa4bf";
    for (const hook of [x + 9, x + width - 11]) {
      box(context, COLOURS.ink, hook - 1, y - 5, 4, 8);
      box(context, COLOURS.metalLight, hook, y - 4, 2, 6);
    }
    drawPlate(context, x, y, width, 21, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, 19, face);
    box(context, edge, x + 3, y + 1, width - 6, 1);
    const textX = middle - Math.round((inner + coinRoom) / 2) + coinRoom;
    drawText(context, text, textX, y + (soldOut ? 7 : 4), { scale, bold: true, outline: null, color: soldOut ? "#ffffff" : COLOURS.ink });
    if (affordable) {
      drawIcon(context, art, "coin", textX - 25, y - 2);
    }
  }

  // The card lights up and "+1" jumps off it. `part` runs from 0 to 1.
  function drawPurchase(context, x, y, width, height, part) {
    drawPlate(context, x, y, width, height, `rgba(255, 246, 190, ${((1 - part) * 0.6).toFixed(2)})`);
    drawText(context, "+1", x + width - 18, y + 26 - Math.round(part * 18), { ...TITLE_STYLE, scale: 2, align: "center" });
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
    const x = layout.left + 6;
    // His lowest rows are behind the counter; in a low picture he stoops, so his
    // hat (the picture has empty rows above it) stays clear of the price tags.
    const shelfEnd = layout.header + layout.shelves * layout.shelfPitch;
    const y = Math.max(counterY + 8 - KEEPER.height, shelfEnd - EMPTY_ABOVE_KEEPER);
    if (art.ready("shopkeeperBig")) {
      const { row, breath } = keeperPose(time, time - Math.max(-Infinity, ...Object.values(memory.boughtAt)));
      const [column, cell] = [talking ? KEEPER.width : 0, row * KEEPER.height];
      // Breathing: everything above his lap sinks a little, the rest stays put.
      const lap = KEEPER.height - KEEPER_LAP;
      context.drawImage(art.images.shopkeeperBig, column, cell + lap, KEEPER.width, KEEPER_LAP, x, y + lap, KEEPER.width, KEEPER_LAP);
      context.drawImage(art.images.shopkeeperBig, column, cell, KEEPER.width, lap, x, y + breath * BREATH, KEEPER.width, lap);
    } else {
      drawPlainKeeper(context, x, y, talking);
    }
    drawCounter(context, art, width, counterY);
    // Beside his raised hand, level with his nose.
    const bubbleX = x + KEEPER.width - 20;
    const lantern = layout.inside >= ROOM_FOR_LANTERN ? 50 : 6;
    drawKeeperBubble(context, { words, letters, facts: upgradeFacts(session) }, bubbleX, y + 76, layout.ledger.x - lantern - bubbleX);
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

  const FACT_LINE = 11;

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

  // His bubble stands beside him, with its tail towards his mouth: first what the
  // upgrade does, in strong letters, then what he thinks of it. The
  // bubble has its full size from the start and `letters` of the words are written.
  function drawKeeperBubble(context, { words, letters, facts }, x, mouthY, roomWidth) {
    const lines = wrapText(words, Math.min(200, roomWidth - 26));
    const factsHeight = facts.length ? facts.length * FACT_LINE + 4 : 0;
    const width = Math.max(...lines.map((line) => textWidth(line)), ...facts.map((fact) => textWidth(fact, { bold: true }))) + 16;
    const height = factsHeight + lines.length * FACT_LINE + 9;
    const bubble = { x: x + 8, y: mouthY - Math.round(height / 2), width, height };
    drawBubbleBody(context, bubble);
    const middle = bubble.x + width / 2;
    facts.forEach((fact, index) => drawText(context, fact, middle, bubble.y + 6 + index * FACT_LINE, { align: "center", bold: true, outline: null, color: index ? INK_TONES.good : COLOURS.ink }));
    saidLines(lines, letters).forEach((said, index) => {
      // Each line starts where the whole line will, so the letters do not slide.
      const left = middle - textWidth(lines[index]) / 2;
      drawText(context, said, left, bubble.y + 6 + factsHeight + index * FACT_LINE, { outline: null, color: INK_TONES.quiet });
    });
    for (let step = 0; step < 8; step += 1) {
      const half = Math.floor((8 - step) / 2);
      box(context, COLOURS.ink, bubble.x + 1 - step, mouthY - half - 2, 1, half * 2 + 5);
      box(context, "#ffffff", bubble.x + 1 - step, mouthY - half, 1, half * 2 + 1);
    }
  }

  // The mortgage: how much is left, how far he has come and what is due when.
  function drawLedger(context, art, economy, { x, y, width, height }) {
    drawPanel(context, art, x, y, width, height);
    const [left, right, middle] = [x + 13, x + width - 13, x + width / 2];
    if (economy.mortgage <= 0) {
      drawText(context, "Mortgage paid!", middle, y + 18, { ...TITLE_STYLE, scale: 2, align: "center" });
      drawText(context, "The hole is yours. Congratulations?", middle, y + 44, { align: "center" });
      return;
    }
    drawText(context, "Mortgage", left, y + 11, { bold: true });
    drawText(context, formatFullMoney(economy.mortgage), right, y + 11, { bold: true, align: "right", color: COLOURS.gold });
    const taken = economy.repossessed;
    if (taken.length) { // more urgent than how far he has come
      drawText(context, `The Bailiff has your ${taken.join(" and ")}.`, left, y + 22, { color: COLOURS.bad });
    } else {
      drawBar(context, left - 1, y + 21, width - 24, 8, 1 - economy.mortgage / STARTING_MORTGAGE, "#4fae34", "#a5ec6a");
    }
    const bill = nextPayment(economy);
    const shifts = economy.shiftsUntilPayment;
    const when = shifts <= 1 ? "after the next shift" : `in ${shifts} shifts`;
    drawText(context, bill > 0 ? `Next bill: ${formatMoney(bill)} ${when}` : "Next bill: paid", left, y + 32, { color: bill > 0 && shifts <= 1 ? COLOURS.bad : COLOURS.text });
  }

  Object.assign(PocketMiner, { drawScreen, paymentLines, countedMoney, nextMilestone, keeperPose, keeperWords, saidLines, upgradeFacts });
})();
