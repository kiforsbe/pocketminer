// Loads the game into Node for the tests. The scripts are ordinary page scripts
// that share one global PocketMiner object, so they are run rather than imported.
// There is no page here: a script may use document, window or Image inside its
// functions, but not while it is being loaded.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url)); // ends with a slash

// Runs the scripts index.html lists, in its order, so the tests also catch a
// file that is missing from the page or loaded too early.
export function scriptList() {
  const page = readFileSync(`${ROOT}index.html`, "utf8");
  return [...page.matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
}

// Returns a fresh PocketMiner. main.js is left out because it starts the game.
export function loadGame({ skip = ["src/main.js"] } = {}) {
  globalThis.PocketMiner = {};
  for (const file of scriptList()) {
    if (!skip.includes(file)) {
      vm.runInThisContext(readFileSync(`${ROOT}${file}`, "utf8"), { filename: file });
    }
  }
  return globalThis.PocketMiner;
}
