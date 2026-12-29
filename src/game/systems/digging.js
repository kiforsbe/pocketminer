"use strict";

(() => {
  const { QUARTER, STEP, centreOf, dropNugget, effectOf, hitGrub } = PocketMiner;

  const REACH = 24;
  const EIGHTH = Math.PI / 4;
  const MIN_ALIGNMENT = 0.6;
  const MAX_QUARTERS_PER_SWING = 4;

  // Turns a loose aim into one of eight directions.
  function snapAim(x, y) {
    const angle = Math.round(Math.atan2(y, x) / EIGHTH) * EIGHTH;
    return { x: Math.round(Math.cos(angle)), y: Math.round(Math.sin(angle)) };
  }

  // The quarter the next swing hits. Straight aim stays in the lane the miner
  // needs to pass through, nearest first, so tunnels always end up wide enough.
  function findDigTarget(mine, entity, aim) {
    const { position, size } = entity;
    const right = position.x + size.width;
    const bottom = position.y + size.height;
    const centre = centreOf(entity);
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
        const offLane = (aim.x === 0 && gapX > 0) || (aim.y === 0 && gapY > 0)
          || (aim.x === 0 && (x === right || x + QUARTER === position.x))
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
      digger.target = findDigTarget(shift.mine, entity, digger.aim);
      digger.active = controls.dig && walker.stun === 0;
      digger.cooldown = Math.max(0, digger.cooldown - STEP);
      digger.swing = Math.max(0, digger.swing - STEP * 5);
      if (digger.active && digger.cooldown === 0) {
        swing(shift, entity);
      }
    }
  }

  function swing(shift, entity) {
    const { digger, walker } = entity;
    const { levels } = shift.economy;
    digger.cooldown = 1 / effectOf("speed", levels.speed);
    digger.swing = 1;
    if (digger.aim.x) {
      walker.facing = digger.aim.x;
    }
    if (hitGrub(shift, entity)) {
      return;
    }
    // Power left over from one quarter carries on into the next.
    let power = effectOf("power", levels.power);
    for (let bite = 0; bite < MAX_QUARTERS_PER_SWING && power > 0; bite += 1) {
      const target = findDigTarget(shift.mine, entity, digger.aim);
      if (!target) {
        break;
      }
      const x = target.qx * QUARTER + QUARTER / 2;
      const y = target.qy * QUARTER + QUARTER / 2;
      const { broken, leftover, rock, ore } = shift.mine.hit(target.qx, target.qy, power);
      shift.emit(broken ? "break" : "hit", { x, y, rock, ore, order: bite });
      if (broken && ore) {
        dropNugget(shift, ore, x, y);
      }
      power = leftover;
    }
  }

  Object.assign(PocketMiner, { snapAim, findDigTarget, diggingSystem });
})();
