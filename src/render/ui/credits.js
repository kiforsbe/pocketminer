"use strict";

// Draws the credits: they roll up in front of a cave wall that gets deeper as they go, and
// everybody in the cast is there in person, at his real size. Who is in them and where each
// block lies is decided in src/game/credits.js; nothing here changes anything.
(() => {
  const { say } = PocketMiner;
  const {
    COLOURS, CREDITS_ROLL, TITLE_STYLE, box, drawBeam, drawButton, drawHints, drawText,
  } = PocketMiner;

  const STAGE = 190; // from the middle of the picture to the middle of a figure
  const WORDS = 34; // the words beside him begin this far on his side of the middle
  const FLOOR = 10; // height of the beam he stands on
  const ROW = 18; // the same as in src/game/credits.js
  const STRIP = 36; // the lower edge with the buttons

  // --- The cast ---------------------------------------------------------------

  // characters.js is loaded after the screens, so its function is looked up when it is needed.
  function stamp(context, art, name, width, height, frame, x, y, flip) {
    if (art.ready(name)) {
      PocketMiner.drawCell(context, art.images[name], width, height, frame, Math.round(x), Math.round(y), flip);
    }
  }

  // To and fro on his beam: how far from its middle he is, how far he has walked in all, and
  // whether he is on the way back.
  function pacing(time, speed, reach) {
    const walked = time * speed;
    const along = walked % (reach * 4);
    return { x: along < reach * 2 ? along - reach : reach * 3 - along, walked, back: along >= reach * 2 };
  }

  // Every figure gets { x, floor, flip, time, going }: the middle and the soles of his
  // feet, whether he should look to the left, seconds for his movements, and in a parade the
  // pixels he has gone. Without `going` he stands on his own beam and may walk about on it.
  const FIGURES = {
    miner: (context, art, stage) => drawWalker(context, art, "minerWalk", stage),
    bare: (context, art, stage) => drawWalker(context, art, "minerWalkBare", stage),
    mole(context, art, { x, floor, flip, time }) {
      const talking = time % 5 < 2 && Math.floor(time * 7) % 2;
      const row = time % 9 > 7.5 ? 3 : time % 4 > 3.6 ? 1 : 0; // a wave, a twitching nose
      stamp(context, art, "shopkeeperBig", 160, 144, row * 2 + (talking ? 1 : 0), x - 80, floor - 32 - 144 + 4, flip);
      drawCounter(context, art, x, floor);
    },
    agent(context, art, { x, floor, flip, time }) {
      const talking = time % 4 < 2.4 && Math.floor(time * 7) % 2;
      const row = time % 8 > 6 ? 3 : time % 5 > 4.4 ? 1 : 0; // he thinks of money, he winks
      stamp(context, art, "agent", 240, 216, row * 2 + (talking ? 1 : 0), x - 120, floor - 32 - 216 + 4, flip);
      drawCounter(context, art, x, floor);
    },
    bailiff(context, art, { x, floor, flip, time }) {
      stamp(context, art, "bailiff", 40, 56, 0, x - 20, floor - 62 + Math.sin(time * 2.4) * 4, flip);
    },
    gary: (context, art, stage) => drawBoss(context, art, 0, Math.floor(stage.time * 2.5) % 2, stage),
    dad(context, art, stage) {
      drawBoss(context, art, 1, 5, stage);
      const nose = stage.x + (stage.flip ? -48 : 48);
      for (let mark = 0; mark < 3; mark += 1) {
        const age = (stage.time * 0.5 + mark / 3) % 1;
        drawText(context, "z", Math.round(nose + mark * 5), Math.round(stage.floor - 74 - age * 24), { color: "#cfe0ff" });
      }
    },
    mum: (context, art, stage) => drawBoss(context, art, 2, stage.time % 5 > 4 ? 3 : 2, stage), // crouch and leap
    grandma: (context, art, stage) => drawBoss(context, art, 3, Math.floor(stage.time * 1.6) % 2, stage),
    kevin(context, art, { x, floor, flip, time }) {
      stamp(context, art, "kevin", 32, 32, time % 6 > 5 ? 3 : Math.floor(time * 16) % 2, x - 16, floor - 46 + Math.sin(time * 5) * 3, flip);
    },
    dolly(context, art, { x, floor, flip, time, going }) {
      const pace = pacing(time, 26, 52);
      const walked = going ?? pace.walked;
      const grazing = going === undefined && time % 7 > 5;
      stamp(context, art, "dolly", 48, 40, grazing ? 7 + (Math.floor(time * 1.4) % 2) : Math.floor(walked / 7) % 4, x - 24 + (going === undefined ? pace.x : 0), floor - 39, going === undefined ? pace.back : flip);
    },
    grub(context, art, { x, floor, flip, time, going }) {
      const pace = pacing(time, 14, 44);
      stamp(context, art, "grub", 48, 32, Math.floor((going ?? pace.walked) / 5) % 4, x - 24 + (going === undefined ? pace.x : 0), floor - 31, going === undefined ? pace.back : flip);
    },
    // He hangs from a beam of his own and opens one eye now and then.
    bat(context, art, { x, floor, flip, time }) {
      drawBeam(context, x - 40, floor - 52, 80, 8);
      stamp(context, art, "bat", 32, 24, time % 6 > 4.8 ? 1 : 0, x - 16, floor - 44, flip);
    },
    // The first four kinds of the sheet, each a little out of step with the others.
    crowd(context, art, { x, floor, flip, time }) {
      for (let kind = 0; kind < 4; kind += 1) {
        const hop = kind === 0 ? Math.abs(Math.sin(time * 5)) * 4 : 0;
        stamp(context, art, "critters", 24, 16, kind * 4 + (Math.floor(time * 3 + kind * 0.6) % 2), x - 66 + kind * 36, floor - 15 - hop, flip);
      }
    },
    lift(context, art, { x, floor, time }) {
      const up = Math.round((1 - Math.cos(time * 1.3)) * 14);
      box(context, COLOURS.ink, x - 2, floor - 92, 4, 32 - up);
      box(context, COLOURS.metal, x - 1, floor - 92, 2, 32 - up);
      if (art.ready("lift")) {
        context.drawImage(art.images.lift, x - 32, floor - 62 - up);
      }
    },
  };

  function drawWalker(context, art, sheet, { x, floor, flip, time, going }) {
    const pace = pacing(time, 46, 52);
    const alone = going === undefined;
    stamp(context, art, sheet, 32, 40, Math.floor((going ?? pace.walked) / 7) % 6, x - 16 + (alone ? pace.x : 0), floor - 40, alone ? pace.back : flip);
  }

  const drawBoss = (context, art, row, frame, { x, floor, flip }) => stamp(context, art, "boss", 144, 108, row * 6 + frame, x - 72, floor - 107, flip);

  // Those who are only painted down to the waist stand behind three pieces of counter.
  function drawCounter(context, art, x, floor) {
    if (art.ready("counter")) {
      [-96, -32, 32].forEach((left) => context.drawImage(art.images.counter, x + left, floor - 32));
    }
  }

  // --- The blocks -------------------------------------------------------------

  // Each gets the block, the y of its top in the picture, and the view with the middle.
  const BLOCKS = {
    logo(context, { text, below }, y, { middle }) {
      drawText(context, text, middle, y, { ...TITLE_STYLE, scale: 4, align: "center" });
      drawText(context, below, middle, y + 42, { align: "center" });
    },
    heading: (context, { text }, y, { middle }) => drawText(context, text, middle, y + 6, { ...TITLE_STYLE, scale: 3, align: "center" }),
    role(context, { job, names }, y, { middle }) {
      drawText(context, job, middle - 12, y, { align: "right", color: COLOURS.quiet });
      names.forEach((name, index) => drawText(context, name, middle + 12, y + index * ROW, { bold: true }));
    },
    line: (context, { text }, y, { middle }) => drawText(context, text, middle, y, { align: "center" }),
    song(context, { title, maker }, y, { middle }) {
      drawText(context, title, middle, y, { align: "center", bold: true, color: COLOURS.gold });
      drawText(context, say("credits.performed", maker), middle, y + ROW, { align: "center", color: COLOURS.quiet });
    },
    cast(context, { figure, tall, name, as, notes, onRight }, y, { art, middle, time }) {
      const side = onRight ? 1 : -1;
      const x = middle + side * STAGE;
      const floor = y + 6 + tall;
      drawBeam(context, x - 96, floor, 192, FLOOR);
      FIGURES[figure](context, art, { x, floor, flip: onRight, time });
      const style = { align: onRight ? "right" : "left" };
      const words = middle + side * WORDS;
      let top = y + 6 + Math.round((tall - 34 - notes.length * ROW) / 2);
      drawText(context, name, words, top, { ...TITLE_STYLE, ...style, scale: 2 });
      drawText(context, as, words, top + 20, { ...style, color: COLOURS.good });
      top += 20 + ROW;
      notes.forEach((note, index) => drawText(context, note, words, top + index * ROW, style));
    },
    // They need the whole width and come round again and again.
    parade(context, { figures }, y, { art, width, time }) {
      const floor = y + 76;
      drawBeam(context, 0, floor, width, FLOOR);
      const spacing = 74;
      const going = time * 80;
      const round = width + spacing * (figures.length + 1);
      const place = (going % round) - spacing / 2;
      figures.forEach((figure, index) => FIGURES[figure](context, art, { x: Math.round(place - index * spacing), floor, flip: false, time: time + index * 0.3, going: going + index * 11 }));
    },
    gap() {},
  };

  // Who stands on the left and who on the right, taking turns.
  const ROLL = CREDITS_ROLL.map((block, index) => Object.assign(block, { onRight: CREDITS_ROLL.slice(0, index).filter(({ kind }) => kind === "cast").length % 2 === 1 }));

  // --- The cave behind them ---------------------------------------------------

  const WALL_TILE = 128;
  const TILES_PER_LAYER = 5; // then a beam with lanterns, and other rock below it
  const WALL_SPEED = 0.5; // the wall is further away, so it passes more slowly
  const LAYERS_PAINTED = 4;

  function drawCave(context, art, scroll, width, height) {
    box(context, COLOURS.night, 0, 0, width, height);
    const from = Math.floor(scroll * WALL_SPEED);
    for (let row = Math.floor(from / WALL_TILE); row * WALL_TILE - from < height; row += 1) {
      const layer = Math.min(LAYERS_PAINTED - 1, Math.floor(row / TILES_PER_LAYER));
      for (let x = 0; art.ready("wall") && x < width; x += WALL_TILE) {
        context.drawImage(art.images.wall, 0, layer * WALL_TILE, WALL_TILE, WALL_TILE, x, row * WALL_TILE - from, WALL_TILE, WALL_TILE);
      }
    }
    for (let layer = 1; layer < LAYERS_PAINTED; layer += 1) {
      const y = layer * TILES_PER_LAYER * WALL_TILE - from;
      drawBeam(context, -2, y - 6, width + 4, 12);
      if (art.ready("lantern")) {
        [40, width - 56].forEach((x) => context.drawImage(art.images.lantern, x, y + 4));
      }
    }
    box(context, "rgba(8, 5, 18, 0.42)", 0, 0, width, height); // last, so the beams stay behind the words
  }

  const HINTS = [["ride", "hint.scroll"], ["confirm", "hint.faster"], ["back", "hint.leave"]];

  // The whole screen. The roll has whole pixels, or its letters would swim.
  function drawCredits(context, view) {
    const { art, device, items, session, time, width, height } = view;
    const top = height - Math.floor(session.credits.scroll);
    drawCave(context, art, session.credits.scroll, width, height);
    for (const block of ROLL) {
      const y = top + block.y;
      if (y < height && y + block.height > -20) { // a little more, for letters that hang down
        BLOCKS[block.kind](context, block, y, { art, width, time, middle: Math.round(width / 2) });
      }
    }
    box(context, "#0a0714", 0, height - STRIP, width, STRIP);
    box(context, COLOURS.ink, 0, height - STRIP - 1, width, 1);
    drawHints(context, HINTS.map(([action, key]) => ({ action, text: say(key) })), device, width / 2, height - 27, width);
    if (device !== "gamepad") {
      items.forEach((item) => drawButton(context, item, { selected: false, time })); // for the mouse
    }
  }

  Object.assign(PocketMiner, { drawCredits });
})();
