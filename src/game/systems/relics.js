"use strict";

// What the relics do. Their words and strengths are in ../relics.js.
//
// Most of them wait for something to happen: relicSystem runs last and reads the events
// of this step, such as "land" or "collect". Rock that he breaks himself goes through
// mineOre, so explosions, echoes and sneezes can follow. To keep a chain from never
// ending, each piece knows its `source`: only "swing" and "skill" feed the matches, and
// an echo never echoes.
//
// `shift.relics` holds what must be remembered: { broken: pieces since the last bang,
// waiting: [{ in: seconds, kind: "echo" or "bang", ... }], buzz: 0 to 1, calm: seconds
// since the last ore, found: chests the canary has sung about, untilSong }.
(() => {
  const { BLOCK, ORES, QUARTER, SIREN_SECONDS, STEP, addToBag, bagCount, bagSize, centreOf, dropNugget, effectOf, relicEffect, relicLevel } = PocketMiner;

  const FUSE = 0.12; // seconds before a bang, so the eye can follow
  const BANG_RADIUS = 1.7 * BLOCK;
  const BANG_FORCE = 6; // swings of his pick to every quarter
  const ECHO_EVERY = 0.03; // seconds from one piece of the vein to the next
  const LONG_FALL = 330; // pixels per second: from about a block and a half
  const STOMP_FORCE = 5;
  const BUZZ_PER_ORE = 0.05;
  const BUZZ_LASTS = 1.5; // seconds without ore before it wears off
  const BUZZ_FADE = 0.4; // per second
  const SONG_EVERY = 0.5;
  const KEVIN_SPEED = 190;
  const KEVIN_REACH = 5 * BLOCK;
  const KEVIN_BITES = 0.3; // seconds
  const ORE_ORDER = Object.keys(ORES); // from cheap to dear

  const createRelicMemory = () => ({ broken: 0, waiting: [], buzz: 0, calm: 0, found: new Set(), untilSong: 0 });

  // Call for every quarter the player's doing has broken, instead of dropNugget.
  function mineOre(shift, { qx, qy, ore, source }) {
    const { economy, random, relics } = shift;
    const at = { x: qx * QUARTER + QUARTER / 2, y: qy * QUARTER + QUARTER / 2 };
    if (ore) {
      let better = ore;
      if (random.next() < relicEffect(economy, "sneeze")) {
        better = ORE_ORDER[Math.min(ORE_ORDER.length - 1, ORE_ORDER.indexOf(ore) + 1)];
        shift.emit("sneeze", { ...at, ore: better });
      }
      dropNugget(shift, better, at.x, at.y);
      if (relicLevel(economy, "echo") && source !== "echo") {
        sendEcho(shift, qx, qy, ore);
      }
    }
    if (relicLevel(economy, "matches") && (source === "swing" || source === "skill")) {
      relics.broken += 1;
      if (relics.broken >= relicEffect(economy, "matches")) {
        relics.broken = 0;
        relics.waiting.push({ in: FUSE, kind: "bang", ...at });
        shift.emit("fuse", at);
      }
    }
  }

  // Finds the nearest pieces of the same vein, spreading outwards from the broken one,
  // and lets them break one after the other.
  function sendEcho({ mine, economy, relics }, qx, qy, ore) {
    const most = relicEffect(economy, "echo");
    const queue = [[qx, qy]];
    const known = new Set([`${qx},${qy}`]);
    const planned = new Set(relics.waiting.filter(({ kind }) => kind === "echo").map((piece) => `${piece.qx},${piece.qy}`));
    let sent = 0;
    for (const [x, y] of queue) {
      for (const [nextX, nextY] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const key = `${nextX},${nextY}`;
        if (sent >= most || known.has(key) || !mine.canDig(nextX, nextY) || mine.ores[mine.indexOf(nextX >> 1, nextY >> 1)] !== ore) {
          continue;
        }
        known.add(key);
        queue.push([nextX, nextY]);
        if (!planned.has(key)) {
          sent += 1;
          relics.waiting.push({ in: 0.08 + sent * ECHO_EVERY, kind: "echo", qx: nextX, qy: nextY });
        }
      }
    }
  }

  // Hits a quarter and handles what comes out of it.
  function hitQuarter(shift, qx, qy, power, source) {
    if (!shift.mine.canDig(qx, qy)) {
      return;
    }
    const { broken, rock, ore } = shift.mine.hit(qx, qy, power);
    if (broken) {
      shift.emit("break", { x: qx * QUARTER + 8, y: qy * QUARTER + 8, rock, ore, order: 2 });
      mineOre(shift, { qx, qy, ore, source });
    }
  }

  const pickPower = ({ economy }) => effectOf("power", economy.levels.power);

  function bang(shift, { x, y }) {
    const reach = Math.ceil(BANG_RADIUS / QUARTER);
    const [middleX, middleY] = [Math.floor(x / QUARTER), Math.floor(y / QUARTER)];
    for (let qy = middleY - reach; qy <= middleY + reach; qy += 1) {
      for (let qx = middleX - reach; qx <= middleX + reach; qx += 1) {
        if (Math.hypot(qx * QUARTER + 8 - x, qy * QUARTER + 8 - y) <= BANG_RADIUS) {
          hitQuarter(shift, qx, qy, pickPower(shift) * BANG_FORCE, "bang");
        }
      }
    }
    shift.emit("bang", { x, y });
  }

  // Everything that happens by itself or in answer to this step's events.
  function relicSystem(shift) {
    const { economy, relics } = shift;
    const due = relics.waiting.filter((work) => (work.in -= STEP) <= 0);
    if (due.length) {
      relics.waiting = relics.waiting.filter((work) => work.in > 0);
      for (const work of due) {
        if (work.kind === "bang") {
          bang(shift, work);
        } else {
          hitQuarter(shift, work.qx, work.qy, Infinity, "echo");
        }
      }
    }
    relics.calm += STEP;
    if (relics.calm > BUZZ_LASTS) {
      relics.buzz = Math.max(0, relics.buzz - BUZZ_FADE * STEP);
    }
    for (const event of [...shift.events]) { // a copy: the answers are events too
      ANSWERS[event.type]?.(shift, event);
    }
    if (relicLevel(economy, "canary")) {
      sing(shift);
    }
    if (relicLevel(economy, "kevin")) {
      letKevinWork(shift);
    }
  }

  const ANSWERS = {
    land(shift, { x, y, speed }) {
      const width = relicEffect(shift.economy, "slippers");
      if (!width || speed < LONG_FALL) {
        return;
      }
      const column = Math.floor(x / BLOCK) - (width - 1) / 2;
      const row = Math.floor((y + 2) / BLOCK);
      for (let qy = row * 2; qy < row * 2 + 2; qy += 1) { // one block deep, or he would never stop falling
        for (let qx = column * 2; qx < (column + width) * 2; qx += 1) {
          hitQuarter(shift, qx, qy, pickPower(shift) * STOMP_FORCE, "stomp");
        }
      }
      shift.emit("stomp", { x, y });
    },
    collect(shift, { x, y, ore, extra }) {
      const { economy, miner, random, relics } = shift;
      relics.calm = 0;
      relics.buzz = Math.min(1, relics.buzz + BUZZ_PER_ORE);
      if (!extra && random.next() < relicEffect(economy, "cat") && addToBag(shift, miner.bag, ore)) {
        shift.emit("lucky", { x, y, ore });
      }
    },
    grubPop: (shift) => turnBackClock(shift, 2),
    chestOpen: (shift) => turnBackClock(shift, 4),
    bossDown: (shift) => turnBackClock(shift, 10),
  };

  // Only before the siren: afterwards nobody listens to a clock any more.
  function turnBackClock(shift, seconds) {
    const gained = relicEffect(shift.economy, "clock") * seconds;
    if (gained && shift.timeLeft > SIREN_SECONDS) {
      shift.timeLeft += gained;
      shift.emit("moreTime", { ...centreOf(shift.miner), seconds: gained });
    }
  }

  // How much faster he swings after collecting ore; 1 without the espresso machine.
  const buzzFactor = ({ economy, relics }) => 1 + relics.buzz * relicEffect(economy, "espresso");

  // Puts chests and lairs nearby on the map, and sings once about each.
  function sing(shift) {
    const { economy, entities, mine, miner, relics } = shift;
    relics.untilSong -= STEP;
    if (relics.untilSong > 0) {
      return;
    }
    relics.untilSong = SONG_EVERY;
    const at = centreOf(miner);
    const reach = relicEffect(economy, "canary") * BLOCK;
    for (const entity of [...entities.with("treasure"), ...entities.with("boss")]) {
      const { x, y } = centreOf(entity);
      if (!relics.found.has(entity) && Math.hypot(x - at.x, y - at.y) < reach) {
        relics.found.add(entity);
        const [column, row] = [Math.floor(x / BLOCK), Math.floor(y / BLOCK)];
        if (!mine.hasSeen(column, row)) {
          mine.look(column, row);
          shift.emit("song", at);
        }
      }
    }
  }

  // Kevin flies behind the miner's shoulder, picks out a piece of ore that is in sight,
  // bites it off and puts it straight into the bag. Component: { facing, wait: seconds until
  // the next trip, target: { qx, qy } or null, biting: seconds }.
  function letKevinWork(shift) {
    const { economy, entities, mine, miner } = shift;
    const at = centreOf(miner);
    const entity = entities.first("kevin") ?? entities.add({ position: { x: at.x, y: at.y - 30 }, kevin: { facing: 1, wait: 1, target: null, biting: 0 } });
    const { kevin, position } = entity;
    kevin.wait -= STEP;
    if (kevin.target && !mine.canDig(kevin.target.qx, kevin.target.qy)) {
      kevin.target = null; // somebody was faster
    }
    if (!kevin.target && kevin.wait <= 0 && bagCount(miner.bag) < bagSize(shift)) {
      kevin.target = nearestOre(mine, at);
      kevin.biting = 0;
      kevin.wait = 0.4; // looks again soon if there is nothing
    }
    const goal = kevin.target
      ? { x: kevin.target.qx * QUARTER + 8, y: kevin.target.qy * QUARTER + 8 }
      : { x: at.x - miner.walker.facing * 24, y: at.y - 26 };
    const [dx, dy] = [goal.x - position.x, goal.y - position.y];
    const distance = Math.hypot(dx, dy);
    if (distance > 5) {
      // Far behind, for instance after a punch, he hurries.
      const step = Math.min(distance, Math.max(KEVIN_SPEED, distance * 2.5) * STEP);
      position.x += (dx / distance) * step;
      position.y += (dy / distance) * step;
      kevin.facing = Math.abs(dx) > 3 ? Math.sign(dx) : kevin.facing;
      return;
    }
    if (!kevin.target) {
      kevin.facing = miner.walker.facing;
      return;
    }
    kevin.biting += STEP;
    if (kevin.biting >= KEVIN_BITES) {
      const { qx, qy } = kevin.target;
      const { rock, ore } = mine.hit(qx, qy, Infinity);
      Object.assign(kevin, { target: null, biting: 0, wait: relicEffect(economy, "kevin") });
      shift.emit("break", { ...goal, rock, ore, order: 2 });
      if (ore && addToBag(shift, miner.bag, ore)) {
        shift.emit("collect", { ...goal, ore, extra: true, full: bagCount(miner.bag) >= bagSize(shift) });
      }
    }
  }

  // The closest quarter with ore that he has already seen, or null.
  function nearestOre(mine, { x, y }) {
    let best = null;
    let least = KEVIN_REACH;
    for (let qy = Math.floor((y - KEVIN_REACH) / QUARTER); qy <= (y + KEVIN_REACH) / QUARTER; qy += 1) {
      for (let qx = Math.floor((x - KEVIN_REACH) / QUARTER); qx <= (x + KEVIN_REACH) / QUARTER; qx += 1) {
        const distance = Math.hypot(qx * QUARTER + 8 - x, qy * QUARTER + 8 - y);
        if (distance < least && mine.canDig(qx, qy) && mine.ores[mine.indexOf(qx >> 1, qy >> 1)] && mine.hasSeen(qx >> 1, qy >> 1)) {
          least = distance;
          best = { qx, qy };
        }
      }
    }
    return best;
  }

  Object.assign(PocketMiner, { buzzFactor, createRelicMemory, mineOre, relicSystem });
})();
