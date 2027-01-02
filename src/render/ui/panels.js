"use strict";

// The building blocks every screen is made of: wooden panels and beams, buttons,
// bars, pictures of controller buttons and keys, arrows and speech bubbles.
//
// Pictures come from art.js. Any of them may be missing, so each function here
// asks `art.ready` first and otherwise paints something simple of the same size.
(() => {
  const { CHOICE_RIGHT, live, say, worded } = PocketMiner;
  const { MOST_VOLUME, SLIDER, UPGRADES, drawText, textHeight, textWidth, wrapText } = PocketMiner;

  // One set of colours for the whole display, so the screens belong together.
  const COLOURS = Object.freeze({
    ink: "#1a1020", // outlines, and writing on paper
    night: "#0b1230", // inside panels
    text: "#fff4d6", quiet: "#b9b3cc", gold: "#ffd21f", amber: "#f79a1a",
    good: "#8df25a", bad: "#ff6a4d", alarm: "#e02a2a",
    wood: "#c96f1e", woodLight: "#f7a23a", woodDark: "#7d3d16",
    metal: "#8f95ab", metalLight: "#d9deea", metalDark: "#4a4e66",
    paper: "#ffe6ae", paperDark: "#d9a860",
  });
  const TITLE_STYLE = Object.freeze({ color: COLOURS.gold, shade: COLOURS.amber, bold: true });

  function box(context, color, x, y, width, height) {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  }

  // The same "random" number every time for the same place, so painted wood
  // does not flicker from frame to frame.
  const speckle = (x, y) => ((Math.imul(x + 17, 73856093) ^ Math.imul(y + 5, 19349663)) >>> 4) % 1000 / 1000;

  // A length of timber with a lit edge, a dark edge and grain along its length.
  function drawBeam(context, x, y, width, height) {
    const across = width >= height;
    box(context, COLOURS.ink, x, y, width, height);
    box(context, COLOURS.wood, x + 1, y + 1, width - 2, height - 2);
    const length = (across ? width : height) - 2;
    const depth = (across ? height : width) - 2;
    // Draws in "along the beam, across the beam" terms for both directions.
    const mark = (color, along, inward, size) => (across
      ? box(context, color, x + 1 + along, y + 1 + inward, size, 1)
      : box(context, color, x + 1 + inward, y + 1 + along, 1, size));
    mark(COLOURS.woodLight, 0, 0, length);
    if (depth > 6) {
      mark(COLOURS.woodLight, 0, 1, length);
    }
    mark(COLOURS.woodDark, 0, depth - 1, length);
    for (let inward = 3; inward < depth - 1; inward += 2) {
      for (let along = Math.floor(speckle(inward, length) * 14); along < length - 3; along += 9 + Math.floor(speckle(along, inward) * 22)) {
        const size = Math.min(length - along, 3 + Math.floor(speckle(along + 3, inward) * 9));
        mark(speckle(along, inward + 7) < 0.3 ? COLOURS.woodLight : COLOURS.woodDark, along, inward, size);
      }
    }
  }

  // The iron plate with a bolt that holds two beams together.
  function drawBolt(context, x, y, size = 12) {
    box(context, COLOURS.ink, x, y, size, size);
    box(context, COLOURS.metal, x + 1, y + 1, size - 2, size - 2);
    box(context, COLOURS.metalLight, x + 1, y + 1, size - 2, 1);
    box(context, COLOURS.metalLight, x + 1, y + 1, 1, size - 2);
    box(context, COLOURS.metalDark, x + 1, y + size - 2, size - 2, 1);
    const middle = Math.floor(size / 2) - 2;
    box(context, COLOURS.ink, x + middle, y + middle, 4, 4);
    box(context, COLOURS.metalLight, x + middle + 1, y + middle + 1, 1, 1);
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

  const PIECE = 16; // the panel picture is 3x3 pieces of this size

  // A wooden frame of any size. The corners stay as they are; the pieces between
  // them are repeated, never stretched, so the pixels keep their size.
  function drawPanel(context, art, x, y, width, height) {
    if (!art.ready("panel")) {
      drawPlainPanel(context, x, y, width, height);
      return;
    }
    const spans = (length) => [[0, 0, PIECE], [1, PIECE, length - PIECE], [2, length - PIECE, length]];
    for (const [row, top, bottom] of spans(height)) {
      for (const [column, left, right] of spans(width)) {
        for (let dy = top; dy < bottom; dy += PIECE) {
          for (let dx = left; dx < right; dx += PIECE) {
            const w = Math.min(PIECE, right - dx);
            const h = Math.min(PIECE, bottom - dy);
            context.drawImage(art.images.panel, column * PIECE, row * PIECE, w, h, x + dx, y + dy, w, h);
          }
        }
      }
    }
  }

  function drawPlainPanel(context, x, y, width, height) {
    const thick = 9;
    box(context, COLOURS.night, x + 2, y + 2, width - 4, height - 4);
    drawBeam(context, x + 1, y + 1, thick, height - 2);
    drawBeam(context, x + width - thick - 1, y + 1, thick, height - 2);
    drawBeam(context, x + 1, y + 1, width - 2, thick);
    drawBeam(context, x + 1, y + height - thick - 1, width - 2, thick);
    for (const [cx, cy] of [[x, y], [x + width - 12, y], [x, y + height - 12], [x + width - 12, y + height - 12]]) {
      drawBolt(context, cx, cy);
    }
  }

  // The dark see-through plate behind numbers that lie over the mine. Its cut
  // corners make it look like a 16-bit game's display rather than a web page.
  function drawPlate(context, x, y, width, height, color = "rgba(14, 10, 26, 0.78)") {
    context.fillStyle = color;
    context.fillRect(x + 2, y, width - 4, 1);
    context.fillRect(x + 1, y + 1, width - 2, 1);
    context.fillRect(x, y + 2, width, height - 4);
    context.fillRect(x + 1, y + height - 2, width - 2, 1);
    context.fillRect(x + 2, y + height - 1, width - 4, 1);
  }

  // Four gold corners around the chosen thing; they breathe slowly outwards.
  function drawBrackets(context, x, y, width, height, time = 0) {
    const out = 3 + (time % 0.8 < 0.4 ? 1 : 0);
    const arm = Math.min(16, Math.floor(height / 3) + 2);
    const [left, top, right, bottom] = [x - out, y - out, x + width + out, y + height + out];
    for (const [color, grow] of [[COLOURS.ink, 1], [COLOURS.gold, 0]]) {
      const g = grow;
      for (const [cx, cy, sx, sy] of [[left, top, 1, 1], [right, top, -1, 1], [left, bottom, 1, -1], [right, bottom, -1, -1]]) {
        const across = sx > 0 ? cx : cx - arm;
        const down = sy > 0 ? cy : cy - arm;
        box(context, color, across - g, (sy > 0 ? cy : cy - 3) - g, arm + g * 2, 3 + g * 2);
        box(context, color, (sx > 0 ? cx : cx - 3) - g, down - g, 3 + g * 2, arm + g * 2);
      }
    }
  }

  // Fills from the left. `part` is 0 to 1.
  function drawBar(context, x, y, width, height, part, color, light) {
    box(context, COLOURS.ink, x, y, width, height);
    box(context, "#3a3350", x + 1, y + 1, width - 2, height - 2);
    const filled = Math.round((width - 2) * Math.max(0, Math.min(1, part)));
    box(context, color, x + 1, y + 1, filled, height - 2);
    box(context, light, x + 1, y + 2, filled, Math.max(1, Math.floor(height / 5)));
  }

  const ICON_SIZE = 24;
  const ICON_ORDER = [...Object.keys(UPGRADES), "coin"];

  // An upgrade's picture, or "coin". Without the picture: a coin is painted and
  // an upgrade shows its first letter on a slate.
  function drawIcon(context, art, name, x, y, scale = 1) {
    const size = ICON_SIZE * scale;
    if (art.ready("icons")) {
      context.drawImage(art.images.icons, ICON_ORDER.indexOf(name) * ICON_SIZE, 0, ICON_SIZE, ICON_SIZE, x, y, size, size);
    } else if (name === "coin") {
      drawDisc(context, x + 3 * scale, y + 3 * scale, COLOURS.ink, scale, 0);
      drawDisc(context, x + 3 * scale, y + 3 * scale, COLOURS.amber, scale, 1);
      drawDisc(context, x + 3 * scale, y + 3 * scale, COLOURS.gold, scale, 2);
      box(context, COLOURS.amber, x + 11 * scale, y + 8 * scale, 2 * scale, 9 * scale);
    } else {
      box(context, COLOURS.ink, x + 2 * scale, y + 2 * scale, size - 4 * scale, size - 4 * scale);
      box(context, "#4d5a86", x + 3 * scale, y + 3 * scale, size - 6 * scale, size - 6 * scale);
      drawText(context, UPGRADES[name].label[0], x + size / 2, y + size / 2 - textHeight(scale) / 2, { scale, align: "center", bold: true });
    }
  }

  const GOODS_SIZE = 96; // room every upgrade gets on a shelf or card

  // An upgrade as a thing on a shelf, for screens that show it closely. x and y are the
  // corner of its 96 x 96 room. Smaller pictures stand in the middle of the same floor.
  function drawGoods(context, art, id, x, y) {
    const copy = (name) => {
      const size = art.images[name].naturalHeight; // the cells are square
      const [left, top] = [x + (GOODS_SIZE - size) / 2, y + GOODS_SIZE - size];
      context.drawImage(art.images[name], ICON_ORDER.indexOf(id) * size, 0, size, size, left, top, size, size);
    };
    if (art.ready("goodsBig")) {
      copy("goodsBig");
    } else if (art.ready("goods")) {
      copy("goods");
    } else {
      drawIcon(context, art, id, x + (GOODS_SIZE - ICON_SIZE * 2) / 2, y + GOODS_SIZE - ICON_SIZE * 2, 2);
    }
  }

  const DISC_WIDTHS = [6, 10, 12, 14, 16, 16, 18, 18, 18, 18, 18, 18, 16, 16, 14, 12, 10, 6];

  // A filled circle 18 pixels wide, made smaller all round by `inset`.
  function drawDisc(context, x, y, color, scale, inset) {
    context.fillStyle = color;
    for (let row = inset; row < DISC_WIDTHS.length - inset; row += 1) {
      const width = DISC_WIDTHS[row] - inset * 2;
      context.fillRect(x + ((18 - width) / 2) * scale, y + row * scale, width * scale, scale);
    }
  }

  // --- Menu buttons ---------------------------------------------------------

  const BUTTON_LOOKS = Object.freeze({
    plain: { edge: "#6e3414", face: "#a4561c", light: "#cf7c2c" },
    selected: { edge: "#b3540c", face: "#f09a1e", light: "#ffd34a" },
    go: { edge: "#1f5a1c", face: "#36902c", light: "#6fce4a" },
    goSelected: { edge: "#2c7a1c", face: "#58bd34", light: "#c0f56a" },
    disabled: { edge: "#33304a", face: "#4b4866", light: "#5f5b7e" },
  });

  function lookOf({ disabled, important }, selected) {
    if (disabled) {
      return BUTTON_LOOKS.disabled;
    }
    return BUTTON_LOOKS[important ? (selected ? "goSelected" : "go") : selected ? "selected" : "plain"];
  }

  const BIG_BUTTON = 32; // from this height an important button gets big letters

  // The size of a button's letters, see SIZES in font.js.
  const buttonScale = ({ important, label, width, height }) => (important && height >= BIG_BUTTON && textWidth(label, { scale: 2, bold: true }) <= width - 16 ? 2 : 1);

  // A thick wooden key. The chosen one is lighter, raised and has gold corners,
  // so it can be found without telling the colours apart.
  function drawButton(context, item, { selected, time }) {
    const { x, width, height } = item;
    const y = item.y - (selected ? 1 : 0);
    const look = lookOf(item, selected);
    const depth = 4; // how thick the button looks from the front
    drawPlate(context, x, y, width, height + (selected ? 1 : 0), COLOURS.ink);
    box(context, look.edge, x + 2, y + 2, width - 4, height - 4);
    box(context, look.face, x + 2, y + 2, width - 4, height - 4 - depth);
    box(context, look.light, x + 2, y + 2, width - 4, 1);
    box(context, look.light, x + 2, y + 2, 1, height - 4 - depth);
    const scale = buttonScale(item);
    const textY = y + Math.round((height - depth - textHeight(scale)) / 2);
    const color = item.disabled ? "#a9a4c2" : "#ffffff";
    if (item.level !== undefined) {
      drawText(context, item.label, x + 16, textY, { bold: true, color });
      drawSlider(context, x + width - SLIDER.right - SLIDER.width, y + Math.round((height - depth) / 2), item.level);
    } else if (item.choice !== undefined) {
      drawText(context, item.label, x + 16, textY, { bold: true, color });
      // The arrows keep their places, see spanOf in menus.js, with the word between them.
      const right = x + width - CHOICE_RIGHT;
      const style = { bold: true, color: COLOURS.good };
      drawText(context, "←", right - item.span, textY, style);
      drawText(context, item.choice, right - item.span / 2, textY, { ...style, align: "center" });
      drawText(context, "→", right, textY, { ...style, align: "right" });
    } else if (item.on === undefined) {
      drawText(context, item.label, x + width / 2, textY, { align: "center", bold: true, color, scale });
    } else {
      drawText(context, item.label, x + 16, textY, { bold: true, color });
      drawSwitch(context, x + width - 84, y + Math.round((height - depth - SWITCH_HEIGHT) / 2), item.on);
    }
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
  }

  const SWITCH_HEIGHT = 18;

  // A volume from 0 to MOST_VOLUME: a track with a notch for every step, filled up to a knob.
  // `y` is its middle.
  function drawSlider(context, x, y, level) {
    const at = Math.round((level / MOST_VOLUME) * SLIDER.width);
    box(context, COLOURS.ink, x - 1, y - 4, SLIDER.width + 2, 8);
    box(context, "#4b4866", x, y - 3, SLIDER.width, 6);
    box(context, "#3fa52c", x, y - 3, at, 6);
    for (let step = 1; step < MOST_VOLUME; step += 1) {
      box(context, COLOURS.ink, x + Math.round((step / MOST_VOLUME) * SLIDER.width), y - 3, 1, 6);
    }
    box(context, COLOURS.ink, x + at - 5, y - 9, 10, 18);
    box(context, COLOURS.metalLight, x + at - 4, y - 8, 8, 16);
    box(context, COLOURS.metal, x + at - 4, y + 4, 8, 4);
  }

  // An on/off switch, 72 pixels wide with its word: the knob moves, and the word is written beside it.
  function drawSwitch(context, x, y, on) {
    drawText(context, say(on ? "switch.on" : "switch.off"), x + 28, y + 4, { align: "right", bold: true, color: on ? COLOURS.good : COLOURS.quiet });
    box(context, COLOURS.ink, x + 34, y, 38, SWITCH_HEIGHT);
    box(context, on ? "#3fa52c" : "#4b4866", x + 35, y + 1, 36, SWITCH_HEIGHT - 2);
    box(context, COLOURS.metalLight, x + (on ? 55 : 35), y + 1, 16, SWITCH_HEIGHT - 2);
    box(context, COLOURS.metal, x + (on ? 55 : 35), y + 13, 16, 4);
  }

  // --- Which button does what -------------------------------------------------

  const round = (letter) => ({ round: letter });
  const key = (label) => ({ key: label });
  const mouse = (side) => ({ mouse: side });
  const named = (id) => live({}, "key", () => say(`key.${id}`)); // a key whose name is a word

  // What to press for each action. Keep this in step with src/engine/input.js.
  const BUTTON_MARKS = Object.freeze({
    gamepad: {
      jump: [round("A")], dig: [round("X"), key("RT")], ladder: [round("Y")], use: [round("B")], skill: [key("RB")], switchSkill: [key("LB")], knob: [key("LT")], switchBomb: [key("R3")], map: [key("View")], pause: [key("Menu")],
      ride: [key("↑"), key("↓")], move: [named("stick")], confirm: [round("A")], back: [round("B")], pageBack: [key("LB")], pageOn: [key("RB")],
    },
    keyboard: {
      jump: [named("space")], dig: [key("J"), mouse("left")], ladder: [key("Q"), mouse("right")], use: [key("E")], skill: [key("K")], switchSkill: [key("R")], knob: [key("T")], switchBomb: [key("G")], mute: [key("N")], map: [key("M")], pause: [named("esc")],
      ride: [key("↑"), key("↓")], move: [key("WASD")], confirm: [named("enter")], back: [named("esc")], pageBack: [key("Q")], pageOn: [key("E")],
    },
  });
  // The colours printed on the usual controller.
  const ROUND_COLOURS = Object.freeze({ A: "#3f9e2f", B: "#d23a2e", X: "#2f6fe0", Y: "#d99a00" });
  const MARK_HEIGHT = 18; // also the width of a round button
  const MOUSE_WIDTH = 14;
  const MARK_GAP = 3;

  const markWidth = (mark) => (mark.round ? MARK_HEIGHT : mark.mouse ? MOUSE_WIDTH : Math.max(MARK_HEIGHT, textWidth(mark.key, { bold: true }) + 10));

  function drawMark(context, mark, x, y) {
    if (mark.round) {
      drawDisc(context, x, y, COLOURS.ink, 1, 0);
      drawDisc(context, x, y, ROUND_COLOURS[mark.round], 1, 1);
      drawText(context, mark.round, x + 5, y + 4, { outline: null, color: "#ffffff" });
    } else if (mark.mouse) {
      drawPlate(context, x, y, MOUSE_WIDTH, MARK_HEIGHT, COLOURS.ink);
      drawPlate(context, x + 1, y + 1, MOUSE_WIDTH - 2, MARK_HEIGHT - 2, COLOURS.metalLight);
      box(context, COLOURS.ink, x + 6, y + 1, 2, 7);
      box(context, COLOURS.ink, x + 1, y + 7, MOUSE_WIDTH - 2, 1);
      box(context, COLOURS.alarm, x + (mark.mouse === "left" ? 2 : 8), y + 2, 4, 5);
    } else {
      const width = markWidth(mark);
      drawPlate(context, x, y, width, MARK_HEIGHT, COLOURS.ink);
      box(context, COLOURS.metal, x + 1, y + 2, width - 2, MARK_HEIGHT - 4);
      box(context, "#f4f1ff", x + 2, y + 1, width - 4, 14);
      drawText(context, mark.key, x + width / 2, y + 2, { align: "center", outline: null, color: COLOURS.ink, bold: true });
    }
  }

  const marksWidth = (marks) => marks.reduce((sum, mark) => sum + markWidth(mark) + MARK_GAP, -MARK_GAP);
  const hintWidth = ({ action, text }, device) => marksWidth(BUTTON_MARKS[device][action]) + 6 + textWidth(text);

  // One hint: the buttons for an action and what they do, e.g. "(X) [RT] dig".
  function drawHint(context, hint, device, x, y) {
    let left = x;
    for (const mark of BUTTON_MARKS[device][hint.action]) {
      drawMark(context, mark, left, y);
      left += markWidth(mark) + MARK_GAP;
    }
    drawText(context, hint.text, left + 3, y + 4);
  }

  const PAGE_NAMES = Object.freeze(worded("page", ["shop", "skills", "bombs", "relics"], {}));

  // Right of the shopkeeper's sign and left of the purse. Where the words are long, the tabs
  // get less air, so as to stay `widest`.
  const TABS = Object.freeze({ middle: 396, y: 6, height: 20, air: 9, least: 4, widest: 300 });

  // Where the tabs of the shop's pages are: [{ page, name, x, y, width, height }], or nothing on
  // a screen without them. The same on every page and for every device, so nothing moves while
  // leafing. The menu uses it as well, so what is drawn is what can be pressed.
  function pageTabs(session) {
    if (!PocketMiner.pagesAround(session)) {
      return [];
    }
    const words = PocketMiner.PAGES.map((page) => Math.ceil(textWidth(PAGE_NAMES[page], { bold: true })));
    const air = Math.max(TABS.least, Math.min(TABS.air, Math.floor((TABS.widest - words.reduce((sum, width) => sum + width, 0)) / (words.length * 2))));
    const tabs = PocketMiner.PAGES.map((page, index) => ({ page, name: PAGE_NAMES[page], width: words[index] + air * 2 }));
    let x = TABS.middle - Math.round(tabs.reduce((sum, { width }) => sum + width, 0) / 2);
    return tabs.map((tab) => {
      const placed = { ...tab, x, y: TABS.y, height: TABS.height };
      x += tab.width;
      return placed;
    });
  }

  // The tabs, with the buttons that turn the pages at both ends. `items` is the menu; the chosen
  // tab gets the gold corners. A green dot says that there are diamonds to spend on a skill.
  function drawPageTurns(context, { session, items, device, time }) {
    const tabs = pageTabs(session);
    if (!tabs.length) {
      return;
    }
    const [back, on] = ["pageBack", "pageOn"].map((action) => BUTTON_MARKS[device][action][0]);
    const last = tabs.at(-1);
    drawMark(context, back, tabs[0].x - 6 - markWidth(back), TABS.y + 1);
    drawMark(context, on, last.x + last.width + 6, TABS.y + 1);
    const chosen = items.find((item) => item.tab && item.id === session.selected);
    for (const { page, name, x, y, width, height } of tabs) {
      const here = page === session.screen;
      const lit = page === chosen?.tab;
      drawPlate(context, x, y, width, height, COLOURS.ink);
      drawPlate(context, x + 1, y + 1, width - 2, height - 2, here ? COLOURS.gold : lit ? "#54418c" : "#33265a");
      drawText(context, name, x + width / 2, y + 5, { align: "center", bold: true, ...(here ? { outline: null, color: COLOURS.ink } : { color: lit ? COLOURS.text : COLOURS.quiet }) });
      if (page === "skills" && !here && session.economy.diamonds > 0) {
        drawPlate(context, x + width - 8, y + 2, 6, 6, COLOURS.ink);
        box(context, COLOURS.good, x + width - 7, y + 3, 4, 4);
      }
    }
    if (chosen) {
      drawBrackets(context, chosen.x, chosen.y, chosen.width, chosen.height, time);
    }
  }

  // Several hints in the middle of a line. They go on more lines if they must.
  function drawHints(context, hints, device, centre, y, width) {
    for (const [index, line] of hintLines(hints, device, width).entries()) {
      let x = Math.round(centre - line.width / 2);
      for (const hint of line.hints) {
        drawHint(context, hint, device, x, y + index * HINT_LINE);
        x += hintWidth(hint, device) + HINT_GAP;
      }
    }
  }

  const HINT_GAP = 18;
  const HINT_LINE = MARK_HEIGHT + 6; // from one line of hints to the next

  function hintLines(hints, device, width) {
    const lines = [];
    for (const hint of hints) {
      const size = hintWidth(hint, device);
      const line = lines.at(-1);
      if (line && line.width + HINT_GAP + size <= width) {
        line.hints.push(hint);
        line.width += HINT_GAP + size;
      } else {
        lines.push({ hints: [hint], width: size });
      }
    }
    return lines;
  }

  // --- Arrow and speech -------------------------------------------------------

  // A fat arrowhead pointing along (dx, dy), which must have length 1. Each
  // pixel is tested against the triangle, so any direction stays sharp.
  function drawArrow(context, centreX, centreY, dx, dy, color) {
    const reach = 17;
    for (const [paint, size] of [[COLOURS.ink, 15], [color, 11]]) {
      context.fillStyle = paint;
      for (let y = -reach; y <= reach; y += 1) {
        for (let x = -reach; x <= reach; x += 1) {
          const along = x * dx + y * dy;
          const across = Math.abs(x * dy - y * dx);
          if (along >= -size * 0.6 && across <= (size - along) * 0.62) {
            context.fillRect(centreX + x, centreY + y, 1, 1);
          }
        }
      }
    }
  }

  const BUBBLE_TEXT_WIDTH = 210;
  const BUBBLE_LINE = 16; // from one line of text to the next
  const BUBBLE_TOP = 8; // from the edge of the bubble to the first letters
  const TAIL = 9;

  // Room for so many lines of text, with the last one's hanging tails.
  const bubbleHeight = (lines) => lines * BUBBLE_LINE + BUBBLE_TOP + 5;

  // Where a bubble lies when its tail points at (x, y): above that point if
  // there is room, otherwise below it, and always inside the picture.
  function placeBubble(text, x, y, { width, height }) {
    const lines = wrapText(text, Math.min(BUBBLE_TEXT_WIDTH, width - 32));
    const w = Math.max(...lines.map((line) => textWidth(line))) + 24;
    const h = bubbleHeight(lines.length);
    const above = y - TAIL - h >= 2;
    const left = Math.round(Math.max(2, Math.min(width - w - 2, x - w / 2)));
    const top = Math.round(Math.max(2, Math.min(height - h - 2, above ? y - TAIL - h : y + TAIL)));
    return { lines, x: left, y: top, width: w, height: h, above };
  }

  function drawSpeechBubble(context, text, x, y, picture) {
    const bubble = placeBubble(text, x, y, picture);
    // The tail stays clear of the bubble's round corners.
    const tailX = Math.round(Math.max(bubble.x + 10, Math.min(bubble.x + bubble.width - 11, x)));
    drawBubbleBody(context, bubble);
    bubble.lines.forEach((line, index) => drawText(context, line, bubble.x + bubble.width / 2, bubble.y + BUBBLE_TOP + index * BUBBLE_LINE, { align: "center", color: COLOURS.ink, outline: null }));
    for (let row = 0; row < TAIL; row += 1) {
      const half = Math.floor((TAIL - row) / 2);
      const line = bubble.above ? bubble.y + bubble.height - 2 + row : bubble.y + 1 - row;
      box(context, COLOURS.ink, tailX - half - 2, line, half * 2 + 5, 1);
      box(context, "#ffffff", tailX - half, line, half * 2 + 1, 1);
    }
  }

  // The empty bubble; the shopkeeper writes in his own way.
  function drawBubbleBody(context, { x, y, width, height }) {
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 2, y + 2, width - 4, height - 4, "#ffffff");
    box(context, "#d5d3e6", x + 4, y + height - 4, width - 8, 2);
  }

  Object.assign(PocketMiner, {
    COLOURS, TITLE_STYLE, BUTTON_MARKS, BUBBLE_LINE, BUBBLE_TOP, GOODS_SIZE, HINT_LINE, box, speckle, drawBeam, drawBolt, drawPaper, drawPanel, drawPlate, drawBrackets, drawBar, drawIcon, drawGoods, buttonScale, drawButton,
    drawHint, drawHints, drawMark, markWidth, drawPageTurns, pageTabs, hintWidth, hintLines, drawArrow, bubbleHeight, placeBubble, drawBubbleBody, drawSpeechBubble,
  });
})();
