"use strict";

// Pictures for the big skills: their emblems, and the card with an emblem on it that the
// shop also uses for bombs and perks. Nothing here changes the game.
(() => {
  const { COLOURS, SKILLS, TITLE_STYLE, box, drawBrackets, drawIcon, drawPlate, drawText, textHeight, formatCount, formatMoney, textWidth, wrapText } = PocketMiner;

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

  // A cut diamond, 24 x 24.
  function drawDiamond(context, art, x, y) {
    if (art.ready("diamond")) {
      context.drawImage(art.images.diamond, x, y);
      return;
    }
    drawPlate(context, x + 2, y + 3, 20, 18, COLOURS.ink);
    drawPlate(context, x + 3, y + 4, 18, 16, "#6fd3f2");
    drawPlate(context, x + 6, y + 7, 12, 10, "#e4fbff");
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
  // Five cards beside each other leave no room for a name on one line, or for the level beside
  // the price. So a narrow card has two lines for the name, and its level stands in the niche.
  const NARROW = Object.freeze({ below: 120, head: 36, price: 56 });
  const isNarrow = ({ width }) => width < NARROW.below;

  // The light on a card that has just been bought or chosen, `since` seconds ago.
  function drawFlash(context, { x, y, width, height }, since) {
    if (since < FLASH_SECONDS) {
      drawPlate(context, x, y, width, height, `rgba(255, 246, 190, ${((1 - since / FLASH_SECONDS) * 0.7).toFixed(2)})`);
    }
  }

  // A card for a relic to keep: its name, its picture, its level and whether it comes along.
  function drawKeepsakeCard(context, card, { selected, time, since, label, level, packed, drawPicture }) {
    const { x, width, height } = card;
    const y = card.y - (selected ? 2 : 0);
    const middle = x + Math.round(width / 2);
    drawPlate(context, x, y, width, height, packed ? COLOURS.gold : COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#4a2f96" : packed ? "#2a1d5c" : "#1b1438");
    const lines = wrapText(label, width - 6, { bold: true });
    lines.forEach((line, index) => drawText(context, line, middle, y + (lines.length > 1 ? 4 : 10) + index * 12, { align: "center", bold: true, color: selected ? COLOURS.gold : COLOURS.text }));
    const stage = { x: x + 4, y: y + 30, width: width - 8, height: height - 30 - 19 };
    drawStage(context, stage, { owned: packed, selected, time });
    drawPicture(middle, stage.y + Math.floor(stage.height / 2));
    drawText(context, packed ? "PACKED" : `Lv ${level}`, middle, y + height - 14, { align: "center", bold: true, color: packed ? COLOURS.good : COLOURS.quiet });
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
    drawFlash(context, { ...card, y }, since);
  }

  // A card for something with an emblem: its name, the emblem in its niche, its level and
  // the price. What it does is told by the shopkeeper. `price` is { teeth }, { diamonds }, { money } or null
  // when there is nothing left to buy; `since` are the seconds since it was last bought;
  // drawPicture gets the middle of the niche.
  function drawEmblemCard(context, art, card, { selected, time, since, label, level, price, drawPicture }) {
    const { x, width, height } = card;
    const y = card.y - (selected ? 2 : 0);
    const middle = x + Math.round(width / 2);
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#4a2f96" : level ? "#2a1d5c" : "#1b1438");
    const narrow = isNarrow(card);
    const head = narrow ? NARROW.head : CARD.head;
    const lines = narrow ? wrapText(label, width - 8, { bold: true }) : [label];
    const first = narrow && lines.length === 1 ? 14 : 8;
    lines.forEach((line, index) => drawText(context, line, middle, y + first + index * 12, { align: "center", bold: true, color: selected ? COLOURS.gold : COLOURS.text }));
    const stage = { x: x + 5, y: y + head, width: width - 10, height: height - head - CARD.foot };
    drawStage(context, stage, { owned: level > 0, selected, time });
    drawPicture(middle, stage.y + Math.floor(stage.height / 2));
    const foot = y + height - CARD.foot + 3;
    if (price) {
      if (!narrow) {
        drawText(context, level ? `Lv ${level}` : "New", x + 10, foot + 9, { bold: true, color: level ? COLOURS.gold : COLOURS.quiet });
      }
      const widest = narrow ? NARROW.price : WIDEST_PRICE;
      drawPricePlate(context, art, price, !card.disabled, narrow ? middle + Math.round(pricePlateWidth(price, widest) / 2) : x + width - 6, foot, widest);
    } else {
      drawText(context, "MASTERED", middle, foot + (narrow ? 11 : 7), { align: "center", scale: narrow ? 1 : 2, bold: true, color: COLOURS.good });
    }
    if (narrow && level > 0 && price) { // on a dark plate, because the picture reaches into the corner
      const badge = textWidth(`Lv ${level}`, { bold: true }) + 8;
      drawPlate(context, stage.x, stage.y, badge, 17, COLOURS.ink);
      drawText(context, `Lv ${level}`, stage.x + 4, stage.y + 4, { bold: true, color: COLOURS.gold });
    }
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
    drawFlash(context, { ...card, y }, since);
  }

  const priceText = (price) => (price.money === undefined ? formatCount(price.teeth ?? price.diamonds) : formatMoney(price.money));
  const WIDEST_PRICE = 68; // pixels; the prices of late mines are written small
  const priceScale = (price, widest) => (textWidth(priceText(price), { scale: 2, bold: true }) <= widest ? 2 : 1);
  const pricePlateWidth = (price, widest = WIDEST_PRICE) => textWidth(priceText(price), { scale: priceScale(price, widest), bold: true }) + 38;

  // A price tag, { teeth }, { diamonds } or { money }, that ends at `right`.
  function drawPricePlate(context, art, price, affordable, right, y, widest) {
    const width = pricePlateWidth(price, widest);
    const scale = priceScale(price, widest);
    const x = right - width;
    drawPlate(context, x, y, width, 28, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, 26, affordable ? COLOURS.paper : "#8b84a3");
    if (price.teeth) {
      drawTooth(context, art, x + 3, y + 2);
    } else if (price.diamonds) {
      drawDiamond(context, art, x + 3, y + 2);
    } else {
      drawIcon(context, art, "coin", x + 3, y + 2);
    }
    drawText(context, priceText(price), x + 30, y + (scale === 2 ? 7 : 9), { scale, bold: true, outline: null, color: COLOURS.ink });
  }

  Object.assign(PocketMiner, { drawEmblemCard, drawDiamond, drawKeepsakeCard, drawSkill, drawStage, drawTooth, isNarrow, NARROW_PRICE: NARROW.price, pricePlateWidth });
})();
