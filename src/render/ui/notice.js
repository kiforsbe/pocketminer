"use strict";

// A line at the top of the picture that lies over any screen for some seconds, such as what
// a cheat code did. Who shows one sets `session.notice`; this file only draws it.
(() => {
  const { BUBBLE_LINE, COLOURS, drawPlate, drawText, textWidth, wrapText } = PocketMiner;

  const SIDE = 14; // pixels between the edge and the letters
  const TOP = 8;
  const SLIDE = 0.18; // seconds it takes to go away again

  function drawNotice(context, { notice, time, picture }) {
    if (!notice || time >= notice.until) {
      return;
    }
    const lines = wrapText(notice.text, picture.width - 200);
    const width = Math.max(...lines.map((line) => Math.ceil(textWidth(line)))) + SIDE * 2;
    const height = lines.length * BUBBLE_LINE + 12;
    const x = Math.round((picture.width - width) / 2);
    const away = Math.min(1, (notice.until - time) / SLIDE);
    const y = Math.round(TOP - (1 - away) * (height + TOP));
    drawPlate(context, x, y, width, height, COLOURS.ink);
    drawPlate(context, x + 1, y + 1, width - 2, height - 2, COLOURS.gold);
    drawPlate(context, x + 3, y + 3, width - 6, height - 6, COLOURS.night);
    lines.forEach((line, index) => drawText(context, line, picture.width / 2, y + 9 + index * BUBBLE_LINE, { align: "center", color: COLOURS.gold }));
  }

  Object.assign(PocketMiner, { drawNotice });
})();
