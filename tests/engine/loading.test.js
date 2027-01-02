// Pictures and languages are loaded when they are wanted: these check that they are, with a
// pretended page that only writes down what was asked for.
import test from "node:test";
import assert from "node:assert/strict";
import { loadGame, scriptList } from "../helpers/loadGame.js";

const { LANGUAGES, createArt, picturesFor, say, setLanguage, whenSpoken } = loadGame();

test("a picture loads when it is first looked at, and those fetched ahead a few at a time", () => {
  const made = [];
  globalThis.Image = class {
    complete = false;
    naturalWidth = 0;
    constructor() {
      this.listeners = {};
      made.push(this);
    }
    addEventListener(type, call) { this.listeners[type] = call; }
    arrive() {
      Object.assign(this, { complete: true, naturalWidth: 1 });
      this.listeners.load?.();
    }
  };
  const art = createArt();
  assert.equal(made.length, 0, "nothing until somebody wants it");
  assert.equal(art.ready("title"), false);
  assert.equal(made.length, 1);
  assert.equal(art.images.title, made[0], "the same picture, not another");
  art.preload(picturesFor([]));
  assert.equal(made.length, 5, "the title and four more");
  made[1].arrive();
  assert.equal(made.length, 6);
  delete globalThis.Image;
});

test("only the regions asked for are fetched ahead with the rest", () => {
  assert.ok(picturesFor([]).every((name) => !name.includes(":")));
  assert.ok(picturesFor(["desert"]).includes("rock:desert"));
  assert.ok(!picturesFor(["desert"]).includes("rock:frozen"));
  assert.deepEqual(picturesFor(["grassland"]), picturesFor([]), "the grasslands use the plain ones");
});

test("a language not loaded yet is asked for, and spoken when it has come", async () => {
  const swedish = LANGUAGES.sv;
  delete LANGUAGES.sv;
  const added = [];
  globalThis.document = { createElement: () => ({ remove() {} }), head: { append: (script) => added.push(script) } };
  setLanguage("sv");
  assert.equal(added.at(-1).src, "src/lang/sv.js");
  assert.equal(say("menu.back"), "Back", "the old language until then");
  added.at(-1).onerror();
  await whenSpoken();
  assert.equal(say("menu.back"), "Back", "and for good if it never comes");
  setLanguage("sv"); // it can be tried again
  assert.equal(added.length, 2);
  LANGUAGES.sv = swedish;
  added.at(-1).onload();
  await whenSpoken();
  assert.equal(say("menu.back"), swedish.words["menu.back"]);
  delete globalThis.document;
  setLanguage("en");
});

const pretendPage = () => {
  const added = [];
  globalThis.document = { createElement: () => ({ remove() {} }), head: { append: (script) => added.push(script) } };
  return added;
};

// Takes a language out of memory for one test.
async function without(codes, check) {
  const kept = Object.fromEntries(codes.map((code) => [code, LANGUAGES[code]]));
  codes.forEach((code) => delete LANGUAGES[code]);
  try {
    await check(kept, pretendPage());
  } finally {
    Object.assign(LANGUAGES, kept);
    delete globalThis.document;
    setLanguage("en");
  }
}

test("the language asked for last is the one spoken, whichever comes first", () => without(["da", "fi"], async (kept, added) => {
  setLanguage("da");
  const spoken = setLanguage("fi");
  const [danish, finnish] = added;
  LANGUAGES.fi = kept.fi;
  finnish.onload();
  assert.equal(await spoken, true);
  LANGUAGES.da = kept.da;
  danish.onload();
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(say("menu.back"), kept.fi.words["menu.back"]);
}));

test("a file that loads without bringing a language counts as failed", () => without(["de"], async (_, added) => {
  const spoken = setLanguage("de");
  added[0].onload();
  assert.equal(await spoken, false);
  assert.equal(say("menu.back"), "Back");
}));

test("the start waits only so long for a language", () => without(["is"], async () => {
  setLanguage("is");
  await whenSpoken(5);
  assert.equal(say("menu.back"), "Back");
}));

test("a name without a picture is not ready, and asks for nothing", () => {
  const made = [];
  globalThis.Image = class { constructor() { made.push(this); } addEventListener() {} };
  assert.equal(createArt().ready("minerFaintBare"), false, "there is no fainting without trousers");
  assert.equal(made.length, 0);
  delete globalThis.Image;
});

test("a picture that fails does not hold up those behind it", () => {
  const made = [];
  globalThis.Image = class {
    constructor() {
      this.listeners = {};
      made.push(this);
    }
    addEventListener(type, call) { this.listeners[type] = call; }
  };
  const art = createArt();
  art.preload(picturesFor([]));
  assert.equal(art.idle(), false);
  for (let index = 0; index < made.length; index += 1) {
    made[index].listeners.error();
  }
  assert.equal(made.length, picturesFor([]).length);
  assert.equal(art.idle(), true);
  delete globalThis.Image;
});

test("first the title, then the pictures, then the sounds; the languages at the options", async () => {
  const { createLookAhead } = globalThis.PocketMiner;
  const log = [];
  const state = { settled: false, idle: false };
  const art = { settled: () => state.settled, idle: () => state.idle, preload: (names) => log.push(names.some((name) => name.endsWith(":desert")) ? "pictures+desert" : "pictures") };
  const lookAhead = createLookAhead({ art, audio: { preload: () => log.push("sounds") }, languages: ["en", "sv"] });
  const session = { screen: "title", economy: { region: "grassland" }, demo: null };
  lookAhead(session);
  assert.deepEqual(log, []);
  state.settled = true;
  lookAhead(session);
  lookAhead(session);
  assert.deepEqual(log, ["pictures"]);
  state.idle = true;
  lookAhead(session);
  lookAhead(session);
  assert.deepEqual(log, ["pictures", "sounds"]);
  lookAhead({ ...session, screen: "agent" });
  assert.deepEqual(log, ["pictures", "sounds", "pictures+desert"]);
});

test("the page itself loads English and the list, and no other language", () => {
  assert.deepEqual(scriptList().filter((file) => file.startsWith("src/lang/")), ["src/lang/list.js", "src/lang/en.js"]);
});
