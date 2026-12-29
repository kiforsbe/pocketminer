"use strict";

// Pictures for the big skills: their emblems, the card with an emblem on it that the shop
// also uses for bombs and perks, and the small display of the skill on the button while
// digging. Nothing here changes the game.
(() => {
  const { COLOURS, SKILLS, TITLE_STYLE, box, drawBar, drawBrackets, drawIcon, drawPlate, drawText, textHeight, formatCount, formatMoney, hasSkill, textWidth, usableSkills } = PocketMiner;

  const IDS = Object.keys(SKILLS);
  const BIG = 64;
  const SMALL = 24;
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

  const FLASH_SECONDS = 0.5;
  const CARD = Object.freeze({ head: 25, foot: 34 }); // above and below the lit niche

  // A card for something with an emblem: its name, the emblem in its niche, its level and
  // the price. What it does is told by the shopkeeper. `price` is { teeth }, { money } or null
  // when there is nothing left to buy; `since` are the seconds since it was last bought;
  // drawPicture gets the middle of the niche.
  function drawEmblemCard(context, art, card, { selected, time, since, label, level, price, drawPicture }) {
    const { x, width, height } = card;
    const y = card.y - (selected ? 2 : 0);
    const middle = x + Math.round(width / 2);
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#4a2f96" : level ? "#2a1d5c" : "#1b1438");
    drawText(context, label, middle, y + 8, { align: "center", bold: true, color: selected ? COLOURS.gold : COLOURS.text });
    const stage = { x: x + 5, y: y + CARD.head, width: width - 10, height: height - CARD.head - CARD.foot };
    drawStage(context, stage, { owned: level > 0, selected, time });
    drawPicture(middle, stage.y + Math.floor(stage.height / 2));
    const foot = y + height - CARD.foot + 3;
    if (price) {
      drawText(context, level ? `Lv ${level}` : "New", x + 10, foot + 9, { bold: true, color: level ? COLOURS.gold : COLOURS.quiet });
      drawPricePlate(context, art, price, !card.disabled, x + width - 6, foot);
    } else {
      drawText(context, "MASTERED", middle, foot + 7, { align: "center", scale: 2, bold: true, color: COLOURS.good });
    }
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
    if (since < FLASH_SECONDS) {
      drawPlate(context, x, y, width, height, `rgba(255, 246, 190, ${((1 - since / FLASH_SECONDS) * 0.7).toFixed(2)})`);
    }
  }

  const priceText = (price) => (price.teeth ? formatCount(price.teeth) : formatMoney(price.money));
  const WIDEST_PRICE = 62; // pixels; the prices of late mines are written small
  const priceScale = (price) => (textWidth(priceText(price), { scale: 2, bold: true }) <= WIDEST_PRICE ? 2 : 1);
  const pricePlateWidth = (price) => textWidth(priceText(price), { scale: priceScale(price), bold: true }) + 46;

  // A price tag, { teeth } or { money }, that ends at `right`.
  function drawPricePlate(context, art, price, affordable, right, y) {
    const width = pricePlateWidth(price);
    const x = right - width;
    drawPlate(context, x, y, width, 28, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, 26, affordable ? COLOURS.paper : "#8b84a3");
    if (price.teeth) {
      drawTooth(context, art, x + 6, y + 2);
    } else {
      drawIcon(context, art, "coin", x + 6, y + 2);
    }
    drawText(context, priceText(price), x + 35, y + (priceScale(price) === 2 ? 7 : 9), { scale: priceScale(price), bold: true, outline: null, color: COLOURS.ink });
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

  Object.assign(PocketMiner, { drawEmblemCard, drawSkill, drawSkillDisplay, drawStage, drawTooth, pricePlateWidth });
})();
