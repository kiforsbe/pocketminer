import { TILE_SIZE } from "./tile.js";

const SHEEP_MOVE_SPEED = 84;
const SHEEP_JUMP_HEIGHT_BLOCKS = 4;
const SHEEP_INITIAL_COUNTDOWN_SECONDS = 2;
const SHEEP_WARNING_SECONDS = 0.8;
const SHEEP_EXPLOSION_SECONDS = 0.42;
const DEFAULT_GRAVITY = 1400;
const DEFAULT_MAX_FALL_SPEED = 920;

function sampleRange([min, max], randomValue) {
  if (max <= min) {
    return min;
  }

  return min + (max - min) * randomValue;
}

export class SheepBombSystem {
  constructor({ kinematicsSystem }) {
    this.kinematicsSystem = kinematicsSystem;
    this.moveSpeed = SHEEP_MOVE_SPEED;
    this.jumpHeightBlocks = SHEEP_JUMP_HEIGHT_BLOCKS;
    this.gravity = DEFAULT_GRAVITY;
    this.maxFallSpeed = DEFAULT_MAX_FALL_SPEED;
    this.idleDurationRange = [0.35, 0.9];
    this.wanderDurationRange = [0.8, 1.6];
  }

  initialize(entity) {
    entity.motion.behavior = "idle";
    entity.motion.behaviorTimeRemaining = 0;
    entity.motion.moveDirection = 0;
    entity.phase = "active";
    entity.initialCountdownRemaining = SHEEP_INITIAL_COUNTDOWN_SECONDS;
    entity.warningTimeRemaining = SHEEP_WARNING_SECONDS;
    entity.explosionTimeRemaining = SHEEP_EXPLOSION_SECONDS;
    entity.pendingDetonation = false;
    entity.finished = false;
    return entity;
  }

  update(entity, dt, world) {
    if (entity.finished) {
      return;
    }

    if (entity.phase === "active") {
      this.updateBehavior(entity, dt, world);
      entity.initialCountdownRemaining = Math.max(0, entity.initialCountdownRemaining - dt);
      if (entity.initialCountdownRemaining <= 0) {
        entity.phase = "warning";
      }
    } else if (entity.phase === "warning") {
      entity.motion.moveDirection = 0;
      entity.motion.vx = 0;
      entity.warningTimeRemaining = Math.max(0, entity.warningTimeRemaining - dt);
      if (entity.warningTimeRemaining <= 0) {
        entity.phase = "explode";
        entity.pendingDetonation = true;
      }
    } else if (entity.phase === "explode") {
      entity.motion.moveDirection = 0;
      entity.motion.vx = 0;
      entity.explosionTimeRemaining = Math.max(0, entity.explosionTimeRemaining - dt);
      if (entity.explosionTimeRemaining <= 0) {
        entity.finished = true;
      }
    }

    entity.motion.gravity = this.gravity;
    entity.motion.maxFallSpeed = this.maxFallSpeed;
    entity.motion.vx = entity.motion.moveDirection * this.moveSpeed;

    this.kinematicsSystem.update({
      transform: entity.transform,
      motion: entity.motion,
      world,
      dt,
    });

    if (entity.phase === "warning") {
      entity.motion.animationState = "warning";
    } else if (entity.phase === "explode") {
      entity.motion.animationState = "explode";
    } else if (!entity.motion.grounded) {
      entity.motion.animationState = "jump";
    } else if (Math.abs(entity.motion.vx) > 1) {
      entity.motion.animationState = "walk";
    } else {
      entity.motion.animationState = "idle";
    }

    entity.motion.animationTime += dt;
  }

  updateBehavior(entity, dt, world) {
    const randomValue = typeof world?.random === "function" ? world.random() : Math.random();

    if (entity.motion.behaviorTimeRemaining <= 0) {
      this.chooseNextBehavior(entity, randomValue);
    }

    entity.motion.behaviorTimeRemaining = Math.max(0, entity.motion.behaviorTimeRemaining - dt);

    if (entity.motion.behavior === "wander") {
      if (entity.motion.grounded && this.shouldJumpToNearbyBlock(entity, world)) {
        this.jump(entity);
      }

      entity.motion.moveDirection = entity.motion.facing;
      return;
    }

    entity.motion.moveDirection = 0;
  }

  chooseNextBehavior(entity, randomValue) {
    if (entity.motion.behavior === "wander") {
      entity.motion.behavior = "idle";
      entity.motion.behaviorTimeRemaining = sampleRange(this.idleDurationRange, randomValue);
      entity.motion.moveDirection = 0;
      return;
    }

    entity.motion.behavior = "wander";
    entity.motion.behaviorTimeRemaining = sampleRange(this.wanderDurationRange, randomValue);
    entity.motion.facing = randomValue < 0.5 ? -1 : 1;
    entity.motion.moveDirection = entity.motion.facing;
  }

  shouldJumpToNearbyBlock(entity, world) {
    if (!entity.motion.grounded || entity.motion.moveDirection === 0) {
      return false;
    }

    const direction = entity.motion.moveDirection;
    const frontColumn = direction > 0
      ? Math.floor((entity.transform.x + entity.transform.width + 1) / TILE_SIZE)
      : Math.floor((entity.transform.x - 1) / TILE_SIZE);
    const supportRow = Math.floor((entity.transform.y + entity.transform.height + 1) / TILE_SIZE);
    const minSupportRow = Math.max(0, supportRow - this.jumpHeightBlocks);

    for (let candidateSupportRow = supportRow - 1; candidateSupportRow >= minSupportRow; candidateSupportRow -= 1) {
      if (!this.hasSupportTile(world, frontColumn, candidateSupportRow)) {
        continue;
      }

      const landingY = candidateSupportRow * TILE_SIZE - entity.transform.height - 0.01;
      const landingX = direction > 0
        ? frontColumn * TILE_SIZE + 1
        : (frontColumn + 1) * TILE_SIZE - entity.transform.width - 1;
      if (this.canOccupy(entity, world, landingX, landingY)) {
        return true;
      }
    }

    return false;
  }

  hasSupportTile(world, column, row) {
    return world.isSolid(column, row) || world.isPlatform(column, row);
  }

  canOccupy(entity, world, x, y) {
    const inset = 1;
    const left = x + inset;
    const right = x + entity.transform.width - inset;
    const top = y + inset;
    const bottom = y + entity.transform.height - inset;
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

  jump(entity) {
    if (!entity.motion.grounded) {
      return;
    }

    entity.motion.vy = -entity.motion.jumpSpeed;
    entity.motion.grounded = false;
  }
}