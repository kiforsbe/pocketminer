"use strict";

// The page that sells bombs, and the small display of the next one to throw while digging.
// The cards are the same as those of the big skills, see skills.js; what is on them comes
// from src/game/bombs.js. Nothing here changes the game.
(() => {
  const { BOMBS, COLOURS, TITLE_STYLE, bombLevel, bombPrice, drawBackWall, drawBigCard, drawButton, drawPageHeading, drawPlate, drawText } = PocketMiner;

  const IDS = Object.keys(BOMBS);
  const BIG = 96;
  const SMALL = 24;
  const STAGE_HEIGHT = 104;
  const WALL_LAYER = 2; // the Basalt Forge's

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

  const bought = { shownAt: null, levels: {}, at: {} }; // lets a card light up after buying

  function drawBombs(context, view) {
    const { art, items, session, time, width, height } = view;
    const { economy } = session;
    if (bought.shownAt !== session.shownAt) {
      Object.assign(bought, { shownAt: session.shownAt, levels: { ...economy.bombs }, at: {} });
    }
    drawBackWall(context, art, WALL_LAYER, width, height);
    const cards = items.filter((item) => item.bomb);
    drawPageHeading(context, view, "Things that go boom", "Pay once, and get a fresh handful for every shift.");
    cards.sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected)); // the chosen one on top
    for (const card of cards) {
      const { bomb: id } = card;
      const facts = bombFacts(economy, id);
      if (facts.level > (bought.levels[id] ?? 0)) {
        bought.at[id] = session.time;
        bought.levels[id] = facts.level;
      }
      const price = bombPrice(economy, id);
      drawBigCard(context, art, economy, card, {
        ...facts, selected: card.id === session.selected, time, since: session.time - (bought.at[id] ?? -Infinity),
        price: price === null ? null : { money: price }, under: facts.level ? `Level ${facts.level}` : "Not yours yet",
        stage: STAGE_HEIGHT, drawPicture: (x, y) => drawBomb(context, art, id, x - BIG / 2, y - BIG / 2, BIG),
      });
    }
    for (const item of items.filter((candidate) => !candidate.bomb)) {
      drawButton(context, item, { selected: item.id === session.selected, time });
    }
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

  Object.assign(PocketMiner, { BOMB_STAGE: STAGE_HEIGHT, bombFacts, drawBombDisplay, drawBombs });
})();
