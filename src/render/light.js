"use strict";

// Darkness, the miner's lamp and other lights.
//
// One transparent picture is laid over the mine. Each of its cells covers 4x4
// pixels and is one of a few fixed shades, dithered in between, so the light
// looks drawn in the 16-bit style and not like a smooth modern gradient.
// Blocks the lamp has never reached stay black.
(() => {
  const { BLOCK } = PocketMiner;

  const CELL = 4;
  // How dark each step is, from full light to a place he only remembers.
  const SHADES = Object.freeze([0, 0.15, 0.3, 0.44, 0.56]);
  const REVEAL_PER_SECOND = 4; // new parts fade in instead of popping up
  const KNOWN_ROWS = 2; // right under the grass everything can be seen from above
  const DAYLIGHT_ROWS = 5; // sunlight reaches this deep below the grass
  // Ordered (Bayer) dither pattern: decides which cells take the darker shade.
  const DITHER = Object.freeze([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((value) => (value + 0.5) / 16));

  const clamp = (value) => Math.max(0, Math.min(1, value));

  function createLight() {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let image = null;
    let revealed = null; // per block, how far it has faded in (0 to 1)
    let revealedMine = null;

    function prepare(mine, columns, rows) {
      if (canvas.width !== columns || canvas.height !== rows || !image) {
        canvas.width = columns;
        canvas.height = rows;
        image = context.createImageData(columns, rows);
      }
      if (mine !== revealedMine) {
        revealedMine = mine;
        revealed = Float32Array.from(mine.seen);
      }
    }

    function fadeIn(mine, view, seconds) {
      const step = seconds * REVEAL_PER_SECOND;
      for (let row = Math.max(0, Math.floor(view.y / BLOCK) - 1); row <= Math.min(mine.rows - 1, (view.y + view.height) / BLOCK + 1); row += 1) {
        for (let column = Math.max(0, Math.floor(view.x / BLOCK) - 1); column <= Math.min(mine.columns - 1, (view.x + view.width) / BLOCK + 1); column += 1) {
          const index = mine.indexOf(column, row);
          revealed[index] = Math.min(mine.seen[index], revealed[index] + step);
        }
      }
    }

    // How well known a place is, blended between block centres for soft borders.
    function known(mine, x, y) {
      const column = x / BLOCK - 0.5;
      const row = y / BLOCK - 0.5;
      const left = Math.floor(column);
      const top = Math.floor(row);
      const at = (c, r) => (r < KNOWN_ROWS ? 1 : mine.inside(c, r) ? revealed[r * mine.columns + c] : 0);
      const across = column - left;
      const down = row - top;
      return (at(left, top) * (1 - across) + at(left + 1, top) * across) * (1 - down)
        + (at(left, top + 1) * (1 - across) + at(left + 1, top + 1) * across) * down;
    }

    return {
      // lights: [{ x, y, radius, aimX, aimY }]; an aim stretches the light that way.
      draw(target, { mine, view, lights, danger, seconds }) {
        const firstX = Math.floor(view.x / CELL) * CELL;
        const firstY = Math.floor(view.y / CELL) * CELL;
        const columns = Math.ceil(view.width / CELL) + 1;
        const rows = Math.ceil(view.height / CELL) + 1;
        prepare(mine, columns, rows);
        fadeIn(mine, view, seconds);
        const { data } = image;
        for (let row = 0; row < rows; row += 1) {
          const y = firstY + row * CELL + CELL / 2;
          const daylight = clamp(1 - y / (DAYLIGHT_ROWS * BLOCK));
          for (let column = 0; column < columns; column += 1) {
            const x = firstX + column * CELL + CELL / 2;
            const pattern = DITHER[((y / CELL) & 3) * 4 + ((x / CELL) & 3)];
            const offset = (row * columns + column) * 4;
            const familiar = y < 0 ? 1 : known(mine, x, y);
            if (familiar < 0.25 + pattern * 0.45) {
              data[offset] = 6; data[offset + 1] = 4; data[offset + 2] = 12; data[offset + 3] = 255;
              continue;
            }
            let brightness = daylight;
            for (const light of lights) {
              brightness = Math.max(brightness, brightnessFrom(light, x, y));
            }
            const step = (1 - brightness) * (SHADES.length - 1);
            const shade = SHADES[Math.min(SHADES.length - 1, Math.floor(step + pattern))];
            // Full light gets a breath of warm yellow; the siren reddens the dark.
            const lit = shade === 0 && daylight < 0.5;
            data[offset] = lit ? 255 : 8 + danger * 120;
            data[offset + 1] = lit ? 190 : 5;
            data[offset + 2] = lit ? 90 : 28 - danger * 12;
            data[offset + 3] = lit ? 11 : shade * 255;
          }
        }
        context.putImageData(image, 0, 0);
        target.drawImage(canvas, firstX, firstY, columns * CELL, rows * CELL);
      },
    };
  }

  // 1 near the light, falling to 0 at its radius.
  function brightnessFrom({ x: lightX, y: lightY, radius, aimX = 0, aimY = 0 }, x, y) {
    const dx = x - lightX;
    const dy = y - lightY;
    const distance = Math.hypot(dx, dy);
    if (distance > radius * 1.4) {
      return 0;
    }
    const ahead = distance > 0 ? Math.max(0, (dx * aimX + dy * aimY) / distance) : 0;
    const reach = radius * (1 + ahead * ahead * 0.4);
    return clamp((1 - distance / reach) * 2.2);
  }

  Object.assign(PocketMiner, { createLight });
})();
