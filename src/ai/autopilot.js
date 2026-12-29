"use strict";

(() => {
  const { BLOCK, NO_CONTROLS, ORES, QUARTER, SIREN_SECONDS, STEP, bagCount, bagSize, cellKey, centreOf, exploreFrom, inLift, inShaft, pathTo } = PocketMiner;

  const THINK_EVERY = 0.3;
  const KEEP_PLAN = 2.5; // changing plans too often looks nervous and gets nowhere
  const HOME_MARGIN = 5;
  const HOME_SAFETY = 1.35;
  const STUCK_SECONDS = 0.9;
  const WRIGGLE_SECONDS = 0.45;

  // Plays through the same controls as a person. It runs the demo behind the
  // title screen, and it is the simulated player in the tests.
  function createAutopilot() {
    return {
      mood: "looking", // "looking", "digging" or "home"; the demo's speech bubbles read it
      path: [], goal: null, planAge: Infinity, thinkIn: 0,
      lastPosition: { x: 0, y: 0 }, stillFor: 0, wriggle: 0, wriggleSide: 1,
    };
  }

  const press = (controls) => ({ ...NO_CONTROLS, ...controls });

  function autopilotControls(pilot, shift) {
    pilot.thinkIn -= STEP;
    pilot.planAge += STEP;
    if (pilot.thinkIn <= 0) {
      pilot.thinkIn = THINK_EVERY;
      think(pilot, shift);
    }
    noticeBeingStuck(pilot, shift.miner);
    if (pilot.mood === "home" && inLift(shift, shift.miner)) {
      return press({ use: bagCount(shift.miner.bag) === 0 && shift.timeLeft < SIREN_SECONDS });
    }
    return follow(pilot, shift);
  }

  function cellOf({ position, size }) {
    return {
      column: Math.floor((position.x + size.width / 2) / BLOCK),
      row: Math.max(0, Math.floor((position.y + size.height - 2) / BLOCK)),
    };
  }

  const guessSeconds = (from, to) => Math.abs(from.column - to.column) * 0.8 + Math.abs(from.row - to.row) * 0.5;

  function think(pilot, shift) {
    const { mine, miner, timeLeft } = shift;
    const here = cellOf(miner);
    const count = bagCount(miner.bag);
    if (pilot.mood === "home" && inLift(shift, miner) && count === 0 && timeLeft > SIREN_SECONDS + 6) {
      pilot.mood = "looking";
    }
    const lift = {
      column: mine.shaft.left + (here.column > mine.shaft.left ? 1 : 0),
      row: Math.max(0, Math.round(shift.lift.floor / BLOCK) - 1),
    };
    const search = exploreFrom(shift, here);
    const homeSeconds = search.cost.get(cellKey(mine, lift)) ?? guessSeconds(here, lift);
    const goHome = pilot.mood === "home" || count >= bagSize(shift) || timeLeft < homeSeconds * HOME_SAFETY + HOME_MARGIN;
    const keepsPlan = pilot.path.length > 0 && pilot.planAge < KEEP_PLAN && goHome === (pilot.mood === "home");
    if (keepsPlan) {
      return;
    }
    pilot.mood = goHome ? "home" : "digging";
    pilot.goal = goHome ? lift : pickOre(shift, search) ?? { column: here.column + (mine.shaft.left > here.column ? -6 : 6), row: here.row };
    pilot.planAge = 0;
    pilot.path = pathTo(mine, search, pilot.goal) ?? [];
  }

  // The ore that earns most per second, counting its neighbours and the way back.
  function pickOre({ mine, timeLeft, lift, ladders }, { cost }) {
    const liftCell = { column: mine.shaft.left, row: lift.floor / BLOCK - 1 };
    let best = null;
    for (const [key, seconds] of cost) {
      if (!mine.ores[key] || !mine.quarters[key]) {
        continue;
      }
      const cell = { column: key % mine.columns, row: Math.floor(key / mine.columns) };
      const back = guessSeconds(cell, liftCell);
      const tooDeep = cell.row - liftCell.row > ladders + 3;
      if (tooDeep || seconds + back * HOME_SAFETY + HOME_MARGIN > timeLeft) {
        continue;
      }
      let value = 0;
      for (const near of [0, -1, 1, -mine.columns, mine.columns]) {
        const ore = mine.quarters[key + near] ? mine.ores[key + near] : null;
        value += ore ? ORES[ore].value : 0;
      }
      const score = value / (seconds + back * 0.25 + 1.5);
      if (!best || score > best.score) {
        best = { ...cell, score };
      }
    }
    return best;
  }

  function noticeBeingStuck(pilot, { position, digger }) {
    const moved = Math.hypot(position.x - pilot.lastPosition.x, position.y - pilot.lastPosition.y) > 3;
    const working = digger.active && digger.target;
    pilot.stillFor = moved || working ? 0 : pilot.stillFor + STEP;
    if (moved) {
      pilot.lastPosition = { ...position };
    }
    if (pilot.stillFor > STUCK_SECONDS) {
      pilot.stillFor = 0;
      pilot.wriggle = WRIGGLE_SECONDS;
      pilot.wriggleSide *= -1;
      pilot.planAge = Infinity;
    }
    pilot.wriggle = Math.max(0, pilot.wriggle - STEP);
  }

  function follow(pilot, shift) {
    const { mine, miner } = shift;
    const here = cellOf(miner);
    if (pilot.wriggle > 0) {
      return press({ moveX: pilot.wriggleSide, jump: pilot.wriggle > 0.2, dig: true });
    }
    const reached = pilot.path.findIndex((cell) => cell.column === here.column && cell.row === here.row);
    pilot.path.splice(0, reached + 1);
    const next = pilot.path[0];
    const ladder = inShaft(shift, miner);
    if (ladder && !miner.contact.grounded && !miner.walker.climbing) {
      return press({ moveY: next && next.row > here.row ? 1 : -1 });
    }
    if (!next) {
      replan(pilot);
      return clearOwnBlock(mine, miner, here);
    }
    const dx = Math.sign(next.column - here.column);
    const dy = Math.sign(next.row - here.row);
    if (Math.abs(next.column - here.column) + Math.abs(next.row - here.row) > 2) {
      replan(pilot);
    }
    const blocked = mine.quarters[cellKey(mine, next)] !== 0;
    if (dx !== 0) {
      const tooLow = miner.position.y + miner.size.height > (next.row + 1) * BLOCK + 2;
      return tooLow && dy <= 0 ? climb(shift, here, false) : press({ moveX: dx, aimX: dx, dig: blocked });
    }
    if (dy > 0) {
      return press({ moveX: toMiddle(miner, here), moveY: blocked ? 0 : 1, aimY: 1, dig: blocked });
    }
    return climb(shift, here, blocked);
  }

  function replan(pilot) {
    pilot.planAge = Infinity;
    pilot.thinkIn = Math.min(pilot.thinkIn, 0.05);
  }

  function toMiddle({ position, size }, { column }) {
    const offset = column * BLOCK + BLOCK / 2 - (position.x + size.width / 2);
    return Math.abs(offset) > 5 ? Math.sign(offset) * 0.5 : 0;
  }

  // Up is a ladder, one piece at a time.
  function climb({ miner }, here, blocked) {
    const moveX = toMiddle(miner, here);
    return blocked
      ? press({ moveX, aimY: -1, dig: true })
      : press({ moveX, moveY: moveX ? 0 : -1, ladder: true });
  }

  // The goal block is often only half dug when the miner already stands in it.
  function clearOwnBlock(mine, miner, { column, row }) {
    const centre = centreOf(miner);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      if (mine.isSolid(column * 2 + x, row * 2 + y)) {
        const aimX = column * BLOCK + x * QUARTER + 8 - centre.x;
        const aimY = row * BLOCK + y * QUARTER + 8 - centre.y;
        return press({ aimX, aimY, dig: true });
      }
    }
    return NO_CONTROLS;
  }

  Object.assign(PocketMiner, { createAutopilot, autopilotControls });
})();
