"use strict";

(() => {
  const { LAYERS, LIFT_STOPS, Mine, STEP, autopilotControls, bankHaul, buyUpgrade, createDemo, createEconomy, createShift, demoSpeech, menuItems, moveSelection, nextPayment, payMortgage, settlePayment, updateShift } = PocketMiner;

  const SAVE_KEY = "pocket-miner";
  const SAVE_VERSION = 1;
  const DEMO_AFTER_SECONDS = 30;
  const DEMO_ENDING_SECONDS = 2.5;
  const FIRST_REPEAT = 0.32;
  const FASTEST_REPEAT = 0.035;

  const DEFAULT_SETTINGS = Object.freeze({ music: true, sound: true, vibration: true, shake: true });

  // The game around the shifts: which screen is showing, the mine and money that
  // last between shifts, and saving. `sounds` collects what the menus want heard.
  function createSession({ storage, seed = Date.now() }) {
    const saved = load(storage);
    return {
      storage, seed,
      screen: "title",
      hasSave: Boolean(saved),
      economy: saved?.economy ?? createEconomy(),
      mine: saved ? Mine.fromSave(saved.mine) : null,
      settings: { ...DEFAULT_SETTINGS, ...saved?.settings },
      shift: null, demo: null, speech: null, result: null,
      selected: null, holding: null,
      idle: 0, time: 0, endingIn: 0,
      confirmingNewGame: false,
      events: [], sounds: [], picture: { width: 960, height: 540 },
    };
  }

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
      return { ...saved, economy: { ...fresh, ...saved.economy, levels: { ...fresh.levels, ...saved.economy.levels } } };
    } catch {
      return null;
    }
  }

  function save(session) {
    if (!session.mine) {
      return;
    }
    try {
      const { economy, mine, settings } = session;
      session.storage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, economy, settings, mine: mine.toSave() }));
      session.hasSave = true;
    } catch {
      // Private windows may refuse to store anything; the game goes on without saving.
    }
  }

  function show(session, screen) {
    session.screen = screen;
    session.selected = null;
    session.holding = null;
    session.idle = 0;
  }

  function startShift(session) {
    session.mine ??= new Mine({ seed: session.seed });
    if (session.mine.liftStop !== session.economy.levels.lift) {
      session.mine.liftStop = Math.min(session.economy.levels.lift, LIFT_STOPS.length - 1);
      session.mine.applyLiftStop();
    }
    session.shift = createShift({ mine: session.mine, economy: session.economy, seed: session.seed + session.economy.shiftsWorked });
    session.result = null;
    show(session, "shift");
  }

  function endShift(session) {
    const { economy, shift } = session;
    const depthBefore = economy.depthRecord;
    const sale = bankHaul(economy, shift.result.haul);
    economy.shiftsWorked += 1;
    economy.depthRecord = Math.max(depthBefore, shift.deepestRow);
    session.result = { ...shift.result, ...sale, payment: settlePayment(economy), newDepth: economy.depthRecord > depthBefore ? economy.depthRecord : 0 };
    save(session);
    show(session, "result");
  }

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
    show(session, "title");
  }

  const ACTIONS = {
    play: startShift,
    options: (session) => show(session, "options"),
    closeOptions: (session) => show(session, "title"),
    askNewGame: (session) => { session.confirmingNewGame = true; session.selected = null; },
    cancelNewGame: (session) => { session.confirmingNewGame = false; session.selected = null; },
    newGame(session) {
      session.confirmingNewGame = false;
      session.economy = createEconomy();
      session.mine = null;
      session.seed += 7919;
      startShift(session);
    },
    resume: (session) => show(session, "shift"),
    giveUp(session) {
      session.shift.timeLeft = 0;
      show(session, "shift");
    },
    toShop: (session) => show(session, "shop"),
    nextShift: startShift,
    payNext: (session) => pay(session, nextPayment(session.economy)),
    payAll: (session) => pay(session, session.economy.money),
    fullScreen: (session) => session.sounds.push("fullScreen"),
  };

  function pay(session, amount) {
    session.sounds.push(payMortgage(session.economy, amount) > 0 ? "pay" : "refuse");
    save(session);
  }

  function chooseInMenu(session, id) {
    if (id.startsWith("buy:")) {
      const bought = buyUpgrade(session.economy, id.slice(4));
      session.sounds.push(bought ? "buy" : "refuse");
      if (bought) {
        save(session);
      }
      return bought;
    }
    if (id.startsWith("toggle:")) {
      const setting = id.slice(7);
      session.settings[setting] = !session.settings[setting];
      save(session);
    } else {
      ACTIONS[id]?.(session);
    }
    session.sounds.push("choose");
    return true;
  }

  function updateMenu(session, menu, mouse) {
    const items = menuItems(session, session.picture.width, session.picture.height);
    if (!items.some((item) => item.id === session.selected)) {
      session.selected = items.find((item) => item.id === "nextShift")?.id ?? items[0]?.id ?? null;
    }
    if (menu.x || menu.y) {
      const next = moveSelection(items, session.selected, Math.sign(menu.x), menu.x ? 0 : Math.sign(menu.y));
      if (next !== session.selected) {
        session.selected = next;
        session.sounds.push("move");
      }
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
      chooseInMenu(session, session.selected);
    } else if (held && session.holding?.id === session.selected && session.selected.startsWith("buy:")) {
      keepBuying(session);
    } else if (!held) {
      session.holding = null;
    }
  }

  // Holding the button buys faster and faster.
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

  const BACK = { options: "closeOptions", pause: "resume" };

  function updateSession(session, { controls, menu, pause, map, anyPressed, mouse = null }) {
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
          session.events = updateShift(session.shift, controls);
          if (session.shift.over) {
            endShift(session);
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
      default:
        if (BACK[session.screen] && (pause || menu.back)) {
          chooseInMenu(session, BACK[session.screen]);
        } else {
          updateMenu(session, menu, mouse);
          waitForDemo(session, anyPressed || menu.x || menu.y || mouse?.moved);
        }
    }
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
    session.speech = demoSpeech(demo, session.events, STEP);
  }

  const layerAt = (row) => LAYERS.find((layer) => row < layer.toRow);

  Object.assign(PocketMiner, { DEMO_AFTER_SECONDS, createSession, updateSession, chooseInMenu, layerAt });
})();
