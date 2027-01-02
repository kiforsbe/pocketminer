"use strict";

// The screens between the digging: title, options, pause and pay slip.
// The shop has files of its own: shop.js and keeper.js.
// src/game/menus.js decides where the buttons are; this file paints the scene
// around them and the buttons themselves.
//
// A few things only matter to the eye, such as when the
// pay slip appeared. They are remembered here, beside the session, so
// the game's own data stays free of them.
(() => {
  const { say, worded } = PocketMiner;
  const {
    COLOURS, INK_TONES, MAP_COLOURS, ORES, TITLE_STYLE, box, drawAgent, drawBombShelf, drawButton, drawChestChoice, drawCleared, drawCredits, drawHints, drawKeepsakeShelf, drawMines, drawPanel, drawPaper, drawPerkShelf, drawPlate, drawRelicShelf, drawShop, drawSkillShelf, drawText, formatMoney, menuItems, nextPayment, textWidth,
  } = PocketMiner;

  function drawScreen(context, view) {
    const { session } = view;
    const { width, height } = context.canvas;
    const items = menuItems(session, width, height);
    SCREENS[session.screen]?.(context, { ...view, width, height, items });
  }

  const SCREENS = { title: drawTitle, options: drawOptions, picture: drawPicturePage, pause: drawPause, result: drawResult, shop: drawShop, chest: drawChestChoice, skills: drawSkillShelf, bombs: drawBombShelf, relics: drawRelicShelf, perks: drawPerkShelf, keepsakes: drawKeepsakeShelf, cleared: drawCleared, agent: drawAgent, mines: drawMines, credits: drawCredits, password: PocketMiner.drawPassword, enterPassword: PocketMiner.drawEnterPassword, replaceGame: PocketMiner.drawReplaceGame };

  function drawButtons(context, { items, session, time }) {
    const buttons = [...items];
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
    drawText(context, say("title.first"), width / 2, 50, { ...TITLE_STYLE, scale: 4, align: "center" });
    drawText(context, say("title.second"), width / 2, 90, { ...TITLE_STYLE, scale: 4, align: "center" });
  }

  const darken = (context, width, height, amount) => box(context, `rgba(8, 5, 18, ${amount})`, 0, 0, width, height);

  const TITLE_ACTIONS = Object.freeze(["move", "jump", "dig", "ladder", "use"]);
  const titleHints = () => TITLE_ACTIONS.map((action) => ({ action, text: say(`hint.${action}`) }));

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
    const waiting = say("title.wait");
    const room = width - textWidth(waiting) - 32;
    drawHints(context, titleHints(), device, room / 2 + 6, height - 25, room);
    drawText(context, waiting, width - 14, height - 21, { align: "right", color: COLOURS.quiet });
  }

  function drawNewGameWarning(context, view) {
    const { art, items, session, width, height } = view;
    darken(context, width, height, 0.6);
    const lines = [
      [say("newGame.fills"), COLOURS.text],
      [newGameLoses(session.economy), COLOURS.text],
      [say("newGame.noUndo"), COLOURS.bad],
    ];
    // As wide as its longest line, which in some languages is the list of what is lost.
    const least = Math.max(440, ...lines.map(([line]) => textWidth(line) + 40));
    const panel = drawMenuPanel(context, art, items, say("newGame.heading"), { above: 76, least });
    lines.forEach(([line, color], index) => drawText(context, line, panel.x + panel.width / 2, panel.y + 58 + index * 18, { align: "center", color }));
    drawButtons(context, view);
  }

  // The end of "This takes back ...", with teeth and perks only for those who have them.
  function newGameLoses({ minesSold, money, teeth }) {
    return say("newGame.loses", formatMoney(money), minesSold > 0, teeth > 0);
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
    drawSettings(context, view, say("screen.options"), say("hint.back"));
  }

  function drawPause(context, view) {
    darken(context, view.width, view.height, 0.6);
    drawSettings(context, view, say("screen.pause"), say("hint.backToWork"));
  }

  // Behind it is what it was opened from, less darkened than elsewhere, to see what changes.
  function drawPicturePage(context, view) {
    if (view.session.pictureFrom !== "pause") {
      drawBackdrop(context, view.art, view.width, view.height);
    }
    darken(context, view.width, view.height, 0.3);
    drawSettings(context, view, say("screen.graphics"), say("hint.back"));
  }

  function drawSettings(context, view, heading, backText) {
    const { art, device, items, session, width, height } = view;
    drawMenuPanel(context, art, items, heading);
    drawButtons(context, view);
    const mute = device === "keyboard" ? [{ action: "mute", text: say(session.muted ? "hint.soundOn" : "hint.soundOff") }] : []; // the gamepad has no button left
    drawHints(context, [{ action: "confirm", text: say("hint.choose") }, { action: "back", text: backText }, ...mute], device, width / 2, height - 28, width);
  }

  // --- The pay slip -----------------------------------------------------------

  const HEADINGS = Object.freeze(worded("slip", ["home", "missed", "fainted", "walled"], {}));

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
      lines.push({ text: say("pay.alreadyPaid"), tone: "good" });
    } else if (payment.due && !payment.missed) {
      lines.push({ text: say("pay.payment", formatMoney(payment.paid)), tone: "plain" });
      lines.push(economy.mortgage > 0
        ? { text: say("pay.love"), tone: "quiet" }
        : { text: say("pay.paidOff"), tone: "good" });
    } else if (payment.due) {
      lines.push({ text: say("pay.could", formatMoney(payment.amount)), tone: "bad" });
      if (payment.forgiven) {
        lines.push({ text: say("pay.lawyer"), tone: "good" });
      } else {
        lines.push({ text: payment.taken ? say("pay.taken", payment.taken) : say("pay.nothingLeft"), tone: "bad" });
      }
    } else if (economy.mortgage > 0 && nextPayment(economy) <= 0) {
      lines.push({ text: say("pay.ahead"), tone: "good" });
    } else if (economy.mortgage > 0) {
      const shifts = economy.shiftsUntilPayment;
      lines.push({ text: say("pay.wants", formatMoney(nextPayment(economy)), shifts), tone: "quiet" });
    } else {
      lines.push({ text: say("pay.none"), tone: "good" });
    }
    if (payment.returned?.length) {
      lines.push({ text: say("pay.back", payment.returned), tone: "good" });
    }
    return lines;
  }

  // How much of line number `index` has been counted, from 0 to 1.
  const countedPart = (index, seconds) => Math.max(0, Math.min(1, seconds / LINE_SECONDS - index));

  // Many kinds of ore are written in two columns, or the slip would be too tall.
  const slipColumns = (lines) => (lines.length > 5 ? 2 : 1);
  const slipRows = (lines) => Math.max(1, Math.ceil(lines.length / slipColumns(lines)));

  const countedMoney = (lines, seconds) => lines.reduce((sum, line, index) => sum + Math.round(line.money * countedPart(index, seconds)), 0);

  // Who has the half of the bag that is missing.
  const LOST_TO = Object.freeze({ fainted: "slip.lostFainted", walled: "slip.lostWalled" });

  // The counting is only for show: the button works from the first moment.
  function drawResult(context, view) {
    const { art, session, time, width, height } = view;
    const { result, economy } = session;
    const seconds = secondsShown(result, time);
    const missed = result.reason !== "home";
    darken(context, width, height, 0.62);
    const notes = paymentLines(result.payment, economy);
    if (result.newDepth) {
      notes.push({ text: say("slip.record", result.newDepth), tone: "good" });
    }
    const oreRows = slipRows(result.lines) + (result.found > 0 ? 1 : 0) + (result.lost > 0 ? 1 : 0);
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

  function drawSlipText(context, art, slip, { result, economy, notes, seconds }) {
    const left = slip.x + SLIP_SIDE;
    const right = slip.x + slip.width - SLIP_SIDE;
    const write = (text, x, y, options) => drawText(context, text, x, y, { color: COLOURS.ink, outline: null, ...options });
    write(say("slip.title"), left, slip.y + 13, { bold: true, scale: 2 });
    write(say("slip.shift", economy.shiftsWorked), right, slip.y + 16, { align: "right" });
    box(context, COLOURS.ink, left, slip.y + 33, right - left, 2);

    let y = slip.y + SLIP_HEAD;
    if (result.lines.length === 0) {
      write(say(result.found > 0 ? "slip.noOre" : "slip.nothing"), left, y);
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
    if (result.found > 0) { // it is in his purse already
      write(say("slip.found"), left, y);
      write(formatMoney(result.found), right, y, { align: "right", bold: true });
      y += SLIP_LINE;
    }
    if (result.lost > 0) {
      write(say("slip.lost", say(LOST_TO[result.reason] ?? "slip.bailiffHalf"), result.lost), left, y, { color: INK_TONES.bad, bold: true });
      y += SLIP_LINE;
    }
    box(context, COLOURS.ink, left, y, right - left, 1);
    box(context, COLOURS.ink, left, y + 3, right - left, 1);
    write(say("slip.total"), left, y + 14, { scale: 3, bold: true });
    write(formatMoney(countedMoney(result.lines, seconds) + (result.found ?? 0)), right, y + 14, { scale: 3, bold: true, align: "right", color: INK_TONES.good });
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

  Object.assign(PocketMiner, { drawBackdrop, drawScreen, paymentLines, countedMoney, newGameLoses });
})();
