"use strict";

// The page with the big skills, and the small display of the one on the button while
// digging. Skills, prices and strengths come from src/game/skills.js and the cards' places
// from src/game/menus.js; nothing here changes the game.
(() => {
  const { COLOURS, SKILLS, TITLE_STYLE, box, drawBar, drawBrackets, drawButton, drawIcon, drawPlate, drawText, formatMoney, hasSkill, skillLevel, skillPrice, textWidth, usableSkills, wrapText } = PocketMiner;

  const IDS = Object.keys(SKILLS);
  const BIG = 64;
  const SMALL = 24;
  const WALL = 128; // the rock texture repeats after this many pixels
  const FLASH_SECONDS = 0.5;

  // A skill's emblem, `size` 64 or 24. Until the picture exists: its first letter.
  function drawSkill(context, art, id, x, y, size) {
    const name = size === BIG ? "skills" : "skillIcons";
    if (art.ready(name)) {
      context.drawImage(art.images[name], IDS.indexOf(id) * size, 0, size, size, x, y, size, size);
      return;
    }
    drawPlate(context, x, y, size, size, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, size - 2, size - 2, "#6a3fb0");
    const scale = size === BIG ? 3 : 1;
    drawText(context, SKILLS[id].label.replace("The ", "")[0], x + size / 2, y + size / 2 - 3.5 * scale, { ...TITLE_STYLE, scale, align: "center" });
  }

  // The gold tooth, 24 x 24.
  function drawTooth(context, art, x, y) {
    if (art.ready("tooth")) {
      context.drawImage(art.images.tooth, x, y);
      return;
    }
    box(context, COLOURS.ink, x + 5, y + 3, 14, 18);
    box(context, COLOURS.gold, x + 6, y + 4, 12, 10);
    box(context, COLOURS.gold, x + 6, y + 14, 4, 6);
    box(context, COLOURS.gold, x + 14, y + 14, 4, 6);
    box(context, "#fff4b0", x + 7, y + 5, 3, 6);
  }

  // When each skill was last bought, to let its card light up. Forgotten on leaving.
  const bought = { levels: null, at: {} };

  function noticePurchases(session) {
    const { economy, time, shownAt } = session;
    if (bought.shownAt !== shownAt) {
      Object.assign(bought, { shownAt, levels: { ...economy.skills }, at: {} });
    }
    for (const id of IDS) {
      if (skillLevel(economy, id) > (bought.levels[id] ?? 0)) {
        bought.at[id] = time;
        bought.levels[id] = skillLevel(economy, id);
      }
    }
  }

  function drawSkills(context, view) {
    const { art, items, session, time, width, height } = view;
    const { economy } = session;
    noticePurchases(session);
    box(context, "#140b26", 0, 0, width, height);
    for (let y = 0; art.ready("wall") && y < height; y += WALL) {
      for (let x = 0; x < width; x += WALL) {
        context.drawImage(art.images.wall, 0, WALL * 3, WALL, WALL, x, y, WALL, WALL); // the Abyssal Crown's
      }
    }
    box(context, "rgba(12, 6, 28, 0.55)", 0, 0, width, height);
    const cards = items.filter((item) => item.skill);
    const [first, last] = [cards[0], cards.at(-1)];
    drawText(context, "Showing off", width / 2, first.y - 58, { ...TITLE_STYLE, scale: 3, align: "center" });
    drawText(context, "Teeth buy the trick. Money makes it bigger.", width / 2, first.y - 26, { align: "center", bold: true });
    drawPurse(context, art, economy, first.x, last.x + last.width, first.y - 56);
    cards.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected)); // the chosen one on top
    for (const card of cards) {
      drawSkillCard(context, art, economy, card, { selected: card.id === session.selected, time, since: session.time - (bought.at[card.skill] ?? -Infinity) });
    }
    if (economy.teeth === 0 && !IDS.some((id) => hasSkill(economy, id))) {
      drawText(context, "Gold teeth grow in golden chests, and in the mouths of very large grubs.", width / 2, first.y + first.height + 14, { align: "center", color: COLOURS.gold });
    }
    for (const item of items.filter((candidate) => !candidate.skill)) {
      drawButton(context, item, { selected: item.id === session.selected, time });
    }
  }

  // Both currencies, left and right of the heading.
  function drawPurse(context, art, economy, left, right, y) {
    drawTooth(context, art, left, y);
    drawText(context, String(economy.teeth), left + 28, y + 5, { ...TITLE_STYLE, scale: 2 });
    const money = formatMoney(economy.money);
    drawText(context, money, right, y + 5, { ...TITLE_STYLE, scale: 2, align: "right" });
    drawIcon(context, art, "coin", right - textWidth(money, { scale: 2, bold: true }) - 28, y);
  }

  function drawSkillCard(context, art, economy, card, { selected, time, since }) {
    const { skill: id, x, width, height } = card;
    const y = card.y - (selected ? 2 : 0);
    const { label, joke, always } = SKILLS[id];
    const level = skillLevel(economy, id);
    const middle = x + Math.round(width / 2);
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#4a2f96" : level ? "#2a1d5c" : "#1b1438");
    drawText(context, label, middle, y + 12, { align: "center", bold: true, scale: 2, color: selected ? COLOURS.gold : COLOURS.text });
    // A slow glow behind what he owns, so the page shows what it is all about.
    if (level) {
      const glow = 3 + Math.round(Math.sin(time * 3 + x) * 2);
      drawPlate(context, middle - BIG / 2 - glow, y + 38 - glow, BIG + glow * 2, BIG + glow * 2, "#6a3fb0");
    }
    drawSkill(context, art, id, middle - BIG / 2, y + 38, BIG);
    const write = (text, top, options = {}) => {
      const lines = wrapText(text, width - 18, options);
      lines.forEach((line, index) => drawText(context, line, middle, top + index * (options.scale === 2 ? 20 : 12), { align: "center", ...options }));
    };
    write(level ? `Level ${level}` : always ? "Always on" : "On the skill button", y + 114, { bold: true, color: level ? COLOURS.gold : COLOURS.quiet });
    write(joke, y + 132, { color: COLOURS.text });
    writeStrength(write, id, level, y + 162);
    drawSkillPrice(context, art, economy, id, middle, y + height - 32);
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
    if (since < FLASH_SECONDS) {
      drawPlate(context, x, y, width, height, `rgba(255, 246, 190, ${((1 - since / FLASH_SECONDS) * 0.7).toFixed(2)})`);
    }
  }

  // What it does now, and what one more level would do.
  function writeStrength(write, id, level, y) {
    const { effect, maxLevel, show } = SKILLS[id];
    if (level) {
      write(show(effect(level)), y, { color: COLOURS.quiet });
    }
    if (level < maxLevel) {
      write(`→ ${show(effect(level + 1))}`, y + (level ? 16 : 6), { bold: true, color: COLOURS.good });
    }
  }

  function drawSkillPrice(context, art, economy, id, middle, y) {
    const price = skillPrice(economy, id);
    if (!price) {
      drawText(context, "MASTERED", middle, y + 6, { align: "center", scale: 2, bold: true, color: COLOURS.good });
      return;
    }
    const affordable = economy.teeth >= (price.teeth ?? 0) && economy.money >= (price.money ?? 0);
    const text = price.teeth ? String(price.teeth) : formatMoney(price.money);
    const inner = textWidth(text, { scale: 2, bold: true }) + 28;
    const width = inner + 18;
    const x = middle - Math.round(width / 2);
    drawPlate(context, x, y, width, 25, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, 23, affordable ? COLOURS.paper : "#8b84a3");
    if (price.teeth) {
      drawTooth(context, art, x + 7, y);
    } else {
      drawIcon(context, art, "coin", x + 7, y);
    }
    drawText(context, text, x + 36, y + 6, { scale: 2, bold: true, outline: null, color: COLOURS.ink });
  }

  // While digging: the skill on the button, filling up while it recharges. Drawn from its
  // lower left corner. Nothing is shown before he has one.
  function drawSkillDisplay(context, art, { economy, recharge, miner }, x, bottom, time) {
    const id = economy.chosenSkill;
    if (!id || !hasSkill(economy, id)) {
      return;
    }
    const left = recharge[id] ?? 0;
    const ready = left <= 0;
    const y = bottom - 34;
    const width = 118;
    drawPlate(context, x, y, width, 34);
    if (ready && !miner.stunt && time % 1.2 < 0.6) {
      drawPlate(context, x + 3, y + 3, 28, 28, COLOURS.gold);
    }
    context.globalAlpha = ready || miner.stunt ? 1 : 0.45;
    drawSkill(context, art, id, x + 5, y + 5, SMALL);
    context.globalAlpha = 1;
    drawText(context, SKILLS[id].label.replace("The ", ""), x + 36, y + 6, { bold: true, color: ready ? COLOURS.gold : COLOURS.text });
    if (ready) {
      drawText(context, usableSkills(economy).length > 1 ? "ready, or switch" : "ready!", x + 36, y + 19, { color: COLOURS.good });
    } else {
      drawBar(context, x + 36, y + 19, width - 44, 9, 1 - left / SKILLS[id].recharge, "#8a5ae0", "#c9a8ff");
    }
  }

  Object.assign(PocketMiner, { drawSkillDisplay, drawSkills, drawTooth });
})();
