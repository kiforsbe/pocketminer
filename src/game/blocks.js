"use strict";

// The two tables that decide what the ground is made of. Where ore grows is in
// generate.js. The order counts: layers go from top to bottom, and the pictures of
// rock and ore are in the same order. Moving a layer's border changes saved mines,
// so raise SAVE_VERSION in session.js with it.
(() => {
  const { live, say, wordedTable } = PocketMiner;
  // toRow is the first block row that no longer belongs to the layer. hitSound names
  // a sound. The music is in estate.js, because it depends on the region.
  // Each layer is about 4.5 times tougher than the one above, so a new layer feels
  // like a wall until the pick has been upgraded.
  // Toughness is how much digging power one 16-pixel quarter takes.
  const LAYERS = Object.freeze([
    { toRow: 40, toughness: 10, hitSound: "miningHitDirt" },
    { toRow: 86, toughness: 45, hitSound: "miningHitSoft" },
    { toRow: 134, toughness: 200, hitSound: "miningHit" },
    { toRow: Infinity, toughness: 900, hitSound: "miningHit" },
  ]);
  // Layers are called what they are called in the grasslands.
  LAYERS.forEach((layer, index) => live(layer, "name", () => say("region.grassland.layers")[index]));

  // Values are euros per nugget; a full block holds four nuggets. `layer` is the
  // layer an ore is mainly found in, as an index into LAYERS.
  const ORES = wordedTable("ore", ["label"], {
    coal: { value: 1, layer: 0 },
    copper: { value: 2, layer: 0 },
    tin: { value: 8, layer: 1 },
    iron: { value: 14, layer: 1 },
    silver: { value: 64, layer: 2 },
    gold: { value: 110, layer: 2 },
    ruby: { value: 500, layer: 3 },
    sapphire: { value: 850, layer: 3 },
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
