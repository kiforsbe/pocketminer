"use strict";

// The relics that open doors where there are none: the Dodgy Doorknob with the sign it
// leads to, and the Revolving Door it melts into. (The Bottomless Lunchbox is one line in
// relics.js.) Their words are in ../relics.js.
//
// A tap on the knob's button turns it, holding the button puts up the sign. There is one
// sign, `mine.sign`: { column, row } of the block it stands in, or null. It is saved with
// the mine. With the fusion the sign becomes a door: walking into it leads to the lift, and
// ore that lies near it goes through by itself.
//
// Remembered in shift.relics: knobHeld (seconds, Infinity once the hold has done its work),
// knobRest (seconds until it turns again), doorShut (true from when he comes out of the door
// until he steps aside, or he would go straight back).
(() => {
  const { BLOCK, STEP, centreOf, hasFusion, inLift, relicLevel } = PocketMiner;

  const HOLD_SECONDS = 0.5;
  const REST_SECONDS = Object.freeze([12, 10, 8]); // by level
  const THROW_REACH = 12; // blocks, at level 1
  const NEAR_REACH = 5; // blocks from the lift or the sign, at level 2
  const LEAST_THROW = 2; // blocks; anything less would look broken
  const WALLED_CHANCE = 1 / 12; // to end up inside the rock, at level 1 only
  const HOME_REACH = 9; // blocks around the lift in which the knob leads away from it
  const DOOR_HALF = 9; // pixels from the middle of the door that count as walking into it
  const DOOR_ASIDE = 26; // pixels to step aside before it lets him in again
  const DOOR_ORE_REACH = 5 * BLOCK;
  const DOOR_BAG_REACH = 44; // pixels
  const ORE_LIES_FOR = 0.6; // seconds before loose ore goes through the door

  const hasDoor = ({ economy, mine }) => Boolean(mine.sign) && hasFusion(economy, "revolving");
  const signPlace = ({ column, row }) => ({ x: column * BLOCK + BLOCK / 2, y: (row + 1) * BLOCK });

  function knobSystem(shift) {
    const { economy, mine, miner, relics } = shift;
    letSignFall(mine);
    const level = relicLevel(economy, "doorknob");
    if (!level) {
      return;
    }
    relics.knobRest = Math.max(0, relics.knobRest - STEP);
    const busy = miner.stunt || miner.walker.stun > 0;
    if (miner.controls.knob) {
      relics.knobHeld += STEP;
      if (level > 1 && relics.knobHeld >= HOLD_SECONDS && relics.knobHeld !== Infinity) {
        relics.knobHeld = Infinity;
        putUpSign(shift);
      }
    } else {
      const tapped = relics.knobHeld > 0 && relics.knobHeld !== Infinity;
      relics.knobHeld = 0;
      if (tapped && !busy) {
        turnKnob(shift, level);
      }
    }
    if (hasDoor(shift) && !busy) {
      watchDoor(shift);
      sendLooseOre(shift);
    }
  }

  // He has to stand on the ground, outside the shaft.
  function putUpSign(shift) {
    const { mine, miner, relics } = shift;
    const { x } = centreOf(miner);
    const column = Math.floor(x / BLOCK);
    const row = Math.floor((miner.position.y + miner.size.height - 2) / BLOCK);
    const inShaftColumn = column >= mine.shaft.left && column < mine.shaft.left + mine.shaft.width;
    if (!miner.contact.grounded || inShaftColumn || row < 0) {
      shift.emit("notReady");
      return;
    }
    mine.sign = { column, row };
    relics.doorShut = true;
    shift.economy.signKnown = true; // these two only end the hints on the display
    shift.emit("signUp", signPlace(mine.sign));
  }

  // Whoever digs away the ground below the sign finds it one floor down.
  function letSignFall(mine) {
    const { sign } = mine;
    while (sign && sign.row + 1 < mine.rows && mine.quarters[mine.indexOf(sign.column, sign.row + 1)] === 0) {
      sign.row += 1;
    }
  }

  function turnKnob(shift, level) {
    const { economy, mine, miner, random, relics } = shift;
    if (relics.knobRest > 0) {
      shift.emit("notReady");
      return;
    }
    const at = centreOf(miner);
    const from = { column: Math.floor(at.x / BLOCK), row: Math.floor(at.y / BLOCK) };
    let goal = null; // a block to stand in; null means the lift
    if (level === 1) {
      if (random.next() < WALLED_CHANCE) {
        shift.emit("walled", at);
        PocketMiner.finishShift(shift, "walled"); // read late: shift.js is loaded after this file
        return;
      }
      goal = freeSpot(shift, from, THROW_REACH, from);
    } else {
      const lift = { column: mine.shaft.left + 1, row: Math.round(shift.lift.floor / BLOCK) - 1 };
      const atHome = Math.hypot(from.column - lift.column, from.row - lift.row) < (level === 2 ? HOME_REACH : 1) || inLift(shift, miner);
      if (atHome && !mine.sign) {
        shift.emit("noSign", at);
        return;
      }
      goal = atHome ? mine.sign : null;
      if (level === 2) {
        goal = freeSpot(shift, goal ?? lift, NEAR_REACH, from) ?? goal;
      }
    }
    if (!hasFusion(economy, "revolving")) {
      relics.knobRest = REST_SECONDS[level - 1];
    }
    sendHim(shift, goal);
  }

  // A random block with room for him and ground below, within `reach` of `centre` and not
  // right beside `from`. Null if there is none.
  function freeSpot({ mine, random }, centre, reach, from) {
    const spots = [];
    for (let row = Math.max(0, centre.row - reach); row <= Math.min(mine.rows - 2, centre.row + reach); row += 1) {
      for (let column = Math.max(1, centre.column - reach); column <= Math.min(mine.columns - 2, centre.column + reach); column += 1) {
        const index = mine.indexOf(column, row);
        const inShaftColumn = column >= mine.shaft.left && column < mine.shaft.left + mine.shaft.width;
        if (mine.quarters[index] === 0 && mine.quarters[index + mine.columns] !== 0 && !inShaftColumn
          && Math.hypot(column - centre.column, row - centre.row) <= reach && Math.hypot(column - from.column, row - from.row) >= LEAST_THROW) {
          spots.push({ column, row });
        }
      }
    }
    return spots.length ? random.pick(spots) : null;
  }

  // Puts him into a block, or into the lift when `goal` is null.
  function sendHim(shift, goal) {
    const { economy, lift, mine, miner, relics } = shift;
    economy.knobKnown = true;
    const { position, size, velocity, walker, contact } = miner;
    const from = centreOf(miner);
    const { x, y } = goal ? signPlace(goal) : { x: (mine.shaft.left + 1) * BLOCK, y: lift.floor };
    position.x = x - size.width / 2;
    position.y = y - size.height;
    velocity.x = 0;
    velocity.y = 0;
    walker.climbing = false;
    shift.held = 0; // the bear trap stays behind
    contact.stepOffset = 0;
    relics.doorShut = true;
    shift.emit("teleport", { ...centreOf(miner), fromX: from.x, fromY: from.y, home: !goal });
  }

  function watchDoor(shift) {
    const { mine, miner, relics } = shift;
    const door = signPlace(mine.sign);
    const aside = Math.abs(centreOf(miner).x - door.x);
    const beside = Math.abs(miner.position.y + miner.size.height - door.y) < BLOCK / 2;
    if (!beside || aside > DOOR_ASIDE) {
      relics.doorShut = false;
    } else if (!relics.doorShut && aside < DOOR_HALF) {
      sendHim(shift, null);
    }
  }

  // Loose ore near the door rolls through it, straight into the lift.
  function sendLooseOre(shift) {
    const door = signPlace(shift.mine.sign);
    for (const entity of shift.entities.with("nugget")) {
      const { position, nugget } = entity;
      if (nugget.age > ORE_LIES_FOR && Math.hypot(position.x - door.x, position.y - door.y + 16) < DOOR_ORE_REACH) {
        shift.entities.remove(entity);
        shift.delivered[nugget.ore] = (shift.delivered[nugget.ore] ?? 0) + 1;
        shift.emit("lunch", { x: position.x, y: position.y, ore: nugget.ore });
      }
    }
  }

  // Beside the door his bag empties as if he stood in the lift; see unloadSystem.
  function besideDoor(shift, entity) {
    if (!hasDoor(shift)) {
      return false;
    }
    const door = signPlace(shift.mine.sign);
    const { x, y } = centreOf(entity);
    return Math.abs(x - door.x) < DOOR_BAG_REACH && Math.abs(y - door.y) < BLOCK * 1.5;
  }

  // How much of the knob's rest is still to come, 1 to 0; for the display.
  const knobRestShare = ({ economy, relics }) => relics.knobRest / REST_SECONDS[Math.max(1, relicLevel(economy, "doorknob")) - 1];

  Object.assign(PocketMiner, { besideDoor, knobRestShare, knobSystem, signPlace });
})();
