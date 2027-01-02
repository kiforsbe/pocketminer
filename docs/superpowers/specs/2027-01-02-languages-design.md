# Languages

Date: 2027-01-02. Status: approved 2027-01-02.

## What and why

Pocket Miner speaks only English. It gets more languages "because why not". It follows the
browser's language, and the player can pick another one in Options.

**Languages:** English (`en`, the main one and the fallback), Swedish (`sv`), Finland Swedish (`sv-FI`, with the
words used there, such as "limsa" for a soft drink), Norwegian
Bokmål (`nb`), Danish (`da`), Finnish (`fi`), Icelandic (`is`), German (`de`), French (`fr`)
and Spanish (`es`).

## Goals

- Every player-facing string of a language is in one file.
- English is used for anything a language lacks.
- The game is as funny in each language as in English: jokes are rewritten, not translated
  word for word. Characters keep their manner of speaking.
- All text fits at 768x432, 768x480 and 768x576, in every language.
- The documents say how to add a language.

## Not goals

- No non-Latin scripts.
- No change to how English looks or sounds.
- Not translated: the title "Pocket Miner", cheat codes, password letters, people's names,
  song and tool names in the credits, the words on
  the small signs and the stamp, gamepad button names that are printed on gamepads, and
  the development server's notices (`tools/play-client.js`).

## Constraints

Those of `AGENTS.md`: plain scripts, no build step, no modules, no `getImageData`, no
`fetch` for this, everything on the canvas, works when opened as a file, and scripts touch
the page only inside functions. Saved games keep working and `SAVE_VERSION` does not change.

## Approaches

1. **Keys and one file per language (chosen).** Code asks for `say("shop.payAll")`.
   One place per language, English included. Costs a large mechanical change.
2. **The English sentence as the key.** Less change, but correcting English breaks every
   translation, short words such as "Back" are ambiguous, and English is not in one place.
3. **Translated fields inside each table** (`label: { en, sv, ... }`). Ten languages in
   every table, and no one place per language.

## Design

### Where text lives

- `src/engine/language.js`: the machinery. It must not know any string.
- `src/lang/<code>.js`: one per language, listed in `index.html` after the machinery and
  before everything that asks for text. Each adds
  `PocketMiner.LANGUAGES[code] = { name, decimal, silentE, words }`. `name` is the
  language's own name ("Svenska"). `words` maps a key to a string, or to a function for
  sentences with numbers, names or lists.
- `say(key, ...args)` looks in the current language, then in English. A key that English
  lacks comes back as the key, and a test keeps that from happening.
- `setLanguage(code)` and `pickLanguage(preference, locales)`, a pure function.

Word order, plurals, "and" lists and gender are the language file's business: code passes
values and never joins sentence pieces. Tables such as `UPGRADES`, `RELICS`, `TWISTS`,
`REGIONS`, `LINES` and `CREDITS` keep their numbers and ids and lose their words. Text is
looked up when it is drawn, never stored when a script loads.

### Choosing

- A new setting `language`: `"auto"` or a code, saved with the other settings as a string.
  An unknown value becomes `"auto"`.
- `auto` takes the first of `navigator.languages` that we have, by country if we have that (`sv-FI`), else by its first two letters;
  `no`, `nb` and `nn` are `nb`. None: English. `main.js` reads the browser and passes the
  list to `createSession`, so the tests can pass their own.
- A "Language" button on the Options screen, above Password. It works like the other
  choices (press, or left and right) and shows "Auto" or the language's own name. It is not
  in the pause menu, which has no room for more.
- A change shows at once. A notice on screen is dropped.
- `main.js` also sets the page's `lang` and the canvas's `aria-label`.

### Saved games

- `economy.mineName` stays the English name, so old saves and albums work. It is translated
  where it is shown; a name the table does not know is shown as saved.
- `economy.repossessed` keeps `"lamp"` and `"trousers"` as ids, translated where shown.
- Ids and their order in `REGIONS`, `TWISTS`, `UPGRADES` and `RELICS` do not change, because
  saves and passwords depend on them.

### Places that assume English

- `src/render/ui/mines.js` compares a displayed text (`"Still to come"`): compare the state.
- `label.replace("The ", "")` (skills and slots): a short name of its own.
- Lowercasing names to put them inside sentences: the language function gets the ids and
  writes the words itself.
- `src/game/speech.js`: vowels include å ä ö æ ø y and the accented ones, and letters are
  more than a to z. The silent "e" rule applies only where `silentE` is set (English).
- Numbers use the language's decimal mark (money, "1.5 blocks", "2.0 times"). The `€` stays
  after the number, and the units k, M, B and so on are the same everywhere.
- Key names in the control hints (Space, Enter) are translated.

### Letters

`src/render/ui/font.js` gets, in both alphabets and in capitals and small letters:
Æ Ø Á À Â Ç É È Ê Ë Í Î Ï Ñ Ó Ô Ú Ù Û Ü Ý Ð Þ Œ, also ß ¿ ¡ « » „ “ ’ and a
no-break space (French puts a space before "?" and "!", which must not wrap). Accented
capitals are drawn shorter under the accent, as Å already is. Any other letter a
translation turns out to need is added the same way.

### Fitting

In this order: choose shorter words; let a card name take two lines; only then change a
layout, and not so that English looks different. Two layouts did change: the agent's cards
give up some of their picture, and the new game warning grows with its longest line.

### Words in pictures and drawn shapes

For now they stay in English in every language (the owner's call): the "FOR SALE", "KEEP OUT"
and "HERE" signs and the "PAID" stamp.

## Tests

- Every language has exactly English's keys, and every function gives a string.
- Every character of every language is in the font.
- The fit tests in `tests/render/ui.test.js` run for every language.
- `pickLanguage`, the setting, an old save's mine name, and the Options button.

## Order of work

Each step ends with green tests and a commit.

1. Move all English into `src/lang/en.js`. Nothing looks different.
2. The setting, the Options button and the new letters.
3. Swedish, Norwegian, Danish.
4. Finnish, Icelandic.
5. German, French, Spanish.
6. `README.md`, `DEVELOPERS.md` (recipe "add a language"), `docs/architecture.md` and `AGENTS.md` (new text goes in the language
   files).

Each language gets a short glossary at the top of its file (the characters, the currency of
jokes, recurring words), so that it stays consistent. All translations are written by
Claude. Finnish and Icelandic are likely the weakest and are worth a native reader.
