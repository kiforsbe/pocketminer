// The page has no build step that would complain about a missing file, so this
// test does: every script, picture, sound and tune the game names must exist.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { ROOT, loadGame, scriptList } from "../helpers/loadGame.js";

const { BOSS_MUSIC, LAYERS, MUSIC, PICTURES, REGIONS, SOUNDS } = loadGame();
const missing = (files) => files.filter((file) => !existsSync(`${ROOT}${file}`));

// All but the languages that are loaded only when wanted, which languages.test.js checks.
test("every script on the page exists, and every script is on the page", () => {
  const onPage = scriptList();
  const onDisk = readdirSync(`${ROOT}src`, { recursive: true }).map((file) => `src/${file.replaceAll("\\", "/")}`).filter((file) => file.endsWith(".js") && (!file.startsWith("src/lang/") || onPage.includes(file)));
  assert.deepEqual([...onPage].sort(), onDisk.sort());
});

test("the page opens as a file too: no modules, nothing from other sites, and only music needs a server", () => {
  const page = readFileSync(`${ROOT}index.html`, "utf8");
  assert.doesNotMatch(page, /type="module"|https?:\/\//);
  for (const file of scriptList()) {
    const script = readFileSync(`${ROOT}${file}`, "utf8");
    assert.doesNotMatch(script, /^\s*(import|export)\s|getImageData\(/m, file);
    assert.ok(file === "src/engine/music.js" || !/\bfetch\(/.test(script), file);
  }
});

test("every picture, sound and tune exists", () => {
  assert.deepEqual(missing(Object.values(PICTURES)), []);
  assert.deepEqual(missing(Object.values(SOUNDS).map((sound) => sound.src)), []);
  const tunes = [...BOSS_MUSIC.flat(), ...Object.values(MUSIC), ...Object.values(REGIONS).flatMap(({ tunes: layers }) => layers.flat())];
  assert.deepEqual(missing(tunes.flatMap((name) => ["intro", "loop", "outro"].map((part) => `assets/music/${name}-${part}.mp3`))), []);
  for (const { hitSound } of LAYERS) {
    assert.ok(SOUNDS[hitSound], hitSound);
  }
});
