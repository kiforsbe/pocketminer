"use strict";

// Selling the mine, as it looks: the Bailiff who has to stamp "PAID", the estate agent with
// his three offers and his contract. Prices and offers come from src/game/estate.js, places of buttons and cards from
// src/game/menus.js; nothing here changes the game.
(() => {
  const {
    CLEARED_SHOW, COLOURS, REGIONS, TITLE_STYLE, TWISTS, box, bubbleRoom, counterPlace, drawBeam, drawBolt, drawBrackets, drawButton, drawCounter, drawPaper, drawPlaceName, drawPlate,     drawTalkBubble, drawTalker, drawText, drawTooth, estateLayout, idleWords, formatCount, formatFullMoney, formatMoney, keeperPose, lettersSaid, mouthOpen, paintCaveWall, regional, ownedRelics, perkEffect, salePrice, showTime,
    speckle, speechTopic, squirm, teethFor, tickleWords, textWidth, wrapText,
  } = PocketMiner;

  const LINE = 15; // from one line of text to the next
  const INK = Object.freeze({ color: COLOURS.ink, outline: null });
  const QUIET_INK = Object.freeze({ color: "#6b4a34", outline: null });
  const GOOD_INK = "#1f6a1c";
  const BAD_INK = "#b01420";

  const chosenLast = (list, session) => [...list].sort((a, b) => Number(a.id === session.selected) - Number(b.id === session.selected)); // so it lies on top

  function drawPlainButtons(context, { items, session, time }) {
    for (const item of chosenLast(items.filter((each) => !each.offer), session)) {
      drawButton(context, item, { selected: item.id === session.selected, time });
    }
  }

  // The office: a cave wall between two posts, like the shop next door but with nothing on
  // the shelves. Painted once for each size.
  const office = { canvas: null, key: "" };

  function officePicture(art, { left, inside }, width, height) {
    const key = `${width}x${height} ${art.ready("wall")}`;
    if (office.key !== key) {
      office.canvas ??= document.createElement("canvas");
      Object.assign(office.canvas, { width, height });
      office.key = key;
      const context = office.canvas.getContext("2d");
      context.imageSmoothingEnabled = false;
      paintCaveWall(context, art, width, height);
      drawBeam(context, left - 10, 0, 8, height);
      drawBeam(context, left + inside, 0, 8, height);
      drawBeam(context, 0, 0, width, 9);
      [left - 11, left + inside - 1].forEach((x) => drawBolt(context, x, -1, 12));
    }
    return office.canvas;
  }

  // Since when somebody has been speaking about the chosen button. It starts over when the
  // player looks at something else, exactly like the voice in src/game/feedback.js.
  const speaking = { shownAt: null, about: null, since: 0 };

  function secondsSpeaking(session, time) {
    const about = speechTopic(session);
    if (speaking.about !== about || speaking.shownAt !== session.shownAt) {
      Object.assign(speaking, { about, shownAt: session.shownAt, since: time });
    }
    return time - speaking.since;
  }

  // --- The mortgage is paid -------------------------------------------------------

  const STAMP_FALLS = 0.08; // seconds from raised to pressed
  const DESK = Object.freeze({ width: 240, height: 216 });
  const FLOOR = 14; // the boards his desk stands on

  const BAILIFF_WORDS = Object.freeze({
    toAgent: "Hrrrng... paid. In full. I have never been so disappointed.",
    toShop: "You want to STAY? Then I shall keep visiting. Out of habit.",
  });
  const bailiffWords = (session) => tickleWords(session) ?? idleWords(session) ?? BAILIFF_WORDS[session.selected] ?? BAILIFF_WORDS.toAgent;

  function drawCleared(context, view) {
    const { art, session, time, width, height } = view;
    const layout = estateLayout(width, height);
    const since = session.time - session.shownAt - CLEARED_SHOW.stamps;
    const jolt = since >= 0 && since < 0.15 ? 2 : 0; // the whole desk feels it
    context.drawImage(officePicture(art, layout, width, height), 0, 0);
    drawPlaceName(context, "The Bank");
    drawBeam(context, 0, height - FLOOR, width, FLOOR);
    const [deskX, deskY] = [layout.keeper.width / 2 - DESK.width / 2 + squirm(session), height - FLOOR - DESK.height + 2 + jolt];
    if (!drawHatOff(context, art, deskX, deskY, showTime(session))) {
      drawStamping(context, art, deskX, deskY, since);
    }
    const words = bailiffWords(session);
    const letters = lettersSaid(words, secondsSpeaking(session, time), "bailiff");
    drawTalkBubble(context, { words, letters, facts: [], about: null }, layout.keeper, { top: layout.header + 14, bottom: height - FLOOR - DESK.height + 4 });
    drawReceipt(context, session.economy, { x: layout.left + 10, y: 26 + jolt, width: layout.inside - 20, height: layout.exits - 26 - 18 }, since);
    drawPlainButtons(context, view);
  }

  const HAT = Object.freeze({ x: 58, y: 14, leaves: 0.35, gone: 1.6, returns: 3.9, lands: 4.25 });

  // He laughs his hat off: it sails up and away, and a good while later it falls back onto his
  // head. `since` is null while he is serious; returns whether anything was drawn.
  function drawHatOff(context, art, x, y, since) {
    if (since === null || since < HAT.leaves || since > HAT.lands || !art.ready("bailiffBald") || !art.ready("bailiffHat")) {
      return false;
    }
    const shake = since < HAT.returns ? Math.floor(since / 0.07) % 2 : 0; // with laughter
    context.drawImage(art.images.bailiffBald, x, y + shake);
    if (since < HAT.gone) {
      const age = since - HAT.leaves;
      context.drawImage(art.images.bailiffHat, Math.round(x + HAT.x + Math.sin(age * 7) * 9), Math.round(y + HAT.y - age * 260));
    } else if (since > HAT.returns) {
      const left = (HAT.lands - since) / (HAT.lands - HAT.returns);
      context.drawImage(art.images.bailiffHat, x + HAT.x, Math.round(y + HAT.y - left * 260));
    }
    return true;
  }

  // His arm shakes while he fights it, comes down in no time and then will not let go.
  // `since` is seconds since the stamp hit the paper, below 0 before.
  function drawStamping(context, art, x, y, since) {
    const cell = since < -STAMP_FALLS ? 0 : since < 0 ? 1 : 2;
    const trembling = cell === 0 && since > -0.8 && -since % 0.08 < 0.04 ? 1 : 0;
    if (art.ready("bailiffStamp")) {
      context.drawImage(art.images.bailiffStamp, cell * DESK.width, 0, DESK.width, DESK.height, x + trembling, y, DESK.width, DESK.height);
      return;
    }
    drawPlate(context, x + 60, y + 30, 110, 150, "#4a2a6e");
    drawBeam(context, x + 30, y + 170, 180, 44);
  }

  // The last page of the mortgage. `since` as in drawStamping.
  function drawReceipt(context, economy, paper, since) {
    drawPaper(context, paper);
    const [left, right] = [paper.x + 26, paper.x + paper.width - 26];
    const middle = paper.x + paper.width / 2;
    drawText(context, "MORTGAGE", left, paper.y + 18, { ...INK, bold: true, scale: 3 });
    drawText(context, `No. ${economy.minesSold + 1}`, right, paper.y + 25, { ...INK, align: "right" });
    box(context, COLOURS.ink, left, paper.y + 46, right - left, 2);
    const rows = [
      ["Lent to a man with a shovel", formatFullMoney(economy.loan)],
      ["Dug up here so far", formatMoney(economy.earnedHere)],
      ["Still owed", formatFullMoney(economy.mortgage)],
    ];
    rows.forEach(([text, value], index) => {
      drawText(context, text, left, paper.y + 60 + index * 20, INK);
      drawText(context, value, right, paper.y + 60 + index * 20, { ...INK, bold: true, align: "right" });
    });
    if (since < 0) {
      return;
    }
    const stamp = stampPicture();
    const foot = paper.y + paper.height - 46;
    context.drawImage(stamp, Math.round(middle - stamp.width / 2), Math.round((paper.y + 118 + foot - stamp.height) / 2));
    drawText(context, "The hole is yours. All of it. Even the damp.", middle, foot, { ...INK, bold: true, align: "center" });
    drawText(context, `An agent would give ${formatMoney(salePrice(economy))} for it. He pays in teeth.`, middle, foot + 19, { ...QUIET_INK, align: "center" });
  }

  // Big worn letters in red ink, made of single pixels like everything else. Each letter is
  // a list of strokes [x, y, width, height].
  const STAMP_LETTERS = Object.freeze({
    P: [[0, 0, 9, 48], [9, 0, 16, 9], [9, 20, 16, 9], [25, 3, 9, 23]],
    A: [[0, 5, 9, 43], [25, 5, 9, 43], [4, 0, 26, 9], [9, 23, 16, 9]],
    I: [[5, 0, 9, 48], [0, 0, 19, 8], [0, 40, 19, 8]],
    D: [[0, 0, 9, 48], [9, 0, 16, 9], [9, 39, 16, 9], [25, 5, 9, 38]],
  });
  const STAMP = Object.freeze({ width: 206, height: 88 });
  let stampCanvas = null;

  function stampPicture() {
    if (stampCanvas) {
      return stampCanvas;
    }
    stampCanvas = document.createElement("canvas");
    Object.assign(stampCanvas, STAMP);
    const context = stampCanvas.getContext("2d");
    const inked = (x, y, width, height) => {
      for (let dy = 0; dy < height; dy += 1) {
        for (let dx = 0; dx < width; dx += 1) {
          const worn = speckle((x + dx) >> 1, (y + dy) >> 1) < 0.09;
          if (!worn) {
            box(context, "#c81e28", x + dx, y + dy, 1, 1);
          }
        }
      }
    };
    for (const [inset, thick] of [[0, 5], [8, 2]]) { // a double border with round corners
      const [w, h] = [STAMP.width - inset * 2, STAMP.height - inset * 2];
      inked(inset + 2, inset, w - 4, thick);
      inked(inset + 2, inset + h - thick, w - 4, thick);
      inked(inset, inset + 2, thick, h - 4);
      inked(inset + w - thick, inset + 2, thick, h - 4);
    }
    let x = 26;
    for (const letter of "PAID") {
      STAMP_LETTERS[letter].forEach(([dx, dy, w, h]) => inked(x + dx, 20 + dy, w, h));
      x += (letter === "I" ? 19 : 34) + 11;
    }
    return stampCanvas;
  }

  // --- The estate agent -------------------------------------------------------------

  const REGION_WORDS = Object.freeze({
    grassland: "Grass. On the roof. People pay extra for that.",
    desert: "Dry as a letter from the bank. No damp, guaranteed.",
    frozen: "The fridge is included. So is the winter.",
    jungle: "Everything grows there. Give it time and so will you.",
  });
  const SIZE_NAMES = Object.freeze({ small: "Small", middling: "Medium", large: "Large" });
  // What the size of a mine means for him.
  const SIZE_WORDS = Object.freeze({
    small: "Small, cheap, few teeth.",
    middling: "Medium in every way.",
    large: "Large, dear, many teeth.",
  });
  const AGENT_WORDS = Object.freeze({
    toShop: "Stay? In THAT hole? As you wish. It only gets dearer.",
    leaveAgent: "Do come back. With money. Mostly with money.",
    unsign: "Take your time. I already counted to three.",
    sign: "Sign here and here, and do not read there. I pay in gold teeth. Do not ask whose.",
  });

  const AGENT_TALL = 216; // pixels from the floor to just above his hair and the bubble's tail

  // What the agent says about the thing being looked at.
  function agentWords(session) {
    const { selected, offers } = session;
    const protest = tickleWords(session) ?? idleWords(session);
    if (protest) {
      return protest;
    }
    const offer = selected?.startsWith("offer:") ? offers?.[Number(selected.slice(6))] : null;
    if (offer && session.previewing) {
      return `${REGION_WORDS[offer.region]} Not yours yet, though. Pay off your mine first.`;
    }
    return offer ? `${REGION_WORDS[offer.region]} ${SIZE_WORDS[offer.size]}` : AGENT_WORDS[selected] ?? AGENT_WORDS.toShop;
  }

  // Coins in his eyes at the signature, a straight look while the customer hesitates, a wink
  // for every mine he praises. Otherwise he is as restless as the mole.
  function agentPose(session, time, seconds) {
    const { selected } = session;
    if (showTime(session) !== null) {
      return { row: 0, breath: 0 }; // a grin with a hole in it, see drawLostTooth
    }
    const { row, breath } = keeperPose(time, Infinity);
    if (selected === "sign" || tickleWords(session)) { // both mean money
      return { row: 3, breath: Math.floor(time / 0.3) % 2 };
    }
    if (selected === "unsign") {
      return { row: 2, breath };
    }
    return { row: seconds > 0.5 && seconds < 1 ? 1 : row === 2 ? 2 : 0, breath };
  }

  // His office with him in it, saying `words`. `about` and `facts` stand above them in the
  // bubble, as in the shop.
  function drawOffice(context, view, { words, facts = [], about = null }) {
    const { art, session, time, width, height } = view;
    const layout = estateLayout(width, height);
    context.drawImage(officePicture(art, layout, width, height), 0, 0);
    drawPlaceName(context, "Weasel & Co");
    const seconds = secondsSpeaking(session, time);
    const { counterY, floor } = counterPlace(height);
    if (art.ready("agent")) {
      drawTalker(context, art.images.agent, layout.keeper.width / 2 + squirm(session), floor, agentPose(session, time, seconds), showTime(session) === null && mouthOpen(words, seconds, "agent"));
    }
    drawCounter(context, art, width, counterY);
    drawLostTooth(context, art, layout.keeper.width / 2, floor, counterY, showTime(session));
    drawTalkBubble(context, { words, letters: lettersSaid(words, seconds, "agent"), facts, about }, layout.keeper, { ...bubbleRoom(layout.header, height), bottom: floor - AGENT_TALL });
  }

  function drawAgent(context, view) {
    const { art, items, session, time, width, height } = view;
    const layout = estateLayout(width, height);
    drawOffice(context, view, { words: agentWords(session) });
    if (session.chosenOffer === null) {
      session.previewing ? drawNotYet(context, session, layout) : drawPrice(context, art, session.economy, layout);
      for (const card of chosenLast(items.filter((item) => item.offer), session)) {
        drawOfferCard(context, art, card, { selected: card.id === session.selected, time });
      }
    } else {
      drawContract(context, art, session, { x: layout.left + 6, y: 18, width: layout.inside - 12, height: layout.exits - 18 - 14 });
    }
    drawPlainButtons(context, view);
  }

  // His gold tooth in the first cell of his picture, and what happens to it: it jumps out,
  // hops along the counter, waits, and flies back in.
  const TOOTH = Object.freeze({ x: 112, y: 97, width: 13, height: 17, leaves: 0.3, rests: 1.8, returns: 4.6, back: 5 });

  function drawLostTooth(context, art, middle, floor, counterY, since) {
    if (since === null || since < TOOTH.leaves || since > TOOTH.back || !art.ready("agent")) {
      return;
    }
    const { x, y, width, height } = TOOTH;
    const [homeX, homeY] = [middle - 120 + x, floor - 216 + y];
    const [restX, restY] = [homeX + 58, counterY - height + 3];
    box(context, "#1a0a08", homeX, homeY, width, height);
    const age = Math.min(1, (since - TOOTH.leaves) / (TOOTH.rests - TOOTH.leaves));
    const home = Math.max(0, (since - TOOTH.returns) / (TOOTH.back - TOOTH.returns));
    const hop = Math.abs(Math.sin(age * Math.PI * 2.5 + Math.PI / 2)) * (1 - age) * 70; // lower each time
    const place = home > 0 ? [restX + (homeX - restX) * home, restY + (homeY - restY) * home] : [homeX + (restX - homeX) * age, restY - (age < 1 ? hop : 0)];
    context.drawImage(art.images.agent, x, y, width, height, Math.round(place[0]), Math.round(place[1]), width, height);
  }

  // What he gives for the old mine, in money and in the currency he really pays in.
  function drawPrice(context, art, economy, { left, inside, price: { y, height } }) {
    const price = salePrice(economy);
    drawPlate(context, left + 4, y, inside - 8, height, "rgba(12, 12, 34, 0.86)");
    drawText(context, "For the hole you have now", left + 16, y + 8, { bold: true });
    drawText(context, `${formatMoney(economy.earnedHere)} dug up, ${economy.depthRecord} m deep`, left + 16, y + 24, { color: COLOURS.quiet });
    const teeth = formatCount(teethFor(price));
    const right = left + inside - 18;
    const teethLeft = right - textWidth(teeth, { scale: 3, bold: true });
    drawText(context, teeth, right, y + 11, { ...TITLE_STYLE, scale: 3, align: "right" });
    drawTooth(context, art, teethLeft - 30, y + 9);
    drawText(context, `${formatMoney(price)} =`, teethLeft - 40, y + 14, { ...TITLE_STYLE, scale: 2, align: "right" });
  }

  // The same place while he may only look.
  function drawNotYet(context, session, { left, inside, price: { y, height } }) {
    const { mortgage } = PocketMiner.minesOf(session)[0]; // the newest mine is the one he owns
    drawPlate(context, left + 4, y, inside - 8, height, "rgba(12, 12, 34, 0.86)");
    drawText(context, "Your next mine is one of these", left + 16, y + 8, { bold: true });
    drawText(context, mortgage > 0 ? `Pay off the mortgage first: ${formatFullMoney(mortgage)} to go` : "Go back to your own mine to sell it", left + 16, y + 24, { color: COLOURS.quiet });
  }

  const PREVIEW = Object.freeze({ least: 84, words: 199 }); // of a card: the smallest picture, and the room its words take

  // One mine for sale: what it looks like, what he says about it and what is true.
  function drawOfferCard(context, art, card, { selected, time }) {
    const { offer, x, width, height } = card;
    const y = card.y - (selected ? 2 : 0);
    const { label, pitch, truth } = TWISTS[offer.twist];
    const middle = x + Math.round(width / 2);
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, selected ? "#2b3f8f" : "#18204c");
    const picture = { width: width - 8, height: Math.max(PREVIEW.least, height - PREVIEW.words) };
    context.drawImage(regionPicture(art, offer.region, picture.width, picture.height), x + 4, y + 4);
    const top = y + picture.height + 8;
    const names = wrapText(offer.name, width - 10, { bold: true, scale: 2 });
    names.forEach((line, index) => drawText(context, line, middle, top + (names.length === 1 ? 8 : 0) + index * 17, { ...TITLE_STYLE, scale: 2, align: "center" }));
    let at = top + 40;
    const write = (text, options, more = 0) => {
      for (const line of wrapText(text, width - 14, options)) {
        drawText(context, line, middle, at, { align: "center", ...options });
        at += LINE;
      }
      at += more;
    };
    write(`${SIZE_NAMES[offer.size]} mine, ${REGIONS[offer.region].label.toLowerCase()}`, { bold: true });
    write(`"${pitch}"`, { color: COLOURS.quiet }, 3);
    box(context, "#4a5aa8", x + 14, at - 2, width - 28, 1);
    at += 4;
    write(label, { bold: true, color: COLOURS.amber });
    write(truth, { color: COLOURS.text });
    drawText(context, `Mortgage ${formatMoney(offer.mortgage)}`, middle, y + height - 17, { align: "center", bold: true, color: "#ffb09a" });
    if (selected) {
      drawBrackets(context, x, y, width, height, time);
    }
  }

  // A look at a region: its sky line, what grows there and its upper rock with a tunnel in
  // it, put together from the same tiles as the mine. Kept, because there are few.
  const previews = new Map();
  const SKY = Object.freeze(["#4a95f0", "#72b4f5", "#a5d3f7"]);
  const PREVIEW_PARTS = Object.freeze(["mountains", "tree", "pine", "bush", "grass", "rock", "wall"]);
  const PREVIEW_ROCK = 64; // pixels of each layer; half of its texture

  function regionPicture(art, region, width, height) {
    const nameOf = (part) => regional(part, region);
    const key = `${region} ${width}x${height} ${PREVIEW_PARTS.filter((part) => art.ready(nameOf(part))).length} ${art.ready("ore") && art.ready(nameOf("stones"))}`;
    if (!previews.has(key)) {
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width, height });
      const parts = Object.fromEntries(PREVIEW_PARTS.map((part) => [part, art.ready(nameOf(part)) ? art.images[nameOf(part)] : null]));
      paintRegion(canvas.getContext("2d"), art, region, parts, width, height);
      previews.set(key, canvas);
    }
    return previews.get(key);
  }

  function paintRegion(context, art, region, { mountains, tree, pine, bush, grass, rock, wall }, width, height) {
    const ground = Math.max(54, Math.round(height * 0.42));
    SKY.forEach((color, band) => box(context, color, 0, Math.round((band * ground) / 3), width, Math.ceil(ground / 3)));
    if (mountains) {
      context.drawImage(mountains, 0, 0, width, mountains.height, 0, ground - mountains.height + 14, width, mountains.height);
    }
    for (const [plant, place] of [[tree, 0.2], [bush, 0.52], [pine, 0.82]]) {
      if (plant) {
        context.drawImage(plant, Math.round(width * place - plant.width / 2), ground + 2 - plant.height);
      }
    }
    // Copies a texture into a box, layer by layer, where the rock around it would have it.
    const fill = (picture, x, y, w, h) => {
      for (let top = y; picture && top < y + h;) {
        const depth = top - ground;
        const layer = Math.min(3, Math.floor(depth / PREVIEW_ROCK));
        const tall = Math.min(y + h - top, PREVIEW_ROCK - (depth % PREVIEW_ROCK));
        for (let left = x; left < x + w;) {
          const wide = Math.min(x + w - left, 128 - (left % 128));
          context.drawImage(picture, left % 128, layer * 128 + (depth % PREVIEW_ROCK), wide, tall, left, top, wide, tall);
          left += wide;
        }
        top += tall;
      }
    };
    fill(rock, 0, ground, width, height - ground);
    if (art.ready("ore") && art.ready(regional("stones", region))) { // a little gold and copper, as in any honest advertisement
      const blocks = { "0,0": "gold", "1,0": "gold", "0,1": "copper", "4,1": "gold", "4,2": "silver", "1,2": "ruby" }; // by column and row
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [width, height - ground];
      PocketMiner.paintVeins(canvas.getContext("2d"), art, { region, rockAt: () => 0, oreAt: (column, row) => blocks[`${column},${row}`] ?? null }, 0, 0, Math.max(width, height - ground)); // read late: terrain.js comes after this file
      context.drawImage(canvas, 0, ground);
    }
    // A tunnel with uneven ends, so it looks dug and not cut out.
    const tunnel = { x: Math.round(width * 0.42), y: ground + 12, width: Math.round(width * 0.44) };
    const rows = [[2, 0, 4], [-2, 4, 6], [-5, 10, 8], [-1, 18, 3]]; // how far each strip sticks out, its top and its height
    rows.forEach(([out, y, tall]) => box(context, "#160d14", tunnel.x - out - 1, tunnel.y + y - 1, tunnel.width + out * 2 + 2, tall + 2));
    rows.forEach(([out, y, tall]) => fill(wall, tunnel.x - out, tunnel.y + y, tunnel.width + out * 2, tall));
    for (let x = 0; grass && x < width; x += grass.width) {
      context.drawImage(grass, x, ground - 3);
    }
    [[0, 0, width, 1], [0, height - 1, width, 1], [0, 0, 1, height], [width - 1, 0, 1, height]].forEach((edge) => box(context, COLOURS.ink, ...edge));
  }

  // What is lost and what is kept, as plainly as he can be made to say it.
  function contractTerms(economy) {
    const teeth = teethFor(salePrice(economy));
    const keeps = Math.min(perkEffect(economy, "keepsake"), ownedRelics(economy).length);
    return {
      lost: ["this mine, ladders and all", `your money: ${formatMoney(economy.money)}`, "all upgrades and bombs", "all relics but keepsakes", "big skills and diamonds"],
      kept: [`${formatCount(economy.teeth)} gold teeth, and ${formatCount(teeth)} more`, "your perks, for ever", keeps ? `${keeps} relic${keeps === 1 ? "" : "s"} you choose` : "your memories of the relics", "your trousers, wherever they are"],
    };
  }

  function drawContract(context, art, { economy, offers, chosenOffer }, paper) {
    const offer = offers[chosenOffer];
    drawPaper(context, paper);
    const [left, right] = [paper.x + 20, paper.x + paper.width - 20];
    drawText(context, "CONTRACT", left, paper.y + 14, { ...INK, bold: true, scale: 3 });
    drawText(context, "in three copies, all of them his", right, paper.y + 21, { ...QUIET_INK, align: "right" });
    box(context, COLOURS.ink, left, paper.y + 40, right - left, 2);
    const picture = { width: 164, height: Math.max(96, paper.height - 254) }; // a taller picture shows deeper rock
    const top = paper.y + 52;
    context.drawImage(regionPicture(art, offer.region, picture.width, picture.height), left, top);
    const beside = left + picture.width + 14;
    let at = top + 1;
    const write = (text, options, step = 16) => {
      for (const line of wrapText(text, right - beside, options)) {
        drawText(context, line, beside, at, { ...INK, ...options });
        at += step;
      }
    };
    write(offer.name, { bold: true, scale: 2 }, 20);
    write(`${REGIONS[offer.region].label}. ${TWISTS[offer.twist].label}.`, { bold: true, color: "#8a3d08" });
    write(TWISTS[offer.twist].truth);
    write(`New mortgage: ${formatFullMoney(offer.mortgage)}`, { bold: true, color: BAD_INK });
    const { lost, kept } = contractTerms(economy);
    const columns = top + picture.height + 16;
    const half = Math.round((right - left) / 2);
    [["Stays here", lost, BAD_INK, left], ["You keep", kept, GOOD_INK, left + half + 6]].forEach(([heading, lines, color, x]) => {
      drawText(context, heading, x, columns, { ...INK, bold: true, scale: 2, color });
      lines.forEach((line, index) => {
        box(context, color, x + 1, columns + 27 + index * 17, 5, 5);
        drawText(context, line, x + 13, columns + 24 + index * 17, INK);
      });
    });
    box(context, COLOURS.paperDark, left + half - 6, columns, 1, 24 + lost.length * 17);
    drawText(context, "Small print: you may visit. You may not sell it twice.", (left + right) / 2, paper.y + paper.height - 18, { ...QUIET_INK, align: "center" });
  }

  Object.assign(PocketMiner, { agentWords, bailiffWords, contractTerms, drawAgent, drawCleared, drawOffice, regionPicture });
})();
