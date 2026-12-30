"use strict";

// Decides what the glass in front of the picture bends (engine/glass.js): rings that run
// outwards from an explosion, a whirl where the doorknob is used, hot air over lava and
// sand, and a jolt when he is hurt. It only makes lists of numbers; it draws nothing, and
// the game goes on in the same way without it.
//
// Hot air never touches the miner himself, because a figure that wobbles looks like a
// mistake. The display in front of the mine is not bent either; see screen.over().
(() => {
  const { BLOCK, MOST_HEATS, MOST_WAVES, centreOf, decorIn } = PocketMiner;

  const RING_WIDTH = 24;
  const GLOW = 0.55; // how much bright things light up what is around them
  const HURT = Object.freeze({ seconds: 0.3, split: 3 });
  const LAVA_AIR = 44; // how high hot air rises over a pool, in pixels
  const DESERT_AIR = 96; // and over the sand
  const CALM_RADIUS = 34; // around the miner

  // A ring: `from` and `to` are its radius, `push` how many pixels it moves things outwards.
  const ring = ({ x, y }, to, push, seconds = 0.5) => ({ x, y, from: 0, to, push, twist: 0, seconds, age: 0 });
  // A whirl keeps its size and unwinds.
  const whirl = (x, y) => ({ x, y, from: 64, to: 64, push: 0, twist: 2.6, seconds: 0.55, age: 0 });

  // Only big moments, like the shaking of the picture in effects.js. Digging happens several
  // times a second and must stay calm.
  const REACTIONS = Object.freeze({
    blast: (event) => [ring(event, event.radius * 1.8 + 60, Math.min(14, 5 + event.radius / 14), 0.45 + event.radius / 500)],
    bang: (event) => [ring(event, 120, 7)],
    crater: (event) => [ring(event, 300, 14, 0.8)],
    bossLand: (event) => [ring(event, 130, 6)],
    stuntGo: (event) => (event.id === "shout" ? [ring(event, 260, 10, 0.7)] : []),
    stuntEnd: (event) => (event.id === "flop" || event.id === "punch" ? [ring(event, 110, 6, 0.4)] : []),
    // The Black Hole Cat: the ring runs inwards and pulls.
    suck: ({ x, y }) => [{ x, y, from: 140, to: 0, push: -10, twist: 0, seconds: 0.5, age: 0 }],
    teleport: ({ x, y, fromX, fromY }) => [whirl(fromX, fromY), whirl(x, y)],
  });

  // The pools of lava in view, each as one box of hot air: { x, y, width, height } in the
  // mine. A pool is several pieces of decoration beside each other.
  function lavaAir(mine, view) {
    const boxes = [];
    const pieces = [...decorIn(mine, view)].filter(({ kind, hot, column, row }) => kind === "pool" && hot && mine.hasSeen(column, row));
    for (const { column, row } of pieces.sort((a, b) => a.row - b.row || a.column - b.column)) {
      const [x, bottom] = [column * BLOCK, (row + 1) * BLOCK];
      const last = boxes.at(-1);
      if (last && last.y + last.height === bottom && last.x + last.width === x) {
        last.width += BLOCK;
      } else {
        boxes.push({ x, y: bottom - LAVA_AIR, width: BLOCK, height: LAVA_AIR });
      }
    }
    return boxes;
  }

  // Returns:
  //   react(events)      starts what these events of a shift cause
  //   update(seconds)    lets everything run on; not called during a break, so it stands still
  //   clear()            for a new shift
  //   look(shift, view)  what the glass has to bend now, see `look` in engine/glass.js.
  //                      `view` is the part of the mine in the picture, shaking included.
  function createLens() {
    let waves = [];
    let time = 0;
    let hurt = 0; // seconds left

    return {
      react(events) {
        for (const event of events) {
          waves.push(...(REACTIONS[event.type]?.(event) ?? []));
          if (event.type === "hurt") {
            hurt = HURT.seconds;
          }
        }
        waves = waves.slice(-MOST_WAVES); // the newest are the ones he looks at
      },

      update(seconds) {
        time += seconds;
        hurt = Math.max(0, hurt - seconds);
        waves.forEach((wave) => { wave.age += seconds; });
        waves = waves.filter(({ age, seconds: whole }) => age < whole);
      },

      clear() {
        waves = [];
        hurt = 0;
      },

      look({ mine, miner }, view) {
        const { x, y } = centreOf(miner);
        const desert = mine.region === "desert" && view.y < 0 ? [{ x: view.x - 20, y: -DESERT_AIR, width: view.width + 40, height: DESERT_AIR }] : [];
        return {
          waves: waves.map((wave) => {
            const share = wave.age / wave.seconds;
            const radius = wave.from + (wave.to - wave.from) * (1 - (1 - share) ** 2); // fast at first, like a real one
            return { x: wave.x - view.x, y: wave.y - view.y, radius, width: RING_WIDTH, push: wave.push * (1 - share), twist: wave.twist * (1 - share) ** 2 };
          }),
          heats: [...desert, ...lavaAir(mine, view)].slice(0, MOST_HEATS).map((box) => ({ ...box, x: box.x - view.x, y: box.y - view.y })),
          calm: { x: x - view.x, y: y - view.y, radius: CALM_RADIUS },
          time,
          split: Math.round((hurt / HURT.seconds) * HURT.split),
          glow: GLOW,
        };
      },
    };
  }

  Object.assign(PocketMiner, { createLens });
})();
