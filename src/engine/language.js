"use strict";

// Which language the game speaks, loading it, and looking words up in it. Each language is a
// file in src/lang/ that puts itself into LANGUAGES, named in src/lang/list.js. This file
// knows no words of its own.
//
// Words are looked up when they are wanted, never when a script loads, so the player can
// change language at any time. The language is one for the whole page.
(() => {
  // { code: { name, decimal, silentE, words: { key: string, array, object or function } } }
  const LANGUAGES = {};
  const FALLBACK = "en";
  const ALIASES = Object.freeze({ no: "nb", nn: "nb" }); // Norway gets one language here
  let current = FALLBACK;
  let wanted = FALLBACK; // the language asked for, which may still be on its way
  let arriving = Promise.resolve(); // settles when the latest one asked for has come, or failed
  const loading = new Map(); // code -> promise of whether its file came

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

  const isKnown = (code) => Object.hasOwn(PocketMiner.LANGUAGE_NAMES, code);

  // Adds the script of a language to the page, once, which works for a page opened as a file
  // too. Resolves to whether the language is there. Without a page, as in the tests, which
  // load the files themselves, nothing is added.
  function fetchLanguage(code) {
    if (Object.hasOwn(LANGUAGES, code)) {
      return Promise.resolve(true);
    }
    if (!isKnown(code) || typeof document === "undefined") {
      return Promise.resolve(false);
    }
    if (!loading.has(code)) {
      loading.set(code, new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = `src/lang/${code}.js`;
        script.onload = () => resolve(true);
        script.onerror = () => {
          loading.delete(code); // so that it can be tried again
          script.remove();
          resolve(false);
        };
        document.head.append(script);
      }));
    }
    return loading.get(code);
  }

  // Changes to a language: at once if it is loaded, else when its file has come. Until then,
  // and if it never comes, the language stays what it was. Resolves when that is settled.
  function setLanguage(code) {
    wanted = isKnown(code) ? code : FALLBACK;
    if (Object.hasOwn(LANGUAGES, wanted)) {
      current = wanted;
      arriving = Promise.resolve();
    } else {
      const asked = wanted;
      arriving = fetchLanguage(asked).then((came) => {
        if (came && wanted === asked) {
          current = asked;
        }
      });
    }
    return arriving;
  }

  // Resolves when the language last asked for is the one spoken, or cannot be.
  const whenSpoken = () => arriving;

  // The entry of LANGUAGES in use.
  const language = () => LANGUAGES[current];

  // The code to use: `preference` if it is a language we have, else the first of `locales`
  // (as in navigator.languages) that we have, else English. A language with a file for one
  // country, such as "sv-FI", is chosen for that country only.
  function pickLanguage(preference, locales = []) {
    const codes = Object.keys(PocketMiner.LANGUAGE_NAMES);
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

  // What the language setting can be: "auto", then every language in the order of list.js.
  const languageChoices = () => ["auto", ...Object.keys(PocketMiner.LANGUAGE_NAMES)];

  // A number written with the language's decimal mark, as it is or with a fixed count of decimals.
  const written = (value) => String(value).replace(".", language()?.decimal ?? ".");
  const decimal = (value, digits = 1) => written(value.toFixed(digits));

  Object.assign(PocketMiner, { LANGUAGES, decimal, fetchLanguage, language, languageChoices, live, pickLanguage, say, setLanguage, whenSpoken, worded, wordedTable, written });
})();
