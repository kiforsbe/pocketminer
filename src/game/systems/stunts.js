"use strict";

// The big skills in action: Belly Flop, Meteor Punch, The Big Shout and The Drill.
// Prices and strengths are in ../skills.js.
//
// While he performs one, the miner has `stunt`: { id, winding: seconds of run-up left,
// time: seconds since it began, dx, dy: direction, left: pixels, radius or seconds
// still to go, whole: what `left` started at, radius: how far a shout has come }.
// The flop and the punch move him themselves, so movement.js leaves him alone then.
(() => {
  const { BLOCK, QUARTER, SKILLS, STEP, centreOf, digPower, hasSkill, inShaft, mineOre, nextSkill, overlapsRock, skillEffect, strikeBoss, strikeChest, strikeGrub, strikeMonster } = PocketMiner;

  // Seconds of run-up. Long enough to look forward to, short enough to use in a hurry.
  const WIND_UP = Object.freeze({ flop: 0.3, punch: 0.4, shout: 0.45, drill: 0.25 });
  // How hard each hits one quarter, in swings of his own pick. So a better pick makes the
  // skills stronger too, and none of them opens a layer he is not ready for.
  const FORCE = Object.freeze({ flop: 9, punch: 9, shout: 6 });
  const PUNCH_SPEED = 520; // pixels per second
  const FLOP_SPEED = 600;
  const SHOUT_SPEED = 420; // of the wave
  const HOP_SPEED = 90; // he rises a little before the flop
  const BONK_SECONDS = 0.3; // stunned after running into rock that is too hard

  // Starts a skill when its button is pressed, and carries on the one in progress.
  // Emits stunt when one begins, stuntGo when the run-up is over and stuntEnd.
  function stuntSystem(shift) {
    const { economy, miner, recharge } = shift;
    for (const id of Object.keys(recharge)) {
      recharge[id] = Math.max(0, recharge[id] - STEP);
    }
    const { skill, switchSkill } = miner.controls;
    if (switchSkill && nextSkill(economy)) {
      shift.emit("skillChosen", { id: economy.chosenSkill });
    }
    if (skill && !miner.stunt && miner.walker.stun === 0) {
      begin(shift, economy.chosenSkill);
    }
    if (miner.stunt) {
      carryOn(shift, miner, miner.stunt);
    }
  }

  function begin(shift, id) {
    const { economy, miner, recharge } = shift;
    if (!id || !hasSkill(economy, id)) {
      return;
    }
    const direction = directionOf(miner, id);
    if (recharge[id] > 0 || (id !== "shout" && id !== "drill" && direction.dy > 0 && inShaft(shift, miner))) { // the lift is in the way
      shift.emit("notReady");
      return;
    }
    const strength = skillEffect(economy, id);
    const left = id === "drill" ? strength : strength * BLOCK;
    miner.stunt = { id, winding: WIND_UP[id], time: 0, ...direction, left, whole: left, radius: 0 };
    miner.walker.climbing = false;
    shift.held = 0; // no bear trap can hold on to that
    recharge[id] = SKILLS[id].recharge;
    economy.skillUsed = true;
    shift.emit("stunt", { id, ...centreOf(miner) });
  }

  // A punch goes where he aims, but never diagonally: he has to fit through the hole.
  function directionOf(miner, id) {
    return id === "flop" ? { dx: 0, dy: 1 } : aimedAt(miner) ?? { dx: miner.walker.facing, dy: 0 };
  }

  // Left, right, up or down, whichever is closest to where he aims or walks; null for neither.
  function aimedAt({ controls }) {
    const [x, y] = Math.hypot(controls.aimX, controls.aimY) > 0.1 ? [controls.aimX, controls.aimY] : [controls.moveX, controls.moveY];
    if (Math.hypot(x, y) < 0.3) {
      return null;
    }
    return Math.abs(x) >= Math.abs(y) ? { dx: Math.sign(x), dy: 0 } : { dx: 0, dy: Math.sign(y) };
  }

  // Until his fist flies he can still choose where to: nobody presses two buttons in the same
  // instant. Down is out of the question in the shaft, where the lift is.
  function steer(shift, miner, stunt) {
    const wanted = aimedAt(miner);
    if (wanted && !(wanted.dy > 0 && inShaft(shift, miner))) {
      Object.assign(stunt, wanted);
    }
  }

  function carryOn(shift, miner, stunt) {
    stunt.time += STEP;
    if (stunt.winding > 0) {
      stunt.winding -= STEP;
      if (stunt.id === "punch") {
        steer(shift, miner, stunt);
      }
      if (stunt.id !== "drill") {
        hold(shift, miner, stunt);
      }
      if (stunt.winding <= 0) {
        shift.emit("stuntGo", { id: stunt.id, ...centreOf(miner), dx: stunt.dx, dy: stunt.dy });
      }
      return;
    }
    if (stunt.id === "drill") {
      stunt.left -= STEP;
    } else if (stunt.id === "shout") {
      hold(shift, miner, stunt);
      spreadShout(shift, miner, stunt);
    } else {
      dash(shift, miner, stunt);
    }
    if (stunt.left <= 0) {
      finish(shift, miner);
    }
  }

  function finish(shift, miner) {
    const { id } = miner.stunt;
    miner.stunt = null;
    shift.emit("stuntEnd", { id, ...centreOf(miner) });
  }

  // He hangs in the air while he gathers strength; for the flop he even rises.
  function hold({ mine }, { position, size, velocity, walker }, { id, dx }) {
    velocity.x = 0;
    velocity.y = 0;
    walker.facing = dx || walker.facing;
    const y = position.y - (id === "flop" ? HOP_SPEED * STEP : 0);
    if (!overlapsRock(mine, { x: position.x, y }, size)) {
      position.y = y;
    }
  }

  const force = ({ economy }, id) => digPower(economy) * FORCE[id];

  // Breaks one quarter or damages it, and lets its ore out.
  function smash(shift, qx, qy, power) {
    const { mine } = shift;
    if (!mine.canDig(qx, qy)) {
      return;
    }
    const x = qx * QUARTER + QUARTER / 2;
    const y = qy * QUARTER + QUARTER / 2;
    const { broken, rock, ore } = mine.hit(qx, qy, power);
    if (broken) {
      shift.emit("break", { x, y, rock, ore, order: 2 }); // order 2 keeps many at once from being deafening
      mineOre(shift, { qx, qy, ore, source: "skill" });
    }
  }

  // One step of the punch or the flop: clears the way ahead of him as wide as one block,
  // then moves there. Rock that does not break ends it with a bump.
  function dash(shift, miner, stunt) {
    const { mine } = shift;
    const { position, size, velocity, walker, contact } = miner;
    const { id, dx, dy } = stunt;
    const distance = Math.min(stunt.left, (id === "flop" ? FLOP_SPEED : PUNCH_SPEED) * STEP);
    if (dy !== 0) {
      stayInColumn(miner);
    }
    const next = { x: position.x + dx * distance, y: position.y + dy * distance };
    const lane = laneOf(next, size, dy !== 0);
    for (let qy = lane.top; qy <= lane.bottom; qy += 1) {
      for (let qx = lane.left; qx <= lane.right; qx += 1) {
        smash(shift, qx, qy, force(shift, id));
      }
    }
    strikeCreatures(shift, next, size);
    velocity.x = 0;
    velocity.y = 0;
    if (overlapsRock(mine, next, size)) {
      walker.stun = BONK_SECONDS;
      stunt.left = 0;
      shift.emit("bonk", { x: position.x + size.width / 2 + dx * 12, y: position.y + size.height / 2 + dy * 16 });
      return;
    }
    position.x = next.x;
    position.y = next.y;
    contact.stepOffset = 0;
    contact.grounded = false;
    stunt.left -= distance;
  }

  // The quarters his body touches at a place; up and down it is the whole block, so a
  // ladder fits in the hole.
  function laneOf({ x, y }, { width, height }, upright) {
    const block = Math.floor((x + width / 2) / BLOCK);
    return {
      left: upright ? block * 2 : Math.floor(x / QUARTER),
      right: upright ? block * 2 + 1 : Math.floor((x + width - 0.01) / QUARTER),
      top: Math.floor(y / QUARTER),
      bottom: Math.floor((y + height - 0.01) / QUARTER),
    };
  }

  // Keeps his body inside one block column, or its neighbours would stop him.
  function stayInColumn({ position, size }) {
    const left = Math.floor((position.x + size.width / 2) / BLOCK) * BLOCK;
    position.x = Math.max(left, Math.min(left + BLOCK - size.width, position.x));
  }

  const touches = (place, size, other) => other.position.x < place.x + size.width && other.position.x + other.size.width > place.x
    && other.position.y < place.y + size.height && other.position.y + other.size.height > place.y;

  // Whatever is in the way of a punch or flop is hit once, and hard.
  function strikeCreatures(shift, place, size) {
    const { entities, miner: { stunt } } = shift;
    stunt.struck ??= new Set();
    for (const other of [...entities.with("grub"), ...entities.with("monster"), ...entities.with("treasure"), ...entities.with("boss")]) {
      if (!stunt.struck.has(other) && touches(place, size, other)) {
        stunt.struck.add(other);
        strike(shift, other, force(shift, stunt.id));
      }
    }
  }

  function strike(shift, other, power) {
    if (other.grub) {
      strikeGrub(shift, other, Infinity);
    } else if (other.monster) {
      strikeMonster(shift, other, Infinity);
    } else if (other.treasure) {
      strikeChest(shift, other, Infinity);
    } else {
      strikeBoss(shift, other, power);
    }
  }

  // The wave grows from his mouth and hits every quarter it passes once. The rock right
  // under his feet stays, so he does not shout himself into a pit. It scares the Bailiff
  // off, which is worth a lot.
  function spreadShout(shift, miner, stunt) {
    const { x, y } = centreOf(miner);
    const before = stunt.radius;
    stunt.radius = Math.min(stunt.whole, before + SHOUT_SPEED * STEP);
    stunt.left = stunt.whole - stunt.radius;
    const feet = Math.floor((miner.position.y + miner.size.height) / QUARTER);
    const reach = Math.ceil(stunt.radius / QUARTER);
    const [middleX, middleY] = [Math.floor(x / QUARTER), Math.floor(y / QUARTER)];
    for (let qy = middleY - reach; qy <= middleY + reach; qy += 1) {
      for (let qx = middleX - reach; qx <= middleX + reach; qx += 1) {
        const distance = Math.hypot(qx * QUARTER + 8 - x, qy * QUARTER + 8 - y);
        const isFloor = qy >= feet && Math.abs(qx * QUARTER + 8 - x) < BLOCK;
        if (distance > before && distance <= stunt.radius && !isFloor) {
          smash(shift, qx, qy, force(shift, "shout") * (1 - (distance / stunt.whole) * 0.5));
        }
      }
    }
    stunt.struck ??= new Set();
    const { entities } = shift;
    for (const other of [...entities.with("grub"), ...entities.with("monster"), ...entities.with("boss"), ...entities.with("bailiff")]) {
      const at = other.size ? centreOf(other) : other.position;
      if (stunt.struck.has(other) || Math.hypot(at.x - x, at.y - y) > stunt.radius) {
        continue;
      }
      stunt.struck.add(other);
      if (other.bailiff) {
        other.position.x += (Math.sign(at.x - x) || 1) * 260;
        other.bailiff.gloating = 1.5; // he needs a moment to find his hat
        shift.emit("bailiffScared", { x: at.x, y: at.y });
      } else {
        strike(shift, other, force(shift, "shout"));
      }
    }
  }

  Object.assign(PocketMiner, { stuntSystem });
})();
