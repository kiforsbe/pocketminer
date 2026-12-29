"use strict";

// Aiming and swinging the pick. The aim follows the right stick, else the
// walking direction, else the way the miner faces.
(() => {
  const { BLOCK, QUARTER, STEP, approach, buzzFactor, centreOf, digPower, effectOf, hasSkill, hitBoss, hitChest, hitGrub, hitMonster, isBusy, isDrilling, mineOre, overlapsRock, skillEffect } = PocketMiner;

  const REACH = 24; // pixels from his body
  const EIGHTH = Math.PI / 4; // of a full turn, in radians
  const MIN_ALIGNMENT = 0.6; // for diagonal aim: 1 is dead ahead, 0 is sideways
  const MAX_QUARTERS_PER_SWING = 4; // keeps a very strong pick from drilling far ahead

  // The Drill, see stunts.js: many small bites instead of a few big ones.
  const DRILL_SWINGS = 14; // a second, or twice his usual speed if that is more
  const DRILL_POWER = 1.6;

  const LINE_UP_SPEED = 50; // gentle enough to feel like his own step

  // Turns a loose aim into one of eight directions.
  // Returns { x, y } with each -1, 0 or 1.
  function snapAim(x, y) {
    const angle = Math.round(Math.atan2(y, x) / EIGHTH) * EIGHTH;
    return { x: Math.round(Math.cos(angle)), y: Math.round(Math.sin(angle)) };
  }

  // The quarter the next swing hits, { qx, qy } or null. Straight aim stays in one
  // lane, nearest first. Sideways that is what his body needs to pass. Up and down it
  // is the whole block he stands in: he would fit through half of one, but a ladder
  // would not.
  function findDigTarget(mine, entity, aim) {
    const { position, size } = entity;
    const right = position.x + size.width;
    const bottom = position.y + size.height;
    const centre = centreOf(entity);
    const block = Math.floor(centre.x / BLOCK);
    const straight = aim.x === 0 || aim.y === 0;
    let best = null;
    for (let qy = Math.floor((position.y - REACH) / QUARTER); qy <= Math.floor((bottom + REACH) / QUARTER); qy += 1) {
      for (let qx = Math.floor((position.x - REACH) / QUARTER); qx <= Math.floor((right + REACH) / QUARTER); qx += 1) {
        if (!mine.canDig(qx, qy)) {
          continue;
        }
        const x = qx * QUARTER;
        const y = qy * QUARTER;
        const gapX = Math.max(x - right, position.x - (x + QUARTER), 0);
        const gapY = Math.max(y - bottom, position.y - (y + QUARTER), 0);
        // Outside the lane, or only touching the body's edge, which does not block him.
        const offLane = (aim.x === 0 && qx >> 1 !== block) || (aim.y === 0 && gapY > 0)
          || (aim.y === 0 && (y === bottom || y + QUARTER === position.y));
        if (offLane || Math.hypot(gapX, gapY) > REACH) {
          continue;
        }
        const toX = x + QUARTER / 2 - centre.x;
        const toY = y + QUARTER / 2 - centre.y;
        const along = toX * aim.x + toY * aim.y;
        const distance = Math.hypot(toX, toY);
        const alignment = along / (Math.hypot(aim.x, aim.y) * distance);
        if (straight ? along <= 0 : alignment < MIN_ALIGNMENT) {
          continue;
        }
        // Straight: the nearest rank first, then the middle of it. Diagonal: near and well
        // in line. Lowest wins.
        const score = straight
          ? (aim.x ? gapX : gapY) * 10 + Math.abs(aim.x ? toY : toX) * 0.1
          : distance - alignment * QUARTER;
        if (!best || score < best.score) {
          best = { qx, qy, score };
        }
      }
    }
    return best;
  }

  // Aims every step, so the target can be drawn, and swings while dig is held.
  function diggingSystem(shift) {
    for (const entity of shift.entities.with("controls", "digger")) {
      const { controls, digger, walker } = entity;
      if (Math.hypot(controls.aimX, controls.aimY) > 0.1) {
        digger.aim = snapAim(controls.aimX, controls.aimY);
      } else if (Math.hypot(controls.moveX, controls.moveY) > 0.3) {
        digger.aim = snapAim(controls.moveX, controls.moveY);
      } else {
        digger.aim = { x: walker.facing, y: 0 };
      }
      if ((controls.dig || isDrilling(entity)) && digger.aim.x === 0) {
        lineUp(shift.mine, entity);
      }
      digger.target = findDigTarget(shift.mine, entity, digger.aim);
      const drilling = isDrilling(entity);
      digger.active = (controls.dig || drilling) && walker.stun === 0 && !isBusy(entity);
      digger.cooldown = Math.max(0, digger.cooldown - STEP);
      digger.swing = Math.max(0, digger.swing - STEP * 5); // a swing is shown for a fifth of a second
      if (digger.active && digger.cooldown === 0) {
        swing(shift, entity);
      }
    }
  }

  // Slides him off the neighbouring block while he digs up or down, or he would stay
  // standing on its edge over the hole he has just made.
  function lineUp(mine, { position, size }) {
    const left = Math.floor((position.x + size.width / 2) / BLOCK) * BLOCK;
    const target = Math.max(left, Math.min(left + BLOCK - size.width, position.x));
    const x = approach(position.x, target, LINE_UP_SPEED * STEP);
    if (!overlapsRock(mine, { x, y: position.y }, size)) {
      position.x = x;
    }
  }

  // One blow: a monster, grub, chest or boss in the way takes it, otherwise the rock does.
  function swing(shift, entity) {
    const { digger, walker } = entity;
    const { levels } = shift.economy;
    const drilling = isDrilling(entity);
    const speed = effectOf("speed", levels.speed) * buzzFactor(shift);
    digger.cooldown = 1 / (drilling ? Math.max(DRILL_SWINGS, speed * 2) : speed);
    digger.swing = 1;
    if (digger.aim.x) {
      walker.facing = digger.aim.x;
    }
    if (hitMonster(shift, entity) || hitGrub(shift, entity) || hitChest(shift, entity) || hitBoss(shift, entity)) {
      return;
    }
    // Power left over from one quarter carries on into the next.
    const strength = digPower(shift.economy) * (drilling ? DRILL_POWER : 1);
    const first = findDigTarget(shift.mine, entity, digger.aim);
    let power = strength;
    for (let bite = 0; bite < MAX_QUARTERS_PER_SWING && power > 0; bite += 1) {
      const target = findDigTarget(shift.mine, entity, digger.aim);
      if (!target) {
        break;
      }
      const x = target.qx * QUARTER + QUARTER / 2;
      const y = target.qy * QUARTER + QUARTER / 2;
      const { broken, leftover, rock, ore } = shift.mine.hit(target.qx, target.qy, power);
      shift.emit(broken ? "break" : "hit", { x, y, rock, ore, order: bite });
      if (broken) {
        mineOre(shift, { ...target, ore, source: "swing" });
      }
      power = leftover;
    }
    if (first && hasSkill(shift.economy, "pick")) {
      hitAround(shift, first, strength * skillEffect(shift.economy, "pick"));
    }
  }

  // The Big Pick also hits the four quarters beside the one he aimed at.
  function hitAround(shift, { qx, qy }, power) {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (shift.mine.canDig(qx + x, qy + y)) {
        const at = { x: (qx + x) * QUARTER + QUARTER / 2, y: (qy + y) * QUARTER + QUARTER / 2 };
        const { broken, rock, ore } = shift.mine.hit(qx + x, qy + y, power);
        shift.emit(broken ? "break" : "hit", { ...at, rock, ore, order: 1 });
        if (broken) {
          mineOre(shift, { qx: qx + x, qy: qy + y, ore, source: "swing" });
        }
      }
    }
  }

  Object.assign(PocketMiner, { snapAim, findDigTarget, diggingSystem });
})();
