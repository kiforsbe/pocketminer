"use strict";

// Pictures and words for the bombs, and the small display of the next one to throw while
// digging. The shelf that sells them is in shop.js. Nothing here changes the game.
(() => {
  const { BOMBS, COLOURS, TITLE_STYLE, bombLevel, drawPlate, drawText } = PocketMiner;

  const IDS = Object.keys(BOMBS);
  const BIG = 96;
  const SMALL = 24;

  // A bomb's picture, `size` 96 or 24, with its corner at x, y. Until it exists: its letter.
  function drawBomb(context, art, id, x, y, size) {
    const name = size === BIG ? "bombsBig" : "bombIcons";
    if (art.ready(name)) {
      context.drawImage(art.images[name], IDS.indexOf(id) * size, 0, size, size, x, y, size, size);
      return;
    }
    drawPlate(context, x, y, size, size, "#8e1420");
    drawText(context, BOMBS[id].label[0], x + size / 2, y + size / 2 - 6, { ...TITLE_STYLE, align: "center" });
  }

  // How many and how big, in words.
  const strengthOf = (id, level) => `${BOMBS[id].count(level)} a shift, ${BOMBS[id].radius(level).toFixed(1)} blocks around`;

  function bombFacts(economy, id) {
    const level = bombLevel(economy, id);
    const { label, joke, maxLevel } = BOMBS[id];
    return { label, joke, level, now: level ? strengthOf(id, level) : null, next: level < maxLevel ? strengthOf(id, level + 1) : null };
  }

  // While digging: the next bomb and how many are left, with its corner at x, y.
  function drawBombDisplay(context, art, { bombs, economy }, x, y) {
    const id = economy.chosenBomb;
    if (!id || !Object.keys(bombs).length) {
      return;
    }
    const left = bombs[id] ?? 0;
    context.globalAlpha = left ? 1 : 0.4;
    drawBomb(context, art, id, x, y, SMALL);
    context.globalAlpha = 1;
    drawText(context, `×${left}`, x + 27, y + 7, { color: left ? COLOURS.text : COLOURS.quiet });
  }

  Object.assign(PocketMiner, { bombFacts, drawBomb, drawBombDisplay });
})();
