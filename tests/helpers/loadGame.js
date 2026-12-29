import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

// Runs the scripts index.html lists, in its order, so the tests also catch a
// file that is missing from the page or loaded too early.
export function scriptList() {
  const page = readFileSync(`${ROOT}index.html`, "utf8");
  return [...page.matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
}

export function loadGame({ skip = ["src/main.js"] } = {}) {
  globalThis.PocketMiner = {};
  for (const file of scriptList()) {
    if (!skip.includes(file)) {
      vm.runInThisContext(readFileSync(`${ROOT}${file}`, "utf8"), { filename: file });
    }
  }
  return globalThis.PocketMiner;
}
