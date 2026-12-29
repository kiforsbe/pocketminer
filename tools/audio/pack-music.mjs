// Packs the music for the game: node tools/audio/pack-music.mjs [tune ...]
//
// Why: a loop without a gap needs Web Audio, and Web Audio needs the bytes of the file. A
// page opened by double-click may not read files, but it may load scripts. So every tune
// becomes a script with its intro, loop and outro written as text. The sources stay in
// tools/audio/loops. Run this again after changing one of them. A new tune is packed by its name;
// add it to TUNES once the game plays it.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TUNES = [
  "Pocket Miner Theme", "Pocket Miner Theme 2", "Pickaxe_Waltz", "Underground_Hearth", "Grand_Payout",
  "Morning_Shift_at_the_Quarry", "Iron_Throat", "Vein_of_Obsidian", "Crucible_of_the_Deep", "Pocket Miner Outro",
  // One for every layer of every region.
  "Topsoil_Vein", "Shale_Shelf", "Basalt_Forge", "Abyssal_Crown",
  "Sand_Mostly", "Sandwich_Stone", "Mummys_Cellar", "The_Hot_Bit",
  "Yellow_Snow", "Permafrown", "Mammoth_Freezer", "Absolute_Zero",
  "Mushroom_Mulch", "Damp_Cellar", "Spore_Loser", "The_Big_Fungus",
];

mkdirSync(`${ROOT}assets/music`, { recursive: true });
const named = process.argv.slice(2);
for (const tune of named.length ? named : TUNES) {
  const parts = Object.fromEntries(["intro", "loop", "outro"].map((part) => [part, readFileSync(`${ROOT}tools/audio/loops/${tune}-${part}.mp3`).toString("base64")]));
  const script = `// Made by tools/audio/pack-music.mjs from tools/audio/loops. Do not edit.\n(PocketMiner.packedMusic ??= {})[${JSON.stringify(tune)}] = ${JSON.stringify(parts)};\n`;
  writeFileSync(`${ROOT}assets/music/${tune}.js`, script);
  console.log(`${tune}: ${Math.round(script.length / 1024)} KB`);
}
