"use strict";

// Starts the game and keeps it running: reads the controls, moves the game on
// in fixed steps, lets it be heard and felt, and draws the result.
(() => {
  const { LANGUAGES, LANGUAGE_NAMES, SOUNDS, STEP, language, createArt, createAudio, createFeedback, createInput, createScreen, createSession, createWorldView, centreOf, fetchLanguage, drawHud, drawMapScreen, drawNotice, drawScreen, drawSpeechBubble, drawText, inGroups, picturesFor, say, updateSession, whenSpoken } = PocketMiner;

  const MOST_STEPS = 5; // after a hiccup, skip time rather than race to catch up
  const DRAWN_OVER_WORLD = Object.freeze(["shift", "demo", "pause", "result", "map", "chest"]);
  const isOverWorld = ({ screen: shown, pictureFrom }) => DRAWN_OVER_WORLD.includes(shown) || (shown === "picture" && pictureFrom === "pause");

  const SOUND_HINT_ON = Object.freeze(["title", "shift", "demo"]); // elsewhere it would lie on the buttons

  const canvas = document.getElementById("game");
  const screen = createScreen(canvas);
  const input = createInput(canvas);
  const audio = createAudio(SOUNDS);
  const art = createArt();
  const world = createWorldView(art);
  const feedback = createFeedback(audio);
  const session = createSession({ storage: safeStorage(), locales: navigator.languages ?? [] });
  let shownLanguage = null; // the one the page itself was last told about
  let latest = null; // the most recent state of the controls
  let previousTime = null;
  let waiting = 0; // seconds not yet simulated
  let lostFocus = false;

  // Some browsers forbid storage for local files. Then the game just forgets.
  function safeStorage() {
    try {
      window.localStorage.getItem("test");
      return window.localStorage;
    } catch {
      return { getItem: () => null, setItem() {} };
    }
  }

  // Browsers only allow full screen right after a key press or click.
  function toggleFullScreen() {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    change?.catch?.(() => {}); // a gamepad press does not count as permission everywhere
  }

  // Puts the password on the clipboard, if the browser lets us.
  function copyPassword(letters) {
    const tell = (text) => { session.notice = { text, until: session.time + 4 }; };
    const refused = () => tell(say("notice.noCopy"));
    if (!navigator.clipboard?.writeText) {
      refused();
      return;
    }
    navigator.clipboard.writeText(inGroups(letters)).then(() => tell(say("notice.copied")), refused);
  }

  // While the mouse button is down he digs where the mouse points.
  function aimWithMouse(controls, mouse) {
    if (!mouse.down || session.screen !== "shift" || !session.camera) {
      return controls;
    }
    const { x, y } = centreOf(session.shift.miner);
    return { ...controls, aimX: session.camera.x + mouse.x - x, aimY: session.camera.y + mouse.y - y };
  }

  function step() {
    world.beforeStep();
    latest = input.poll(STEP);
    const mouse = { ...latest.mouse, ...screen.toPicture(latest.mouse.x, latest.mouse.y) };
    const pause = latest.pause || (lostFocus && session.screen === "shift");
    lostFocus = false;
    updateSession(session, { ...latest, pause, controls: aimWithMouse(latest.controls, mouse), mouse: latest.usesMouse ? mouse : null });
    if (session.sounds.includes("fullScreen")) {
      toggleFullScreen();
    }
    if (session.sounds.includes("copyPassword")) {
      copyPassword(session.password.own);
    }
    feedback.update(session, latest.gamepad, STEP);
    world.update(session, STEP);
  }

  function draw(seconds) {
    const { monitor, tube, edges, effects } = session.settings;
    screen.begin({ monitor, tube, soft: edges > 0, effects });
    screen.context.imageSmoothingEnabled = false;
    const details = { session, art, device: input.device, time: session.time };
    const overWorld = isOverWorld(session);
    if (overWorld) {
      world.draw(screen.context, session, seconds, waiting / STEP);
    }
    const context = overWorld ? screen.over() : screen.context; // the display lies in front of the mine
    if (session.screen === "shift" || session.screen === "demo") {
      drawHud(context, details);
      drawSpeech(context);
    } else if (session.screen === "map") {
      drawMapScreen(context, details);
    } else {
      drawScreen(context, details);
    }
    if (audio.blocked && SOUND_HINT_ON.includes(session.screen)) {
      const { width, height } = session.picture;
      drawText(context, say("notice.noSound"), Math.round(width / 2), height - 46, { align: "center", color: "#ffe27a" });
    }
    drawNotice(context, session);
    canvas.style.cursor = session.screen === "shift" && input.device === "gamepad" ? "none" : "crosshair";
    screen.show(overWorld ? world.look() : null);
  }

  // In the demo the characters talk. The bubble follows whoever is speaking.
  function drawSpeech(context) {
    const { speech, shift, camera, picture } = session;
    if (session.screen !== "demo" || !speech) {
      return;
    }
    const heads = { miner: () => centreOf(shift.miner), bailiff: () => shift.entities.first("bailiff")?.position, grub: () => shift.entities.first("grub")?.position };
    const head = heads[speech.who]();
    if (head) {
      drawSpeechBubble(context, speech.text, Math.round(head.x - camera.x), Math.round(head.y - camera.y) - 24, picture);
    }
  }

  // Tells the page which language it is in, for screen readers and the browser.
  function tellPage() {
    if (language() !== shownLanguage) {
      shownLanguage = language();
      const [code] = Object.entries(LANGUAGES).find(([, entry]) => entry === shownLanguage);
      document.documentElement.lang = code;
      canvas.setAttribute("aria-label", say("game.label"));
    }
  }

  const FIRST_SOUNDS = Object.freeze(["tick", "coin", "cashRegister"]); // what a menu makes
  const ALL_REGIONS_AT = Object.freeze(["agent", "mines"]); // there he sees the others
  let picturesAsked = ""; // the regions whose pictures have been asked for ahead
  let languagesAsked = false;

  // Fetches what will be wanted soon, once what is wanted now has been asked for.
  function lookAhead() {
    if (!art.ready("title")) {
      return;
    }
    const regions = ALL_REGIONS_AT.includes(session.screen) ? ["desert", "frozen", "jungle"] : [session.economy.region, session.demo?.economy.region].filter(Boolean);
    const key = regions.join(" ");
    if (key !== picturesAsked) {
      picturesAsked = key;
      art.preload(picturesFor(regions));
    }
    if (session.screen === "options" && !languagesAsked) {
      languagesAsked = true; // he may be about to change
      Object.keys(LANGUAGE_NAMES).reduce((before, code) => before.then(() => fetchLanguage(code)), Promise.resolve());
    }
  }

  function frame(now) {
    tellPage();
    const seconds = previousTime === null ? 0 : (now - previousTime) / 1000;
    previousTime = now;
    waiting = Math.min(waiting + seconds, MOST_STEPS * STEP);
    screen.resize();
    Object.assign(session.picture, { width: screen.width, height: screen.height, isPlain: screen.isPlain });
    while (waiting >= STEP) {
      waiting -= STEP;
      step();
    }
    draw(Math.min(seconds, 0.1));
    lookAhead();
    requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", (event) => {
    if (event.code === "F11" || (event.code === "Enter" && event.altKey)) {
      event.preventDefault();
      toggleFullScreen();
    }
  });
  // Nobody should lose a shift because a message popped up.
  window.addEventListener("blur", () => { lostFocus = true; });

  canvas.focus();
  // The first picture waits for the language, so nobody sees a flash of another one.
  whenSpoken().then(() => {
    // Browsers keep the bytes of files from a page that is a file itself.
    if (window.location.protocol === "file:") {
      session.notice = { text: say("notice.asFile"), until: session.time + 8 };
    }
    requestAnimationFrame(frame);
    audio.preload(FIRST_SOUNDS);
  });
  PocketMiner.session = session; // handy in the browser's console when debugging
})();
