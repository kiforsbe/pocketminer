// Checks that every language is whole: English's keys and no others, words that can be
// drawn, and that the setting picks the right one. The fit of the words on the screens is
// checked in ui.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { ROOT, loadGame } from "../helpers/loadGame.js";

const { LANGUAGES, LANGUAGE_NAMES, MINE_NAMES, createSession, hasLetter, language, mineTitle, pickLanguage, say, setLanguage } = loadGame();

// Arguments that will do for any function: a count, and what some of them get instead.
const ARGUMENTS = { "pay.taken": ["lamp"], "pay.back": [["lamp", "trousers"]], "shop.seized": [["lamp"]], "offer.title": ["small", "desert"], "password.found": ["desert", 3, "5€"], "mines.which": [2, "desert"], "map.ore": ["coal"], "map.rows": [1, null] };
// These two take a level that has words.
const LEVELS = { "upgrade.gloves.show": [0, 1, 2], "relic.doorknob.tell": [1, 2, 3] };

// Every string a language can produce, by key.
function* spoken(words) {
  for (const [key, value] of Object.entries(words)) {
    for (const count of LEVELS[key] ?? [0, 1, 2, 5, 21]) {
      const result = typeof value === "function" ? value(...(ARGUMENTS[key] ?? [count, count, count])) : value;
      for (const text of [result].flat()) {
        yield [key, text];
      }
    }
  }
}

for (const [code, { name, words }] of Object.entries(LANGUAGES)) {
  test(`${name} has the words of English, all of them drawable`, () => {
    const english = LANGUAGES.en.words;
    assert.deepEqual(Object.keys(words).sort(), Object.keys(english).sort(), code);
    for (const [key, value] of Object.entries(words)) {
      assert.equal(typeof value, typeof english[key], key);
      if (Array.isArray(english[key])) {
        assert.equal(value.length, english[key].length, key);
      }
    }
    assert.ok([...name].every(hasLetter), name);
    for (const [key, text] of spoken(words)) {
      assert.equal(typeof text, "string", key);
      assert.doesNotMatch(text, /undefined|NaN|\[object/, key);
      const missing = [...text].filter((character) => character !== "\n" && !hasLetter(character));
      assert.deepEqual(missing, [], `${key}: ${text}`);
    }
  });
}

test("lists that functions build are as long as English's, and a jump under one block has words", () => {
  for (const [code, { words }] of Object.entries(LANGUAGES)) {
    for (const [key, args] of [["contract.lost", ["5€"]], ["contract.kept", ["1", "2", 2]], ["newGame.loses", ["5€", true, true]]]) {
      const [own, english] = [words[key](...args), LANGUAGES.en.words[key](...args)];
      assert.equal([own].flat().length, [english].flat().length, `${code} ${key}`);
    }
    assert.doesNotMatch(words["upgrade.jump.show"](69, null, 12), /null|undefined/, code);
  }
});

test("the list of languages names every file, each by its own name", () => {
  const files = readdirSync(`${ROOT}src/lang`).map((file) => file.replace(".js", "")).filter((code) => code !== "list");
  assert.deepEqual(Object.keys(LANGUAGE_NAMES).sort(), files.sort());
  for (const [code, name] of Object.entries(LANGUAGE_NAMES)) {
    assert.equal(LANGUAGES[code].name, name, code);
  }
});

test("the browser's languages decide until the player does", () => {
  assert.equal(pickLanguage("auto", ["pt-BR", "nn-NO"]), "nb");
  assert.equal(pickLanguage("auto", ["sv-FI"]), "sv-FI");
  assert.equal(pickLanguage("auto", ["sv-SE"]), "sv");
  assert.equal(pickLanguage("auto", ["sv"]), "sv");
  assert.equal(pickLanguage("auto", []), "en");
  assert.equal(pickLanguage("auto"), "en");
  assert.equal(pickLanguage("sv", ["de"]), "sv");
  assert.equal(pickLanguage("xx", ["da"]), "da");
});

test("a word nobody translated comes in English", () => {
  const { words } = LANGUAGES.sv;
  const kept = words["menu.back"];
  delete words["menu.back"];
  setLanguage("sv");
  assert.equal(say("menu.back"), "Back");
  words["menu.back"] = kept;
  setLanguage("en");
});

const remembering = (stored) => {
  const items = new Map(Object.entries(stored));
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
};

test("the Options button goes through the languages and is remembered", () => {
  const storage = remembering({});
  const session = createSession({ storage, seed: 1, locales: ["da-DK"] });
  assert.equal(language(), LANGUAGES.da);
  assert.equal(session.settings.language, "auto");
  const { chooseInMenu } = globalThis.PocketMiner;
  session.screen = "options";
  session.notice = { text: "old", until: 99 };
  chooseInMenu(session, "turn:language");
  assert.equal(session.settings.language, "en");
  assert.equal(language(), LANGUAGES.en);
  assert.equal(session.notice, null);
  chooseInMenu(session, "turn:language");
  assert.equal(session.settings.language, "sv");
  createSession({ storage, seed: 1, locales: ["da-DK"] });
  assert.equal(language(), LANGUAGES.sv);
  setLanguage("en");
});

test("a setting nobody knows counts as auto", () => {
  for (const stored of ['{"language":"tlh"}', '{"language":3}', "{}"]) {
    const session = createSession({ storage: remembering({ "pocket-miner-settings": stored }), seed: 1 });
    assert.equal(session.settings.language, "auto", stored);
  }
});

test("a mine's saved English name is shown in the language", () => {
  setLanguage("sv");
  assert.equal(mineTitle(MINE_NAMES[2]), LANGUAGES.sv.words["mine.names"][2]);
  assert.equal(mineTitle("Somewhere Else"), "Somewhere Else");
  assert.equal(mineTitle(""), "");
  setLanguage("en");
});
