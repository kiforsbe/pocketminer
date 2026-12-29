"use strict";

// The two tables that decide what the ground is made of. Where ore grows is in
// generate.js. The order counts: layers go from top to bottom, and the pictures of
// rock and ore are in the same order. Moving a layer's border changes saved mines,
// so raise SAVE_VERSION in session.js with it.
(() => {
  // toRow is the first block row that no longer belongs to the layer. hitSound names
  // a sound, track a piece of music in tools/audio/loops.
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

  // What each layer offers, by layer: a junk ore that is everywhere, a medium ore, a good
  // ore from the next layer in small clusters, and now and then the next layer's best.
  // So there is always something better to look out for, and a taste of what is below.
  // The last layer has nothing below it, so its own best ore takes those places.
  const LAYER_ORES = Object.freeze([
    { junk: "coal", medium: "copper", good: "tin", jackpot: "iron" },
    { junk: "tin", medium: "iron", good: "silver", jackpot: "gold" },
    { junk: "silver", medium: "gold", good: "ruby", jackpot: "sapphire" },
    { junk: "ruby", medium: "sapphire", good: "sapphire", jackpot: "sapphire" },
  ]);

  // Index into LAYERS for a block row, ignoring the wavy borders of a real mine.
  const layerIndexAtRow = (row) => LAYERS.findIndex((layer) => row < layer.toRow);

  Object.assign(PocketMiner, { LAYERS, LAYER_ORES, ORES, layerIndexAtRow });
})();
