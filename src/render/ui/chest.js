"use strict";

// The big moment of a golden chest: the lid rattles, light pours out, three reels spin
// through the relics and stop one by one, and then the prizes are laid out to choose
// from. The offer comes from src/game/systems/chests.js, the timing of the steps and the
// sounds from session.js, and the cards' places from src/game/menus.js. This file only
// paints.
(() => {
  const { CHEST_SHOW, COLOURS, FUSIONS, GOODS_SIZE, RELICS, TITLE_STYLE, UPGRADES, box, drawBrackets, drawButton, drawGoods, drawHints, drawPlate, drawText, effectOf, formatCount, prizeCards, relicLevel, textWidth, wrapText } = PocketMiner;

  const CARD_RISE = 0.35; // seconds a card takes to jump out of the chest
  const CARD_DELAY = 0.09;
  const TEXT_LINE = 15;
  const RELIC_IDS = Object.keys(RELICS);
  const RELIC_SIZE = 64;
  const CHEST = Object.freeze({ width: 160, height: 144 });
  const REEL = Object.freeze({ size: 80, gap: 12 });
  const REEL_SPEED = 13; // pictures per second
  const RAYS = 14;
  const LIGHT = Object.freeze(["#fff7c8", "#ffe27a", "#f7b02e"]);

  // A relic's picture, 64 x 64. Until it exists: its first letter on a purple tile.
  function drawRelic(context, art, id, x, y) {
    if (art.ready("relics")) {
      context.drawImage(art.images.relics, RELIC_IDS.indexOf(id) * RELIC_SIZE, 0, RELIC_SIZE, RELIC_SIZE, x, y, RELIC_SIZE, RELIC_SIZE);
      return;
    }
    drawPlate(context, x + 6, y + 6, 52, 52, COLOURS.ink);
    drawPlate(context, x + 7, y + 7, 50, 50, "#7a3fc0");
    drawText(context, RELICS[id].label[0], x + 32, y + 17, { ...TITLE_STYLE, scale: 4, align: "center" });
  }

  const FUSION_IDS = Object.keys(FUSIONS);
  const FUSION_SIZE = 80;

  // A fusion's picture, 80 x 80. Until it exists: both parts, one behind the other.
  function drawFusion(context, art, id, x, y) {
    if (art.ready("fusions")) {
      context.drawImage(art.images.fusions, FUSION_IDS.indexOf(id) * FUSION_SIZE, 0, FUSION_SIZE, FUSION_SIZE, x, y, FUSION_SIZE, FUSION_SIZE);
      return;
    }
    const [first, second] = FUSIONS[id].parts;
    drawRelic(context, art, first, x, y);
    drawRelic(context, art, second, x + 16, y + 16);
  }

  function drawChestChoice(context, view) {
    const { session, width, height, time } = view;
    const { all } = session.shift.choice;
    const age = session.time - session.shownAt;
    const after = age - CHEST_SHOW.seconds; // seconds since the prizes appeared
    box(context, `rgba(8, 5, 18, ${Math.min(0.86, 0.3 + age * 2).toFixed(2)})`, 0, 0, width, height);
    const floor = height - 26;
    drawRays(context, width / 2, floor - 70, age, time, all && after > 0);
    if (after < 0) {
      drawOpening(context, view, age, floor);
    } else {
      drawPrizes(context, view, after, floor);
    }
  }

  // Beams of light that turn slowly and get wider towards their end.
  function drawRays(context, x, y, age, time, colourful) {
    const reach = Math.min(1, Math.max(0, (age - 0.35) / 0.7)) * 620;
    if (reach === 0) {
      return;
    }
    for (let ray = 0; ray < RAYS; ray += 1) {
      const angle = (ray / RAYS) * Math.PI * 2 + time * 0.25;
      const half = ray % 2 ? 0.07 : 0.12; // of a turn, in radians
      context.fillStyle = colourful ? ["rgba(255, 90, 110, 0.34)", "rgba(255, 226, 122, 0.34)", "rgba(90, 200, 255, 0.34)"][ray % 3] : `rgba(255, 210, 90, ${ray % 2 ? 0.14 : 0.24})`;
      fillTriangle(context, { x, y }, { x: x + Math.cos(angle - half) * reach, y: y + Math.sin(angle - half) * reach }, { x: x + Math.cos(angle + half) * reach, y: y + Math.sin(angle + half) * reach });
    }
  }

  // A triangle made of rows two pixels high. The canvas's own shapes would have soft edges.
  function fillTriangle(context, ...corners) {
    const { height } = context.canvas;
    const from = Math.max(0, Math.floor(Math.min(...corners.map((corner) => corner.y)) / 2) * 2);
    const to = Math.min(height, Math.max(...corners.map((corner) => corner.y)));
    for (let y = from; y < to; y += 2) {
      const crossings = corners.flatMap((a, index) => {
        const b = corners[(index + 1) % 3];
        const [middle, low, high] = [y + 1, Math.min(a.y, b.y), Math.max(a.y, b.y)];
        return middle >= low && middle < high ? [a.x + ((middle - a.y) / (b.y - a.y)) * (b.x - a.x)] : [];
      });
      if (crossings.length === 2) {
        const left = Math.round(Math.min(...crossings) / 2) * 2;
        context.fillRect(left, y, Math.round(Math.max(...crossings) / 2) * 2 - left, 2);
      }
    }
  }

  // Coins thrown up by the chest. Each follows its own curve, worked out from the time
  // alone, so nothing has to be remembered.
  function drawFountain(context, x, y, age) {
    for (let coin = 0; coin < 60; coin += 1) {
      const born = 0.7 + (coin * 0.037) % 1.9;
      const flown = (age - born) % 1.9;
      if (age < born) {
        continue;
      }
      const sideways = Math.sin(coin * 12.9) * 190;
      const upwards = 250 + (Math.sin(coin * 7.3) + 1) * 90;
      const left = Math.round(x + sideways * flown);
      const top = Math.round(y - upwards * flown + 330 * flown * flown);
      const thin = Math.floor(flown * 14 + coin) % 4; // it spins
      context.fillStyle = "#6b3a08";
      context.fillRect(left - 3 + (thin === 2 ? 2 : thin % 2), top - 3, thin === 2 ? 3 : 7 - (thin % 2) * 2, 7);
      context.fillStyle = LIGHT[coin % 3];
      context.fillRect(left - 2 + (thin === 2 ? 2 : thin % 2), top - 2, thin === 2 ? 1 : 5 - (thin % 2) * 2, 5);
    }
  }

  function drawBigChest(context, art, x, floor, frame, jolt = 0) {
    const left = Math.round(x - CHEST.width / 2) + jolt;
    if (art.ready("chestBig")) {
      context.drawImage(art.images.chestBig, frame * CHEST.width, 0, CHEST.width, CHEST.height, left, floor - CHEST.height, CHEST.width, CHEST.height);
      return;
    }
    drawPlate(context, left + 24, floor - 84, 112, 84, COLOURS.ink);
    drawPlate(context, left + 26, floor - 50, 108, 48, "#d99a1a");
    drawPlate(context, left + 26, floor - 82 - (frame > 1 ? 24 : 0), 108, 30, "#ffe27a");
  }

  function drawOpening(context, { art, session, width }, age, floor) {
    const { opens, stops } = CHEST_SHOW;
    const x = width / 2;
    const frame = age < opens * 0.45 ? 0 : age < opens ? 1 : age < opens + 0.14 ? 2 : 3;
    const jolt = age < opens ? (Math.floor(age * 28) % 3) - 1 : 0;
    drawText(context, age < opens ? "What is in there..." : "Ooooh!", x, 20, { ...TITLE_STYLE, scale: 3, align: "center" });
    if (age > opens) {
      drawFountain(context, x, floor - 80, age);
    }
    drawBigChest(context, art, x, floor, frame, jolt * 2);
    if (age < opens) {
      return;
    }
    const { options } = session.shift.choice;
    const total = options.length * (REEL.size + REEL.gap) - REEL.gap;
    options.forEach((option, index) => {
      const left = Math.round(x - total / 2) + index * (REEL.size + REEL.gap);
      const rise = Math.round(90 * (1 - Math.min(1, (age - opens) / 0.25)) ** 2);
      drawReel(context, art, option, index, left, 74 + rise, age, stops[index]);
    });
  }

  // One window of the slot machine. The pictures run past until `stop`, then the prize
  // drops into place and the frame lights up.
  function drawReel(context, art, option, index, x, y, age, stop) {
    const { size } = REEL;
    const stopped = age >= stop;
    drawPlate(context, x - 4, y - 4, size + 8, size + 8, stopped ? COLOURS.gold : "#8a5a1a");
    drawPlate(context, x - 1, y - 1, size + 2, size + 2, COLOURS.ink);
    box(context, stopped ? "#4a2f96" : "#1b1438", x, y, size, size);
    context.save();
    context.beginPath();
    context.rect(x, y, size, size);
    context.clip();
    if (stopped) {
      const bounce = Math.round(Math.max(0, 1 - (age - stop) / 0.18) * 14);
      drawPrizePicture(context, art, option, x + size / 2, y + size / 2 + bounce);
      const flash = 1 - (age - stop) / 0.25;
      if (flash > 0) {
        box(context, `rgba(255, 250, 210, ${flash.toFixed(2)})`, x, y, size, size);
      }
    } else {
      const turned = age * REEL_SPEED + index * 5;
      const within = Math.floor((turned % 1) * size);
      for (const step of [0, 1]) {
        const id = RELIC_IDS[(Math.floor(turned) + RELIC_IDS.length - step + index * 3) % RELIC_IDS.length];
        drawRelic(context, art, id, x + (size - RELIC_SIZE) / 2, y + (size - RELIC_SIZE) / 2 + within - step * size);
      }
    }
    context.restore();
  }

  function drawPrizePicture(context, art, option, x, y) {
    if (option.fusion) {
      drawFusion(context, art, option.fusion, Math.round(x - FUSION_SIZE / 2), Math.round(y - FUSION_SIZE / 2));
    } else if (option.relic) {
      drawRelic(context, art, option.relic, Math.round(x - RELIC_SIZE / 2), Math.round(y - RELIC_SIZE / 2));
    } else {
      drawGoods(context, art, option.id, Math.round(x - GOODS_SIZE / 2), Math.round(y - GOODS_SIZE / 2));
    }
  }

  const RAINBOW = Object.freeze(["#ff5a6e", "#ff9a2e", "#ffe27a", "#8df25a", "#5ac8ff", "#c9a8ff"]);

  function drawPrizes(context, { art, device, items, session, time, width, height }, after, floor) {
    const { options, all, picks = 1, teeth = 0 } = session.shift.choice;
    const melts = options.some((option) => option.fusion);
    const middle = width / 2;
    drawFountain(context, middle, floor - 40, after + 2);
    const cards = prizeCards(options, width, height).map((card, index) => ({ ...card, rise: riseOf(after - index * CARD_DELAY) }));
    const [{ y: top, height: tall }] = cards;
    if (all) {
      const loud = time % 0.3 < 0.15;
      drawText(context, "ALL THREE!", middle, top - 58, { ...TITLE_STYLE, scale: 4, align: "center", color: loud ? "#ffffff" : COLOURS.gold });
    } else {
      drawText(context, melts ? "FUSION!" : "Finders keepers!", middle, top - 58, { ...TITLE_STYLE, scale: 4, align: "center", ...(melts ? { color: RAINBOW[Math.floor(time * 10) % RAINBOW.length], shade: null } : {}) });
    }
    drawText(context, all ? "The chest was in a good mood. Do not ask questions." : melts ? "Two of your things have fallen in love." : picks > 1 ? "Sticky fingers! Take two." : options.length < 3 ? "One more. Nobody is looking." : "Take one. The lid will not wait for the others.", middle, top - 21, { align: "center" });
    if (teeth > 0) {
      drawText(context, `And in the dust below: ${teeth === 1 ? "A GOLD TOOTH!" : `${formatCount(teeth)} GOLD TEETH!`}`, middle, top + tall + 38, { ...TITLE_STYLE, align: "center" });
    }
    const chosen = (card) => all || card.id === session.selected;
    cards.sort((a, b) => Number(chosen(a)) - Number(chosen(b))); // the chosen card last, so its gold corners lie on top
    for (const card of cards) {
      drawPrize(context, art, session.economy, { ...card, y: card.y + card.rise }, { selected: chosen(card), brackets: !all, time });
    }
    if (all) {
      items.forEach((item) => drawButton(context, item, { selected: true, time }));
    } else {
      drawHints(context, [{ action: "confirm", text: "take it" }], device, middle, top + tall + 14, width - 40);
    }
  }

  // Pixels a card still is below its place.
  const riseOf = (age) => Math.round(260 * (1 - Math.max(0, Math.min(1, age / CARD_RISE))) ** 3);

  function drawPrize(context, art, economy, { prize, x, y, width, height }, { selected, brackets, time }) {
    const middle = x + Math.round(width / 2);
    const rare = Boolean(prize.relic || prize.fusion);
    const edge = prize.fusion ? RAINBOW[Math.floor(time * 10) % RAINBOW.length] : rare ? COLOURS.gold : COLOURS.ink;
    drawPlate(context, x, y, width, height, edge);
    drawPlate(context, x + 2, y + 2, width - 4, height - 4, selected ? (rare ? "#5a35a8" : "#2b3f8f") : rare ? "#2c1b58" : "#182052");
    const write = (text, from, options = {}) => {
      const lines = wrapText(text, width - 22, options);
      lines.forEach((line, index) => drawText(context, line, middle, y + from + index * TEXT_LINE, { align: "center", ...options }));
      return from + lines.length * TEXT_LINE;
    };
    // A long name gets smaller letters rather than a second line.
    const writeName = (name) => {
      const style = { bold: true, color: selected ? COLOURS.gold : COLOURS.text };
      const fits = textWidth(name, { ...style, scale: 2 }) <= width - 16;
      write(name, fits ? 11 : 14, { ...style, scale: fits ? 2 : 1 });
    };
    if (prize.fusion) {
      const { label, joke, parts, tell } = FUSIONS[prize.fusion];
      writeName(label);
      drawNiche(context, middle, y + 72, time);
      drawFusion(context, art, prize.fusion, middle - FUSION_SIZE / 2, y + 30);
      const below = write(parts.map((part) => RELICS[part].label).join(" + "), 116, { color: COLOURS.gold });
      const end = write(tell, below + 3, { bold: true, color: COLOURS.good });
      write(joke, end + 3, { color: COLOURS.text });
    } else if (rare) {
      const { label, joke, levels, tell } = RELICS[prize.relic];
      const level = relicLevel(economy, prize.relic);
      writeName(label);
      drawNiche(context, middle, y + 68, time);
      drawRelic(context, art, prize.relic, middle - RELIC_SIZE / 2, y + 36);
      write(level ? `Level ${level} → ${level + 1}` : "NEW!", 110, { bold: true, color: level ? COLOURS.good : time % 0.6 < 0.3 ? "#ffffff" : COLOURS.gold });
      const below = write(tell(levels[level]), 128, { bold: true, color: COLOURS.good });
      const hint = PocketMiner.meltHint(economy, prize.relic); // more useful than a joke
      write(hint ?? joke, below + 4, { color: hint ? COLOURS.gold : COLOURS.text });
    } else {
      const { label, show } = UPGRADES[prize.id];
      const now = economy.levels[prize.id];
      writeName(label);
      drawGoods(context, art, prize.id, middle - GOODS_SIZE / 2, y + 30);
      write(`+${prize.levels} ${prize.levels === 1 ? "level" : "levels"}`, 132, { ...TITLE_STYLE, scale: 2 });
      write(show(effectOf(prize.id, now)), 156, { color: COLOURS.quiet });
      write(`→ ${show(effectOf(prize.id, now + prize.levels))}`, 172, { bold: true, color: COLOURS.good });
    }
    if (selected && brackets) {
      drawBrackets(context, x, y, width, height, time);
    }
  }

  // A small sun behind a relic.
  function drawNiche(context, x, y, time) {
    context.fillStyle = "rgba(255, 226, 122, 0.2)";
    for (let ray = 0; ray < 10; ray += 1) {
      const angle = (ray / 10) * Math.PI * 2 + time * 0.6;
      const at = (turn) => ({ x: x + Math.cos(angle + turn) * 46, y: y + Math.sin(angle + turn) * 33 });
      fillTriangle(context, { x, y }, at(-0.15), at(0.15));
    }
  }

  Object.assign(PocketMiner, { drawChestChoice, drawFusion, drawRelic });
})();
