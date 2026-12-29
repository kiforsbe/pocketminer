"use strict";

// How the miner moves: walking, jumping, climbing, wall jumps and riding the
// lift. He is slow and heavy on purpose; boots, legs and gloves from the shop
// are what make him nimble. Distances are pixels, speeds pixels per second and
// accelerations pixels per second squared.
(() => {
  const { BLOCK, STEP, approach, bagCount, bagSize, effectOf, inCage, inLift, inShaft, isBusy, isDrilling, levelLift, loadSlowdown, moveSideways, moveVertically, overlapsRock, pressesRock, pullInside, relicEffect, rideLift, stepOntoLift } = PocketMiner;

  const GRAVITY = 1150;
  const MAX_FALL = 420; // 7 pixels a step, less than a quarter, see collision.js
  const JUMP_CUT = 0.42; // what is left of the speed when the button is let go early
  const GRACE_SECONDS = 0.1; // jumping just after an edge or just before landing
  const START_WALKING = 420; // he is a heavy man
  const STOP_WALKING = 900; // also used for turning around
  const STEER_IN_AIR = 380; // jumps are mostly decided at take-off
  const WALL_SLIDE_SPEED = 70; // holding on to a wall, with gloves
  const WALL_CLING_SPEED = 6; // while digging into the wall he hangs on to
  const WALL_CLIMB = 0.7; // of his speed on a ladder
  const OVER_EDGE = { up: 130, along: 95, lock: 0.14 }; // the pull over the top of a wall, seconds without steering
  const JUMPS_OFF_FROM = 2; // level of the gloves; the first only climbs
  const WALL_JUMP_PUSH = 105; // away from the wall
  const WALL_JUMP_LOCK = 0.11; // seconds without steering, or he would go straight back
  const AIR_JUMP = 0.92; // of a normal one
  const DRILL_PULL = 1.5; // it drags him along
  const DRILL_LIFT = 105; // and pulls him up when he points it at the ceiling
  const STEP_LENGTH = 26; // pixels between footsteps

  // The value of an upgrade the player owns, not its level.
  const level = (shift, id) => effectOf(id, shift.economy.levels[id]);
  // The speed that just reaches the height bought in the shop.
  const jumpSpeed = (shift) => Math.sqrt(2 * GRAVITY * level(shift, "jump") * PocketMiner.hatDrag(shift).jump); // read late: monsters.js comes after this file

  // The block column and row a climber holds on to.
  function gripOf({ position, size }) {
    return {
      column: Math.floor((position.x + size.width / 2) / BLOCK),
      rows: [Math.floor((position.y + size.height / 2) / BLOCK), Math.floor((position.y + size.height - 1) / BLOCK)],
    };
  }

  // The whole shaft counts as a ladder, so the lift is never needed to get out.
  function onLadder(shift, entity) {
    const { column, rows } = gripOf(entity);
    return inShaft(shift, entity) || rows.some((row) => shift.mine.hasLadder(column, row));
  }

  // Whether any part of the body is over a piece of ladder in this row. Not only the middle: he
  // must not slip through the crack between the ladder and a ragged edge.
  function ladderUnder({ mine }, { position, size }, row) {
    const [left, right] = [Math.floor(position.x / BLOCK), Math.floor((position.x + size.width - 1) / BLOCK)];
    return mine.hasLadder(left, row) || mine.hasLadder(right, row);
  }

  // The floor that is not rock, in pixels, or null: the lift, rotten boards, the top of a ladder, or any
  // piece of it for someone who walks onto it. Whoever presses down climbs instead, and
  // whoever falls past the pieces keeps falling.
  function floorBelow(shift, entity, moveY) {
    const feet = entity.position.y + entity.size.height;
    if (inShaft(shift, entity)) {
      return shift.lift.floor;
    }
    const boards = PocketMiner.boardsUnder(shift, entity); // read late: traps.js comes after this file
    if (boards !== null) {
      return boards;
    }
    const { column } = gripOf(entity);
    const row = Math.floor((feet + 1) / BLOCK);
    if (entity.contact.grounded && !entity.walker.climbing && moveY < 0.5 && ladderUnder(shift, entity, row)) {
      return feet; // ladders often stick out above the floor they lead to
    }
    const isTop = shift.mine.hasLadder(column, row) && !shift.mine.hasLadder(column, row - 1);
    const lands = isTop && moveY < 0.5 && feet <= row * BLOCK + 1;
    const nextTop = shift.mine.hasLadder(column, row + 1) && !shift.mine.hasLadder(column, row) && moveY < 0.5;
    return lands ? row * BLOCK : nextTop ? (row + 1) * BLOCK : null;
  }

  // Runs for everything with controls and a walker. While stunned the controls are
  // ignored. Emits jump, land and step.
  function movementSystem(shift) {
    for (const entity of shift.entities.with("controls", "walker")) {
      const { walker, contact, velocity, position } = entity;
      walker.stun = Math.max(0, walker.stun - STEP);
      if (isBusy(entity)) {
        continue; // a punch, flop or shout moves him by itself, see stunts.js
      }
      const free = walker.stun === 0;
      const moveX = free ? entity.controls.moveX : 0;
      const moveY = free ? entity.controls.moveY : 0;
      const { jump, dig } = entity.controls;
      walker.sinceJumpPress = jump && !walker.jumpHeld && free ? 0 : walker.sinceJumpPress + STEP;
      walker.jumpHeld = jump;
      contact.stepOffset = approach(contact.stepOffset, 0, 160 * STEP);

      updateClimbing(shift, entity, moveX, moveY, dig);
      holdWall(shift, entity, moveX, moveY, free);
      walk(shift, entity, moveX);
      fall(shift, entity, moveX, moveY);
      tryJump(shift, entity);

      const xBefore = position.x;
      moveSideways(shift.mine, entity, velocity.x * STEP);
      const pushing = moveX !== 0 && !contact.grounded && pressesRock(shift.mine, entity, Math.sign(moveX));
      walker.sinceWall = pushing || walker.wall ? 0 : walker.sinceWall + STEP;
      walker.wallSide = walker.wall || (pushing ? Math.sign(moveX) : walker.wallSide);

      const speed = velocity.y;
      moveVertically(shift.mine, entity, velocity.y * STEP, floorBelow(shift, entity, moveY));
      land(shift, entity, speed, Math.abs(position.x - xBefore));
    }
  }

  // Decides between riding the lift, climbing and neither. While digging, up and down
  // only aim the pick.
  function updateClimbing(shift, entity, moveX, moveY, dig) {
    const { walker } = entity;
    const wantsUpOrDown = Math.abs(moveY) > 0.5 && !dig;
    if (inShaft(shift, entity) && !walker.climbing) {
      stepOntoLift(shift, entity);
    }
    if (inLift(shift, entity)) {
      walker.climbing = false;
      if (wantsUpOrDown && Math.abs(moveX) < 0.4) {
        rideLift(shift, entity, moveY);
      } else {
        levelLift(shift, entity);
      }
    } else if (inCage(shift, entity)) {
      walker.climbing = false; // he waits until his feet are on its floor
      if (wantsUpOrDown) {
        pullInside(shift, entity);
      }
    } else if (!onLadder(shift, entity)) {
      walker.climbing = false;
    } else if (wantsUpOrDown) {
      // At the foot of a ladder there is nowhere further down to climb.
      const startsDown = moveY > 0 && entity.contact.grounded && overFirmGround(shift.mine, entity);
      walker.climbing = !startsDown;
    }
  }

  // With gloves, up beside a rock wall takes hold of it: `walker.wall` is its side, -1 or 1,
  // or 0. He hangs there until he turns away, reaches the ground or the wall ends.
  function holdWall(shift, entity, moveX, moveY, free) {
    const { walker, contact, velocity, controls } = entity;
    const { mine } = shift;
    const had = walker.wall;
    walker.wall = 0;
    if (!level(shift, "gloves") || !free || walker.climbing || walker.wallLock > 0 || inShaft(shift, entity)) {
      return;
    }
    const up = moveY < -0.5 && !controls.dig;
    const side = had || [Math.sign(moveX) || walker.facing, -walker.facing].find((way) => pressesRock(mine, entity, way)) || 0;
    const turnsAway = moveX * side < -0.3 && !controls.dig;
    if (!side || turnsAway || !(had || up) || (contact.grounded && !up)) {
      return;
    }
    if (pressesRock(mine, entity, side)) {
      walker.wall = side;
    } else if (had && up && overlapsRock(mine, { x: entity.position.x + side, y: entity.position.y + 6 }, entity.size)) {
      // His feet are at the top: he pulls himself over the edge.
      velocity.y = -OVER_EDGE.up;
      velocity.x = side * OVER_EDGE.along;
      walker.wallLock = OVER_EDGE.lock;
    }
  }

  const overFirmGround = (mine, { position, size }) => overlapsRock(mine, { x: position.x, y: position.y + 1 }, size);

  // Speeds up or slows down towards the speed the player asks for.
  function walk(shift, { walker, contact, velocity, bag, stunt }, moveX) {
    const drilling = isDrilling({ stunt });
    walker.wallLock = Math.max(0, walker.wallLock - STEP);
    if (moveX) {
      walker.facing = Math.sign(moveX);
    }
    if (walker.wallLock > 0) {
      return;
    }
    const fullness = bag ? Math.min(1, bagCount(bag) / bagSize(shift)) : 0;
    const topSpeed = level(shift, "boots") * PocketMiner.hatDrag(shift).speed * (drilling ? DRILL_PULL : 1) * (1 - fullness * loadSlowdown(shift.economy.levels.jump));
    const starting = moveX * velocity.x >= 0 && moveX !== 0;
    const acceleration = !contact.grounded && !walker.climbing ? STEER_IN_AIR : starting ? START_WALKING : STOP_WALKING;
    velocity.x = approach(velocity.x, moveX * topSpeed, acceleration * STEP);
  }

  // Vertical speed: climbing, gravity, holding on to walls and short jumps.
  function fall(shift, { walker, velocity, controls, digger, stunt }, moveX, moveY) {
    if (isDrilling({ stunt }) && digger.aim.y < 0) {
      velocity.y = -DRILL_LIFT;
      return;
    }
    if (walker.climbing) {
      velocity.y = moveY * level(shift, "boots");
      return;
    }
    if (walker.wall) {
      velocity.y = controls.dig ? 0 : moveY * level(shift, "boots") * WALL_CLIMB;
      return;
    }
    velocity.y = Math.min(MAX_FALL, velocity.y + GRAVITY * STEP);
    if (level(shift, "gloves") && walker.sinceWall === 0 && moveX * walker.wallSide > 0) {
      velocity.y = Math.min(velocity.y, controls.dig ? WALL_CLING_SPEED : WALL_SLIDE_SPEED);
    }
    walker.blown = walker.blown && velocity.y < 0; // a blast is no jump that can be cut short
    if (!controls.jump && walker.wallLock === 0 && !walker.blown) {
      velocity.y = Math.max(velocity.y, -jumpSpeed(shift) * JUMP_CUT);
    }
  }

  // Jumps from the ground, a ladder or, with the second gloves, a wall; with bouncy boots also
  // from nothing at all.
  function tryJump(shift, { walker, contact, velocity, position, size }) {
    if (walker.sinceJumpPress > GRACE_SECONDS) {
      return;
    }
    if (walker.climbing || contact.sinceGround <= GRACE_SECONDS) {
      velocity.y = -jumpSpeed(shift);
    } else if (level(shift, "gloves") >= JUMPS_OFF_FROM && walker.sinceWall <= GRACE_SECONDS) {
      velocity.y = -jumpSpeed(shift) * 0.92;
      velocity.x = -walker.wallSide * WALL_JUMP_PUSH;
      walker.wallLock = WALL_JUMP_LOCK;
      walker.sinceWall = Infinity;
    } else if (walker.sinceJumpPress === 0 && walker.airJumps < relicEffect(shift.economy, "springs")) {
      velocity.y = -jumpSpeed(shift) * AIR_JUMP;
      walker.airJumps += 1;
      shift.emit("boing", { x: position.x + size.width / 2, y: position.y + size.height });
    } else {
      return;
    }
    walker.climbing = false;
    walker.wall = 0;
    walker.sinceJumpPress = Infinity;
    contact.sinceGround = Infinity;
    contact.grounded = false;
    shift.emit("jump");
  }

  // Keeps the ground timer, and turns walked pixels into footsteps. `speed` is the
  // fall speed before the ground stopped it.
  function land(shift, { walker, contact, position, size }, speed, walked) {
    if (!contact.grounded) {
      contact.sinceGround += STEP;
      return;
    }
    if (contact.sinceGround > 0.15 && speed > 200) {
      shift.emit("land", { x: position.x + size.width / 2, y: position.y + size.height, speed });
    }
    contact.sinceGround = 0;
    walker.airJumps = 0;
    walker.walked += walked;
    walker.sinceStep += walked;
    if (walker.sinceStep > STEP_LENGTH) {
      walker.sinceStep = 0;
      shift.emit("step");
    }
  }

  Object.assign(PocketMiner, { movementSystem, onLadder, GRAVITY, MAX_FALL });
})();
