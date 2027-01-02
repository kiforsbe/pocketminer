// Screens, menus, saving and the demo, played without a browser.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { NO_CONTROLS, STEP, createSession, updateSession, chooseInMenu, menuItems, DEMO_AFTER_SECONDS } = loadGame();

// Stands in for localStorage.
function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
}

// step runs one update with only the given input, wait repeats it for some seconds,
// ids lists the buttons on the screen now.
const NO_MENU = { x: 0, y: 0, confirm: false, confirmHeld: false, back: false };
const step = (session, { controls = {}, menu = {}, ...rest } = {}) => updateSession(session, { controls: { ...NO_CONTROLS, ...controls }, menu: { ...NO_MENU, ...menu }, pause: false, map: false, anyPressed: false, ...rest });
const wait = (session, seconds, input) => {
  for (let time = 0; time < seconds; time += STEP) {
    step(session, input);
  }
};
const ids = (session) => menuItems(session, 768, 432).map((item) => item.id);

test("a new game goes from the title through a shift to the shop and back down", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  assert.equal(session.screen, "title");
  assert.ok(ids(session).includes("play"));
  chooseInMenu(session, "play");
  assert.equal(session.screen, "shift");
  session.shift.delivered = { coal: 30 };
  wait(session, 0.3);
  step(session, { controls: { use: true } });
  assert.equal(session.screen, "result");
  assert.equal(session.economy.money, 30);
  assert.equal(session.economy.shiftsWorked, 1);
  chooseInMenu(session, "toShop");
  assert.equal(session.screen, "shop");
  chooseInMenu(session, "buy:bag");
  assert.equal(session.economy.levels.bag, 1);
  chooseInMenu(session, "nextShift");
  assert.equal(session.screen, "shift");
});

test("tunnels and ladders are still there in the next shift, and after closing the game", () => {
  const storage = memoryStorage();
  const session = createSession({ storage, seed: 5 });
  chooseInMenu(session, "play");
  const { mine } = session;
  const qx = mine.shaft.left * 2 - 1;
  mine.hit(qx, 9, Infinity);
  mine.addLadder(mine.shaft.left - 1, 4);
  wait(session, 0.2);
  step(session, { controls: { use: true } });
  const again = createSession({ storage, seed: 99 });
  assert.equal(again.hasSave, true);
  chooseInMenu(again, "play");
  assert.equal(again.mine.isSolid(qx, 9), false);
  assert.equal(again.mine.hasLadder(mine.shaft.left - 1, 4), true);
  assert.equal(again.economy.shiftsWorked, 1);
});

test("a broken save starts a new game instead of crashing", () => {
  const storage = memoryStorage();
  storage.setItem("pocket-miner", "{ nonsense");
  assert.equal(createSession({ storage, seed: 1 }).hasSave, false);
  storage.setItem("pocket-miner", JSON.stringify({ version: 1, economy: { money: "lots" } }));
  assert.equal(createSession({ storage, seed: 1 }).hasSave, false);
});

test("holding confirm on an upgrade buys level after level, faster and faster", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "play");
  session.screen = "shop";
  session.economy.money = 1e6;
  session.selected = "buy:power";
  step(session, { menu: { confirm: true, confirmHeld: true } });
  assert.equal(session.economy.levels.power, 1);
  wait(session, 1, { menu: { confirmHeld: true } });
  const early = session.economy.levels.power;
  wait(session, 1, { menu: { confirmHeld: true } });
  const later = session.economy.levels.power - early;
  assert.ok(early >= 3 && later > early, `first second ${early}, second ${later}`);
});

test("pausing freezes the clock, and the map can be opened during a shift", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "play");
  wait(session, 0.5);
  step(session, { pause: true });
  assert.equal(session.screen, "pause");
  const { timeLeft } = session.shift;
  wait(session, 1);
  assert.equal(session.shift.timeLeft, timeLeft);
  chooseInMenu(session, "resume");
  step(session, { map: true });
  assert.equal(session.screen, "map");
  step(session, { map: true });
  assert.equal(session.screen, "shift");
});

