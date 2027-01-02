"use strict";

// The game around the shifts: which screen is showing, the mine and money that
// last between shifts, and saving. main.js calls updateSession once per step and
// the drawing code reads the session. Nothing here draws, plays sound or touches
// the page, so the tests can play whole games without a browser.
//
// Screens: title, options, credits, shift, pause, map, chest, result, shop, skills,
// relics, demo, and for selling the mine cleared (the mortgage is paid), agent (the
// offers), perks and keepsakes (the prestige shop, only right after a sale), and mines (all regions, and his own mines to go back to). The diagram in
// docs/architecture.md shows how they lead to each other.
//
// What is saved, as JSON under SAVE_KEY:
//   { version, economy (see createEconomy), settings, mine (see Mine.toSave) }
// It is written after every shift, purchase, payment and changed setting, once
// there is a mine to save. The mines he has left are under ALBUM_KEY, as [{ here (see
// leaveBehind), mine }], because they are large and seldom change.
(() => {
  const { languageChoices, pickLanguage, say, setLanguage } = PocketMiner;
  const { CHOICES, choiceStep, LAYERS, LIFT_STOPS, Mine, PERKS, REGIONS, STEP, TWISTS, MOST_VOLUME, USUAL_VOLUME, volumeAt, autopilotControls, bankHaul, buyBomb, buyPerk, buySkill, buyUpgrade, canSell, createCodeListener, createDemo, createEconomy, createShift, demoSpeech, canBuyPerk, closePrestige, fairArrears, hearKeys, keepsakesLeft, isOnTalker, leaveBehind, menuItems, passwordPaper, mineOffers, moveInto, moveSelection, nextPayment, payMortgage, perkEffect, poke, PASSWORD_LENGTH, cleanPassword, readPassword, writePassword, rollCredits, settlePayment, signDeal, startCredits, takeChestPrize, toggleKeepsake, updateShift, withoutPresses } = PocketMiner;

  const SAVE_KEY = "pocket-miner";
  const ALBUM_KEY = "pocket-miner-mines";
  const SETTINGS_KEY = "pocket-miner-settings"; // apart from the game, see saveSettings
  // Raise this when old saves can no longer be read: they are then ignored and the
  // player starts over. New economy or settings fields do not need it.
  const SAVE_VERSION = 1;
  const DEMO_AFTER_SECONDS = 30;
  const DEMO_ENDING_SECONDS = 2.5; // the last picture of a demo shift stays this long
  // Seconds between purchases while the button is held, at first and at the fastest.
  // The show of a golden chest, in seconds from its start: when the lid flies open, when
  // each reel stops and when the prizes are laid out. tools/audio/make-jingles.py keeps
  // the same time.
  const CHEST_SHOW = Object.freeze({ opens: 0.7, stops: Object.freeze([1.2, 1.7, 2.2]), seconds: 2.7 });
  // The Bailiff fights his own arm for so many seconds before the stamp comes down.
  const CLEARED_SHOW = Object.freeze({ stamps: 1.1 });
  const SKIP_AFTER = 0.4; // a button pressed earlier was meant for the pick
  const CHOICE_PAUSE = 0.3; // seconds the prizes lie there before one can be taken
  const DEAF_AFTER_SALE = 0.6;
  const NOTICE_SECONDS = 5;
  const SHORT_NOTICE = 1.6;
  const FIRST_REPEAT = 0.32;
  const FASTEST_REPEAT = 0.035;

  // `monitor` (how strong the old screen is), `tube` (its kind) and `edges` are numbers of words in CHOICES (menus.js).
  const DEFAULT_SETTINGS = Object.freeze({ music: 6, sound: USUAL_VOLUME, vibration: true, shake: true, effects: true, monitor: 0, tube: 0, edges: 0, language: "auto" });

  // `storage` is localStorage or anything with getItem and setItem. The session:
  //   screen, selected     the screen showing and the id of the chosen button
  //   hasSave              whether the title offers "Continue"
  //   economy, mine        the lasting game; mine is null until the first shift
  //   shift                the shift being played or shown, also in the demo
  //   demo, speech         the running demo and its line { who, text }, or null
  //   result               what the result screen shows, see endShift
  //   offers, chosenOffer  the three mines at the agent (see mineOffers) and the index of the
  //                        one he is asked to sign for, or null
  //   previewing           he may look at the offers but not take one yet
  //   agentFrom            the screen the agent's "back" leads to: shop or mines
  //   album                the mines he has left, see ALBUM_KEY; may hold an old copy of this one
  //   newAlbum             the saved album is of another game and is replaced by the next save
  //   minesPage            which page of his mines is shown, 0 for the newest
  //   sale                 { price, teeth } right after a sale, for the perks screen; else null
  //   leaving              he is asked whether he really wants to leave the prestige shop
  //   credits              how far the credits have rolled, see startCredits; null elsewhere
  //   notice               { text, until }: a line over any screen until that time, or null
  //   codes                what was typed lately, see cheats.js
  //   unhurt               a cheat: he loses no hearts until the page is closed
  //   password             on the screens for passwords: { own: that of this game or null, text: what
  //                        was entered so far, problem: why it did not work, found: see
  //                        readPassword }; else null
  //   muted                silence until the next press of the key, or until the page is closed
  //   dragging             the id of the slider the mouse has taken hold of, or null
  //   holding              the upgrade being bought while the button is held
  //   idle, endingIn       seconds until the demo starts, or starts over
  //   time, shownAt        seconds since the page opened, now and when this screen appeared
  //   events               the shift events of this step, see shift.js
  //   sounds               what the menus want heard this step: move, choose, buy,
  //                        refuse, pay, stamp, sold, cheat. "fullScreen" and "copyPassword" are requests, not sounds: only
  //                        the page can do that, and only right after a key press
  //   picture              size of the picture in pixels; main.js keeps it up to date
  //                        so the menus know where their buttons are
  function createSession({ storage, seed = Date.now(), locales = [] }) {
    const saved = load(storage);
    const album = saved ? loadAlbum(storage) : [];
    if (saved?.beforeDiamonds) {
      bringUpToDate(saved.economy, album);
    }
    const settings = loadSettings(storage);
    setLanguage(pickLanguage(settings.language, locales));
    return {
      storage, seed, locales,
      screen: "title",
      hasSave: Boolean(saved),
      economy: saved?.economy ?? createEconomy(),
      mine: saved ? Mine.fromSave(saved.mine) : null,
      settings,
      shift: null, demo: null, speech: null, result: null,
      offers: null, chosenOffer: null, sale: null, leaving: false, previewing: false, agentFrom: "shop",
      album, newAlbum: !saved || saved.beforeDiamonds, minesPage: 0,
      selected: null, holding: null, dragging: null,
      idle: 0, time: 0, endingIn: 0, shownAt: 0,
      credits: null, notice: null, codes: createCodeListener(), unhurt: false, muted: false, password: null,
      relicsFrom: "skills", pictureFrom: "options", selectedAt: 0, poked: null,
      confirmingNewGame: false,
      waitForRelease: false, // see show
      events: [], sounds: [], picture: { width: 768, height: 432 },
    };
  }

  function loadSettings(storage) {
    try {
      const settings = { ...DEFAULT_SETTINGS, ...JSON.parse(storage.getItem(SETTINGS_KEY)) };
      for (const name of ["music", "sound"]) { // they used to be switches
        const level = settings[name] === true ? DEFAULT_SETTINGS[name] : Number(settings[name]);
        settings[name] = Number.isFinite(level) ? Math.max(0, Math.min(MOST_VOLUME, Math.round(level))) : DEFAULT_SETTINGS[name];
      }
      for (const [name, words] of Object.entries(CHOICES)) {
        settings[name] = words[settings[name]] ? Number(settings[name]) : DEFAULT_SETTINGS[name];
      }
      settings.language = languageChoices().includes(settings.language) ? settings.language : DEFAULT_SETTINGS.language;
      return settings;
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  // Turns the language button `by` steps. It goes round when `around`, else stops at the ends.
  function chooseLanguage(session, by, around) {
    const choices = languageChoices();
    const at = choices.indexOf(session.settings.language) + by;
    const next = choices[around ? (at + choices.length) % choices.length : Math.max(0, Math.min(choices.length - 1, at))];
    if (next !== session.settings.language) {
      session.settings.language = next;
      session.notice = null; // it is in the old language
      setLanguage(pickLanguage(next, session.locales)).then((spoken) => {
        if (!spoken) {
          session.notice = { text: say("notice.noLanguage"), until: session.time + NOTICE_SECONDS };
        }
      });
      session.sounds.push("move");
      saveSettings(session);
    }
  }

  // Settings are saved on their own. They can change while paused, and saving the mine
  // at that moment would keep the holes but lose the ore that came out of them.
  function saveSettings({ storage, settings }) {
    try {
      storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Same as in save: without storage they last until the page closes.
    }
  }

  // Returns the saved game, or null if there is none or it cannot be trusted. Fields
  // and upgrades added since it was saved get their starting values.
  function load(storage) {
    try {
      const saved = JSON.parse(storage.getItem(SAVE_KEY));
      const fresh = createEconomy();
      const valid = saved?.version === SAVE_VERSION
        && Number.isInteger(saved.mine?.seed)
        && ["money", "mortgage", "totalEarned", "shiftsWorked", "arrears"].every((key) => Number.isFinite(saved.economy?.[key]));
      if (!valid) {
        return null;
      }
      return { ...saved, beforeDiamonds: saved.economy.diamonds === undefined, economy: upgradeEconomy(saved.economy, fresh) };
    } catch {
      return null;
    }
  }

  const OLD_LOAN = 15000; // euros of every mortgage before mines could be sold

  // Fills in what an older version of the game did not know. Until then there was only
  // one mine, so everything earned was earned in this one.
  function upgradeEconomy(economy, fresh) {
    const levels = { ...fresh.levels, ...economy.levels };
    // Saved when one pair of gloves did everything: he keeps his wall jumps.
    if (!economy.twoGloves && levels.gloves === 1) {
      levels.gloves = 2;
    }
    const upgraded = {
      ...fresh, earnedHere: economy.totalEarned, shiftsHere: economy.shiftsWorked, loan: Math.max(OLD_LOAN, economy.mortgage), bestDepth: economy.depthRecord ?? 0, ...economy,
      levels, twoGloves: true,
      perkLevels: { ...fresh.perkLevels, ...economy.perkLevels },
      number: economy.number ?? economy.minesSold ?? 0,
      region: Object.hasOwn(REGIONS, economy.region ?? "") ? economy.region : fresh.region,
      twist: Object.hasOwn(TWISTS, economy.twist ?? "") ? economy.twist : fresh.twist,
    };
    return { ...upgraded, arrears: fairArrears(upgraded) };
  }

  // What the biceps and charm perks cost for `level` levels when one gave 15% and did not double.
  const oldPerkCost = (level) => Array.from({ length: level }, (_, bought) => Math.ceil(2 * 2.5 ** bought)).reduce((sum, price) => sum + price, 0);

  // Changes a game that was saved when teeth still paid for the big skills and skills went with
  // him from mine to mine. In the mine he owns, which may be in the album while he visits
  // another, he once gets as many diamonds as he could have used his teeth for (it took 5 times the
  // teeth for every mine sold). Every mine gets the skills he had there. The levels of the two
  // perks that now double would make him absurdly strong, so he gets their teeth back and the
  // prestige shop is open to spend them.
  function bringUpToDate(economy, album) {
    const { teeth, minesSold, perkLevels, skills } = economy;
    const refund = oldPerkCost(perkLevels.biceps) + oldPerkCost(perkLevels.charm);
    Object.assign(perkLevels, { biceps: 0, charm: 0 });
    economy.teeth += refund;
    economy.bossKills = economy.bossKills.map(() => minesSold); // about; nobody has counted
    for (const { here } of album) {
      here.skills = Object.fromEntries(Object.keys(skills).map((id) => [id, here.skillLevels?.[id] ?? 1]));
      delete here.skillLevels;
    }
    const home = economy.sold ? album.find(({ here }) => !here.sold)?.here : economy;
    if (home) {
      home.diamonds = Math.floor(teeth / 5 ** minesSold);
      home.prestigeOpen = minesSold > 0 && (refund > 0 || home.shiftsHere === 0);
    }
  }

  // Returns the mines he has left. One that cannot be trusted is left out.
  function loadAlbum(storage) {
    try {
      return JSON.parse(storage.getItem(ALBUM_KEY)).filter(({ here, mine }) => Number.isInteger(here?.number) && Number.isInteger(mine?.seed)
        && Object.hasOwn(REGIONS, here.region) && Object.hasOwn(TWISTS, here.twist));
    } catch {
      return [];
    }
  }

  // Puts the mine he is in into the album, or replaces the old copy of it. It is saved before
  // the game itself is, so a mine can be there twice for a moment but never be lost.
  function keepMine(session, here = leaveBehind(session.economy)) {
    session.album = [...session.album.filter((each) => each.here.number !== here.number), { here, mine: session.mine.toSave() }];
    saveAlbum(session);
  }

  function saveAlbum({ storage, album }) {
    try {
      storage.setItem(ALBUM_KEY, JSON.stringify(album));
    } catch {
      // Same as in save: they last until the page closes.
    }
  }

  function save(session) {
    if (!session.mine) {
      return;
    }
    try {
      const { economy, mine } = session;
      if (session.newAlbum) {
        session.newAlbum = false;
        saveAlbum(session);
      }
      session.storage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, economy, mine: mine.toSave() }));
      session.hasSave = true;
    } catch {
      // Private windows may refuse to store anything; the game goes on without saving.
    }
  }

  // Changes screen and forgets everything that belonged to the old one. The button that
  // closed a menu is still held down, so a shift ignores it until it has been let go;
  // otherwise "Back to work" would also be a jump.
  function show(session, screen) {
    session.screen = screen;
    session.waitForRelease = screen === "shift";
    session.selected = null;
    session.holding = null;
    session.dragging = null;
    session.leaving = false;
    session.idle = 0;
    session.shownAt = session.time;
  }

  // --- Passwords ----------------------------------------------------------------------

  // Besides its button, Ctrl+C and a click on the paper copy the password.
  function wantsCopy(session, { copy = false, mouse }) {
    if (session.screen !== "password" || !session.password.own) {
      return false;
    }
    const { picture } = session;
    const { x, y, width, height } = passwordPaper(menuItems(session, picture.width, picture.height), picture.width);
    return copy || Boolean(mouse?.clicked && mouse.x >= x && mouse.x < x + width && mouse.y >= y && mouse.y < y + height);
  }

  // The password of the mine he owns. While he visits a sold one there is none: it would
  // give that mine back to him.
  function toPassword(session) {
    const { economy, mine } = session;
    session.password = { own: mine && !economy.sold ? writePassword(economy) : null, visiting: Boolean(mine && economy.sold), text: "", problem: null, found: null };
    show(session, "password");
  }

  function setLetters(session, text) {
    Object.assign(session.password, { text: cleanPassword(text), problem: null });
  }

  function eraseLetter(session) {
    setLetters(session, session.password.text.slice(0, -1));
  }

  // Looks at what was entered. A game that is there already is only replaced after a question.
  function loadPassword(session) {
    const { password } = session;
    if (!password.text) {
      session.sounds.push("refuse");
      return;
    }
    if (password.text.length < PASSWORD_LENGTH) {
      password.problem = say("password.more", PASSWORD_LENGTH - password.text.length);
      session.sounds.push("refuse");
      return;
    }
    password.found = readPassword(password.text);
    if (!password.found) {
      password.problem = say("password.wrong");
      session.sounds.push("refuse");
      return;
    }
    if (session.hasSave || session.mine) { // without a save too: the browser may refuse to store one
      show(session, "replaceGame");
    } else {
      usePassword(session);
    }
  }

  // Goes on with the game of the password and saves it at once: he has been asked, and has
  // nothing to lose that he could still win back.
  function usePassword(session) {
    const { economy, seed } = session.password.found;
    const { region, twist, grade, levels } = economy;
    Object.assign(session, {
      economy, mine: new Mine({ seed, region, twist, grade, liftStop: Math.min(levels.lift, LIFT_STOPS.length - 1) }),
      album: [], newAlbum: true, offers: null, chosenOffer: null, shift: null, result: null, sale: null, password: null,
    });
    save(session);
    session.sounds.push("cheat");
    toShop(session);
  }

  // Letters come from the keyboard, the clipboard or the block of letters on the screen. Most
  // keys with letters also steer the menus, so while one is held only the text listens.
  function updateLetters(session, { menu, pause, mouse, written = [], writing = false, pasted = null }) {
    if (pasted !== null) {
      setLetters(session, pasted);
    }
    for (const key of written) {
      setLetters(session, key === "BACKSPACE" ? session.password.text.slice(0, -1) : session.password.text + key);
    }
    if (pasted !== null || written.length > 0) {
      session.selected = "loadPassword"; // so that Enter does what one expects
      session.sounds.push("move");
    } else if (pause) {
      chooseInMenu(session, "leaveLetters");
    } else if (menu.back) {
      chooseInMenu(session, session.password.text ? "eraseLetter" : "leaveLetters");
    } else {
      updateMenu(session, writing ? { confirm: menu.confirm, confirmHeld: menu.confirmHeld } : menu, mouse); // Enter often comes before the last letter is let go
    }
  }

  // Shows a screen of the shop's side of the game, but first, once per mine, that the
  // mortgage is paid. Every way there goes through here, so closing the game right after
  // the last bill does not skip it.
  function showUnlessCleared(session, next) {
    const { economy } = session;
    if (!session.mine || !canSell(economy) || economy.clearedSeen) {
      next();
      return;
    }
    economy.clearedSeen = true;
    save(session);
    show(session, "cleared");
  }

  // The prestige shop is on the way to everything in a new mine, until he has left it.
  const toShop = (session) => showUnlessCleared(session, () => show(session, session.economy.prestigeOpen ? "perks" : "shop"));

  // The offers depend on the mine being sold and not on the moment, see mineOffers.
  function toAgent(session) {
    if (!session.mine || !canSell(session.economy)) {
      session.sounds.push("refuse");
      return;
    }
    Object.assign(session, { offers: mineOffers(session.economy, session.mine.seed), chosenOffer: null, previewing: false });
    session.agentFrom = session.screen === "mines" ? "mines" : "shop";
    show(session, "agent");
  }

  // --- All his mines ------------------------------------------------------------------

  // The mines he has or had, the newest first, as { number, name, region, ... } of what
  // leaveBehind keeps. The one he is in is always up to date.
  function minesOf({ economy, mine, album }) {
    const others = album.map(({ here }) => here).filter(({ number }) => number !== economy.number);
    return [...others, ...(mine ? [economy] : [])].sort((a, b) => b.number - a.number);
  }

  // The offers he will get for the mine he owns, wherever he is now. They are the real ones,
  // because they only depend on that mine. Before it is paid he can look but not sign.
  function lookAtOffers(session) {
    const { economy, mine, album } = session;
    const owned = economy.sold ? album.find(({ here }) => !here.sold && here.number !== economy.number) : { here: economy, mine };
    if (!mine || !owned) {
      session.sounds.push("refuse");
      return;
    }
    if (canSell(economy)) {
      showUnlessCleared(session, () => toAgent(session));
      return;
    }
    Object.assign(session, { offers: mineOffers({ ...economy, ...owned.here }, owned.mine.seed), chosenOffer: null, previewing: true, agentFrom: "mines" });
    show(session, "agent");
  }

  // Leaves this mine as it is and goes on in another one of his.
  function travel(session, number) {
    const { economy, album } = session;
    if (session.screen !== "mines" && session.screen !== "shop") {
      return; // never in the middle of a shift
    }
    const there = album.find(({ here }) => here.number === number);
    if (number !== economy.number && there) {
      keepMine(session);
      moveInto(economy, there.here);
      session.mine = Mine.fromSave(there.mine);
      Object.assign(session, { shift: null, result: null, sale: null });
      save(session);
    }
    toShop(session);
  }

  function chooseOffer(session, index) {
    if (session.previewing) {
      session.sounds.push("refuse");
      return;
    }
    if (session.screen === "agent" && session.offers[index]) {
      session.chosenOffer = index;
      session.selected = null;
    }
  }

  function takeBackOffer(session) {
    session.selected = `offer:${session.chosenOffer}`; // back on the card he was looking at
    session.chosenOffer = null;
  }

  // Sells the mine and moves into the new one. Does nothing unless an offer is on the
  // table, and signDeal refuses a mine with a mortgage, so it cannot happen twice.
  function sign(session) {
    const offer = session.screen === "agent" && !session.previewing ? session.offers[session.chosenOffer] : null;
    const old = leaveBehind(session.economy); // before the deal changes everything
    const sale = offer ? signDeal(session.economy, offer) : null;
    if (!sale) {
      session.sounds.push("refuse");
      return;
    }
    keepMine(session, { ...old, sold: true, prestigeOpen: false, leftRelics: {} }); // he can visit it, see travel
    const { seed, region, twist, grade } = offer;
    session.mine = new Mine({ seed, region, twist, grade, liftStop: session.economy.levels.lift });
    Object.assign(session, { sale, offers: null, chosenOffer: null, shift: null, result: null });
    save(session);
    session.sounds.push("sold");
    show(session, "perks");
  }

  // --- The prestige shop ----------------------------------------------------------------

  // From the perks he goes on to the relics he may keep, if there are any. He can come back
  // from there, so nobody asks. From the last of the two pages he goes to the new mine. There is
  // no way back from that, so he is asked first when he leaves something he could have:
  // `session.leaving` is true while he is asked.
  function leavePrestige(session) {
    const { economy, screen } = session;
    if (screen === "perks" && perkEffect(economy, "keepsake") > 0 && Object.keys(economy.leftRelics).length > 0) {
      show(session, "keepsakes");
      return;
    }
    const forgets = keepsakesLeft(economy) > 0 || Object.keys(PERKS).some((id) => canBuyPerk(economy, id));
    if (forgets && !session.leaving) {
      session.leaving = true;
      session.selected = "stayInPrestige"; // so that a button pressed twice loses nothing
      return;
    }
    closePrestige(economy);
    session.sale = null;
    save(session);
    show(session, "shop");
  }

  function keepRelic(session, id) {
    const done = toggleKeepsake(session.economy, id);
    session.sounds.push(done ? "buy" : "refuse");
    if (done) {
      session.leaving = false;
      save(session);
    }
  }

  // Starts the next shift in the same mine, or in a new mine in a new game.
  function startShift(session) {
    session.mine ??= new Mine({ seed: session.seed });
    if (session.mine.liftStop !== session.economy.levels.lift) {
      session.mine.liftStop = Math.min(session.economy.levels.lift, LIFT_STOPS.length - 1);
      session.mine.applyLiftStop();
    }
    session.shift = createShift({ mine: session.mine, economy: session.economy, seed: session.seed + session.economy.shiftsWorked });
    session.shift.unhurt = Boolean(session.unhurt); // a cheat
    session.result = null;
    session.sale = null;
    show(session, "shift");
  }

  // Sells the haul, settles the mortgage payment, saves, and shows the result:
  // { reason, lost, haul } from the shift, { lines, total } from bankHaul, payment
  // from settlePayment, and newDepth in block rows, 0 if it is no record.
  function endShift(session) {
    const { economy, shift } = session;
    const depthBefore = economy.depthRecord;
    const sale = bankHaul(economy, shift.result.haul);
    economy.shiftsWorked += 1;
    economy.shiftsHere += 1;
    economy.depthRecord = Math.max(depthBefore, shift.deepestRow);
    economy.bestDepth = Math.max(economy.bestDepth, economy.depthRecord);
    session.result = { ...shift.result, ...sale, payment: settlePayment(economy), newDepth: economy.depthRecord > depthBefore ? economy.depthRecord : 0 };
    save(session);
    show(session, "result");
  }

  // The demo has its own mine and money, so it can never touch the player's save.
  function startDemo(session) {
    session.demo = createDemo(session.seed + Math.floor(session.time * 1000));
    session.shift = session.demo.shift;
    session.endingIn = DEMO_ENDING_SECONDS;
    show(session, "demo");
  }

  function backToTitle(session) {
    session.demo = null;
    session.shift = null;
    session.speech = null;
    session.credits = null;
    show(session, "title");
  }

  // What each menu button does. The keys are the button ids in menus.js.
  const ACTIONS = {
    // Whoever stopped in the prestige shop comes back to it.
    play: (session) => showUnlessCleared(session, () => (session.economy.prestigeOpen ? show(session, "perks") : startShift(session))),
    options: (session) => show(session, "options"),
    closeOptions: (session) => show(session, "title"),
    toCredits(session) {
      session.credits = startCredits(session.picture.height);
      show(session, "credits");
    },
    leaveCredits: backToTitle,
    askNewGame: (session) => { session.confirmingNewGame = true; session.selected = null; },
    cancelNewGame: (session) => { session.confirmingNewGame = false; session.selected = null; },
    newGame(session) {
      session.confirmingNewGame = false;
      session.economy = createEconomy();
      session.mine = null;
      session.album = [];
      session.newAlbum = true; // the old game, with its mines, lasts until the new one is saved
      session.seed += 7919; // a different mine; any number would do
      startShift(session);
    },
    resume: (session) => show(session, "shift"),
    toPassword, eraseLetter, loadPassword, usePassword,
    leavePassword(session) { session.password = null; show(session, "options"); },
    enterPassword: (session) => show(session, "enterPassword"),
    leaveLetters: (session) => show(session, "password"),
    keepGame: (session) => show(session, "enterPassword"),
    copyPassword: (session) => session.sounds.push("copyPassword"),
    giveUp(session) {
      // The shift ends itself in the next step, with the usual price for being late.
      session.shift.timeLeft = 0;
      show(session, "shift");
    },
    toTitle: backToTitle, // the game was saved after the shift and after every purchase
    toRelics(session) {
      session.relicsFrom = session.screen; // "pause" or "skills"; "shop" after leafing there
      show(session, "relics");
    },
    leaveRelics: (session) => show(session, session.relicsFrom),
    toPicture(session) {
      session.pictureFrom = session.screen; // "options" or "pause"
      show(session, "picture");
    },
    leavePicture(session) {
      show(session, session.pictureFrom);
      session.selected = "toPicture"; // back on the button that led there
    },
    toSkills: (session) => show(session, "skills"),
    toBombs: (session) => show(session, "bombs"),
    toShop, toAgent, sign, leavePrestige,
    stayInPrestige: (session) => { session.leaving = false; session.selected = null; },
    backToPerks: (session) => show(session, "perks"),
    toMines(session) {
      session.minesPage = 0;
      show(session, "mines");
    },
    leaveMines: (session) => show(session, "title"),
    leaveAgent: (session) => show(session, "mines"),
    newerMines: (session) => { session.minesPage -= 1; },
    olderMines: (session) => { session.minesPage += 1; },
    lookAtOffers,
    toHome: (session) => travel(session, Math.max(...minesOf(session).map(({ number }) => number))), // the newest is the one he owns
    unsign: takeBackOffer,
    nextShift: startShift,
    payNext: (session) => pay(session, nextPayment(session.economy)),
    payAll: (session) => pay(session, session.economy.money),
    fullScreen: (session) => session.sounds.push("fullScreen"),
  };

  function pay(session, amount) {
    session.sounds.push(payMortgage(session.economy, amount) > 0 ? "pay" : "refuse");
    save(session);
    if (canSell(session.economy)) {
      toShop(session); // by way of "cleared"
    }
  }

  // Buying is the same for upgrades, skills, bombs and perks. Upgrades and perks repeat while
  // the button is held; a skill or a bomb is a big step and deserves a press of its own.
  const PURCHASES = { "buy:": buyUpgrade, "skill:": buySkill, "bomb:": buyBomb, "perk:": buyPerk };
  const REPEATED = ["buy:", "perk:"];
  const purchasePrefix = (id) => Object.keys(PURCHASES).find((prefix) => id.startsWith(prefix));

  // Does what a button does. Besides ACTIONS there are "buy:<upgrade>", "skill:<id>", "bomb:<id>",
  // "perk:<perk>", "keep:<relic>", "mine:<number>", "offer:<index>", "toggle:<setting>", "turn:<one of CHOICES>", "volume:<music or sound>" and "pick:<0, 1, 2 or all>" for a
  // golden chest. Returns false only when a purchase was refused.
  function chooseInMenu(session, id) {
    const prefix = purchasePrefix(id);
    if (prefix) {
      const bought = PURCHASES[prefix](session.economy, id.slice(prefix.length));
      session.sounds.push(bought ? "buy" : "refuse");
      if (bought) {
        session.leaving = false; // he has thought better of it
        save(session);
      }
      return bought;
    }
    if (id.startsWith("relic:") || id.startsWith("fusion:") || id.startsWith("region:")) {
      return true; // only there to be looked at
    }
    if (id.startsWith("pick:")) {
      takeChestPrize(session.shift, id === "pick:all" ? "all" : Number(id.slice(5)));
      session.sounds.push("buy");
      if (session.shift.choice) { // sticky fingers: one more. The show is over, only the short pause comes again
        session.selected = null;
        session.holding = null;
        session.shownAt = session.time - CHEST_SHOW.seconds - STEP;
      } else {
        show(session, "shift"); // saved with the rest when the shift is over
      }
      return true;
    }
    if ((id.startsWith("turn:") || id.startsWith("toggle:")) && menuItems(session, session.picture.width, session.picture.height).find((item) => item.id === id)?.disabled) {
      session.sounds.push("refuse"); // not now, or not on this computer, see pictureItems
      return false;
    }
    if (id.startsWith("toggle:")) {
      const setting = id.slice(7);
      session.settings[setting] = !session.settings[setting];
      saveSettings(session);
    } else if (id === "turn:language") {
      chooseLanguage(session, 1, true);
    } else if (id.startsWith("turn:")) { // the button of a choice: the next word, and round again
      const words = CHOICES[id.slice(5)].length;
      choose(session, id, (session.settings[id.slice(5)] + 1) % words);
    } else if (id.startsWith("volume:")) { // the button of a slider: one louder, and round to silence
      setVolume(session, id, (session.settings[id.slice(7)] + 1) % (MOST_VOLUME + 1));
    } else if (id.startsWith("letter:")) {
      setLetters(session, session.password.text + id.slice(7));
    } else if (id.startsWith("keep:")) {
      keepRelic(session, id.slice(5));
    } else if (id.startsWith("mine:")) {
      travel(session, Number(id.slice(5)));
    } else if (id.startsWith("offer:")) {
      chooseOffer(session, Number(id.slice(6)));
    } else {
      ACTIONS[id]?.(session);
    }
    if (session.sounds.length === 0) { // paying has already made its own sound
      session.sounds.push("choose");
    }
    return true;
  }

  // Moves the selection and presses buttons. `mouse` is in picture pixels here. It
  // only takes the selection when it moves or clicks, so a mouse lying still does not
  // fight the gamepad.
  function updateMenu(session, menu, mouse) {
    const items = menuItems(session, session.picture.width, session.picture.height);
    if (!items.some((item) => item.id === session.selected)) {
      session.selected = items.find(({ id }) => id === "nextShift" || id === "leavePrestige")?.id ?? items[0]?.id ?? null; // in the shop, "go on" is the safe first choice, and a press spends nothing
    }
    const slider = items.find((item) => item.id === session.selected && item.level !== undefined);
    const choice = items.find((item) => item.id === session.selected && item.choice !== undefined && !item.disabled);
    if (choice?.id === "turn:language" && menu.x) {
      chooseLanguage(session, Math.sign(menu.x), false);
    } else if (choice && menu.x) {
      choose(session, choice.id, session.settings[choice.id.slice(5)] + Math.sign(menu.x));
    } else if (slider && menu.x) {
      setVolume(session, slider.id, slider.level + Math.sign(menu.x));
    } else if (menu.x || menu.y) {
      const next = moveSelection(items, session.selected, Math.sign(menu.x), menu.x ? 0 : Math.sign(menu.y));
      if (next !== session.selected) {
        session.selected = next;
        session.sounds.push("move");
      }
    }
    if (dragSlider(session, items, mouse)) {
      return;
    }
    const under = mouse && items.find((item) => mouse.x >= item.x && mouse.x < item.x + item.width && mouse.y >= item.y && mouse.y < item.y + item.height);
    if (under && (mouse.moved || mouse.clicked) && session.selected !== under.id) {
      session.selected = under.id;
      session.sounds.push("move");
    }
    const pressed = menu.confirm || Boolean(under && mouse.clicked);
    const held = menu.confirmHeld || Boolean(under && mouse.down);
    if (pressed && session.selected) {
      session.holding = { id: session.selected, wait: FIRST_REPEAT, every: FIRST_REPEAT, bought: 1 };
      const turned = under?.choice !== undefined && mouse.clicked && !under.disabled && choiceStep(under, mouse.x) < 0;
      if (turned) {
        turnBack(session, under.id);
      } else {
        chooseInMenu(session, session.selected);
      }
    } else if (held && session.holding?.id === session.selected && REPEATED.includes(purchasePrefix(session.selected))) {
      keepBuying(session);
    } else if (!held) {
      session.holding = null;
    }
  }

  // A slider follows the mouse from the click on it until the button is let go, wherever the
  // pointer goes. A button that was held before, for digging, moves nothing. Returns true
  // while the mouse is busy with that.
  function dragSlider(session, items, mouse) {
    if (mouse?.clicked) {
      const hit = items.find(({ level, x, y, width, height }) => level !== undefined && mouse.x >= x && mouse.x < x + width && mouse.y >= y && mouse.y < y + height);
      session.dragging = hit?.id ?? null;
    }
    const slider = items.find(({ id }) => id === session.dragging);
    if (!slider || !(mouse?.down || mouse?.clicked)) {
      session.dragging = null;
      return false;
    }
    session.selected = slider.id;
    setVolume(session, slider.id, volumeAt(slider, mouse.x));
    return true;
  }

  // `id` is "volume:music" or "volume:sound". The sound of moving tells how loud sounds are now.
  function setVolume(session, id, level) {
    const name = id.slice(7);
    const next = Math.max(0, Math.min(MOST_VOLUME, level));
    if (session.settings[name] !== next) {
      session.settings[name] = next;
      session.muted = false; // who turns a knob wants to hear it
      session.sounds.push("move");
      saveSettings(session);
    }
  }

  // `id` is "turn:" and one of CHOICES, `number` that of the word. Stays put at both ends.
  function choose(session, id, number) {
    const name = id.slice(5);
    if (CHOICES[name][number] !== undefined && session.settings[name] !== number) {
      session.settings[name] = number;
      session.sounds.push("move");
      saveSettings(session);
    }
  }

  // A click on the left arrow of a choice: the word before, and round again.
  function turnBack(session, id) {
    if (id === "turn:language") {
      chooseLanguage(session, -1, true);
    } else {
      const words = CHOICES[id.slice(5)].length;
      choose(session, id, (session.settings[id.slice(5)] + words - 1) % words);
    }
  }

  // Holding the button buys faster and faster, and stops when the money runs out.
  function keepBuying(session) {
    const { holding } = session;
    holding.wait -= STEP;
    if (holding.wait > 0) {
      return;
    }
    if (!chooseInMenu(session, holding.id)) {
      session.holding = null;
      return;
    }
    holding.bought += 1;
    holding.every = Math.max(FASTEST_REPEAT, holding.every * 0.84);
    holding.wait = holding.every;
  }

  // Where the back button leads, for screens that have a way back.
  const BACK = {
    options: () => "closeOptions", picture: () => "leavePicture", password: () => "leavePassword", replaceGame: () => "keepGame", pause: () => "resume", shop: () => "nextShift", skills: () => "toShop", bombs: () => "toShop", relics: () => "leaveRelics",
    cleared: () => "toShop", perks: ({ leaving }) => (leaving ? "stayInPrestige" : "toTitle"), keepsakes: ({ leaving }) => (leaving ? "stayInPrestige" : "backToPerks"), mines: () => "leaveMines",
    agent: ({ chosenOffer, agentFrom }) => (chosenOffer !== null ? "unsign" : agentFrom === "mines" ? "leaveAgent" : "toShop"),
  };

  // The pages the shoulder buttons leaf through, round and round. Looking at the relics during a
  // break is not part of it, and the prestige shop is a place of its own.
  const PAGES = Object.freeze(["shop", "skills", "bombs", "relics"]);

  // The pages before and after this screen, [before, after], or null where there are none.
  function pagesAround(session) {
    const { screen, relicsFrom } = session;
    const at = PAGES.indexOf(screen);
    return at < 0 || (screen === "relics" && relicsFrom === "pause") ? null : [PAGES.at(at - 1), PAGES[(at + 1) % PAGES.length]];
  }

  function turnPage(session, step) {
    const next = pagesAround(session)[step < 0 ? 0 : 1];
    session.relicsFrom = "shop"; // that is where "back" leads after leafing
    show(session, next);
    session.sounds.push("move");
  }

  // Moves the game on by one STEP. The input is what createInput().poll returns, with
  // the mouse already in picture pixels.
  function updateSession(session, input) {
    const looking = `${session.screen} ${session.selected}`;
    const { cheat, swallow } = listenForCodes(session, input.typed);
    stepSession(session, swallow ? withoutPresses(input) : input);
    if (input.mute && session.screen !== "enterPassword") { // there it is a letter
      session.muted = !session.muted;
      session.notice = { text: say(session.muted ? "notice.soundOff" : "notice.soundOn"), until: session.time + SHORT_NOTICE };
    }
    if (cheat) {
      useCheat(session, cheat);
    }
    if (`${session.screen} ${session.selected}` !== looking) {
      session.selectedAt = session.time; // somebody who waits too long gets talked to, see keeper.js
    }
  }

  // In the demo any key only ends it, and in a password letters are only letters, so a code
  // cannot begin there. Tests may leave `typed` out.
  function listenForCodes(session, typed = []) {
    if (session.screen === "demo" || session.screen === "enterPassword") {
      session.codes = createCodeListener();
      return { cheat: null, swallow: false };
    }
    return hearKeys(session.codes, typed, session.time);
  }

  // Not saved in the middle of a shift, for the same reason as the settings (see saveSettings);
  // the end of the shift does it.
  function useCheat(session, cheat) {
    session.notice = { text: cheat.apply(session), until: session.time + NOTICE_SECONDS };
    session.sounds.push("cheat");
    if (!session.shift || session.shift.over) {
      save(session);
    }
  }

  // Credits have no menu to steer: up and down roll them. A click on "Back" leaves.
  function updateCredits(session, { controls, menu, mouse }) {
    const { width, height } = session.picture;
    const [back] = menuItems(session, width, height);
    const onBack = mouse?.clicked && mouse.x >= back.x && mouse.x < back.x + back.width && mouse.y >= back.y && mouse.y < back.y + back.height;
    if (onBack) {
      chooseInMenu(session, "leaveCredits");
      return;
    }
    const faster = Boolean(menu.confirmHeld || mouse?.down || controls.moveY > 0.5);
    if (rollCredits(session.credits, { faster, up: controls.moveY < -0.5 }, height)) {
      backToTitle(session);
    }
  }

  function stepSession(session, { controls, menu, pause, map, anyPressed, mouse = null, ...letters }) {
    session.time += STEP;
    session.events = [];
    session.sounds = [];
    switch (session.screen) {
      case "shift":
        if (pause) {
          show(session, "pause");
        } else if (map) {
          show(session, "map");
        } else {
          session.events = updateShift(session.shift, freshPresses(session, controls));
          if (session.shift.over) {
            endShift(session);
          } else if (session.shift.choice) {
            show(session, "chest");
          }
        }
        break;
      case "map":
        if (map || pause || menu.back) {
          show(session, "shift");
        }
        break;
      case "demo":
        updateDemo(session, anyPressed);
        break;
      case "chest":
        updateChest(session, menu, mouse);
        break;
      case "credits":
        if (pause || menu.back) {
          chooseInMenu(session, "leaveCredits");
        } else {
          updateCredits(session, { controls, menu, mouse });
        }
        break;
      case "enterPassword":
        updateLetters(session, { menu, pause, mouse, ...letters });
        break;
      default:
        if (session.screen === "cleared" && Math.round((session.time - session.shownAt) / STEP) === Math.round(CLEARED_SHOW.stamps / STEP)) {
          session.sounds.push("stamp");
        }
        if (BACK[session.screen] && (pause || menu.back)) {
          chooseInMenu(session, BACK[session.screen](session));
        } else if (menu.page && pagesAround(session)) {
          turnPage(session, menu.page);
        } else if (wantsCopy(session, { copy: letters.copy, mouse })) {
          chooseInMenu(session, "copyPassword");
        } else {
          if (menu.poke || (mouse?.clicked && isOnTalker(session, mouse))) {
            poke(session);
          }
          const deaf = session.time - session.shownAt < deafFor(session);
          updateMenu(session, deaf ? { x: menu.x, y: menu.y } : menu, deaf ? null : mouse);
          waitForDemo(session, anyPressed || menu.x || menu.y || mouse?.moved);
        }
    }
  }

  // How many seconds a screen ignores presses: one that was meant for the screen before must
  // not skip the stamp under the mortgage or the news of a sale.
  function deafFor({ screen, sale }) {
    return screen === "cleared" ? CLEARED_SHOW.stamps + CHOICE_PAUSE : screen === "perks" && sale ? DEAF_AFTER_SALE : 0;
  }

  // First the show, which any press cuts short, then the choice.
  function updateChest(session, menu, mouse) {
    const age = session.time - session.shownAt;
    const { opens, stops, seconds } = CHEST_SHOW;
    // Counted in whole steps, because sums of STEP are never quite exact.
    const stepOf = (moment) => Math.round(moment / STEP);
    const now = stepOf(age);
    const reached = (moment) => now === stepOf(moment);
    const atEnd = session.shift.choice.all ? "jackpot" : "reveal";
    if (now < stepOf(seconds)) {
      if (age > SKIP_AFTER && (menu.confirm || mouse?.clicked)) {
        session.shownAt = session.time - seconds;
        session.sounds.push("chestSkip", atEnd);
        return;
      }
      session.sounds.push(...(now === 1 ? ["chestShow"] : []), ...(reached(opens) ? ["chestLid"] : []), ...stops.filter(reached).map(() => "reelStop"));
      return;
    }
    if (reached(seconds)) {
      session.sounds.push(atEnd);
    }
    const ready = age > seconds + CHOICE_PAUSE;
    updateMenu(session, ready ? menu : { x: menu.x, y: menu.y }, ready ? mouse : null);
  }

  // Only the title screen waits; every other screen may be left alone safely.
  // Hides the action buttons from the shift until all of them have been let go.
  function freshPresses(session, controls) {
    if (session.waitForRelease && (controls.jump || controls.dig || controls.ladder || controls.use || controls.skill)) {
      return { ...controls, jump: false, dig: false, ladder: false, use: false, skill: false };
    }
    session.waitForRelease = false;
    return controls;
  }

  function waitForDemo(session, active) {
    session.idle = session.screen === "title" && !active ? session.idle + STEP : 0;
    if (session.idle >= DEMO_AFTER_SECONDS) {
      startDemo(session);
    }
  }

  function updateDemo(session, anyPressed) {
    if (anyPressed) {
      backToTitle(session);
      return;
    }
    const { demo } = session;
    if (demo.shift.over) {
      session.endingIn -= STEP;
      if (session.endingIn <= 0) {
        startDemo(session);
      }
      return;
    }
    session.events = updateShift(demo.shift, autopilotControls(demo.pilot, demo.shift));
    if (demo.shift.choice) {
      takeChestPrize(demo.shift, 0); // nobody is there to choose
    }
    session.speech = demoSpeech(demo, session.events, STEP);
  }

  // The LAYERS entry for a block row, for its name and music.
  const layerAt = (row) => LAYERS.find((layer) => row < layer.toRow);

  Object.assign(PocketMiner, { CHEST_SHOW, CLEARED_SHOW, minesOf, pagesAround, PAGES, DEMO_AFTER_SECONDS, createSession, updateSession, chooseInMenu, layerAt });
})();
