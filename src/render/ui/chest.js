"use strict";

// The choice a golden chest offers: three cards over the darkened mine. The cards'
// places come from src/game/menus.js and the offer from src/game/systems/chests.js;
// this file only paints them.
(() => {
  const { COLOURS, TITLE_STYLE, UPGRADES, box, drawBrackets, drawGoods, drawHints, drawPlate, drawText, effectOf } = PocketMiner;

  const RISE_SECONDS = 0.35; // the cards jump out of the chest one after the other
  const CARD_DELAY = 0.08;
  const GOODS = 48;

  function drawChestChoice(context, { art, device, items, session, time, width, height }) {
    box(context, "rgba(8, 5, 18, 0.72)", 0, 0, width, height);
    const top = items[0].y;
    drawText(context, "Finders keepers!", width / 2, top - 56, { ...TITLE_STYLE, scale: 3, align: "center" });
    drawText(context, "Take one, free. The lid will not wait for the others.", width / 2, top - 24, { align: "center" });
    const age = session.time - session.shownAt;
    const cards = items.map((item, index) => ({ item, rise: riseOf(age - index * CARD_DELAY) }));
    // The chosen card last, so its gold corners lie on top.
    cards.sort((a, b) => Number(a.item.id === session.selected) - Number(b.item.id === session.selected));
    for (const { item, rise } of cards) {
      drawPrize(context, art, session.economy, { ...item, y: item.y + rise }, { selected: item.id === session.selected, time });
    }
    drawHints(context, [{ action: "confirm", text: "take it" }], device, width / 2, top + items[0].height + 16, width - 40);
  }

  // Pixels a card still is below its place.
  const riseOf = (age) => Math.round(120 * (1 - Math.max(0, Math.min(1, age / RISE_SECONDS))) ** 3);

  function drawPrize(context, art, economy, { prize, x, y, width, height }, { selected, time }) {
    const { id, levels } = prize;
    const { label, show, joke } = UPGRADES[id];
    const middle = x + Math.round(width / 2);
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#2b3f8f" : "#182052");
    drawText(context, label, middle, y + 9, { align: "center", bold: true, color: selected ? COLOURS.gold : COLOURS.text });
    drawGoods(context, art, id, middle - GOODS / 2, y + 24);
    const now = economy.levels[id];
    const line = (text, from, options) => drawText(context, text, middle, y + from, { align: "center", ...options });
    line(`+${levels} ${levels === 1 ? "level" : "levels"}`, 80, { ...TITLE_STYLE, scale: 2 });
    line(show(effectOf(id, now)), 102, { color: COLOURS.quiet });
    line(`→ ${show(effectOf(id, now + levels))}`, 114, { bold: true, color: COLOURS.good });
    line(joke, 130, { color: COLOURS.text });
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
  }

  Object.assign(PocketMiner, { drawChestChoice });
})();
