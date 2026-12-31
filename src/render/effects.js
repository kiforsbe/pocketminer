"use strict";

// Short-lived things that make actions feel good: flying chips, dust, sparks,
// floating words and screen shake. They are started by the events of a shift
// and have no influence on the game itself.
(() => {
  const { CHIPS_PER_DIAMOND, ORES, centreOf, drawLump, formatCount, formatMoney, oreValue, rockColours } = PocketMiner;

  const MOST_PARTICLES = 420; // enough for a wild moment, cheap enough for old laptops
  const GRAVITY = 620;
  const SHAKE_FADE = 14; // pixels of shake lost per second
  const TEXT_SECONDS = 1.1;
  const DIAMOND = "#a8f0ff";
  const JOIN_SECONDS = 0.55; // pickups within this time share one floating number
  const ORE_COLOURS = Object.freeze({
    coal: "#8fa0b8", copper: "#ff9a4d", tin: "#b8d8d8", iron: "#e08a6a", silver: "#e8f2ff", gold: "#ffdf5a", ruby: "#ff5a6e", sapphire: "#5ab4ff",
  });

  const PUFF = Object.freeze({ size: 64, frames: 6, seconds: 0.07, apart: 26, most: 70 });
  const BOOMS = Object.freeze({ dynamite: "BANG!", dolly: "BAAA-BOOM!", gum: "SPLAT!", melon: "JUICY!", big: "KA-BOOOOM!" });
  const BAAS = Object.freeze(["baa", "baa?", "meh", "baa!"]);
  const KNOCKS = Object.freeze(["Knock knock!", "Wrong floor?", "Excuse me!", "Ta-daa!"]);
  const HOT = Object.freeze(["Hot!", "Ow!", "Hot hot hot!", "Toes!"]);
  const OUCH = Object.freeze({ rock: "Bonk!", boss: "Oof!", lava: "Hot!", rudeFlower: "Ouch!", notAChest: "It bit you!", previousOwner: "Brrr!" });
  const BLOBS = Object.freeze(["blob", "blop", "splorp", "blob!", "squelch"]);
  const BANGS = Object.freeze(["BOOM!", "KABLAM!", "Oops.", "Thanks, Grandma!"]);
  // What he yells, by skill.
  const SHOUTS = Object.freeze({ flop: "GERONIMO!", punch: "METEOR... PUNCH!", shout: "GET OFF MY ORE!", drill: "BRRRRRRR!" });

  function createEffects() {
    let particles = [];
    let texts = [];
    let puffs = []; // the clouds of an explosion: { x, y, age: below 0 while it waits its turn }
    let shake = 0;
    const between = (low, high) => low + Math.random() * (high - low);

    function throwBits(x, y, { count, colours, speed = 90, size = 3, life = 0.6, up = 40, gravity = GRAVITY, spread = 6 }) {
      for (let index = 0; index < count && particles.length < MOST_PARTICLES; index += 1) {
        const angle = Math.random() * Math.PI * 2;
        const force = speed * between(0.3, 1);
        particles.push({
          x: x + between(-spread, spread), y: y + between(-spread, spread),
          vx: Math.cos(angle) * force, vy: Math.sin(angle) * force - up,
          gravity, size: Math.max(1, Math.round(size * between(0.6, 1.3))),
          age: 0, life: life * between(0.6, 1.2), colour: colours[index % colours.length],
        });
      }
    }

    const dust = (x, y, count) => throwBits(x, y, { count, colours: ["#b9a184", "#8f7a62"], speed: 34, up: 12, gravity: -20, life: 0.45, size: 3, spread: 7 });

    // `loud` words are big: only for moments worth shouting about.
    function write(x, y, text, colour, { key = null, loud = false } = {}) {
      const joined = key && texts.find((other) => other.key === key && other.age < JOIN_SECONDS);
      if (joined) {
        Object.assign(joined, { x, y, text: text(joined.count += 1), age: 0 });
        return;
      }
      texts.push({ x, y, colour, key, loud, count: 1, text: typeof text === "function" ? text(1) : text, age: 0 });
    }

    // What each event looks like. Events without an entry show nothing. Only rare, big
    // moments shake the picture: digging happens several times a second, and shaking
    // along with it makes the whole screen restless.
    const REACTIONS = {
      hit({ x, y, rock }, { mine }) {
        throwBits(x, y, { count: 3, colours: ["#fff3c4", rockColours(mine.region, rock)[2]], speed: 110, size: 2, life: 0.25 });
      },
      break({ x, y, rock, ore }, { mine }) {
        throwBits(x, y, { count: 9, colours: rockColours(mine.region, rock), speed: 100, size: 4, life: 0.7 });
        dust(x, y, 3);
        if (ore) {
          throwBits(x, y, { count: 5, colours: [ORE_COLOURS[ore], "#ffffff"], speed: 120, size: 2, life: 0.5 });
        }
      },
      collect({ x, y, ore }) {
        throwBits(x, y, { count: 4, colours: [ORE_COLOURS[ore], "#ffffff"], speed: 55, size: 2, life: 0.35, gravity: 0, up: 0 });
        write(x, y - 26, (count) => `+${count} ${ORES[ore].label}`, ORE_COLOURS[ore], { key: ore });
      },
      deliver({ ore }, { miner, lift, economy }) {
        const x = centreOf(miner).x;
        particles.push({ x, y: miner.position.y + 12, vx: between(-40, 40), vy: -120, gravity: GRAVITY, age: 0, life: 0.42, lump: ore, look: Math.floor(Math.random() * 4) });
        const worth = oreValue(economy, ore);
        write(x, lift.floor - 62, (count) => `+${formatMoney(Math.round(count * worth))}`, "#ffe27a", { key: `sold ${ore}` });
      },
      // A nugget shoots out of the bag towards the lift, with a puff behind it.
      tube({ ore }, { miner, lift, mine }) {
        const { x, y } = centreOf(miner);
        const [dx, dy] = [(mine.shaft.left + 1) * 32 - x, lift.floor - 20 - y];
        const far = Math.max(1, Math.hypot(dx, dy));
        particles.push({ x, y: y - 8, vx: (dx / far) * 420, vy: (dy / far) * 420, gravity: 0, age: 0, life: Math.min(0.5, far / 420), lump: ore, look: Math.floor(Math.random() * 4) });
        throwBits(x, y - 8, { count: 5, colours: ["#ffffff", "#cfe6ff"], speed: 45, size: 3, life: 0.35, gravity: 0, up: 10 });
      },
      ladder: ({ x, y }) => throwBits(x, y, { count: 4, colours: ["#d79a55", "#8a5a30"], speed: 50, size: 2, life: 0.3 }),
      creditLadder: ({ x, y, price }) => write(x, y - 20, `+${formatMoney(price)} debt`, "#ff7a6a"),
      jump: (_, { miner }) => dust(centreOf(miner).x, miner.position.y + miner.size.height, 3),
      land({ x, y }) {
        dust(x, y - 2, 7);
      },
      grubBite: ({ x, y }) => throwBits(x, y, { count: 5, colours: ["#c9a06a", "#ffdf5a"], speed: 50, size: 2 }),
      grubHit: ({ x, y }) => throwBits(x, y, { count: 6, colours: ["#ffe9b8", "#e0a96a"], speed: 90, size: 2 }),
      grubPop({ x, y }) {
        throwBits(x, y, { count: 24, colours: ["#ffe9b8", "#ffd84a", "#e84a4a", "#ffffff"], speed: 170, size: 4, life: 0.8 });
        write(x, y - 18, "POP!", "#ffd84a", { loud: true });
        shake = Math.max(shake, 3);
      },
      chestHit: ({ x, y }) => throwBits(x, y, { count: 7, colours: ["#d79a55", "#8a5a30", "#fff3c4"], speed: 90, size: 2, life: 0.4 }),
      chestOpen({ x, y, kind, diamonds }) {
        const gold = kind === "gold";
        throwBits(x, y, { count: 14, colours: ["#d79a55", "#8a5a30", "#5b3a1e"], speed: 140, size: 4, life: 0.8 });
        throwBits(x, y, { count: gold ? 50 : 22, colours: ["#ffd84a", "#fff3c4", "#ffffff"], speed: gold ? 190 : 130, size: 3, life: 1.1, gravity: 180 });
        write(x, y - 22, gold ? `+${diamonds} diamond!` : "Finders keepers!", gold ? DIAMOND : "#ffd84a", { loud: true });
        shake = Math.max(shake, gold ? 4 : 2);
      },
      stuntGo({ x, y, id }) {
        const fire = id === "shout" ? ["#ffffff", "#9fe8ff", "#4fb0ff"] : ["#ffffff", "#ffe27a", "#ff9a2e", "#e0451e"];
        throwBits(x, y, { count: 40, colours: fire, speed: 220, size: 4, life: 0.6, gravity: 0, up: 0 });
        write(x, y - 30, SHOUTS[id], "#ffd84a", { loud: true });
        shake = Math.max(shake, id === "drill" ? 2 : 5);
      },
      stuntEnd: ({ x, y, id }) => {
        if (id === "flop" || id === "punch") {
          dust(x, y + 10, 16);
          shake = Math.max(shake, 4);
        }
      },
      bonk({ x, y }) {
        throwBits(x, y, { count: 16, colours: ["#ffd84a", "#ffffff"], speed: 150, size: 3, life: 0.5 });
        write(x, y - 24, "CLONK!", "#ffb36a", { loud: true });
        shake = Math.max(shake, 4);
      },
      fuse: ({ x, y }) => throwBits(x, y, { count: 8, colours: ["#ffffff", "#ffd84a", "#ff7a2e"], speed: 70, size: 2, life: 0.25, gravity: 0 }),
      // The clouds keep their size, whatever the blast; a bigger one gets more of them,
      // spreading from the middle.
      blast({ x, y, radius, kind }) {
        const count = Math.max(1, Math.round((radius / PUFF.apart) ** 2 * 1.3));
        for (let index = 0; index < count && puffs.length < PUFF.most; index += 1) {
          const away = Math.sqrt(index / count) * (radius - 14);
          const angle = index * 2.4; // the golden angle spreads them evenly
          puffs.push({ x: x + Math.cos(angle) * away, y: y + Math.sin(angle) * away, age: -away / 700, main: index === 0, reach: radius });
        }
        throwBits(x, y, { count: Math.min(60, 14 + count * 4), colours: ["#ffffff", "#ffe27a", "#ff9a2e", "#e0451e", "#4a3a44"], speed: 130 + radius, size: 4, life: 0.6, gravity: 160, spread: 14 });
        if (BOOMS[kind]) {
          write(x, y - 24, BOOMS[kind], "#ffb04a", { loud: kind === "dolly" || kind === "big" });
        }
        shake = Math.max(shake, Math.min(9, 2 + radius / 26));
      },
      noBombs: ({ x, y }) => write(x, y - 40, "Out of bombs. Until tomorrow.", "#ffb09a"),
      baa: ({ x, y }) => write(x, y - 18, BAAS[Math.floor(Math.random() * BAAS.length)], "#ffffff"),
      puffed: ({ x, y }) => write(x, y - 18, "...uh oh.", "#ffe27a"),
      wildDolly: ({ x, y }) => write(x, y - 60, "A sheep?!", "#ffffff", { loud: true }),
      bang({ x, y }) {
        throwBits(x, y, { count: 34, colours: ["#ffffff", "#ffe27a", "#ff9a2e", "#e0451e", "#4a3a44"], speed: 230, size: 5, life: 0.5, gravity: 60, spread: 14 });
        write(x, y - 20, BANGS[Math.floor(Math.random() * BANGS.length)], "#ff9a2e");
        shake = Math.max(shake, 4);
      },
      pop: ({ x, y }) => throwBits(x, y, { count: 12, colours: ["#ffffff", "#ffe27a", "#ff9a2e", "#e0451e"], speed: 170, size: 4, life: 0.4, gravity: 60 }),
      crater({ x, y }) {
        throwBits(x, y, { count: 90, colours: ["#ffffff", "#ffe27a", "#ff9a2e", "#e0451e", "#5d4c40"], speed: 330, size: 5, life: 0.9, up: 160, spread: 40 });
        write(x, y - 40, "METEOR!", "#ff9a2e");
        shake = Math.max(shake, 8);
      },
      suck({ x, y }) {
        // Bits fly inwards: they start on a ring and head for the middle.
        for (let bit = 0; bit < 50 && particles.length < MOST_PARTICLES; bit += 1) {
          const angle = Math.random() * Math.PI * 2;
          const far = between(60, 130);
          particles.push({ x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far, vx: -Math.cos(angle) * far * 2.2, vy: -Math.sin(angle) * far * 2.2, gravity: 0, size: 3, age: 0, life: 0.45, colour: ["#7a3fc0", "#c9a8ff", "#2a1450"][bit % 3] });
        }
        write(x, y - 40, "SLURP!", "#c9a8ff");
      },
      hurt({ x, y, by, left }) {
        throwBits(x, y, { count: 12, colours: ["#ff4a5e", "#ffb0b8", "#ffffff"], speed: 130, size: 3, life: 0.6, up: 50 });
        write(x, y - 30, left === 1 ? "One heart left!" : OUCH[by] ?? "Ouch!", "#ff8a8a", { loud: left === 1 });
        shake = Math.max(shake, 5);
      },
      faint: ({ x, y }) => write(x, y - 46, "Out cold", "#ffe27a", { loud: true }),
      find({ x, y, label, money, heals }) {
        throwBits(x, y, { count: 10, colours: ["#ffd84a", "#fff3c4", "#ffffff"], speed: 90, size: 2, life: 0.6, up: 40 });
        write(x, y - 24, label, "#ffe9b8");
        write(x, y - 38, heals ? "+1 heart" : `+${formatMoney(money)}`, heals ? "#ff8a9a" : "#8df25a", { loud: true });
      },
      creak: ({ x, y }) => { dust(x, y, 4); write(x, y - 40, "Creak...", "#e0c090"); },
      boardsBreak({ x, y }) {
        throwBits(x, y, { count: 18, colours: ["#a8784a", "#6b4526", "#3c2412"], speed: 120, size: 4, life: 0.8 });
        write(x, y - 44, "CRACK!", "#ffb36a", { loud: true });
        shake = Math.max(shake, 3);
      },
      click: ({ x, y }) => write(x, y - 40, "Click...", "#ffb36a"),
      spores({ x, y }) {
        throwBits(x, y - 14, { count: 46, colours: ["#c8f06a", "#8fbf3a", "#e8ffb0"], speed: 95, size: 2, life: 1.6, gravity: -14, spread: 10 });
        write(x, y - 46, "Pfffft!", "#c8f06a", { loud: true });
      },
      snap({ x, y }) {
        throwBits(x, y - 4, { count: 9, colours: ["#ffffff", "#c8ccd8", "#8a4a2a"], speed: 120, size: 2, life: 0.4 });
        write(x, y - 40, "SNAP! Jump to get out!", "#ffb36a");
        shake = Math.max(shake, 3);
      },
      hatOn: ({ x, y }) => write(x, y - 40, "Jump to shake it off!", "#c8f06a"),
      hatOff: ({ x, y, shaken }) => write(x, y - 24, shaken ? "Shaken off!" : "It let go.", "#c8f06a"),
      splat: ({ x, y }) => { throwBits(x, y, { count: 8, colours: ["#8fd84a", "#c8f59a"], speed: 70, size: 2, life: 0.4 }); },
      ratSees: ({ x, y }) => write(x, y - 20, "!", "#ffd84a", { loud: true }),
      robbed: ({ x, y, count }) => write(x, y - 26, `It has ${count} of your ore! After it!`, "#ff7a6a"),
      ratGone: ({ x, y, count }) => { dust(x, y, 10); write(x, y - 22, count ? "It got away with your ore" : "Gone", "#ff9a8a"); },
      deepBreath: ({ x, y }) => write(x, y - 26, "Hhhhh...", "#ff9ad0"),
      seedBursts: ({ x, y }) => throwBits(x, y, { count: 6, colours: ["#c8a05a", "#7a5a2a"], speed: 70, size: 2, life: 0.35 }),
      swat: ({ x, y }) => { throwBits(x, y, { count: 8, colours: ["#ffffff", "#c8a05a"], speed: 130, size: 2, life: 0.35 }); write(x, y - 18, "Swatted!", "#ffe27a"); },
      chestWakes: ({ x, y }) => write(x, y - 26, "That is no chest!", "#ff7a6a", { loud: true }),
      haunts: ({ x, y }) => write(x, y - 36, "My mine...", "#bfeaff"),
      boo: ({ x, y }) => write(x, y - 36, "Boo!", "#bfeaff", { loud: true }),
      monsterHit: ({ x, y }) => throwBits(x, y, { count: 7, colours: ["#ffffff", "#ffd84a"], speed: 100, size: 2, life: 0.35 }),
      monsterDown({ x, y, count }) {
        throwBits(x, y, { count: 26, colours: ["#ffffff", "#ffd84a", "#ff9ad0", "#8fd84a"], speed: 170, size: 3, life: 0.8 });
        write(x, y - 24, count ? "Thief!" : "Got it!", "#ffd84a", { loud: true });
        shake = Math.max(shake, 3);
      },
      squish({ x, y, count }) {
        throwBits(x, y - 2, { count: 9, colours: ["#8fd84a", "#c8f59a", "#5a9a2e"], speed: 80, size: 2, life: 0.45, up: 50 });
        write(x, y - 34, count % 10 === 0 ? `${count} blobs!` : BLOBS[count % BLOBS.length], "#b8f58a");
      },
      unsquish: ({ x, y }) => write(x, y - 16, "...rude.", "#b8f58a"),
      batWakes: ({ x, y }) => dust(x, y, 3),
      hotFeet({ x, y }) {
        throwBits(x, y - 2, { count: 7, colours: ["#ffe27a", "#ff9a2e", "#e0481a"], speed: 90, size: 2, life: 0.5, up: 60 });
        write(x, y - 40, HOT[Math.floor(Math.random() * HOT.length)], "#ffb04a");
      },
      teleport({ x, y, fromX, fromY, home }) {
        for (const [px, py] of [[fromX, fromY], [x, y]]) {
          throwBits(px, py, { count: 18, colours: ["#c58bff", "#8a5ae0", "#ffe27a", "#ffffff"], speed: 130, size: 2, life: 0.5, up: 20 });
        }
        write(x, y - 34, home ? "Ding! Lift." : KNOCKS[Math.floor(Math.random() * KNOCKS.length)], "#dcb8ff");
      },
      signUp: ({ x, y }) => {
        dust(x, y, 8);
        write(x, y - 50, "Here!", "#dcb8ff");
      },
      noSign: ({ x, y }) => write(x, y - 40, "No sign to go to. Put one up!", "#dcb8ff"),
      lunch: ({ x, y }) => throwBits(x, y, { count: 5, colours: ["#c58bff", "#ffffff"], speed: 60, size: 1, life: 0.35, up: 30 }),
      walled({ x, y }) {
        dust(x, y, 20);
        write(x, y - 40, "Mmmpf!", "#ffb09a");
      },
      stomp({ x, y }) {
        for (const side of [-1, 1]) {
          dust(x + side * 20, y, 12);
        }
        write(x, y - 40, "THUD!", "#cfd6e6");
        shake = Math.max(shake, 5);
      },
      boing: ({ x, y }) => throwBits(x, y, { count: 7, colours: ["#ffffff", "#9fe8ff"], speed: 70, size: 2, life: 0.35, gravity: 0, up: -20 }),
      sneeze({ x, y, ore }) {
        throwBits(x, y, { count: 10, colours: [ORE_COLOURS[ore], "#ffffff", "#c9a8ff"], speed: 90, size: 2, life: 0.6, gravity: -40 });
        write(x, y - 14, () => "Achoo!", "#c9a8ff", "achoo");
      },
      lucky: ({ x, y }) => write(x, y - 40, "Lucky!", "#ffe27a"),
      moreTime: ({ x, y, seconds: extra }) => write(x, y - 50, `+${extra} seconds`, "#9fe8ff"),
      song: ({ x, y }) => write(x, y - 34, "Tweet! Look at the map!", "#ffe27a"),
      bailiffFooled: ({ x, y }) => write(x, y - 40, "Wait a minute...", "#7fe8dc"),
      bossWake: ({ x, y, name }) => write(x, y - 34, `${name} is awake!`, "#ff7a6a", { loud: true }),
      bossLand({ x, y }) {
        for (const side of [-1, 1]) {
          dust(x + side * 26, y - 3, 14);
        }
        shake = Math.max(shake, 6);
      },
      bossHit({ x, y, weak }) {
        throwBits(x, y, { count: weak ? 12 : 6, colours: ["#ffe9b8", "#e0a96a", "#ffffff"], speed: 130, size: 3, spread: 18 });
        if (weak) {
          write(x, y - 40, (count) => `Double! ×${count}`, "#ffd84a", { key: "double" });
        }
      },
      bossBump({ x, y }) {
        throwBits(x, y, { count: 14, colours: ["#ffd84a", "#ffffff", "#ff7a6a"], speed: 150, size: 3 });
        shake = Math.max(shake, 5);
      },
      bossDown({ x, y, diamonds }) {
        throwBits(x, y, { count: 90, colours: ["#ffe9b8", "#ffd84a", "#e84a4a", "#ffffff"], speed: 260, size: 5, life: 1.3, spread: 24 });
        write(x, y - 44, `+${diamonds} diamonds!`, DIAMOND, { loud: true });
        shake = 9;
      },
      chips({ x, y, made, have }) {
        throwBits(x, y, { count: made ? 26 : 8, colours: ["#ffffff", "#c8f6ff", "#6fd3f2"], speed: made ? 130 : 80, size: 2, life: 0.8 });
        write(x, y - 52, made ? "5 chips make a DIAMOND!" : `Diamond chip, ${have} of ${CHIPS_PER_DIAMOND}`, DIAMOND, { loud: made > 0 });
      },
      tooth({ x, y, teeth }) { // seldom enough to be loud about; above whatever else was won
        throwBits(x, y - 20, { count: 60, colours: ["#ffffff", "#fff3c4", "#ffd84a"], speed: 150, size: 3, life: 1.6, gravity: 60 });
        write(x, y - 68, teeth === 1 ? "A GOLD TOOTH!" : `+${formatCount(teeth)} GOLD TEETH!`, "#ffd84a", { loud: true });
      },
      bailiffScared: ({ x, y }) => write(x, y - 34, "Well, I never!", "#7fe8dc"),
      caught({ x, y, lost }) {
        // Paper everywhere: he brought forms.
        throwBits(x, y, { count: 20, colours: ["#fff8e0", "#d8d0b8", "#7fe8dc"], speed: 130, size: 4, life: 1.1, gravity: 160 });
        write(x, y - 34, lost > 0 ? `-${lost} seized` : "Nothing to seize?!", "#7fe8dc");
        shake = Math.max(shake, 5);
      },
      crumble: ({ x, y }) => throwBits(x, y, { count: 6, colours: ["#b9a184", "#8f7a62"], speed: 16, up: 0, size: 2, life: 0.9, gravity: 220 }),
      rockfall({ x, y, hurts }) {
        throwBits(x, y, { count: 10, colours: ["#8f7a62", "#5d4c40", "#b9a184"], speed: 110, size: 3 });
        shake = Math.max(shake, hurts ? 4 : 0);
      },
    };

    return {
      clear() {
        particles = [];
        texts = [];
        puffs = [];
        shake = 0;
      },
      react(events, shift) {
        for (const event of events) {
          REACTIONS[event.type]?.(event, shift);
        }
      },
      update(seconds) {
        shake = Math.max(0, shake - SHAKE_FADE * seconds);
        for (const particle of particles) {
          particle.age += seconds;
          particle.vy += particle.gravity * seconds;
          particle.x += particle.vx * seconds;
          particle.y += particle.vy * seconds;
        }
        for (const text of texts) {
          text.age += seconds;
        }
        for (const puff of puffs) {
          puff.age += seconds;
        }
        puffs = puffs.filter(({ age }) => age < PUFF.frames * PUFF.seconds);
        particles = particles.filter((particle) => particle.age < particle.life);
        texts = texts.filter((text) => text.age < TEXT_SECONDS);
      },
      // How far the picture is off this frame, in whole pixels.
      shakeOffset: () => ({ x: Math.round(between(-shake, shake)), y: Math.round(between(-shake, shake)) }),
      drawParticles(context, art) {
        for (const { x, y, size, age, life, colour, lump, look } of particles) {
          if (lump) {
            drawLump(context, art, lump, look, x, y);
            continue;
          }
          const now = age > life * 0.65 ? Math.max(1, size - 2) : size; // shrinks instead of turning see-through
          context.fillStyle = colour;
          context.fillRect(Math.round(x - now / 2), Math.round(y - now / 2), now, now);
        }
      },
      // Brighter than the darkness, so they are drawn on top of it.
      drawBlasts(context, art) {
        if (!art.ready("blast")) {
          return;
        }
        for (const { x, y, age } of puffs) {
          if (age >= 0) {
            context.drawImage(art.images.blast, Math.floor(age / PUFF.seconds) * PUFF.size, 0, PUFF.size, PUFF.size, Math.round(x) - PUFF.size / 2, Math.round(y) - PUFF.size / 2, PUFF.size, PUFF.size);
          }
        }
      },
      blastLights: () => puffs.filter(({ main, age }) => main && age < PUFF.seconds * 4).slice(0, 4).map(({ x, y, reach }) => ({ x, y, radius: reach * 2 })),
      // Rises quickly, then hangs still long enough to read.
      drawTexts(context) {
        for (const { x, y, text, colour, loud, age } of texts) {
          const lift = Math.round(22 * (1 - (1 - Math.min(1, age / 0.5)) ** 2));
          PocketMiner.drawText(context, text, Math.round(x), Math.round(y) - lift, { color: colour, align: "center", bold: loud, scale: loud ? 2 : 1 });
        }
      },
    };
  }

  Object.assign(PocketMiner, { ORE_COLOURS, createEffects });
})();
