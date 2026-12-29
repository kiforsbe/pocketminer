"use strict";

// Loads every picture the game draws and lists where each one lives.
//
// All art follows one rule: one art pixel is one image pixel, and a pixel is
// either solid or fully transparent. Sizes and frame layouts are written down
// in docs/art-guide.md; change that page together with this list.
(() => {
  const REGIONS_WITH_ART = ["desert", "frozen", "jungle"]; // the grasslands use the plain names
  const REGION_PICTURES = ["rock", "wall", "grass", "tree", "pine", "bush", "mountains"];

  // The pictures that look different per region, as "rock:desert" and so on. They have the
  // sizes and layouts of the plain ones below.
  const regionPictures = Object.fromEntries(REGIONS_WITH_ART.flatMap((region) => REGION_PICTURES.map((name) => [`${name}:${region}`, `assets/tiles/${region}/${name}.png`])));

  const PICTURES = Object.freeze({
    // Characters. Cells are read left to right, then top to bottom.
    minerWalk: "assets/sprites/miner-walk.png", // 3x2 cells of 32x40, frame 2 also stands still
    minerDigSide: "assets/sprites/miner-dig-side.png", // 4x1 cells of 64x64: raised, coming down, hit, pulling back
    minerDigUp: "assets/sprites/miner-dig-up.png", // same cells and frames, striking upwards
    minerDigDown: "assets/sprites/miner-dig-down.png", // same cells and frames, striking downwards
    minerClimb: "assets/sprites/miner-climb.png", // 4x1 cells of 32x40, seen from behind
    minerJump: "assets/sprites/miner-jump.png", // 2x1 cells of 32x40: rising, falling
    // The same miner after the Bailiff has taken his trousers.
    minerWalkBare: "assets/sprites/miner-walk-bare.png",
    minerDigSideBare: "assets/sprites/miner-dig-side-bare.png",
    minerDigUpBare: "assets/sprites/miner-dig-up-bare.png",
    minerDigDownBare: "assets/sprites/miner-dig-down-bare.png",
    minerClimbBare: "assets/sprites/miner-climb-bare.png",
    minerJumpBare: "assets/sprites/miner-jump-bare.png",
    bailiff: "assets/sprites/bailiff.png", // one picture of 40x56
    grub: "assets/sprites/grub.png", // 4x1 cells of 48x32
    shopkeeper: "assets/sprites/shopkeeper.png", // 2x4 cells of 80x72: mouth closed, open; rows smiling, nose twitch, eyes open, hand up
    agent: "assets/sprites/agent.png", // 2x4 cells of 80x72 like the shopkeeper: mouth closed, open; rows smiling, eyebrow, looking at the player, celebrating
    bailiffStamp: "assets/sprites/bailiff-stamp.png", // 3x1 cells of 80x72: stamp raised, coming down, pressed
    deedIcons: "assets/sprites/deed-icons.png", // 7x1 cells of 24x24: the six deeds in the order of DEEDS, then a deed itself
    nuggets: "assets/sprites/nuggets.png", // 8 ores across, 4 looks down, cells of 12x12
    icons: "assets/sprites/icons.png", // 11x1 cells of 24x24: the ten upgrades in shop order, then a coin
    // The mine.
    rock: "assets/tiles/rock.png", // four seamless 128x128 textures, one layer below the other
    wall: "assets/tiles/wall.png", // the dark rock behind them, same layout
    ore: "assets/tiles/ore.png", // 8 ores down, cells of 16x16 laid over rock: 4 full looks, then the vein's top left, top right, bottom left and bottom right corner
    cracks: "assets/tiles/cracks.png", // 3x1 cells of 16x16, from hairline to nearly broken
    ladder: "assets/tiles/ladder.png", // 32x32, repeats downwards
    shaft: "assets/tiles/shaft.png", // 64x64, repeats downwards
    lift: "assets/tiles/lift.png", // 64x64 cage, see-through middle, floor on the bottom rows
    headframe: "assets/tiles/headframe.png", // 128x112 tower over the shaft
    grass: "assets/tiles/grass.png", // 64x16, repeats sideways, hangs over the top of the rock
    tree: "assets/tiles/tree.png",
    pine: "assets/tiles/pine.png",
    bush: "assets/tiles/bush.png",
    hut: "assets/tiles/hut.png",
    mountains: "assets/tiles/mountains.png", // 256x80, repeats sideways
    cloud: "assets/tiles/cloud.png",
    forSale: "assets/tiles/for-sale.png", // a sign, stands on its last row
    ...regionPictures,
    // Screens.
    title: "assets/title-pixel.png", // 640x360
    panel: "assets/ui/panel.png", // 48x48 wooden frame, cut into nine pieces of 16x16
    counter: "assets/ui/counter.png", // 64x32 shop counter, repeats sideways
    lantern: "assets/ui/lantern.png", // 16x32 hanging lantern
  });

  // A missing picture never stops the game; whoever draws it asks `ready` first.
  function createArt() {
    const images = {};
    for (const [name, source] of Object.entries(PICTURES)) {
      images[name] = new Image();
      images[name].src = source;
    }
    return {
      images,
      ready: (name) => images[name].complete && images[name].naturalWidth > 0,
    };
  }

  Object.assign(PocketMiner, { PICTURES, createArt });
})();
