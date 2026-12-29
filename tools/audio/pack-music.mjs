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
  "Pocket Miner Theme", "Pocket Miner Theme 2", "Pickaxe_Waltz", "Underground_Hearth",
  "Pocket Miner Outro",
  // Whom he fights, one or two for each.
  "Gary", "Gary_II", "Garys_Dad", "Garys_Mum", "Grandma_Gary", "Grandma_Gary_II",
  // Two or three for every layer of every region.
  "Topsoil_Vein", "Topsoil_Vein_II", "Shale_Shelf", "Shale_Shelf_II", "Basalt_Forge", "Basalt_Forge_II", "Abyssal_Crown", "Abyssal_Crown_II",
  "Sand_Mostly", "Sand_Mostly_II", "Sand_Mostly_III", "Sandwich_Stone", "Sandwich_Stone_II", "Mummys_Cellar", "Mummys_Cellar_II", "The_Hot_Bit", "The_Hot_Bit_II",
  "Yellow_Snow", "Yellow_Snow_II", "Permafrown", "Permafrown_II", "Mammoth_Freezer", "Mammoth_Freezer_II", "Absolute_Zero", "Absolute_Zero_II",
  "Mushroom_Mulch", "Mushroom_Mulch_II", "Damp_Cellar", "Damp_Cellar_II", "Spore_Loser", "Spore_Loser_II", "The_Big_Fungus", "The_Big_Fungus_II",
];

mkdirSync(`${ROOT}assets/music`, { recursive: true });
const named = process.argv.slice(2);
for (const tune of named.length ? named : TUNES) {
  const parts = Object.fromEntries(["intro", "loop", "outro"].map((part) => [part, readFileSync(`${ROOT}tools/audio/loops/${tune}-${part}.mp3`).toString("base64")]));
  const script = `// Made by tools/audio/pack-music.mjs from tools/audio/loops. Do not edit.\n(PocketMiner.packedMusic ??= {})[${JSON.stringify(tune)}] = ${JSON.stringify(parts)};\n`;
  writeFileSync(`${ROOT}assets/music/${tune}.js`, script);
  console.log(`${tune}: ${Math.round(script.length / 1024)} KB`);
}
