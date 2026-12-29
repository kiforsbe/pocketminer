"use strict";

// The AI miner. It plays through the same controls as a person and gets no
// special powers. It runs the demo behind the title screen, and it is the
// simulated player in the tests, so changes to the rules are tested by playing.
//
// How it thinks: explore every block nearby (pathfinding.js), pick the ore or chest
// that earns most per second, follow the path there, and go home in time.
(() => {
  const { BLOCK, LAYER_ORES, NO_CONTROLS, ORES, QUARTER, SIREN_SECONDS, STEP, bagCount, bagSize, cellKey, centreOf, exploreFrom, inLift, inShaft, pathTo, usableSkills } = PocketMiner;

  const THINK_EVERY = 0.3; // seconds; exploring is too slow for every step
  const KEEP_PLAN = 2.5; // changing plans too often looks nervous and gets nowhere
  const HOME_MARGIN = 5; // seconds to spare on the way home
  const HOME_SAFETY = 1.35; // the way home always takes longer than planned
  // When the lift is out of the search's reach: how much more being near it counts than the
  // way there. A lower number leaves him below solid rock that looks too slow to dig.
  const HOMESICK = 3;
  const STUCK_SECONDS = 0.9; // without moving or digging
  const WRIGGLE_SECONDS = 0.45; // of random struggling to get loose

  // What the AI remembers between steps. path is a list of { column, row }; goal is
  // its last one; planAge, thinkIn, stillFor and wriggle are seconds.
  function createAutopilot() {
    return {
      mood: "looking", // "looking", "digging" or "home"; the demo's speech bubbles read it
      path: [], goal: null, planAge: Infinity, thinkIn: 0,
      lastPosition: { x: 0, y: 0 }, stillFor: 0, wriggle: 0, wriggleSide: 1,
    };
  }

  // Controls with only these buttons pressed.
  const press = (controls) => ({ ...NO_CONTROLS, ...controls });

  // The AI's controls for this step, ready for updateShift. Changes `pilot`. At home
  // it waits until the bag is empty, and ends the shift itself once the siren sounds.
  function autopilotControls(pilot, shift) {
    pilot.thinkIn -= STEP;
    pilot.planAge += STEP;
    if (pilot.thinkIn <= 0) {
      pilot.thinkIn = THINK_EVERY;
      think(pilot, shift);
    }
    const special = pilot.mood === "home" ? null : hitWhatIsNear(shift) ?? showOff(pilot, shift) ?? throwSomething(pilot, shift);
    if (special) {
      return special;
    }
    noticeBeingStuck(pilot, shift.miner);
    if (pilot.mood === "home" && inLift(shift, shift.miner)) {
      return press({ use: bagCount(shift.miner.bag) === 0 && shift.timeLeft < SIREN_SECONDS });
    }
    return follow(pilot, shift);
  }

  // The block his feet are in.
  function cellOf({ position, size }) {
    return {
      column: Math.floor((position.x + size.width / 2) / BLOCK),
      row: Math.max(0, Math.floor((position.y + size.height - 2) / BLOCK)),
    };
  }

  // A rough walking time for places the search did not reach.
  const guessSeconds = (from, to) => Math.abs(from.column - to.column) * 0.8 + Math.abs(from.row - to.row) * 0.5;

  // The lift, or the best place on the way there when it is too far off for the search.
  function wayHome(mine, { cost }, lift) {
    if (cost.has(cellKey(mine, lift))) {
      return lift;
    }
    let best = null;
    for (const [key, seconds] of cost) {
      const cell = { column: key % mine.columns, row: Math.floor(key / mine.columns) };
      const total = seconds + guessSeconds(cell, lift) * HOMESICK;
      if (!best || total < best.total) {
        best = { ...cell, total };
      }
    }
    return best;
  }

  // Where to look when there is no ore in reach: further out, and deeper as long as there
  // are ladders for the way back. From the shaft he tries the other side every shift, and
  // every other time around he stays level, or he would walk the same empty tunnel forever.
  function newGround({ mine, lift, ladders, economy }, here) {
    const fromShaft = here.column - mine.shaft.left;
    const nearShaft = fromShaft >= -1 && fromShaft <= mine.shaft.width;
    const outwards = (nearShaft ? economy.shiftsWorked % 2 === 0 : fromShaft < 0) ? -6 : 6;
    const deepest = Math.min(mine.rows - 3, lift.floor / BLOCK + ladders);
    return { column: here.column + outwards, row: Math.round(Math.max(here.row, Math.min(deepest, here.row + (economy.shiftsWorked % 4 < 2 ? 4 : 0)))) };
  }

  // Decides between digging and going home, and plans the way.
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
    // A good enough plan is finished first, unless it is suddenly time to go home.
    const keepsPlan = pilot.path.length > 0 && pilot.planAge < KEEP_PLAN && goHome === (pilot.mood === "home");
    if (keepsPlan) {
      return;
    }
    pilot.mood = goHome ? "home" : "digging";
    pilot.goal = goHome ? wayHome(mine, search, lift) : pickOre(shift, search) ?? newGround(shift, here);
    pilot.planAge = 0;
    pilot.path = pathTo(mine, search, pilot.goal) ?? [];
  }

  // The ore or chest that earns most per second, counting its neighbours and the way back.
  function pickOre(shift, { cost }) {
    const { mine, timeLeft, lift, ladders } = shift;
    const liftCell = { column: mine.shaft.left, row: lift.floor / BLOCK - 1 };
    let best = null;
    // Keeps the place if it is the best so far and leaves time for the way back.
    const consider = (cell, seconds, value) => {
      const back = guessSeconds(cell, liftCell);
      const tooDeep = cell.row - liftCell.row > ladders + 3; // no way back up without going into debt
      if (tooDeep || seconds + back * HOME_SAFETY + HOME_MARGIN > timeLeft) {
        return;
      }
      const score = value / (seconds + back * 0.25 + 1.5);
      if (!best || score > best.score) {
        best = { ...cell, score };
      }
    };
    for (const { cell, value } of chestGoals(shift)) {
      if (cost.has(cellKey(mine, cell))) {
        consider(cell, cost.get(cellKey(mine, cell)), value);
      }
    }
    for (const [key, seconds] of cost) {
      if (!mine.ores[key] || !mine.quarters[key]) {
        continue;
      }
      let value = 0;
      for (const near of [0, -1, 1, -mine.columns, mine.columns]) {
        const ore = mine.quarters[key + near] ? mine.ores[key + near] : null;
        value += ore ? ORES[ore].value : 0;
      }
      consider({ column: key % mine.columns, row: Math.floor(key / mine.columns) }, seconds, value);
    }
    return best;
  }

  const CHEST_WORTH = Object.freeze({ wood: 12, gold: 30 }); // in good nuggets of the layer

  // The chests he can reach in time, as places to go to with what they are worth.
  function chestGoals({ entities, mine }) {
    return entities.with("treasure").map((entity) => {
      const cell = cellOf(entity);
      const { good } = LAYER_ORES[mine.rocks[cellKey(mine, cell)]];
      return { cell, value: ORES[good].value * CHEST_WORTH[entity.treasure.chest.kind] };
    });
  }

  // How to hit a chest or an awake boss within reach, or null.
  function hitWhatIsNear({ entities, miner }) {
    const at = centreOf(miner);
    const targets = [...entities.with("treasure"), ...entities.with("boss").filter(({ boss }) => boss.mood !== "asleep")];
    for (const entity of targets) {
      const { x, y } = centreOf(entity);
      const [aimX, aimY] = [x - at.x, y - at.y];
      if (Math.abs(aimX) < 15 + entity.size.width / 2 && Math.abs(aimY) < 19 + entity.size.height / 2) {
        return press({ aimX, aimY, dig: true });
      }
    }
    return null;
  }

  const isRock = (mine, { column, row }) => column > 1 && column < mine.columns - 2 && row > 2 && row < mine.rows - 2 && mine.quarters[cellKey(mine, { column, row })] !== 0;

  // Whether a big skill would do some good right now. For the punch and the flop that is
  // rock in the next three blocks of the path, all in one line.
  const WORTH_IT = {
    punch: ({ mine }, here, path) => path.length > 2 && path.slice(0, 3).every((cell) => cell.row === here.row && isRock(mine, cell)),
    flop: ({ mine }, here, path) => path.length > 2 && path.slice(0, 3).every((cell) => cell.column === here.column && cell.row > here.row && isRock(mine, cell)),
    drill: ({ mine }, here, path) => path.slice(0, 5).filter((cell) => isRock(mine, cell)).length > 3,
    shout({ mine }, here) {
      let ore = 0;
      for (let row = here.row - 2; row <= here.row + 2; row += 1) {
        for (let column = here.column - 2; column <= here.column + 2; column += 1) {
          ore += isRock(mine, { column, row }) && mine.ores[cellKey(mine, { column, row })] ? 1 : 0;
        }
      }
      return ore > 6;
    },
  };

  // The controls for a big skill, or null. Another skill than the one on the button first
  // needs a press or two to get there.
  function showOff(pilot, shift) {
    const { economy, miner, recharge } = shift;
    if (miner.stunt || pilot.mood === "home") {
      return null;
    }
    const here = cellOf(miner);
    const id = usableSkills(economy).find((candidate) => !recharge[candidate] && WORTH_IT[candidate](shift, here, pilot.path));
    if (!id) {
      return null;
    }
    if (id !== economy.chosenSkill) {
      return press({ switchSkill: true });
    }
    pilot.planAge = Infinity; // everything around him is about to change
    return press({ skill: true, moveX: Math.sign((pilot.path[0]?.column ?? here.column) - here.column), dig: true });
  }

  const THROW_EVERY = 9; // seconds

  // A bomb now and then, where there is rock to break, and away from the lift.
  function throwSomething(pilot, shift) {
    pilot.untilThrow = (pilot.untilThrow ?? 3) - STEP;
    const { bombs, economy, mine, miner } = shift;
    if (pilot.untilThrow > 0 || !bombs[economy.chosenBomb] || miner.stunt || !miner.contact.grounded || inShaft(shift, miner)) {
      return null;
    }
    const here = cellOf(miner);
    if (!pilot.path.slice(0, 5).some((cell) => isRock(mine, cell))) {
      return null;
    }
    pilot.untilThrow = THROW_EVERY;
    pilot.planAge = Infinity;
    return press({ use: true, moveX: Math.sign((pilot.path[0]?.column ?? here.column) - here.column) });
  }

  // Wriggles left and right in turn when nothing has happened for a while.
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

  // The buttons that lead to the next block of the path.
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
    if (!next && pilot.mood === "home") {
      return stepIntoLift(shift);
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
      // A step of one quarter he climbs by just walking; only more than that needs a ladder.
      const tooLow = miner.position.y + miner.size.height > (next.row + 1) * BLOCK + QUARTER + 2; // he still has to get up to this row
      return tooLow && dy <= 0 ? climb(shift, here, false) : press({ moveX: dx, aimX: dx, dig: blocked });
    }
    if (dy > 0) {
      // He may be standing on what is left of his own block instead of on the next one.
      const rockBelow = blocked || (miner.contact.grounded && mine.quarters[cellKey(mine, here)] !== 0);
      // On a ladder the rock may still be out of reach; then he climbs down to it first.
      const outOfReach = miner.walker.climbing && miner.digger.aim.y > 0 && !miner.digger.target;
      const dig = rockBelow && !outOfReach;
      return press({ moveX: toMiddle(miner, here), moveY: dig ? 0 : 1, aimY: 1, dig });
    }
    return climb(shift, here, blocked);
  }

  // The last step home: from the edge of the shaft to its middle, and then to the lift's
  // floor. Standing half on the edge does not count as being in the lift.
  function stepIntoLift({ mine, miner, lift }) {
    const offset = (mine.shaft.left + 1) * BLOCK - centreOf(miner).x;
    const below = lift.floor - (miner.position.y + miner.size.height);
    const moveX = Math.abs(offset) > 6 ? Math.sign(offset) : 0;
    return press({ moveX, moveY: moveX === 0 && Math.abs(below) > 2 ? Math.sign(below) : 0 });
  }

  // Thinks again almost at once.
  function replan(pilot) {
    pilot.planAge = Infinity;
    pilot.thinkIn = Math.min(pilot.thinkIn, 0.05);
  }

  // Steps to the middle of the block, so he fits through a hole or onto a ladder.
  function toMiddle({ position, size }, { column }) {
    const offset = column * BLOCK + BLOCK / 2 - (position.x + size.width / 2);
    return Math.abs(offset) > 5 ? Math.sign(offset) * 0.5 : 0;
  }

  // Up is a ladder, one piece at a time; rock above is dug away first.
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