test("an untouched title screen starts the demo, any button ends it, and the save is safe", () => {
  const storage = memoryStorage();
  const session = createSession({ storage, seed: 5 });
  wait(session, DEMO_AFTER_SECONDS + 0.5);
  assert.equal(session.screen, "demo");
  const { x } = session.shift.miner.position;
  wait(session, 8);
  assert.notEqual(session.shift.miner.position.x, x, "the AI miner is at work");
  step(session, { anyPressed: true });
  assert.equal(session.screen, "title");
  assert.equal(storage.getItem("pocket-miner"), null);
});

test("the demo goes on to another shift by itself and the AI miner talks", () => {
  const session = createSession({ storage: memoryStorage(), seed: 11 });
  wait(session, DEMO_AFTER_SECONDS + 0.5);
  const first = session.shift;
  const said = new Set();
  for (let time = 0; time < 110 && session.shift === first; time += STEP) {
    step(session);
    if (session.speech) {
      said.add(session.speech.text);
    }
  }
  assert.notEqual(session.shift, first);
  assert.equal(session.screen, "demo");
  assert.ok(said.size >= 4, `said ${said.size} different things`);
});

test("changing a setting never saves a half-finished shift, and works before the first game", () => {
  const storage = memoryStorage();
  const session = createSession({ storage, seed: 5 });
  chooseInMenu(session, "volume:music");
  assert.equal(createSession({ storage }).settings.music, 7);
  chooseInMenu(session, "play");
  step(session, { pause: true });
  chooseInMenu(session, "toggle:shake");
  const reopened = createSession({ storage });
  assert.equal(reopened.settings.shake, false);
  assert.equal(reopened.hasSave, false, "the dug mine is only saved together with its ore");
});

test("the button that closes a menu does not make the miner jump", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "play");
  wait(session, 0.3);
  step(session, { pause: true });
  chooseInMenu(session, "resume");
  step(session, { controls: { jump: true } });
  assert.equal(session.events.some((event) => event.type === "jump"), false);
  step(session);
  step(session, { controls: { jump: true } });
  assert.equal(session.events.some((event) => event.type === "jump"), true);
});

test("paying makes one sound, and the way back to the title keeps the game", () => {
  const session = createSession({ storage: memoryStorage(), seed: 5 });
  chooseInMenu(session, "play");
  session.economy.money = 50;
  session.sounds = [];
  chooseInMenu(session, "payAll");
  assert.deepEqual(session.sounds, ["pay"]);
  chooseInMenu(session, "toTitle");
  assert.equal(session.screen, "title");
  assert.ok(session.mine);
});

test("old saves with the one pair of gloves keep their wall jumps", () => {
  const storage = memoryStorage();
  const session = createSession({ storage, seed: 5 });
  chooseInMenu(session, "play");
  session.economy.levels.gloves = 1;
  wait(session, 0.2);
  step(session, { controls: { use: true } });
  const glovesAfter = () => createSession({ storage, seed: 9 }).economy.levels.gloves;
  assert.equal(glovesAfter(), 1, "bought since then");
  const saved = JSON.parse(storage.getItem("pocket-miner"));
  delete saved.economy.twoGloves;
  storage.setItem("pocket-miner", JSON.stringify(saved));
  assert.equal(glovesAfter(), 2);
});

test("a click on a choice's left arrow turns back, and anywhere else on", () => {
  const { createSession, menuItems, setLanguage, updateSession } = globalThis.PocketMiner;
  const session = createSession({ storage: { getItem: () => null, setItem() {} }, seed: 1 });
  session.screen = "options";
  const button = () => menuItems(session, session.picture.width, session.picture.height).find((item) => item.id === "turn:language");
  const click = (x) => {
    const { y, height } = button();
    updateSession(session, { menu: { x: 0, y: 0 }, controls: {}, mouse: { x, y: y + height / 2, clicked: true, down: true, moved: true } });
    updateSession(session, { menu: { x: 0, y: 0 }, controls: {}, mouse: null });
  };
  const { x, width, span } = button();
  const [leftArrow, rightArrow] = [x + width - 16 - span + 2, x + width - 18];
  click(leftArrow);
  assert.equal(session.settings.language, "es", "back from auto, round to the last");
  click(rightArrow);
  assert.equal(session.settings.language, "auto");
  click(x + 20); // on the label
  assert.equal(session.settings.language, "en");
  assert.equal(button().span, span, "the arrows stay where they are");
  setLanguage("en");
});
