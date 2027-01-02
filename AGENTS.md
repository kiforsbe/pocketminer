# For coding assistants

Pocket Miner is a comic incremental digging game in plain JavaScript on one canvas. It is served by any web server. The game before the rebuild is at the tag `v2.0.0`.

## Read first

- [DEVELOPERS.md](DEVELOPERS.md): how to run, test and extend it, with recipes
- [docs/architecture.md](docs/architecture.md): how the parts fit together
- [docs/game-design.md](docs/game-design.md): the rules, all numbers, and how to tune them
- [docs/art-guide.md](docs/art-guide.md): sizes, frames and rules for pictures
- [docs/plan.md](docs/plan.md): where the game is going
- [.claude/skills/pixel-art](.claude/skills/pixel-art/SKILL.md): how the pictures are made, with prompt template, scripts and every prompt used

## Commands

```powershell
node --test                            # everything
node --test tests/game/shift.test.js   # one file; do this while working
```

Nothing needs to be installed or built. Run `node tools/play.mjs` and open <http://127.0.0.1:8123> to play.

## Firm rules

**Code**

- Document the code well. Every file starts with a comment on what it is for and what it must not do. Exported functions say what they do, take and return. Other comments say *why*, never repeat the code.
- No build step, no modules, no `getImageData`. `fetch` only for music, in `src/engine/music.js`. Opened as a file the game must still start and play, but without music and without what `src/engine/glass.js` does. Every script shares the global `PocketMiner`.
- A script may not touch `document`, `window` or `Image` while it loads, only inside functions. `src/main.js` is the one exception. The tests load the rest in Node.
- Add new scripts to `index.html`, after everything they use.
- Entities are plain objects made of components, and systems are functions. No inheritance.
- The rules in `src/game/` never draw or play sound. They emit events.
- In the rules use `shift.random`, never `Math.random`.

**Game**

- Every word the player reads is in `src/lang/`, English first and then every other language, see *Add a word or a line* in DEVELOPERS.md.
- Everything is drawn on the canvas. No HTML user interface.
- Gamepad first, but everything must also work with keyboard and mouse.
- Keep it funny, and never end the game as a punishment.

**Art**

- Strict pixel grid: one art pixel is one picture pixel, solid or fully transparent. Never scale or rotate by uneven amounts.
- Art follows `docs/art-guide.md`. The scripts in `tools/art` redraw most pictures and overwrite hand edits, so ask before running them on a picture the owner has changed.

**Work**

- Rules of the game get tests. While working, run only the tests that cover what you changed.
- Skip the tests when only documents or comments changed.
- Keep the documents in step with the code, above all the numbers in `docs/game-design.md`.
- Raise `SAVE_VERSION` in `src/game/session.js` when a change moves rock or ore in saved mines. It deletes players' saves, so say so.
- Commit at logical points with green tests. Never push unless asked.
