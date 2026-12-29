"use strict";

(() => {
  const { QUARTER } = PocketMiner;

  const STEP = 1 / 60; // seconds per simulation step
  const EDGE = 0.001;
  const LEDGE_SPEED = -150; // rising faster than this is a jump, not a climb

  const span = (start, size) => [Math.floor((start + EDGE) / QUARTER), Math.floor((start + size - EDGE) / QUARTER)];
  const approach = (value, target, step) => (value < target ? Math.min(target, value + step) : Math.max(target, value - step));
  const centreOf = ({ position, size }) => ({ x: position.x + size.width / 2, y: position.y + size.height / 2 });

  function overlapsRock(mine, { x, y }, { width, height }) {
    const [left, right] = span(x, width);
    const [top, bottom] = span(y, height);
    for (let qy = top; qy <= bottom; qy += 1) {
      for (let qx = left; qx <= right; qx += 1) {
        if (mine.isSolid(qx, qy)) {
          return true;
        }
      }
    }
    return false;
  }

  const pressesRock = (mine, { position, size }, direction) => overlapsRock(mine, { x: position.x + direction, y: position.y }, size);

  // Stops at rock. Things that climb get over one quarter, both when walking
  // into it and when reaching a ledge in the air.
  function moveSideways(mine, { position, size, velocity, contact }, distance) {
    if (distance === 0) {
      return;
    }
    const x = position.x + distance;
    if (!overlapsRock(mine, { x, y: position.y }, size)) {
      position.x = x;
      return;
    }
    const ledge = Math.floor((position.y + size.height - EDGE) / QUARTER) * QUARTER - size.height;
    const canClimb = contact.climbsLedges
      && (contact.grounded || velocity.y > LEDGE_SPEED)
      && !overlapsRock(mine, { x: position.x, y: ledge }, size)
      && !overlapsRock(mine, { x, y: ledge }, size);
    if (canClimb) {
      contact.stepOffset += position.y - ledge;
      position.x = x;
      position.y = ledge;
      velocity.y = Math.min(velocity.y, 0);
      return;
    }
    position.x = distance > 0
      ? Math.floor((x + size.width - EDGE) / QUARTER) * QUARTER - size.width
      : (Math.floor((x + EDGE) / QUARTER) + 1) * QUARTER;
    velocity.x = 0;
  }

  // `floor` is an extra surface to land on, such as the lift.
  function moveVertically(mine, { position, size, velocity, contact }, distance, floor = null) {
    const feetBefore = position.y + size.height;
    position.y += distance;
    contact.grounded = false;
    if (overlapsRock(mine, position, size)) {
      if (distance > 0) {
        position.y = Math.floor((position.y + size.height - EDGE) / QUARTER) * QUARTER - size.height;
        contact.grounded = true;
      } else {
        position.y = (Math.floor((position.y + EDGE) / QUARTER) + 1) * QUARTER;
      }
      velocity.y = 0;
    }
    if (floor !== null && distance >= 0 && feetBefore <= floor + 1 && position.y + size.height >= floor) {
      position.y = floor - size.height;
      velocity.y = 0;
      contact.grounded = true;
    }
  }

  Object.assign(PocketMiner, { STEP, approach, centreOf, overlapsRock, pressesRock, moveSideways, moveVertically });
})();
