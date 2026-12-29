"use strict";

// The page with everything from golden chests: fourteen relics in pairs, and below each pair
// what the two become when they melt together. What he has not found yet is a dark shape,
// so there is always something to wonder about. It only shows; nothing can be bought here.
(() => {
  const { COLOURS, FUSIONS, RELICS, TITLE_STYLE, box, canFuse, drawBrackets, drawButton, drawFusion, drawPageTurns, drawPlate, drawRelic, drawText, fusionOf, hasFusion, partnerOf, relicLevel, textWidth, wrapText } = PocketMiner;

  const WALL = 128; // the rock texture repeats after this many pixels
  const LINE = 15;

  function drawRelicPage(context, view) {
    const { art, items, session, time, width, height } = view;
    const { economy } = session;
    box(context, "#1a1024", 0, 0, width, height);
    for (let y = 0; art.ready("wall") && y < height; y += WALL) {
      for (let x = 0; x < width; x += WALL) {
        context.drawImage(art.images.wall, 0, WALL * 2, WALL, WALL, x, y, WALL, WALL); // the Basalt Forge's
      }
    }
    box(context, "rgba(14, 8, 26, 0.55)", 0, 0, width, height);
    drawText(context, "Things nobody sells", width / 2, 12, { ...TITLE_STYLE, scale: 3, align: "center" });
    drawPageTurns(context, session, view.device, 14, width - 14, 14);
    const things = items.filter((item) => item.relic || item.fusion);
    things.filter((item) => item.fusion).forEach((item) => drawJoint(context, economy, item, things));
    for (const item of things) {
      drawThing(context, art, economy, item, { selected: item.id === session.selected, time });
    }
    const last = things.at(-1);
    const button = items.find((item) => item.label);
    drawDetails(context, economy, things.find((item) => item.id === session.selected) ?? things[0], last.y + last.height + 8, button.y - 6, width);
    drawButton(context, button, { selected: button.id === session.selected, time });
  }

  // The lines from both relics of a pair down to their fusion; gold once they have met.
  function drawJoint(context, economy, { fusion, x, y, width }, things) {
    const middle = x + Math.floor(width / 2);
    const [first] = things.filter((thing) => FUSIONS[fusion].parts.includes(thing.relic));
    box(context, hasFusion(economy, fusion) ? COLOURS.gold : canFuse(economy, fusion) ? COLOURS.good : "#4a3a66", middle - 2, first.y + first.height, 4, y - first.y - first.height);
  }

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

  // What the chosen thing is and does, as [text, style] lines.
  function describe(economy, { relic, fusion }) {
    if (fusion) {
      const { label, joke, parts, tell } = FUSIONS[fusion];
      const known = parts.map((part) => (relicLevel(economy, part) ? RELICS[part].label : "???")).join(" + ");
      if (hasFusion(economy, fusion)) {
        return [[label, "name"], [tell, "good"], [joke, "text"]];
      }
      return canFuse(economy, fusion)
        ? [[label, "name"], [`${known}: ready to melt together!`, "good"], ["The next golden chest will do it.", "text"]]
        : [["A fusion", "name"], [known, "good"], ["One at level 3, the other at any level. Then find a golden chest.", "text"]];
    }
    const level = relicLevel(economy, relic);
    if (!level) {
      return [["Not found yet", "name"], ["It lies in some golden chest, feeling lonely.", "text"]];
    }
    const { label, joke, levels, tell } = RELICS[relic];
    const next = levels[level] === undefined ? [] : [[`Level ${level + 1}: ${tell(levels[level])}`, "good"]];
    const partner = partnerOf(relic);
    const melts = hasFusion(economy, fusionOf(relic)) ? `Part of: ${FUSIONS[fusionOf(relic)].label}` : `Melts together with: ${relicLevel(economy, partner) ? RELICS[partner].label : "???"}`;
    return [[`${label}, level ${level}`, "name"], [tell(levels[level - 1]), "bold"], ...next, [melts, "gold"], [joke, "text"]];
  }

  const STYLES = Object.freeze({
    name: { ...TITLE_STYLE, scale: 2 }, good: { bold: true, color: COLOURS.good }, bold: { bold: true, color: COLOURS.text }, gold: { color: COLOURS.gold }, text: { color: COLOURS.quiet },
  });

  function drawDetails(context, economy, thing, top, bottom, width) {
    let y = top;
    for (const [text, style] of describe(economy, thing)) {
      for (const line of wrapText(text, width - 40, STYLES[style])) {
        if (y + LINE - 3 <= bottom) { // the joke is the first to go when room is short
          drawText(context, line, width / 2, y, { ...STYLES[style], align: "center" });
        }
        y += style === "name" ? 20 : LINE;
      }
    }
  }

  // Which partner a relic melts together with, for its card in the chest. Null while he
  // does not own that partner: it stays a surprise.
  function meltHint(economy, relic) {
    const partner = partnerOf(relic);
    return relicLevel(economy, partner) && !hasFusion(economy, fusionOf(relic)) ? `Melts with ${RELICS[partner].label}` : null;
  }

  const relicPageTexts = (economy, thing) => describe(economy, thing).map(([text, style]) => ({ text, width: textWidth(text, STYLES[style]) }));

  Object.assign(PocketMiner, { drawRelicPage, meltHint, relicPageTexts });
})();
