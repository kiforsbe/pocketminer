"use strict";

// The two tables that decide what the ground is made of. Where ore grows is in
// generate.js. The order counts: layers go from top to bottom, and the pictures of
// rock and ore are in the same order. Moving a layer's border changes saved mines,
// so raise SAVE_VERSION in session.js with it.
(() => {
  // toRow is the first block row that no longer belongs to the layer. hitSound names
  // a sound, track a piece of music in assets/loops.
  // Each layer is about 4.5 times tougher than the one above, so a new layer feels
  // like a wall until the pick has been upgraded.
  // Toughness is how much digging power one 16-pixel quarter takes.
  const LAYERS = Object.freeze([
    { name: "Topsoil Vein", toRow: 40, toughness: 10, hitSound: "miningHitDirt", track: "Morning_Shift_at_the_Quarry" },
    { name: "Shale Shelf", toRow: 86, toughness: 45, hitSound: "miningHitSoft", track: "Iron_Throat" },
    { name: "Basalt Forge", toRow: 134, toughness: 200, hitSound: "miningHit", track: "Vein_of_Obsidian" },
    { name: "Abyssal Crown", toRow: Infinity, toughness: 900, hitSound: "miningHit", track: "Crucible_of_the_Deep" },
  ]);

  // Values are euros per nugget; a full block holds four nuggets. `layer` is the
  // layer an ore is mainly found in, as an index into LAYERS.
  const ORES = Object.freeze({
    coal: { label: "Coal", value: 1, layer: 0 },
    copper: { label: "Copper", value: 2, layer: 0 },
    tin: { label: "Tin", value: 8, layer: 1 },
    iron: { label: "Iron", value: 14, layer: 1 },
    silver: { label: "Silver", value: 64, layer: 2 },
    gold: { label: "Gold", value: 110, layer: 2 },
    ruby: { label: "Ruby", value: 500, layer: 3 },
    sapphire: { label: "Sapphire", value: 850, layer: 3 },
  });

  // Index into LAYERS for a block row, ignoring the wavy borders of a real mine.
  const layerIndexAtRow = (row) => LAYERS.findIndex((layer) => row < layer.toRow);

  Object.assign(PocketMiner, { LAYERS, ORES, layerIndexAtRow });
})();
