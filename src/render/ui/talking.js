"use strict";

// People behind a counter who talk: the mole in his shop, the estate agent and the
// Bailiff. Here are their pictures, how they breathe, the counter, and the speech bubble in
// which the letters appear while they mumble. What they say belongs to the screen they
// stand in; when each letter comes is planned in src/game/speech.js.
(() => {
  const { BUBBLE_LINE, BUBBLE_TOP, COLOURS, TITLE_STYLE, box, bubbleHeight, drawBeam, drawBubbleBody, drawPlate, drawText, speckle, textWidth, wrapText } = PocketMiner;

  // All much darker than the paper, so they stay easy to read.
  const INK_TONES = Object.freeze({ plain: COLOURS.ink, quiet: "#6b4a34", good: "#1f6a1c", bad: "#b01420" });

  // His picture, as parts of its size: rows that do not move when he breathes, and rows
  // that are empty above his hat.
  const TALKER = { width: 240, height: 216, lap: 5 / 36, aboveHat: 1 / 4 };
  const BREATH = 2; // pixels his head sinks
  const CHEER_SECONDS = 0.7; // how long he is pleased about a sale
  const COUNTER_HEIGHT = 34; // how much of the counter can be seen
  const BEHIND_COUNTER = 12; // how far he goes on behind it

  // Where the counter begins and where the floor behind it is, on which they stand.
  const counterPlace = (height) => ({ counterY: height - COUNTER_HEIGHT, floor: height - COUNTER_HEIGHT + BEHIND_COUNTER });

  // How the shopkeeper sits still without looking stuffed. Returns the row of his picture
  // (0 smiling, 1 nose twitch, 2 eyes open, 3 hand up) and whether he has breathed out,
  // 0 or 1. The odd lengths keep it from looking like a pattern.
  function keeperPose(time, sinceBought) {
    const within = (every, length, offset) => (time + offset) % every < length;
    const breath = within(3.4, 1.5, 0) ? 1 : 0;
    if (sinceBought < CHEER_SECONDS) {
      return { row: 3, breath: Math.floor(sinceBought / 0.12) % 2 }; // a chuckle
    }
    if (within(5.3, 1.1, 2)) {
      return { row: 2, breath }; // a look at the customer
    }
    const twitching = within(7.1, 0.5, 4) && within(0.16, 0.08, 0);
    return { row: twitching ? 1 : 0, breath };
  }

  // The pictures of the mole and the agent have the same cells: mouth closed and open, four
  // poses down. They are never enlarged; a smaller picture stands on the same floor.
  function drawTalker(context, picture, middle, floor, { row, breath }, talking) {
    const [width, height] = [picture.naturalWidth / 2, picture.naturalHeight / 4];
    const [column, cell] = [talking ? width : 0, row * height];
    const [x, y] = [middle - width / 2, floor - height];
    // Breathing: everything above his lap sinks a little, the rest stays put.
    const lap = Math.round(height * TALKER.lap);
    context.drawImage(picture, column, cell + height - lap, width, lap, x, floor - lap, width, lap);
    context.drawImage(picture, column, cell, width, height - lap, x, y + breath * BREATH, width, height - lap);
  }

  const SIGN_MIDDLE = 111; // of the wall between the left edge and the post

  // The name of the place, on the wall above whoever works there.
  const drawPlaceName = (context, name) => drawText(context, name, SIGN_MIDDLE, 16, { ...TITLE_STYLE, scale: 3, align: "center" });

  function drawCounter(context, art, width, y) {
    if (art.ready("counterBig")) {
      for (let x = 0; x < width; x += art.images.counterBig.naturalWidth) {
        context.drawImage(art.images.counterBig, x, y);
      }
      return;
    }
    box(context, "#5a2c12", 0, y, width, COUNTER_HEIGHT);
    for (let x = 0; x < width; x += 24) {
      drawBeam(context, x, y + 10, 24, COUNTER_HEIGHT - 8);
    }
    drawBeam(context, 0, y, width, 13);
  }

  function paintCaveWall(context, art, width, height) {
    box(context, "#0c1232", 0, 0, width, height);
    if (art.ready("wall")) {
      const size = 128; // the second texture is the blue rock of the Shale Shelf
      for (let y = 0; y < height; y += size) {
        for (let x = 0; x < width; x += size) {
          context.drawImage(art.images.wall, 0, size, size, size, x, y, size, size);
        }
      }
      return;
    }
    for (let y = 0; y < height; y += 18) {
      for (let x = -((y / 18) % 2) * 14; x < width; x += 28) {
        const shade = speckle(x + 99, y);
        if (shade > 0.35) {
          drawPlate(context, x + 1, y + 1, 26, 16, shade > 0.75 ? "#1d2650" : "#151c42");
          box(context, "#2a3566", x + 4, y + 2, 14, 1);
        }
      }
    }
  }

  // The part of each wrapped line that has been said after so many letters. The
  // space or line break between two lines counts as one letter.
  function saidLines(lines, letters) {
    let before = 0;
    return lines.map((line) => {
      const said = line.slice(0, Math.max(0, letters - before));
      before += line.length + 1;
      return said;
    });
  }

  const BUBBLE_SIDE = 8; // free space beside the bubble
  const BUBBLE_TAIL = 10;

  // Where his bubble may be: from below the shop's name down to his hat.
  function bubbleRoom(header, height) {
    const hat = counterPlace(height).floor - Math.round(TALKER.height * (1 - TALKER.aboveHat));
    return { top: header + 14, bottom: hat - 3 - BUBBLE_TAIL };
  }

  // Divides what is in the bubble over lines: his own words, the strong lines about the
  // upgrade above them, and how high all of it is.
  function measureTalkBubble({ words, facts, about }, width) {
    const lines = wrapText(words, width - 20);
    const strong = facts.flatMap((fact, index) => wrapText(fact, width - 20, { bold: true }).map((text) => ({ text, color: index ? INK_TONES.good : COLOURS.ink })));
    const headHeight = about ? 38 + strong.length * BUBBLE_LINE + 5 : 0;
    return { lines, strong, headHeight, height: headHeight + bubbleHeight(lines.length) };
  }

  // His bubble hangs above him, its tail at his hat, as high as it needs to be between
  // `top` and `bottom`. First the upgrade's name, level and what it does, then what he
  // thinks of it. It has its full size from the start and `letters` of the words are written.
  function drawTalkBubble(context, { words, letters, facts, about }, place, { top, bottom }) {
    const width = place.width - BUBBLE_SIDE * 2;
    const middle = place.x + place.width / 2;
    const { lines, strong, headHeight, height } = measureTalkBubble({ words, facts, about }, width);
    const y = Math.max(top, bottom - height);
    drawBubbleBody(context, { x: middle - width / 2, y, width, height });
    if (about) {
      const scale = textWidth(about.name, { bold: true, scale: 2 }) <= width - 8 ? 2 : 1; // some names are long
      drawText(context, about.name, middle, y + BUBBLE_TOP + (scale === 2 ? 0 : 3), { align: "center", bold: true, scale, outline: null, color: "#8a3d08" });
      drawText(context, about.level, middle, y + 28, { align: "center", outline: null, color: INK_TONES.quiet });
      strong.forEach(({ text, color }, index) => drawText(context, text, middle, y + 46 + index * BUBBLE_LINE, { align: "center", bold: true, outline: null, color }));
      box(context, "#d5d3e6", middle - width / 2 + 14, y + headHeight + 2, width - 28, 1);
    }
    saidLines(lines, letters).forEach((said, index) => {
      // Each line starts where the whole line will, so the letters do not slide.
      const left = middle - textWidth(lines[index]) / 2;
      drawText(context, said, left, y + BUBBLE_TOP + headHeight + index * BUBBLE_LINE, { outline: null, color: INK_TONES.quiet });
    });
    for (let step = 0; step < BUBBLE_TAIL; step += 1) {
      const half = Math.floor((BUBBLE_TAIL - step) / 2);
      box(context, COLOURS.ink, middle - half - 2, y + height - 2 + step, half * 2 + 5, 1);
      box(context, "#ffffff", middle - half, y + height - 2 + step, half * 2 + 1, 1);
    }
  }

  Object.assign(PocketMiner, { CHEER_SECONDS, INK_TONES, bubbleRoom, counterPlace, drawCounter, drawPlaceName, drawTalkBubble, drawTalker, keeperPose, measureTalkBubble, paintCaveWall, saidLines });
})();
