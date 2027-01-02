"use strict";

// Pictures and words for the bombs. The shelf that sells them is in shop.js. Nothing here changes the game.
(() => {
  const { decimal, say } = PocketMiner;
  const { BOMBS, TITLE_STYLE, bombLevel, drawPlate, drawText } = PocketMiner;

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
  const strengthOf = (id, level) => say("bomb.strength", BOMBS[id].count(level), decimal(BOMBS[id].radius(level)));

  function bombFacts(economy, id) {
    const level = bombLevel(economy, id);
    const { label, joke, maxLevel } = BOMBS[id];
    return { label, joke, level, now: level ? strengthOf(id, level) : null, next: level < maxLevel ? strengthOf(id, level + 1) : null };
  }

  Object.assign(PocketMiner, { bombFacts, drawBomb });
})();
