"use strict";

// The two maps: a small one in the corner of the display and one that fills the
// screen. Both are the same picture of the mine, one pixel per block, enlarged
// by a whole number, so they can never disagree about a colour.
//
// Painting that picture means looking at every block of the mine, so it is only
// done a few times a second. In between, the moving marks (the miner and the
// lift) are drawn on top of the finished picture.
(() => {
  const { say } = PocketMiner;
  const { BLOCK, COLOURS, HINT_LINE, LAYERS, LIFT_STOPS, ORES, TITLE_STYLE, box, drawHints, drawPanel, drawText, regionOf, textWidth } = PocketMiner;

  const REFRESH_SECONDS = 0.25;
  const SKY = "#3f9bea";
  const GRASS = "#6fce3a";

  // Rock is darker than tunnels and ore is brighter than both, so the map also
  // reads without telling the colours apart.
  const MAP_COLOURS = Object.freeze({
    unseen: "#08070d", open: "#cfb98e", ladder: "#a8450f", shaft: "#f08c2a",
    rock0: "#76492d", rock1: "#465583", rock2: "#4e4258", rock3: "#5e2450",
    coal: "#979dbb", copper: "#ff8b45", tin: "#a9e0d4", iron: "#e0614a",
    silver: "#eef3ff", gold: "#ffd92e", ruby: "#ff3560", sapphire: "#4fb0ff",
    chest: "#ff4fd8", boss: "#a6f03c", sign: "#c58bff",
  });

  // The rock of the other regions, darker than its textures so that ore stands out.
  const MAP_ROCK = Object.freeze({
    desert: ["#7d5c32", "#5f461c", "#6a2430", "#45171d"],
    frozen: ["#40557c", "#25607a", "#303f6c", "#1a3644"],
    jungle: ["#5a4024", "#475746", "#1f5258", "#3a2266"],
  });
  const rockOnMap = (region, index) => MAP_ROCK[region]?.[index] ?? MAP_COLOURS[`rock${index}`];

  // He squeezes past half a block, so on the map such a block is already a tunnel.
  const OPEN_FROM = 2;
  const quartersLeft = (bits) => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1) + ((bits >> 3) & 1);

  // What the map shows for one block, as a name in MAP_COLOURS.
  function mapMark(mine, column, row) {
    const index = mine.indexOf(column, row);
    if (column >= mine.shaft.left && column < mine.shaft.left + mine.shaft.width && row < mine.shaftBottomRow()) {
      return "shaft"; // always shown: he knows where he came from
    }
    if (!mine.seen[index]) {
      return "unseen";
    }
    if (mine.ladders[index]) {
      return "ladder";
    }
    if (quartersLeft(mine.quarters[index]) <= OPEN_FROM) {
      return "open";
    }
    return mine.ores[index] ?? `rock${mine.rocks[index]}`;
  }

  // Picture data wants red, green, blue and alpha in one number, lowest first.
  function pack(color) {
    const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
    return ((255 << 24) | (blue << 16) | (green << 8) | red) >>> 0;
  }
  const packed = Object.fromEntries(Object.entries(MAP_COLOURS).map(([name, color]) => [name, pack(color)]));
  // One table per region, which differ only in their rock.
  const packedFor = Object.fromEntries(["grassland", ...Object.keys(MAP_ROCK)].map((region) => [region, { ...packed, ...Object.fromEntries(LAYERS.map((_, index) => [`rock${index}`, pack(rockOnMap(region, index))])) }]));

  // The picture last painted, and which mine and moment it belongs to.
  const painted = { canvas: null, data: null, mine: null, at: -Infinity, ores: new Set() };

  function mapPicture(mine, time) {
    if (painted.mine === mine && Math.abs(time - painted.at) < REFRESH_SECONDS) {
      return painted;
    }
    painted.canvas ??= document.createElement("canvas");
    const { canvas } = painted;
    const context = canvas.getContext("2d");
    if (!painted.data || canvas.width !== mine.columns || canvas.height !== mine.rows) {
      canvas.width = mine.columns;
      canvas.height = mine.rows;
      painted.data = context.createImageData(mine.columns, mine.rows);
    }
    const pixels = new Uint32Array(painted.data.data.buffer);
    painted.ores.clear();
    const colours = packedFor[mine.region];
    for (let row = 0; row < mine.rows; row += 1) {
      for (let column = 0; column < mine.columns; column += 1) {
        const mark = mapMark(mine, column, row);
        pixels[row * mine.columns + column] = colours[mark];
        if (ORES[mark]) {
          painted.ores.add(mark);
        }
      }
    }
    context.putImageData(painted.data, 0, 0);
    Object.assign(painted, { mine, at: time });
    return painted;
  }

  // Draws the part of the mine in `view` (in blocks) with its corner at x, y.
  // Rows above 0 are sky.
  function drawMapPart(context, shift, view, x, y, zoom, time) {
    const { mine, miner, lift } = shift;
    const { canvas } = mapPicture(mine, time);
    const skyRows = Math.max(0, -view.row);
    box(context, MAP_COLOURS.unseen, x, y, view.columns * zoom, view.rows * zoom);
    if (skyRows > 0) {
      box(context, SKY, x, y, view.columns * zoom, skyRows * zoom);
      box(context, GRASS, x, y + skyRows * zoom - 1, view.columns * zoom, 1);
    }
    const fromRow = view.row + skyRows;
    const rows = Math.min(view.rows - skyRows, mine.rows - fromRow);
    context.drawImage(canvas, view.column, fromRow, view.columns, rows, x, y + skyRows * zoom, view.columns * zoom, rows * zoom);

    // A mark one block big would be lost, so all of these are a little larger.
    const place = (worldX, worldY) => ({
      x: x + Math.floor((worldX / BLOCK - view.column) * zoom),
      y: y + Math.floor((worldY / BLOCK - view.row) * zoom),
    });
    const inView = (spot) => spot.x > x + 2 && spot.y > y + 2 && spot.x < x + view.columns * zoom - 4 && spot.y < y + view.rows * zoom - 4;
    for (const { position, size } of shift.entities.with("treasure")) {
      const x = position.x + size.width / 2;
      const y = position.y + size.height / 2;
      const spot = place(x, y);
      if (mine.seen[mine.indexOf(Math.floor(x / BLOCK), Math.floor(y / BLOCK))] && inView(spot)) {
        box(context, COLOURS.ink, spot.x - 2, spot.y - 2, 5, 5);
        box(context, MAP_COLOURS.chest, spot.x - 1, spot.y - 1, 3, 3);
      }
    }
    // A boss he has met is worth coming back for.
    for (const { position, size } of shift.entities.with("boss")) {
      const x = position.x + size.width / 2;
      const y = position.y + size.height / 2;
      const spot = place(x, y);
      if (mine.seen[mine.indexOf(Math.floor(x / BLOCK), Math.floor(y / BLOCK))] && inView(spot)) {
        box(context, COLOURS.ink, spot.x - 4, spot.y - 3, 8, 7);
        box(context, MAP_COLOURS.boss, spot.x - 3, spot.y - 2, 6, 5);
        box(context, COLOURS.ink, spot.x - 2, spot.y - 1, 1, 2);
        box(context, COLOURS.ink, spot.x + 1, spot.y - 1, 1, 2);
      }
    }
    if (mine.sign) {
      const spot = place(mine.sign.column * BLOCK + 16, mine.sign.row * BLOCK + 16);
      if (inView(spot)) {
        box(context, COLOURS.ink, spot.x - 3, spot.y - 4, 7, 8);
        box(context, MAP_COLOURS.sign, spot.x - 2, spot.y - 3, 5, 6);
        box(context, COLOURS.gold, spot.x + 1, spot.y, 1, 1); // a door with its knob
      }
    }
    const cage = place((mine.shaft.left + 1) * BLOCK, lift.floor - 1);
    if (inView(cage)) {
      box(context, COLOURS.ink, cage.x - zoom - 1, cage.y - zoom, zoom * 2 + 2, zoom + 3);
      box(context, "#ffffff", cage.x - zoom, cage.y - zoom + 1, zoom * 2, zoom + 1);
    }
    const him = place(miner.position.x + miner.size.width / 2, miner.position.y + miner.size.height / 2);
    if (inView(him)) {
      const lit = time % 0.6 < 0.36;
      box(context, COLOURS.ink, him.x - 3, him.y - 3, 6, 6);
      box(context, lit ? "#ffffff" : COLOURS.alarm, him.x - 2, him.y - 2, 4, 4);
    }
  }

  const clamp = (value, least, most) => Math.max(least, Math.min(most, value));

  const MINI_COLUMNS = 48;
  const MINI_ROWS = 32;
  const MINI_SKY_ROWS = 8; // how much sky the small map may show

  // The blocks around the miner, kept inside the mine at its edges.
  function miniMapView({ mine, miner }) {
    return {
      columns: MINI_COLUMNS, rows: MINI_ROWS,
      column: clamp(Math.floor(miner.position.x / BLOCK) - MINI_COLUMNS / 2, 0, mine.columns - MINI_COLUMNS),
      row: clamp(Math.floor(miner.position.y / BLOCK) - MINI_ROWS / 2, -MINI_SKY_ROWS, mine.rows - MINI_ROWS),
    };
  }

  const miniMapSize = (zoom) => ({ width: MINI_COLUMNS * zoom + 6, height: MINI_ROWS * zoom + 6 });

  function drawMiniMap(context, shift, x, y, zoom, time) {
    const { width, height } = miniMapSize(zoom);
    box(context, COLOURS.ink, x, y, width, height);
    box(context, COLOURS.wood, x + 1, y + 1, width - 2, height - 2);
    box(context, COLOURS.woodLight, x + 1, y + 1, width - 2, 1);
    box(context, COLOURS.ink, x + 2, y + 2, width - 4, height - 4);
    drawMapPart(context, shift, miniMapView(shift), x + 3, y + 3, zoom, time);
  }

  // --- The full map -----------------------------------------------------------

  const FULL_SKY_ROWS = 3;
  const LEAST_SIDE = 140; // room beside the map for layer names and lift stops
  const HEADER = 38; // the heading
  const FOOTER = 68; // the legend and the button to leave
  const FRAME = 10; // how far the wooden frame sticks out around the map

  const LEAST_ZOOM = 2; // smaller, a tunnel could not be seen from a sofa

  // The largest whole enlargement that leaves room for the writing around it.
  // If the whole mine does not fit in height, the part around `minerRow` is
  // shown: `row` is the first row of blocks in view and `rows` how many follow.
  function fullMapLayout(mine, width, height, minerRow = 0) {
    const all = mine.rows + FULL_SKY_ROWS;
    const room = height - HEADER - FOOTER - FRAME * 2;
    const zoom = Math.max(LEAST_ZOOM, Math.floor(Math.min((width - LEAST_SIDE * 2) / mine.columns, room / all)));
    const rows = Math.min(all, Math.floor(room / zoom));
    const row = clamp(minerRow - Math.floor(rows / 2), -FULL_SKY_ROWS, mine.rows - rows);
    const mapWidth = mine.columns * zoom;
    const mapHeight = rows * zoom;
    const spare = room - mapHeight;
    return { zoom, row, rows, x: Math.round((width - mapWidth) / 2), y: HEADER + FRAME + Math.floor(spare / 2), width: mapWidth, height: mapHeight };
  }

  function drawMapScreen(context, { session, art, device, time }) {
    const { width, height } = context.canvas;
    const { shift, economy } = session;
    const { mine, miner } = shift;
    const depth = Math.max(0, Math.floor((miner.position.y + miner.size.height) / BLOCK));
    const map = fullMapLayout(mine, width, height, depth);
    box(context, COLOURS.night, 0, 0, width, height);
    drawPanel(context, art, map.x - FRAME, map.y - FRAME, map.width + FRAME * 2, map.height + FRAME * 2);
    drawMapPart(context, shift, { column: 0, row: map.row, columns: mine.columns, rows: map.rows }, map.x, map.y, map.zoom, time);

    const rowY = (row) => map.y + (row - map.row) * map.zoom;
    const record = Math.max(economy.depthRecord, shift.deepestRow);
    drawText(context, say("map.title"), width / 2, map.y - FRAME - 28, { ...TITLE_STYLE, scale: 3, align: "center" });
    drawText(context, say("map.you", depth), 16, 14, { bold: true });
    drawText(context, say("map.record", record), width - 16, 14, { bold: true, align: "right", color: COLOURS.gold });
    drawLayerNames(context, mine, map, rowY);
    drawLiftStops(context, map, rowY, economy.levels.lift);
    if (record > map.row && record < map.row + map.rows) {
      drawRecordLine(context, map, rowY(record));
    }
    drawLegend(context, width, map.y + map.height + FRAME + 6);
    drawHints(context, [{ action: "map", text: say("hint.backToDigging") }], device, width / 2, height - HINT_LINE + 2, width);
  }

  // Each layer's name stands beside the top of its part of the map, with a line
  // in its colour down the side. Layers out of view are left out.
  function drawLayerNames(context, mine, map, rowY) {
    const right = map.x - FRAME - 10;
    const names = regionOf(mine).layers;
    LAYERS.forEach(({ toRow }, index) => {
      const fromRow = index ? LAYERS[index - 1].toRow : 0;
      const top = Math.max(map.y, rowY(fromRow));
      const bottom = Math.min(map.y + map.height, rowY(toRow));
      if (bottom - top < 34) {
        return; // no room for its two lines of text
      }
      box(context, rockOnMap(mine.region, index), right + 1, top + 1, 5, bottom - top - 2);
      drawText(context, names[index], right - 6, top + 4, { align: "right", bold: true });
      drawText(context, say("map.rows", fromRow, Number.isFinite(toRow) ? toRow : null), right - 6, top + 20, { align: "right", color: COLOURS.quiet });
    });
  }

  // Bought stops are gold and ticked off with a dot; the next ones are only a promise.
  function drawLiftStops(context, map, rowY, level) {
    const left = map.x + map.width + FRAME + 8;
    drawText(context, say("map.liftStops"), left, map.y - 8, { bold: true });
    LIFT_STOPS.forEach((row, index) => {
      const reached = index <= level;
      const y = rowY(row);
      if (y < map.y + 12 || y > map.y + map.height) {
        return; // out of view, or under the heading
      }
      box(context, reached ? COLOURS.gold : "#4b4866", left, y, reached ? 10 : 6, 2);
      drawText(context, index === level ? say("map.now", row) : `${row} m`, left + 15, y - 4, { color: reached ? COLOURS.gold : COLOURS.quiet });
    });
  }

  function drawRecordLine(context, map, y) {
    for (let x = map.x; x < map.x + map.width; x += 8) {
      box(context, COLOURS.gold, x, y, 4, 1);
    }
  }

  const PLACES = 5; // entries of the legend that are not ore

  // Only ore he has seen is named; the rest is something to look forward to.
  function drawLegend(context, width, y) {
    const entries = [
      ["open", say("map.tunnel")], ["ladder", say("map.ladder")], ["shaft", say("map.shaft")], ["chest", say("map.chest")], ["boss", say("map.boss")],
      ...Object.keys(ORES).map((ore) => (painted.ores.has(ore) ? [ore, say("map.ore", ore)] : ["unseen", "???"])),
    ];
    const gap = 14;
    const sizeOf = (label) => 16 + textWidth(label) + gap; // the coloured square, its name and a gap
    // Places in the mine on the first line, ores on the second.
    [entries.slice(0, PLACES), entries.slice(PLACES)].forEach((line, index) => {
      let x = Math.round((width - line.reduce((sum, [, label]) => sum + sizeOf(label), -gap)) / 2);
      const top = y + index * 17;
      for (const [mark, label] of line) {
        box(context, COLOURS.text, x, top - 1, 12, 12);
        box(context, MAP_COLOURS[mark], x + 1, top, 10, 10);
        drawText(context, label, x + 16, top);
        x += sizeOf(label);
      }
    });
  }

  Object.assign(PocketMiner, { MAP_COLOURS, mapMark, rockOnMap, miniMapView, miniMapSize, fullMapLayout, drawMiniMap, drawMapScreen });
})();
