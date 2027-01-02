# Languages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Pocket Miner in ten languages, following the browser unless chosen in Options.

**Architecture:** `src/engine/language.js` looks words up by key in `src/lang/<code>.js`, falling
back to English. Tables that held words get getters that look them up, so their users do not change.

**Spec:** `docs/superpowers/specs/2027-01-02-languages-design.md`

## Global Constraints

- Plain scripts on `PocketMiner`; no build step, modules, `getImageData` or `fetch`; no `document` at load.
- Codes: `en sv sv-FI nb da fi is de fr es`. `SAVE_VERSION` stays 1.
- English looks and sounds exactly as before. Signs and the "PAID" stamp stay English.
- All text fits at 768x432, 768x480, 768x576 in every language.
- Jokes are rewritten, not translated literally.

## Review Focus

- Old save with an English `mineName` or `repossessed`: shown translated, saved unchanged.
- Settings with an unknown or numeric `language`: becomes `"auto"`.
- Browser list such as `["pt-BR","nn-NO"]`: Norwegian. Empty or missing list: English.
- Language changed while a notice or a mumbled line is on screen: nothing stale or crashing.
- A key missing from a language: English shows, never the key or `undefined`.

---

### Task 1: The machinery and English

**Files:** Create `src/engine/language.js`, `src/lang/en.js`, `tests/engine/language.test.js`; modify `index.html`
and every file in `src/` with player-facing text.

**Interfaces (produces):**
- `PocketMiner.LANGUAGES[code] = { name, decimal, silentE, words: { key: string | array | object | function } }`
- `say(key, ...args)`: current language, else English, else the key. Calls functions with `args`.
- `worded(prefix, fields, entry)`: defines a getter `entry[field]` = `say(prefix + "." + field)`; returns entry.
- `setLanguage(code)`, `language()` (the current `LANGUAGES` entry), `pickLanguage(preference, locales) -> code`
- `decimal(value, digits) -> string` with the language's mark.

- [ ] Test: `say` falls back to English; `pickLanguage("auto", ["pt-BR","nn-NO"]) === "nb"`,
  `("auto", []) === "en"`, `("sv", ["de"]) === "sv"`, `("xx", ["da"]) === "da"`.
- [ ] Implement; move words file by file: game tables, speech of keeper/agent/Bailiff/demo, screens, HUD, notices.
  Sentences with values become functions in `en.js`; no code joins sentence pieces.
- [ ] Run `node --test`: everything passes with no change to existing English assertions. Commit.

### Task 2: Setting, Options button, letters, fit tests

**Files:** `src/game/session.js`, `src/game/menus.js`, `src/main.js`, `src/render/ui/font.js`, `src/game/speech.js`,
`src/game/estate.js`, `src/render/ui/mines.js`, `tests/game/session.test.js`, `tests/render/ui.test.js`,
`tests/render/languages.test.js` (new).

**Interfaces:** `createSession({ storage, seed, locales = [] })`; `settings.language` is `"auto"` or a code;
Options item `{ id: "turn:language", label, choice }` above Password; `mineTitle(savedName) -> string`.

- [ ] Tests: bad setting becomes `"auto"`; the button cycles auto, en, sv, ... and saves;
  `mineTitle` of an unknown name returns it; for each language: same keys as English, every function
  returns a string, every character is in the font; the fit tests loop over `Object.keys(LANGUAGES)`.
- [ ] Implement; draw the new letters in both alphabets; no-break space; vowels in speech.
- [ ] Run `node --test`, expect pass. Commit.

### Tasks 3 to 5: Translations

**Files:** `src/lang/{sv,sv-FI,nb,da}.js`, `src/lang/{fi,is}.js`, `src/lang/{de,fr,es}.js`; `index.html`.

- [ ] One agent per group writes its files from `en.js`, each with a glossary comment on top.
- [ ] Run `node --test tests/render/languages.test.js tests/render/ui.test.js`; shorten what does not fit. Commit per group.

### Task 6: Documents and check

**Files:** `README.md`, `DEVELOPERS.md` (recipe "Add a language"), `docs/architecture.md`, `AGENTS.md`, `docs/game-design.md`.

- [ ] Write them. Play through the screens in the browser in several languages. One fresh reviewer reads the diff.
- [ ] Run `node --test`. Commit.
