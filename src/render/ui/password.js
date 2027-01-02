"use strict";

// The screens for passwords: the one of this game on a piece of paper, the block of letters to
// enter another one, and the question before a game is replaced. Where the buttons are is
// decided in src/game/menus.js, what a password means in src/game/password.js.
(() => {
  const { say } = PocketMiner;
  const { COLOURS, PASSWORD_LENGTH, REGIONS, TITLE_STYLE, box, drawButton, drawHints, drawPaper, drawText, formatMoney, inGroups, passwordPaper } = PocketMiner;

  const CELL = Object.freeze({ width: 24, height: 32, gap: 3, between: 14, top: 74 }); // one letter; `between` groups of four

  const middle = { align: "center" };
  const onPaper = { color: COLOURS.ink, outline: null, align: "center" };

  function drawRoom(context, view, heading) {
    const { drawBackdrop } = PocketMiner; // read late: screens.js comes after this file
    drawBackdrop(context, view.art, view.width, view.height);
    box(context, "rgba(8, 5, 18, 0.88)", 0, 0, view.width, view.height);
    drawText(context, heading, view.width / 2, 22, { ...TITLE_STYLE, ...middle, scale: 3 });
  }

  function drawButtons(context, { items, session, time }) {
    const chosen = (item) => Number(item.id === session.selected);
    [...items].sort((a, b) => chosen(a) - chosen(b)).forEach((item) => drawButton(context, item, { selected: item.id === session.selected, time }));
  }

  function drawPassword(context, view) {
    const { device, session, width, height, items } = view;
    const { own, visiting } = session.password;
    drawRoom(context, view, say("password.heading"));
    const paper = passwordPaper(items, width);
    drawPaper(context, paper);
    const line = (text, y, style = {}) => drawText(context, text, width / 2, paper.y + y, { ...onPaper, ...style });
    if (own) {
      line(say("password.sixteen"), 16, { bold: true });
      line(inGroups(own), Math.round(paper.height / 2) - 28, { bold: true, scale: 3 });
      if (device === "keyboard") {
        line(say("password.copyHint"), Math.round(paper.height / 2) + 14, { color: COLOURS.woodDark });
      }
      line(say("password.remembers"), paper.height - 42);
      line(say("password.holes"), paper.height - 26);
    } else {
      line(say(visiting ? "password.sold" : "password.noGame"), Math.round(paper.height / 2) - 24, { bold: true, scale: 1 });
      line(say(visiting ? "password.goBack" : "password.digFirst"), Math.round(paper.height / 2));
    }
    drawButtons(context, view);
    drawHints(context, [{ action: "confirm", text: say("hint.choose") }, { action: "back", text: say("hint.back") }], device, width / 2, height - 28, width);
  }

  // The left edge of each of the sixteen places.
  function places(width) {
    const across = PASSWORD_LENGTH * (CELL.width + CELL.gap) - CELL.gap + (PASSWORD_LENGTH / 4 - 1) * (CELL.between - CELL.gap);
    return Array.from({ length: PASSWORD_LENGTH }, (_, index) => Math.round((width - across) / 2) + index * (CELL.width + CELL.gap) + Math.floor(index / 4) * (CELL.between - CELL.gap));
  }

  function drawEnterPassword(context, view) {
    const { device, session, time, width, height } = view;
    const { text, problem } = session.password;
    drawRoom(context, view, say("password.enterHeading"));
    places(width).forEach((x, index) => {
      const isNext = index === text.length;
      box(context, isNext ? COLOURS.gold : COLOURS.ink, x - 1, CELL.top - 1, CELL.width + 2, CELL.height + 2);
      box(context, COLOURS.paper, x, CELL.top, CELL.width, CELL.height);
      if (text[index]) {
        drawText(context, text[index], x + CELL.width / 2, CELL.top + 6, { ...onPaper, bold: true, scale: 2 });
      } else if (isNext && time % 1 < 0.6) {
        box(context, COLOURS.ink, x + 6, CELL.top + CELL.height - 7, CELL.width - 12, 2);
      }
    });
    const help = say(device === "keyboard" ? "password.type" : "password.fours");
    drawText(context, problem ?? help, width / 2, CELL.top + CELL.height + 16, { ...middle, color: problem ? COLOURS.bad : COLOURS.quiet, bold: Boolean(problem) });
    drawButtons(context, view);
    drawHints(context, [{ action: "confirm", text: say("hint.choose") }, { action: "back", text: say(text && device === "gamepad" ? "hint.erase" : "hint.back") }], device, width / 2, height - 28, width);
  }

  // What is in a password, in one line, so that he knows what he gets.
  function describe({ region, levels, money }) {
    return say("password.found", region, levels.power, formatMoney(money));
  }

  function drawReplaceGame(context, view) {
    const { device, session, width, height } = view;
    drawRoom(context, view, say("password.swap"));
    const paper = { x: width / 2 - 250, y: 92, width: 500, height: 128 };
    drawPaper(context, paper);
    const line = (text, y, style = {}) => drawText(context, text, width / 2, paper.y + y, { ...onPaper, ...style });
    line(say("password.inIt"), 16, { bold: true });
    line(describe(session.password.found.economy), 36);
    line(say("password.takesPlace"), 68);
    line(say("password.allMines"), 86, { bold: true });
    drawButtons(context, view);
    drawHints(context, [{ action: "confirm", text: say("hint.choose") }, { action: "back", text: say("hint.back") }], device, width / 2, height - 28, width);
  }

  Object.assign(PocketMiner, { drawEnterPassword, drawPassword, drawReplaceGame });
})();
