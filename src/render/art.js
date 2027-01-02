"use strict";

// Lists every picture the game draws and loads each when it is wanted.
//
// All art follows one rule: one art pixel is one image pixel, and a pixel is
// either solid or fully transparent. Sizes and frame layouts are written down
// in docs/art-guide.md; change that page together with this list.
(() => {
  const REGIONS_WITH_ART = ["desert", "frozen", "jungle"]; // the grasslands use the plain names
  const REGION_PICTURES = ["rock", "wall", "stones", "grass", "tree", "pine", "bush", "mountains", "decorFloor", "decorCeiling", "moss", "ruins", "critters", "landmarks", "flow", "pool", "backdrop"];
  const FILE_NAMES = Object.freeze({ decorFloor: "decor-floor", decorCeiling: "decor-ceiling" }); // where it is not simply the name

  // The pictures that look different per region, as "rock:desert" and so on. They have the
  // sizes and layouts of the plain ones below.
  const regionPictures = Object.fromEntries(REGIONS_WITH_ART.flatMap((region) => REGION_PICTURES.map((name) => [`${name}:${region}`, `assets/tiles/${region}/${FILE_NAMES[name] ?? name}.png`])));

  // The name of a picture in a region. Pictures without versions of their own keep it.
  const regional = (name, region) => (REGIONS_WITH_ART.includes(region) && REGION_PICTURES.includes(name) ? `${name}:${region}` : name);

  const PICTURES = Object.freeze({
    // Characters. Cells are read left to right, then top to bottom.
    minerWalk: "assets/sprites/miner/walk.png", // 3x2 cells of 32x40, frame 2 also stands still
    minerDigSide: "assets/sprites/miner/dig-side.png", // 4x1 cells of 64x64: raised, coming down, hit, pulling back
    minerDigUp: "assets/sprites/miner/dig-up.png", // same cells and frames, striking upwards
    minerDigDown: "assets/sprites/miner/dig-down.png", // same cells and frames, striking downwards
    minerClimb: "assets/sprites/miner/climb.png", // 4x1 cells of 32x40, seen from behind
    minerJump: "assets/sprites/miner/jump.png", // 2x1 cells of 32x40: rising, falling
    // The same miner after the Bailiff has taken his trousers.
    minerWalkBare: "assets/sprites/miner/walk-bare.png",
    minerDigSideBare: "assets/sprites/miner/dig-side-bare.png",
    minerDigUpBare: "assets/sprites/miner/dig-up-bare.png",
    minerDigDownBare: "assets/sprites/miner/dig-down-bare.png",
    minerClimbBare: "assets/sprites/miner/climb-bare.png",
    minerJumpBare: "assets/sprites/miner/jump-bare.png",
    bailiff: "assets/sprites/people/bailiff.png", // one picture of 40x56
    // The big skills, cells of 64x64 like the dig sheets.
    minerPunch: "assets/sprites/miner/punch.png", // 4x1: fist back, further back, flying, flying
    minerFlop: "assets/sprites/miner/flop.png", // 3x1: top of the hop, falling, falling
    minerShout: "assets/sprites/miner/shout.png", // 3x1: deep breath, shouting, shouting
    minerDrillSide: "assets/sprites/miner/drill-side.png", // 2x1: the bit turns
    minerDrillUp: "assets/sprites/miner/drill-up.png",
    minerDrillDown: "assets/sprites/miner/drill-down.png",
    skills: "assets/sprites/shop/skills.png", // 5x1 cells of 64x64 in the order of SKILLS
    skillIcons: "assets/sprites/shop/skill-icons.png", // the same, 24x24
    tooth: "assets/sprites/things/tooth.png", // 24x24, what perks cost
    diamond: "assets/sprites/things/diamond.png", // 24x24, what big skills cost
    relics: "assets/sprites/shop/relics.png", // 14x1 cells of 64x64 in the order of RELICS
    relicIcons: "assets/sprites/shop/relic-icons.png", // the same, 24x24
    fusions: "assets/sprites/shop/fusions.png", // 7x1 cells of 80x80 in the order of FUSIONS
    fusionIcons: "assets/sprites/shop/fusion-icons.png", // the same, 24x24
    kevinPilot: "assets/sprites/creatures/kevin-pilot.png", // like kevin, with goggles, for the squadron
    chestBig: "assets/sprites/shop/chest-big.png", // 4x1 cells of 160x144: closed, bulging, half open, open
    kevin: "assets/sprites/creatures/kevin.png", // 4x1 cells of 32x32: flying, flying, biting, happy
    boss: "assets/sprites/creatures/boss.png", // 6x4 cells of 144x108: walk, walk, crouch, leap, dizzy, asleep; one row per layer
    critters: "assets/tiles/grasslands/critters.png", // 4x6 cells of 24x16: blob, beetle, mouse, worm, salamander, jelly
    bat: "assets/sprites/creatures/bat.png", // 6x2 cells of 32x24: asleep, one eye open, three of flying, startled; brown, violet
    bombsBig: "assets/sprites/shop/bombs-big.png", // 5x1 cells of 96x96 in the order of BOMBS
    bombIcons: "assets/sprites/shop/bomb-icons.png", // the same, 24x24
    bombs: "assets/sprites/things/bombs.png", // 4x5 cells of 24x24: three of a burning fuse, flashing; Dolly's row is empty
    melonSlice: "assets/sprites/things/melon-slice.png", // 4x1 cells of 12x12
    dolly: "assets/sprites/creatures/dolly.png", // 10x2 cells of 48x40: walk 4, crouch, up, down, graze, bleat, puffed; below red-hot
    blast: "assets/sprites/things/blast.png", // 6x1 cells of 64x64
    knobSign: "assets/sprites/things/knob-sign.png", // 32x40, stands on its last row
    revolvingDoor: "assets/sprites/things/revolving-door.png", // 4x1 cells of 40x44, one turn
    grub: "assets/sprites/creatures/grub.png", // 4x1 cells of 48x32
    finds: "assets/sprites/things/finds.png", // 8x1 cells of 24x24 in the order of FINDS
    traps: "assets/tiles/traps.png", // 9x1 cells of 32x32: boards whole, cracked, broken; stone, pressed; puffball, flat; bear trap open, shut
    hearts: "assets/sprites/things/hearts.png", // 4x1 cells of 16x14: full, empty, two of one breaking
    seed: "assets/sprites/things/seed.png", // 2x1 cells of 10x10
    hatSlug: "assets/sprites/creatures/hat-slug.png", // 4x1 cells of 24x24: hanging, falling, two sitting
    pickpocket: "assets/sprites/creatures/pickpocket.png", // 8x1 cells of 32x24: four running, four with a sack
    rudeFlower: "assets/sprites/creatures/rude-flower.png", // 4x1 cells of 32x40: two waiting, breath, spit
    notAChest: "assets/sprites/creatures/not-a-chest.png", // 5x1 cells of 40x36: a chest, peeking, open, hopping, chewing
    previousOwner: "assets/sprites/creatures/previous-owner.png", // 4x1 cells of 40x48: two shy, two haunting
    minerFaint: "assets/sprites/miner/faint.png", // 4x1 cells of 48x40: staggering, falling, lying, and the same with his lamp gone out
    chest: "assets/sprites/things/chest.png", // 4x1 cells of 32x24: wooden closed, wooden open, golden closed, golden open
    goodsBig: "assets/sprites/shop/goods-big.png", // 11x1 cells of 96x96: the eleven upgrades in the order of UPGRADES, standing on the last row
    goods: "assets/sprites/shop/goods.png", // 11x1 cells of 48x48: the eleven upgrades in the order of UPGRADES, shown until the big ones have loaded
    shopkeeperHuge: "assets/sprites/people/shopkeeper-huge.png", // the same cells as shopkeeperBig at 240x216
    shopkeeperBig: "assets/sprites/people/shopkeeper-big.png", // 2x4 cells of 160x144: mouth closed, open; rows smiling, nose twitch, eyes open, hand up
    agent: "assets/sprites/people/agent.png", // 2x4 cells of 240x216 like the shopkeeper: mouth closed, open; rows smiling, winking, looking at you, coins in his eyes
    bailiffBald: "assets/sprites/people/bailiff-bald.png", // 240x216, the stamp pressed, without his hat
    bailiffHat: "assets/sprites/people/bailiff-hat.png", // 108x68, its place on him begins at 58, 14
    bailiffStamp: "assets/sprites/people/bailiff-stamp.png", // 3x1 cells of 240x216: stamp raised, coming down, pressed
    perks: "assets/sprites/shop/perks.png", // 9x1 cells of 80x80 in the order of PERKS
    perkIcons: "assets/sprites/shop/perk-icons.png", // 7x1 cells of 24x24: the six perks in the order of PERKS, then a perk itself
    nuggets: "assets/sprites/things/nuggets.png", // 8 ores across, 4 looks down, cells of 12x12
    icons: "assets/sprites/shop/icons.png", // 12x1 cells of 24x24: the eleven upgrades in the order of UPGRADES, then a coin
    // The mine.
    rock: "assets/tiles/grasslands/rock.png", // four seamless 128x128 textures, one layer below the other
    stones: "assets/tiles/grasslands/stones.png", // the shape of every single stone in rock.png, see stones.js
    wall: "assets/tiles/grasslands/wall.png", // the dark rock behind them, same layout
    ore: "assets/tiles/ore.png", // 8 ores down, cells of 16x16 laid over rock: 4 full looks, then the vein's top left, top right, bottom left and bottom right corner
    cracks: "assets/tiles/cracks.png", // 3x1 cells of 16x16, from hairline to nearly broken
    ladder: "assets/tiles/ladder.png", // 32x32, repeats downwards
    shaft: "assets/tiles/shaft.png", // 64x64, repeats downwards
    decorFloor: "assets/tiles/grasslands/decor-floor.png", // 4 looks across, 8 kinds down (FLOOR_KINDS), cells of 32x32
    decorCeiling: "assets/tiles/grasslands/decor-ceiling.png", // 4 looks across, 5 kinds down (CEILING_KINDS), hanging from the first row
    moss: "assets/tiles/grasslands/moss.png", // 4 looks of 32x12, rows green, grey-blue, violet; row 4 lies on the floor line
    ruins: "assets/tiles/grasslands/ruins.png", // 6x1 cells of 96x64 (RUIN_KINDS)
    landmarks: "assets/tiles/grasslands/landmarks.png", // 3x1 cells of 224x128, one for each layer, standing on the last row
    backdrop: "assets/tiles/grasslands/backdrop.png", // 384x192, solid, far away behind a landmark
    flow: "assets/tiles/grasslands/flow.png", // 4x1 frames of 32x64, repeats downwards; each frame is 16 rows further down
    pool: "assets/tiles/grasslands/pool.png", // 4x1 frames of 32x32, repeats sideways, surface at row 10
    rails: "assets/tiles/rails.png", // 4 looks of 32x8
    lift: "assets/tiles/lift.png", // 64x64 cage, see-through middle, floor on the bottom rows
    headframe: "assets/tiles/headframe.png", // 128x112 tower over the shaft
    grass: "assets/tiles/grasslands/grass.png", // 64x16, repeats sideways, hangs over the top of the rock
    tree: "assets/tiles/grasslands/tree.png",
    pine: "assets/tiles/grasslands/pine.png",
    bush: "assets/tiles/grasslands/bush.png",
    hut: "assets/tiles/hut.png",
    mountains: "assets/tiles/grasslands/mountains.png", // 256x80, repeats sideways
    cloud: "assets/tiles/cloud.png",
    forSale: "assets/tiles/for-sale.png", // a sign, stands on its last row
    ...regionPictures,
    // Screens.
    title: "assets/ui/title.png", // 768x432
    panel: "assets/ui/panel.png", // 48x48 wooden frame, cut into nine pieces of 16x16
    counter: "assets/ui/counter.png", // 64x32 shop counter, repeats sideways
    counterBig: "assets/ui/counter-big.png", // 128x64, the same counter seen closely, in the shop
    lantern: "assets/ui/lantern.png", // 16x32 hanging lantern
    lanternBig: "assets/ui/lantern-big.png", // 32x64, the big one in wide shops
  });

  const AT_A_TIME = 4; // pictures fetched ahead at once, so that one wanted now is not held up

  // The pictures worth fetching ahead: all that look the same everywhere, and those of the
  // regions named. The title is asked for by the title screen itself.
  const picturesFor = (regions) => [
    ...Object.keys(PICTURES).filter((name) => !name.includes(":")),
    ...regions.flatMap((region) => (REGIONS_WITH_ART.includes(region) ? REGION_PICTURES.map((name) => regional(name, region)) : [])),
  ];

  // Returns { images, ready, settled, idle, preload }. A picture starts to load the first time
  // it is looked up in `images` or asked about. `preload(names)` fetches some ahead, in that
  // order, and `idle()` tells that none of those is still on its way. A missing picture never
  // stops the game: whoever draws it asks `ready` first, which is false for a name that has
  // no picture. `settled` is true once it is known whether a picture comes or not.
  function createArt() {
    const asked = new Map(); // name -> Image
    function load(name) {
      if (!asked.has(name)) {
        const image = new Image();
        image.src = PICTURES[name];
        asked.set(name, image);
      }
      return asked.get(name);
    }
    const images = {};
    for (const name of Object.keys(PICTURES)) {
      Object.defineProperty(images, name, { enumerable: true, get: () => load(name) });
    }

    const waiting = [];
    let busy = 0;
    function next() {
      while (busy < AT_A_TIME && waiting.length) {
        const name = waiting.shift();
        if (!asked.has(name)) {
          busy += 1;
          const done = () => {
            busy -= 1;
            next();
          };
          const image = load(name);
          image.addEventListener("load", done, { once: true });
          image.addEventListener("error", done, { once: true });
        }
      }
    }

    return {
      images,
      // Not every sheet has a version for every occasion: there is no fainting without trousers.
      ready: (name) => Object.hasOwn(PICTURES, name) && load(name).complete && load(name).naturalWidth > 0,
      settled: (name) => load(name).complete,
      idle: () => busy === 0 && waiting.length === 0,
      preload(names) {
        waiting.push(...names);
        next();
      },
    };
  }

  Object.assign(PocketMiner, { PICTURES, REGIONS_WITH_ART, createArt, picturesFor, regional });
})();
