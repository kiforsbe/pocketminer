"use strict";

// The screens for passwords: the one of this game on a piece of paper, the block of letters to
// enter another one, and the question before a game is replaced. Where the buttons are is
// decided in src/game/menus.js, what a password means in src/game/password.js.
(() => {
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
    drawRoom(context, view, "Password");
    const paper = passwordPaper(items, width);
    drawPaper(context, paper);
    const line = (text, y, style = {}) => drawText(context, text, width / 2, paper.y + y, { ...onPaper, ...style });
    if (own) {
      line("Your game in sixteen letters", 16, { bold: true });
      line(inGroups(own), Math.round(paper.height / 2) - 28, { bold: true, scale: 3 });
      if (device === "keyboard") {
        line("Click it or press Ctrl+C to copy it", Math.round(paper.height / 2) + 14, { color: COLOURS.woodDark });
      }
      line("It remembers what you own and owe, more or less.", paper.height - 42);
      line("It does not remember your holes. Nobody could.", paper.height - 26);
    } else {
      line(visiting ? "This hole is sold. Its password went with it." : "No game, no password.", Math.round(paper.height / 2) - 24, { bold: true, scale: 1 });
      line(visiting ? "Go back to the mine you own first." : "Dig a little first, or enter one you were given.", Math.round(paper.height / 2));
    }
    drawButtons(context, view);
    drawHints(context, [{ action: "confirm", text: "choose" }, { action: "back", text: "back" }], device, width / 2, height - 28, width);
  }

  // The left edge of each of the sixteen places.
  function places(width) {
    const across = PASSWORD_LENGTH * (CELL.width + CELL.gap) - CELL.gap + (PASSWORD_LENGTH / 4 - 1) * (CELL.between - CELL.gap);
    return Array.from({ length: PASSWORD_LENGTH }, (_, index) => Math.round((width - across) / 2) + index * (CELL.width + CELL.gap) + Math.floor(index / 4) * (CELL.between - CELL.gap));
  }

  function drawEnterPassword(context, view) {
    const { device, session, time, width, height } = view;
    const { text, problem } = session.password;
    drawRoom(context, view, "Enter a password");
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
    const help = device === "keyboard" ? "Just type, or paste it with Ctrl+V." : "Four times four letters.";
    drawText(context, problem ?? help, width / 2, CELL.top + CELL.height + 16, { ...middle, color: problem ? COLOURS.bad : COLOURS.quiet, bold: Boolean(problem) });
    drawButtons(context, view);
    drawHints(context, [{ action: "confirm", text: "choose" }, { action: "back", text: text && device === "gamepad" ? "erase" : "back" }], device, width / 2, height - 28, width);
  }

  // What is in a password, in one line, so that he knows what he gets.
  function describe({ minesSold, region, levels, money }) {
    return `Mine ${minesSold + 1}, ${REGIONS[region].label.toLowerCase()}. Pick power ${levels.power}, about ${formatMoney(money)} in cash.`;
  }

  function drawReplaceGame(context, view) {
    const { device, session, width, height } = view;
    drawRoom(context, view, "Swap your game?");
    const paper = { x: width / 2 - 250, y: 92, width: 500, height: 128 };
    drawPaper(context, paper);
    const line = (text, y, style = {}) => drawText(context, text, width / 2, paper.y + y, { ...onPaper, ...style });
    line("In the password:", 16, { bold: true });
    line(describe(session.password.found.economy), 36);
    line("It takes the place of the game you have here,", 68);
    line("with all your mines. There is no undo.", 86, { bold: true });
    drawButtons(context, view);
    drawHints(context, [{ action: "confirm", text: "choose" }, { action: "back", text: "back" }], device, width / 2, height - 28, width);
  }

  Object.assign(PocketMiner, { drawEnterPassword, drawPassword, drawReplaceGame });
})();
