"use strict";

// The estate agent's album, opened from the title: every region there is, and below them the
// mines the player has or had, to go back to. What can be pressed and where is decided in
// src/game/menus.js, and going there in src/game/session.js; nothing here changes the game.
(() => {
  const { mineTitle, say } = PocketMiner;
  const {
    COLOURS, REGIONS, TITLE_STYLE, drawBrackets, drawButton, drawOffice, drawPlate, drawText, formatMoney, idleWords, minesLayout, minesOf, regionPicture, textWidth, tickleWords, wrapText,
  } = PocketMiner;

  const CARD_WORDS = 58; // pixels below the picture for three lines


  const nameOf = ({ mineName, number }) => mineTitle(mineName) || say(number ? "mines.unnamed" : "mines.firstHole");
  const isHere = (session, mine) => mine.number === session.economy.number;

  // How well he knows a region: where he is now, one he has owned, or a new one.
  function knownAs({ economy, mine }, region) {
    if (!mine && economy.region === region) {
      return say("mines.start");
    }
    if (mine && economy.region === region) {
      return say("mines.here");
    }
    return mine && economy.regionsOwned.includes(region) ? say("mines.had") : say("mines.toCome");
  }

  // What the bubble says above his words about the chosen card: { name, level, facts }, or null.
  function aboutCard(session) {
    const [kind, id] = (session.selected ?? "").split(":");
    if (kind === "region") {
      return { name: REGIONS[id].label, level: knownAs(session, id), facts: [REGIONS[id].layers.join(", ")] };
    }
    const mine = kind === "mine" && minesOf(session).find(({ number }) => number === Number(id));
    return mine ? { name: nameOf(mine), level: say("mines.which", mine.number + 1, mine.region), facts: [say("mines.deep", mine.depthRecord), say("mines.dug", formatMoney(mine.earnedHere))] } : null;
  }

  // What the agent says on this screen.
  function minesWords(session) {
    const aside = tickleWords(session) ?? idleWords(session);
    if (aside) {
      return aside;
    }
    const [kind, id] = (session.selected ?? "").split(":");
    if (kind === "region") {
      return say(`mines.region.${id}`);
    }
    if (kind === "mine") {
      const mine = minesOf(session).find(({ number }) => number === Number(id));
      return say(isHere(session, mine) ? "mines.digHere" : mine.sold ? "mines.soldNotIn" : "mines.keptWarm");
    }
    if (session.selected === "lookAtOffers") {
      return say("mines.threeHoles");
    }
    return say(session.mine ? "mines.payAndSell" : "mines.everybody");
  }

  function drawMines(context, view) {
    const { art, items, session, time, width, height } = view;
    const layout = minesLayout(width, height);
    const about = aboutCard(session);
    drawOffice(context, view, { words: minesWords(session), about, facts: about?.facts ?? [] });
    const heading = (words, y) => drawText(context, words, layout.left + 4, y - 20, { ...TITLE_STYLE, scale: 2 });
    heading(say("mines.whereDig"), layout.regions);
    heading(say("mines.yours"), layout.mines);
    if (!session.mine) {
      drawText(context, say("mines.noneYet"), layout.left + 6, layout.mines + 12, { color: COLOURS.quiet });
    }
    const ordered = [...items].sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected)); // the chosen one on top
    for (const item of ordered) {
      const selected = item.id === session.selected;
      if (item.region) {
        const known = knownAs(session, item.region);
        drawCard(context, art, item, { region: item.region, name: REGIONS[item.region].label, lines: [known], color: known === say("mines.toCome") ? COLOURS.amber : COLOURS.good, selected, time });
      } else if (item.mine) {
        const here = isHere(session, item.mine);
        drawCard(context, art, item, {
          region: item.mine.region, name: nameOf(item.mine), lines: [say("mines.deep", item.mine.depthRecord), say(here ? "mines.here" : item.mine.sold ? "mines.visit" : "mines.goHome")], color: here ? COLOURS.good : COLOURS.gold, selected, time,
        });
      } else {
        drawButton(context, item, { selected, time });
      }
    }
  }

  // A picture of the region with a name below it and one or two lines, the last in colour.
  function drawCard(context, art, { x, y, width, height }, { region, name, lines, color, selected, time }) {
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#2b3f8f" : "#18204c");
    context.drawImage(regionPicture(art, region, width - 8, height - CARD_WORDS), x + 4, y + 4);
    const middle = x + Math.round(width / 2);
    let at = y + height - CARD_WORDS + 9 + (lines.length === 1 ? 7 : 0);
    drawText(context, shortened(name, width - 10), middle, at, { align: "center", bold: true });
    lines.forEach((line, index) => {
      at += 15;
      drawText(context, line, middle, at, { align: "center", color: index === lines.length - 1 ? color : COLOURS.quiet });
    });
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
  }

  // A name that is too long for its card loses its last words; the bubble has all of it.
  function shortened(name, room) {
    return textWidth(name, { bold: true }) <= room ? name : `${wrapText(name, room - textWidth("...", { bold: true }), { bold: true })[0]}...`;
  }

  Object.assign(PocketMiner, { drawMines, minesWords });
})();
