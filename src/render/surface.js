"use strict";

// The world above ground: sky, clouds, mountains, trees, the hut and grass.
// It is mostly seen when the miner rides the lift all the way up, and behind
// the menus. Far things move slower than the camera, which gives depth.
(() => {
  const { BLOCK, regional, scatter } = PocketMiner;

  // Bands of blue with a dithered row between them, as old consoles did it.
  const SKY = Object.freeze(["#1e5fd6", "#2f78e6", "#4a95f0", "#72b4f5", "#a5d3f7"]);
  const SKY_BAND = 44;
  const MOUNTAIN_SPEED = 0.35; // share of the camera's movement
  const CLOUD_SPEED = 0.2;
  const CLOUD_DRIFT = 3; // pixels per second
  const CLOUDS = 9;
  // What stands on the grass, in blocks from the shaft. Hand-placed, so the
  // yard looks lived in; further away scatterPlants takes over.
  const YARD = Object.freeze([
    { name: "hut", column: -7 }, { name: "bush", column: -3 }, { name: "pine", column: -10 }, { name: "tree", column: 6 }, { name: "bush", column: 8 }, { name: "pine", column: 11 },
  ]);
  const YARD_WIDTH = 13;
  const FOR_SALE_COLUMN = 3; // between the shaft and the tree, where nobody can miss it

  function drawSky(context, art, view, seconds, region) {
    if (view.y >= 0) {
      return; // completely underground
    }
    const bottom = Math.min(0, view.y + view.height);
    for (let band = 0; -(band * SKY_BAND) > view.y - SKY_BAND; band += 1) {
      const y = -(band + 1) * SKY_BAND;
      context.fillStyle = SKY[Math.max(0, SKY.length - 1 - band)];
      context.fillRect(view.x, y, view.width, SKY_BAND);
      const above = SKY[Math.max(0, SKY.length - 2 - band)];
      context.fillStyle = above;
      for (let x = Math.floor(view.x / 4) * 4; x < view.x + view.width; x += 4) {
        context.fillRect(x, y, 2, 2);
        context.fillRect(x + 2, y + 2, 2, 2);
      }
    }
    drawClouds(context, art, view, seconds);
    drawRow(context, art, regional("mountains", region), view, MOUNTAIN_SPEED, bottom === 0 ? 0 : bottom);
  }

  function drawClouds(context, art, view, seconds) {
    if (!art.ready("cloud")) {
      return;
    }
    const span = view.width + 240;
    for (let index = 0; index < CLOUDS; index += 1) {
      const start = scatter(index, 7) * 3 + seconds * CLOUD_DRIFT * (1 + (index % 3) * 0.4) - view.x * CLOUD_SPEED;
      const x = view.x - 120 + (((start % span) + span) % span);
      context.drawImage(art.images.cloud, Math.round(x), -90 - (scatter(index, 3) % 130));
    }
  }

  // A picture repeated sideways, standing on the ground line.
  function drawRow(context, art, name, view, speed, ground) {
    if (!art.ready(name)) {
      return;
    }
    const image = art.images[name];
    const shift = Math.round(view.x * (1 - speed)); // where the picture has moved to
    const first = Math.floor((view.x - shift) / image.width) * image.width + shift;
    for (let x = first; x < view.x + view.width; x += image.width) {
      context.drawImage(image, x, ground - image.height);
    }
  }

  // Trees and hut, behind the grass, and a sign once the mine may be sold. Call it before the
  // terrain is drawn.
  function drawYard(context, art, mine, view, forSale) {
    if (view.y >= 0) {
      return;
    }
    const middle = mine.shaft.left + 1;
    for (const { name, column } of YARD) {
      stand(context, art, regional(name, mine.region), (middle + column) * BLOCK);
    }
    if (forSale) {
      stand(context, art, "forSale", (middle + FOR_SALE_COLUMN) * BLOCK);
    }
    for (let column = Math.floor(view.x / BLOCK) - 3; column < (view.x + view.width) / BLOCK + 3; column += 1) {
      const pick = scatter(column, 91);
      if (Math.abs(column - middle) > YARD_WIDTH && pick < 380 && column % 2 === 0) {
        stand(context, art, regional(["pine", "tree", "bush", "bush"][pick % 4], mine.region), column * BLOCK);
      }
    }
  }

  function stand(context, art, name, middle) {
    if (art.ready(name)) {
      const image = art.images[name];
      context.drawImage(image, Math.round(middle - image.width / 2), 2 - image.height);
    }
  }

  // Its blades are the top 3 rows of the picture and stand above the ground. Grass hangs over the edge of every block of topsoil that is still there.
  function drawGrass(context, art, mine, view) {
    const name = regional("grass", mine.region);
    if (view.y > 16 || !art.ready(name)) {
      return;
    }
    for (let qx = Math.max(0, Math.floor(view.x / 16)); qx < Math.min(mine.columns * 2, (view.x + view.width) / 16); qx += 1) {
      if (mine.isSolid(qx, 0)) {
        context.drawImage(art.images[name], (qx % 4) * 16, 0, 16, 16, qx * 16, -3, 16, 16);
      }
    }
  }

  function drawHeadframe(context, art, mine) {
    if (art.ready("headframe")) {
      const { width, height } = art.images.headframe;
      context.drawImage(art.images.headframe, (mine.shaft.left + 1) * BLOCK - width / 2, -height);
    }
  }

  Object.assign(PocketMiner, { drawSky, drawYard, drawGrass, drawHeadframe });
})();
