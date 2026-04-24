import { TILE_SIZE } from "./tile.js";

function sampleRange([min, max], randomValue) {
  if (max <= min) {
    return min;
  }

  return min + (max - min) * randomValue;
}

export class NpcBehaviorSystem {
  update(npc, dt, world, { behaviorEnabled = true, forcedAnimationState = null } = {}) {
    if (behaviorEnabled) {
      this.updateBehavior(npc, dt, world);
    } else {
      npc.moveDirection = 0;
    }

    npc.vx = npc.moveDirection * npc.moveSpeed;
    npc.motion.gravity = npc.gravity;
    npc.motion.maxFallSpeed = npc.maxFallSpeed;

    const physics = npc.kinematicsSystem.update({
      transform: npc.transform,
      motion: npc.motion,
      world,
      dt,
    });

    this.afterPhysics(npc, dt, world, { previousX: physics.previousX, previousY: physics.previousY });

    npc.setAnimationState(forcedAnimationState ?? this.getDefaultAnimationState(npc));
    npc.animationTime += dt;
  }

  updateBehavior(npc, dt, world) {
    const randomValue = typeof world?.random === "function" ? world.random() : Math.random();

    if (npc.behaviorTimeRemaining <= 0) {
      this.chooseNextBehavior(npc, randomValue);
    }

    npc.behaviorTimeRemaining = Math.max(0, npc.behaviorTimeRemaining - dt);

    if (npc.behavior === "wander") {
      if (npc.grounded && this.shouldJumpToNearbyBlock(npc, world)) {
        npc.jump();
      }
      npc.moveDirection = npc.facing;
    } else {
      npc.moveDirection = 0;
    }
  }

  chooseNextBehavior(npc, randomValue) {
    if (npc.behavior === "wander") {
      npc.behavior = "idle";
      npc.behaviorTimeRemaining = sampleRange(npc.idleDurationRange, randomValue);
      npc.moveDirection = 0;
      return;
    }

    npc.behavior = "wander";
    npc.behaviorTimeRemaining = sampleRange(npc.wanderDurationRange, randomValue);
    npc.facing = randomValue < 0.5 ? -1 : 1;
    npc.moveDirection = npc.facing;
  }

  shouldJumpToNearbyBlock(npc, world) {
    if (!npc.grounded || npc.moveDirection === 0) {
      return false;
    }

    const direction = npc.moveDirection;
    const frontColumn = direction > 0
      ? Math.floor((npc.x + npc.width + 1) / TILE_SIZE)
      : Math.floor((npc.x - 1) / TILE_SIZE);
    const supportRow = Math.floor((npc.y + npc.height + 1) / TILE_SIZE);
    const minSupportRow = Math.max(0, supportRow - npc.jumpHeightBlocks);

    for (let candidateSupportRow = supportRow - 1; candidateSupportRow >= minSupportRow; candidateSupportRow -= 1) {
      if (!this.hasSupportTile(world, frontColumn, candidateSupportRow)) {
        continue;
      }

      const landingY = candidateSupportRow * TILE_SIZE - npc.height - 0.01;
      const landingX = direction > 0
        ? frontColumn * TILE_SIZE + 1
        : (frontColumn + 1) * TILE_SIZE - npc.width - 1;
      if (this.canOccupy(npc, world, landingX, landingY)) {
        return true;
      }
    }

    return false;
  }

  hasSupportTile(world, column, row) {
    return world.isSolid(column, row) || world.isPlatform(column, row);
  }

  canOccupy(npc, world, x, y) {
    const inset = 1;
    const left = x + inset;
    const right = x + npc.width - inset;
    const top = y + inset;
    const bottom = y + npc.height - inset;
    const startColumn = Math.floor(left / TILE_SIZE);
    const endColumn = Math.floor(right / TILE_SIZE);
    const startRow = Math.floor(top / TILE_SIZE);
    const endRow = Math.floor(bottom / TILE_SIZE);

    if (left < 0 || right > world.pixelWidth || top < 0 || bottom > world.pixelHeight) {
      return false;
    }

    for (let row = startRow; row <= endRow; row += 1) {
      for (let column = startColumn; column <= endColumn; column += 1) {
        if (world.isSolid(column, row)) {
          return false;
        }
      }
    }

    return true;
  }

  afterPhysics(npc, _dt, world) {
    if (npc.horizontalCollision && npc.grounded) {
      const randomValue = typeof world?.random === "function" ? world.random() : Math.random();
      npc.behavior = "idle";
      npc.behaviorTimeRemaining = sampleRange(npc.idleDurationRange, randomValue);
      npc.moveDirection = 0;
      npc.facing *= -1;
    }
  }

  getDefaultAnimationState(npc) {
    if (!npc.grounded) {
      return "jump";
    }

    return Math.abs(npc.vx) > 1 ? "walk" : "idle";
  }
}
