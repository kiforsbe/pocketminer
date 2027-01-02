"use strict";

// The shelf with everything from golden chests: fourteen relics in pairs, and beside each
// pair what the two become when they melt together. What he has not found yet is a dark
// shape, so there is always something to wonder about. The rest of the page is in shop.js.
(() => {
  const { say } = PocketMiner;
  const { COLOURS, FUSIONS, RELICS, TITLE_STYLE, box, canFuse, drawBrackets, drawFusion, drawPlate, drawRelic, drawText, fusionOf, hasFusion, partnerOf, relicLevel } = PocketMiner;

  // Each recipe on a line: one relic, a plus, the other, an arrow and what they become. The
  // signs are gold once they have melted, green when they are ready to.
  function drawRecipes(context, { art, session, time }, cards) {
    const { economy } = session;
    for (const { fusion, x, y, height } of cards.filter((card) => card.fusion)) {
      const [first, second] = FUSIONS[fusion].parts.map((part) => cards.find(({ relic }) => relic === part));
      const color = hasFusion(economy, fusion) ? COLOURS.gold : canFuse(economy, fusion) ? COLOURS.good : "#7a6a9a";
      const middle = y + height / 2 - 6;
      drawText(context, "+", Math.round((first.x + first.width + second.x) / 2), middle, { align: "center", bold: true, color });
      drawText(context, "→", Math.round((second.x + second.width + x) / 2), middle, { align: "center", bold: true, color });
    }
    for (const card of cards) {
      drawThing(context, art, economy, card, { selected: card.id === session.selected, time });
    }
    const found = [...Object.keys(RELICS).filter((id) => relicLevel(economy, id)), ...Object.keys(FUSIONS).filter((id) => hasFusion(economy, id))].length;
    const last = cards.reduce((lowest, card) => (card.y > lowest.y || (card.y === lowest.y && card.x > lowest.x) ? card : lowest));
    const place = { x: last.x + last.width + RECIPE_WIDTH / 2, y: last.y + last.height / 2 };
    drawText(context, say("relics.found", found, Object.keys(RELICS).length + Object.keys(FUSIONS).length), place.x, place.y - 14, { ...TITLE_STYLE, scale: 2, align: "center" });
    drawText(context, say("relics.soFar"), place.x, place.y + 8, { align: "center", color: COLOURS.quiet });
  }

  const RECIPE_WIDTH = 264;

  function drawThing(context, art, economy, { relic, fusion, x, y, width, height }, { selected, time }) {
    const owned = relic ? relicLevel(economy, relic) > 0 : hasFusion(economy, fusion);
    const ready = Boolean(fusion) && canFuse(economy, fusion);
    const edge = fusion && owned ? COLOURS.gold : ready && time % 0.6 < 0.3 ? COLOURS.good : owned ? "#8a5ae0" : "#3a2c54";
    drawPlate(context, x, y, width, height, edge);
    drawPlate(context, x + 2, y + 2, width - 4, height - 4, owned ? (fusion ? "#5a2f1a" : "#2c1b58") : "#150d24");
    const middle = { x: x + width / 2, y: y + height / 2 };
    context.globalAlpha = owned ? 1 : 0.16;
    if (relic) {
      drawRelic(context, art, relic, middle.x - 32, middle.y - 32);
    } else {
      drawFusion(context, art, fusion, middle.x - 40, middle.y - 40);
    }
    context.globalAlpha = 1;
    if (!owned) {
      drawText(context, "?", middle.x, middle.y - 14, { ...TITLE_STYLE, scale: 4, align: "center", color: "#7a6a9a", shade: "#5a4a7a" });
    }
    for (let dot = 0; relic && dot < relicLevel(economy, relic); dot += 1) {
      box(context, COLOURS.ink, x + 5 + dot * 9, y + height - 12, 8, 8);
      box(context, COLOURS.gold, x + 6 + dot * 9, y + height - 11, 6, 6);
    }
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
  }

  // Which partner a relic melts together with, for its card in the chest. Null while he
  // does not own that partner: it stays a surprise.
  function meltHint(economy, relic) {
    const partner = partnerOf(relic);
    return relicLevel(economy, partner) && !hasFusion(economy, fusionOf(relic)) ? say("relics.meltsWith", RELICS[partner].label) : null;
  }

  Object.assign(PocketMiner, { drawRecipes, meltHint });
})();
