import { TILE_SIZE } from "../core/tile.js";
import { Vector2d } from "../core/vector.js";
import { DEFAULT_MOTION_GRAVITY, DEFAULT_MOTION_MAX_FALL_SPEED } from "../core/ecsComponents.js";

const JUMP_LAND_DELAY = 0.1;
const DROP_THROUGH_HOLD_TIME = 0.075;
const HORIZONTAL_IMPULSE_DECAY = 1680;

export class PlayerActionSystem {
  update(player, dt, input, world) {
    const { transform, motion, actions } = player;

    actions.mineCooldown = Math.max(0, actions.mineCooldown - dt);
    motion.jumpLockout = Math.max(0, motion.jumpLockout - dt);
    motion.jumpedThisFrame = false;

    const jumpHeld = input.isDown("jump");
    const movementVector = input.getMovementVector?.() ?? Vector2d.zero();
    const pointerWorld = input.getPointerWorld?.(player.rendererContext);
    const miningAimWorld = input.getMiningAimWorld?.();
    const pointerIsInPlayArea = Boolean(pointerWorld);
    const suppressJumpForMining = input.isDown("mine") && movementVector.y < 0;
    const wasGrounded = motion.grounded;

    let direction = 0;
    if (input.isDown("left")) {
      direction -= 1;
    }
    if (input.isDown("right")) {
      direction += 1;
    }

    if (direction !== 0) {
      motion.facing = Math.sign(direction);
    }

    const controlledVx = direction * player.getMoveSpeed();

    this.#updatePlatformDropState(player, dt, input, world);

    if (!suppressJumpForMining && input.wasPressed("jump") && this.#canJump(player)) {
      this.#jump(player);
    }

    motion.gravity = DEFAULT_MOTION_GRAVITY;
    motion.maxFallSpeed = DEFAULT_MOTION_MAX_FALL_SPEED;
    motion.vx = controlledVx + motion.impulseVx;

    const physics = player.kinematicsSystem.update({
      transform,
      motion,
      world,
      dt,
      verticalCollisionOptions: {
        ignorePlatformCollision: (row) => this.#shouldIgnorePlatformCollision(player, row),
      },
    });

    if (!wasGrounded && motion.grounded) {
      motion.jumpLockout = JUMP_LAND_DELAY;
    }

    if (!suppressJumpForMining && jumpHeld && this.#canJump(player)) {
      this.#jump(player);
    }

    const pointerTarget = player.getMiningTarget(world, pointerWorld);
    const mining = input.isDown("mine");
    const aimTarget = pointerTarget ?? player.getMiningTarget(world, miningAimWorld);
    const directionalMiningTarget = mining
      ? player.getDirectionalMiningTarget(world, movementVector)
      : null;
    const activeMiningTarget = aimTarget ?? directionalMiningTarget;
    const hoverTarget = mining ? activeMiningTarget ?? aimTarget ?? directionalMiningTarget : aimTarget ?? pointerTarget;
    if (hoverTarget) {
      motion.facing = hoverTarget.column * TILE_SIZE + TILE_SIZE * 0.5 >= player.getCenter().x ? 1 : -1;
    }

    if (mining && activeMiningTarget) {
      actions.animation = "mining";
      actions.currentMiningTarget = activeMiningTarget;
    } else if (Math.abs(motion.vx) > 1 && motion.grounded) {
      actions.animation = "walk";
      actions.currentMiningTarget = null;
    } else {
      actions.animation = "idle";
      actions.currentMiningTarget = null;
    }

    if (actions.animation !== "walk") {
      actions.footstepDistance = 0;
    } else {
      actions.footstepDistance += physics.movedX;
    }

    actions.animationTime += dt;
    this.#decayHorizontalImpulse(player, dt);
    return hoverTarget;
  }

  #decayHorizontalImpulse(player, dt) {
    player.motion.decayHorizontalImpulse(dt, HORIZONTAL_IMPULSE_DECAY);
  }

  #jump(player) {
    player.motion.jumpSpeed = player.getJumpSpeed();
    player.motion.jump();
  }

  #getStandingPlatformRow(player, world) {
    const { transform, motion } = player;
    if (!motion.grounded) {
      return null;
    }

    const feetY = transform.y + transform.height + 1;
    const row = Math.floor(feetY / TILE_SIZE);
    const startColumn = Math.floor((transform.x + 2) / TILE_SIZE);
    const endColumn = Math.floor((transform.x + transform.width - 2) / TILE_SIZE);

    for (let column = startColumn; column <= endColumn; column += 1) {
      if (!world.isPlatform(column, row)) {
        continue;
      }

      const platformY = world.getPlatformSurfaceY(row);
      const feetBottom = transform.y + transform.height;
      if (Math.abs(feetBottom - platformY) <= 1.5) {
        return row;
      }
    }

    return null;
  }

  #updatePlatformDropState(player, dt, input, world) {
    const { transform, motion, actions } = player;
    const standingPlatformRow = this.#getStandingPlatformRow(player, world);
    if (standingPlatformRow !== null && input.isDown("dropPlatform")) {
      actions.dropThroughHoldTime += dt;
      if (actions.dropThroughPlatformRow === null && actions.dropThroughHoldTime >= DROP_THROUGH_HOLD_TIME) {
        actions.dropThroughPlatformRow = standingPlatformRow;
        motion.grounded = false;
        motion.vy = Math.max(motion.vy, 80);
        transform.y += 2;
      }
    } else {
      actions.dropThroughHoldTime = 0;
    }

    if (actions.dropThroughPlatformRow !== null) {
      const platformBottomY = (actions.dropThroughPlatformRow + 1) * TILE_SIZE;
      if (transform.y >= platformBottomY) {
        actions.dropThroughPlatformRow = null;
      }
    }
  }

  #shouldIgnorePlatformCollision(player, row) {
    return player.actions.dropThroughPlatformRow === row;
  }

  #canJump(player) {
    return player.motion.grounded && player.motion.jumpLockout <= 0;
  }
}
