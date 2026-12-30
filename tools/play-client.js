"use strict";

// Added to the page by tools/play.mjs only. Watches for a new version, says so inside
// the game, counts down and reloads. During a shift it waits, because a shift is only
// saved when it is over.
(() => {
  const COUNTDOWN_SECONDS = 5;
  const ASK_EVERY = 1500; // milliseconds
  const IN_A_SHIFT = ["shift", "pause", "map", "chest"];
  // Some pages open from a break as well as from elsewhere.
  const inAShift = ({ screen, pictureFrom, relicsFrom }) => IN_A_SHIFT.includes(screen) || (screen === "picture" && pictureFrom === "pause") || (screen === "relics" && relicsFrom === "pause");

  let current = null; // the version this page was loaded with
  let news = null;
  let reloadAt = null;

  setInterval(async () => {
    try {
      const version = await (await fetch("/play/version")).json();
      current ??= version.number;
      if (version.number !== current) {
        news = version.news || "The test server was restarted";
      }
    } catch {
      // The server is off or restarting; keep playing and ask again later.
    }
  }, ASK_EVERY);

  function noticeNow() {
    if (PocketMiner.session && inAShift(PocketMiner.session)) {
      reloadAt = null;
      return "Update ready! It comes after this shift.";
    }
    reloadAt ??= Date.now() + COUNTDOWN_SECONDS * 1000;
    const left = Math.ceil((reloadAt - Date.now()) / 1000);
    if (left <= 0) {
      location.reload();
    }
    return `Updating the game in ${Math.max(0, left)}...`;
  }

  // Draws on top of everything, right before the finished picture is shown.
  const { createScreen } = PocketMiner;
  PocketMiner.createScreen = (canvas) => {
    const screen = createScreen(canvas);
    const { begin, over, show } = screen;
    let context = screen.context; // whatever lies in front
    screen.begin = (looks) => { context = screen.context; begin(looks); };
    screen.over = () => { context = over(); return context; };
    screen.show = (look) => {
      if (news !== null) {
        drawNotice({ context, width: screen.width, height: screen.height }, noticeNow());
      }
      show(look);
    };
    return screen;
  };

  function drawNotice({ context, width, height }, text) {
    const { drawText, textWidth } = PocketMiner;
    const box = Math.max(textWidth(text, { bold: true }), textWidth(news)) + 24;
    const left = Math.round((width - box) / 2);
    const top = Math.round(height * 0.3);
    context.fillStyle = "#1a1020";
    context.fillRect(left - 2, top - 2, box + 4, 38);
    context.fillStyle = "#2f6f3a";
    context.fillRect(left, top, box, 34);
    drawText(context, text, Math.round(width / 2), top + 7, { align: "center", bold: true, color: "#ffe27a" });
    drawText(context, news, Math.round(width / 2), top + 20, { align: "center" });
  }
})();
