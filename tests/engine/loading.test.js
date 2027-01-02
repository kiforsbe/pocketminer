// Pictures and languages are loaded when they are wanted: these check that they are, with a
// pretended page that only writes down what was asked for.
import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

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
