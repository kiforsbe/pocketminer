"use strict";

// The page with the big skills, and the small display of the one on the button while
// digging. Skills, prices and strengths come from src/game/skills.js and the cards' places
// from src/game/menus.js; nothing here changes the game.
(() => {
  const { COLOURS, SKILLS, TITLE_STYLE, box, drawBar, drawBrackets, drawButton, drawIcon, drawPageTurns, drawPlate, drawText, textHeight, formatCount, formatMoney, hasSkill, skillLevel, skillPrice, textWidth, usableSkills, wrapText } = PocketMiner;

  const IDS = Object.keys(SKILLS);
  const BIG = 64;
  const SMALL = 24;
  const WALL = 128; // the rock texture repeats after this many pixels
  const FLASH_SECONDS = 0.5;
  const TEXT_LINE = 15; // from one line of text on a card to the next
  const STAGE_HEIGHT = 84; // the lit niche an emblem stands in
  const RAYS = 12;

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
    drawText(context, SKILLS[id].label.replace("The ", "")[0], x + size / 2, y + size / 2 - textHeight(scale) / 2, { ...TITLE_STYLE, scale, align: "center" });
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
    drawBackWall(context, art, 3, width, height); // the Abyssal Crown's
    const cards = items.filter((item) => item.skill);
    const poor = economy.teeth === 0 && !IDS.some((id) => hasSkill(economy, id)); // has to learn what teeth are
    drawPageHeading(context, view, "Showing off", poor ? "Gold teeth grow in golden chests, and in the mouths of very large grubs." : "Teeth buy the trick. Money makes it bigger.", poor);
    cards.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected)); // the chosen one on top
    for (const card of cards) {
      drawSkillCard(context, art, economy, card, { selected: card.id === session.selected, time, since: session.time - (bought.at[card.skill] ?? -Infinity) });
    }
    for (const item of items.filter((candidate) => !candidate.skill)) {
      drawButton(context, item, { selected: item.id === session.selected, time });
    }
  }

  // Dark rock behind a page; `layer` says from which layer of the mine.
  function drawBackWall(context, art, layer, width, height) {
    box(context, "#140b26", 0, 0, width, height);
    for (let y = 0; art.ready("wall") && y < height; y += WALL) {
      for (let x = 0; x < width; x += WALL) {
        context.drawImage(art.images.wall, 0, WALL * layer, WALL, WALL, x, y, WALL, WALL);
      }
    }
    box(context, "rgba(12, 6, 28, 0.55)", 0, 0, width, height);
  }

  // The top of every page beside the shop itself: the purse and the tabs, the heading and one
  // line of text. Always at the same height, so nothing jumps when leafing from page to page.
  function drawPageHeading(context, { art, session, device, width }, title, line, shines = false) {
    drawPurse(context, art, session.economy, 10, width - 10, 4);
    drawPageTurns(context, session, device);
    drawText(context, title, width / 2, 31, { ...TITLE_STYLE, scale: 3, align: "center" });
    drawText(context, line, width / 2, 58, { align: "center", color: shines ? COLOURS.gold : COLOURS.text });
  }

  // Both currencies, in the upper corners.
  function drawPurse(context, art, economy, left, right, y) {
    drawTooth(context, art, left, y);
    drawText(context, formatCount(economy.teeth), left + 28, y + 5, { ...TITLE_STYLE, scale: 2 });
    const money = formatMoney(economy.money);
    drawText(context, money, right, y + 5, { ...TITLE_STYLE, scale: 2, align: "right" });
    drawIcon(context, art, "coin", right - textWidth(money, { scale: 2, bold: true }) - 30, y);
  }

  // The niches, painted once for each look: testing every pixel is too slow for each frame.
  const stages = new Map();

  // A niche with rays of light coming from its middle. `turned` moves the rays by half a
  // step, so changing between the two makes them turn.
  function stagePicture(width, height, owned, turned) {
    const key = `${width}x${height} ${owned} ${turned}`;
    if (!stages.has(key)) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      const [night, ray, halo] = owned ? ["#3c2383", "#6237b8", "#9560ee"] : ["#120c28", "#1e1642", "#30255e"];
      drawPlate(context, 0, 0, width, height, COLOURS.ink);
      drawPlate(context, 1, 1, width - 2, height - 2, night);
      for (let y = 2; y < height - 2; y += 1) {
        for (let x = 2; x < width - 2; x += 1) {
          const [dx, dy] = [x + 0.5 - width / 2, y + 0.5 - height / 2];
          const turn = (Math.atan2(dy, dx) / (Math.PI * 2)) * RAYS + (turned ? 0.5 : 0);
          const inHalo = Math.hypot(dx, dy) < HALO;
          if (inHalo || turn - Math.floor(turn) < 0.5) {
            box(context, inHalo ? halo : ray, x, y, 1, 1);
          }
        }
      }
      stages.set(key, canvas);
    }
    return stages.get(key);
  }

  const HALO = 38; // radius of the light right behind the emblem

  // What he owns shines; the rays turn behind the skill being looked at.
  function drawStage(context, { x, y, width, height }, { owned, selected, time }) {
    context.drawImage(stagePicture(width, height, owned, selected && time % 1 < 0.5), x, y);
  }

  function drawSkillCard(context, art, economy, card, { selected, time, since }) {
    const { skill: id } = card;
    const { label, joke, always, effect, maxLevel, show } = SKILLS[id];
    const level = skillLevel(economy, id);
    drawBigCard(context, art, economy, card, {
      selected, time, since, label, joke, level, price: skillPrice(economy, id),
      under: level ? `Level ${level}` : always ? "Always on" : "Skill button",
      now: level ? show(effect(level)) : null, next: level < maxLevel ? show(effect(level + 1)) : null,
      stage: STAGE_HEIGHT, drawPicture: (x, y) => drawSkill(context, art, id, x - BIG / 2, y - BIG / 2, BIG),
    });
  }

  // One large card. `price` is { teeth }, { money } or null when there is nothing left to
  // buy; `now` and `next` say how strong it is; drawPicture gets the middle of its stage.
  function drawBigCard(context, art, economy, card, { selected, time, since, label, joke, level, price, under, now, next, stage: stageHeight, drawPicture }) {
    const { x, width, height } = card;
    const y = card.y - (selected ? 2 : 0);
    const middle = x + Math.round(width / 2);
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#4a2f96" : level ? "#2a1d5c" : "#1b1438");
    drawText(context, label, middle, y + 9, { align: "center", bold: true, color: selected ? COLOURS.gold : COLOURS.text });
    const stage = { x: x + 5, y: y + 26, width: width - 10, height: stageHeight };
    drawStage(context, stage, { owned: level > 0, selected, time });
    drawPicture(middle, stage.y + stageHeight / 2);
    // Writes on as many lines as needed and returns where the next text can start.
    const write = (text, top, options = {}) => {
      const lines = wrapText(text, width - 12, options);
      lines.forEach((line, index) => drawText(context, line, middle, top + index * TEXT_LINE, { align: "center", ...options }));
      return top + lines.length * TEXT_LINE;
    };
    const words = stage.y + stageHeight + 7;
    write(under, words, { bold: true, color: level ? COLOURS.gold : COLOURS.quiet });
    const below = write(joke, words + 17, { color: COLOURS.text }) + 4;
    const after = now ? write(now, below, { color: COLOURS.quiet }) : below;
    if (next) {
      write(`→ ${next}`, after, { bold: true, color: COLOURS.good });
    }
    drawPricePlate(context, art, price, !card.disabled, middle, y + height - 32);
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
    if (since < FLASH_SECONDS) {
      drawPlate(context, x, y, width, height, `rgba(255, 246, 190, ${((1 - since / FLASH_SECONDS) * 0.7).toFixed(2)})`);
    }
  }

  // How high the words of a card are, from under its stage to the last line; for the tests.
  const bigCardWords = ({ joke, now, next }, width) => 17 + 4 + TEXT_LINE * (wrapText(joke, width - 12).length
    + (now ? wrapText(now, width - 12).length : 0) + (next ? wrapText(`→ ${next}`, width - 12, { bold: true }).length : 0));
  // And how much room there is for them above the price.
  const bigCardRoom = (height, stageHeight) => height - 32 - 26 - stageHeight - 7;

  // A price tag for something bought with teeth or money: { teeth } or { money }, or null when
  // there is nothing left to buy.
  function drawPricePlate(context, art, price, affordable, middle, y) {
    if (!price) {
      drawText(context, "MASTERED", middle, y + 7, { align: "center", scale: 2, bold: true, color: COLOURS.good });
      return;
    }
    const text = price.teeth ? formatCount(price.teeth) : formatMoney(price.money);
    const inner = textWidth(text, { scale: 2, bold: true }) + 30;
    const width = inner + 20;
    const x = middle - Math.round(width / 2);
    drawPlate(context, x, y, width, 28, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, 26, affordable ? COLOURS.paper : "#8b84a3");
    if (price.teeth) {
      drawTooth(context, art, x + 8, y + 2);
    } else {
      drawIcon(context, art, "coin", x + 8, y + 2);
    }
    drawText(context, text, x + 38, y + 7, { scale: 2, bold: true, outline: null, color: COLOURS.ink });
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
    const y = bottom - 40;
    const width = 172;
    drawPlate(context, x, y, width, 40);
    if (ready && !miner.stunt && time % 1.2 < 0.6) {
      drawPlate(context, x + 6, y + 6, 28, 28, COLOURS.gold);
    }
    context.globalAlpha = ready || miner.stunt ? 1 : 0.45;
    drawSkill(context, art, id, x + 8, y + 8, SMALL);
    context.globalAlpha = 1;
    drawText(context, SKILLS[id].label.replace("The ", ""), x + 40, y + 7, { bold: true, color: ready ? COLOURS.gold : COLOURS.text });
    if (ready) {
      drawText(context, usableSkills(economy).length > 1 ? "ready, or switch" : "ready!", x + 40, y + 22, { color: COLOURS.good });
    } else {
      drawBar(context, x + 40, y + 22, width - 48, 11, 1 - left / SKILLS[id].recharge, "#8a5ae0", "#c9a8ff");
    }
  }

  Object.assign(PocketMiner, { bigCardRoom, bigCardWords, drawBackWall, drawBigCard, drawPageHeading, drawPricePlate, drawSkillDisplay, drawSkills, drawStage, drawTooth });
})();
