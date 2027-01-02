"use strict";

// Which language the game speaks, and looking words up in it. Each language is a file in
// src/lang/ that puts itself into LANGUAGES. This file knows no words of its own.
//
// Words are looked up when they are wanted, never when a script loads, so the player can
// change language at any time. The language is one for the whole page.
(() => {
  // { code: { name, decimal, silentE, words: { key: string, array, object or function } } }
  const LANGUAGES = {};
  const FALLBACK = "en";
  const ALIASES = Object.freeze({ no: "nb", nn: "nb" }); // Norway gets one language here
  let current = FALLBACK;

  // What stands under `key`, in the current language or else in English. A function is
  // called with `args`. A key nobody has comes back as itself, which a test forbids.
  function say(key, ...args) {
    const words = LANGUAGES[current]?.words;
    const found = words && Object.hasOwn(words, key) ? words[key] : LANGUAGES[FALLBACK]?.words[key];
    if (found === undefined) {
      return key;
    }
    return typeof found === "function" ? found(...args) : found;
  }

  // Gives `entry` a field that is `read()` whenever it is looked at. Returns `entry`.
  const live = (entry, field, read) => Object.defineProperty(entry, field, { enumerable: true, get: read });

  // Gives `entry` a field for each of `fields` that looks up "<prefix>.<field>" whenever it
  // is read, so a table keeps its shape and follows the language. Returns `entry`. Copying
  // it with {...entry} would copy the words of the moment.
  function worded(prefix, fields, entry) {
    for (const field of fields) {
      live(entry, field, () => say(`${prefix}.${field}`));
    }
    return entry;
  }

  // A table of things by id, each getting the words "<prefix>.<id>.<field>". Returns it frozen.
  function wordedTable(prefix, fields, table) {
    for (const [id, entry] of Object.entries(table)) {
      worded(`${prefix}.${id}`, fields, entry);
    }
    return Object.freeze(table);
  }

  function setLanguage(code) {
    current = Object.hasOwn(LANGUAGES, code) ? code : FALLBACK;
  }

  // The entry of LANGUAGES in use.
  const language = () => LANGUAGES[current];

  // The code to use: `preference` if it is a language we have, else the first of `locales`
  // (as in navigator.languages) that we have, else English. A language with a file for one
  // country, such as "sv-FI", is chosen for that country only.
  function pickLanguage(preference, locales = []) {
    const codes = Object.keys(LANGUAGES);
    if (codes.includes(preference)) {
      return preference;
    }
    for (const locale of locales) {
      const [short, ...rest] = String(locale).toLowerCase().split(/[-_]/);
      const full = codes.find((code) => code.toLowerCase() === [short, ...rest].join("-"));
      const code = full ?? ALIASES[short] ?? short;
      if (codes.includes(code)) {
        return code;
      }
    }
    return FALLBACK;
  }

  // What the language setting can be: "auto", then every language in the order of index.html.
  const languageChoices = () => ["auto", ...Object.keys(LANGUAGES)];

  // A number written with the language's decimal mark, as it is or with a fixed count of decimals.
  const written = (value) => String(value).replace(".", language()?.decimal ?? ".");
  const decimal = (value, digits = 1) => written(value.toFixed(digits));

  Object.assign(PocketMiner, { LANGUAGES, decimal, language, languageChoices, live, pickLanguage, say, setLanguage, worded, wordedTable, written });
})();
