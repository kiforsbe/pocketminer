import { TILE_SIZE } from "./tile.js";

const JUMP_LAND_DELAY = 0.1;
const DROP_THROUGH_HOLD_TIME = 0.075;
const HORIZONTAL_IMPULSE_DECAY = 1680;
const MAX_FALL_SPEED = 920;
const GRAVITY = 1400;

export class PlayerActionSystem {
  update(player, dt, input, world) {
    player.mineCooldown = Math.max(0, player.mineCooldown - dt);
    player.jumpLockout = Math.max(0, player.jumpLockout - dt);
    player.jumpedThisFrame = false;

    const jumpHeld = input.isDown("jump");
    const movementVector = input.getMovementVector?.() ?? { x: 0, y: 0 };
    const pointerWorld = input.getPointerWorld?.(player.rendererContext);
    const pointerIsInPlayArea = Boolean(pointerWorld);
    const directionalMining = input.isDown("mine") && !pointerIsInPlayArea;
    const suppressJumpForMining = directionalMining && movementVector.y < 0;
    const wasGrounded = player.grounded;

    let direction = 0;
    if (input.isDown("left")) {
      direction -= 1;
    }
    if (input.isDown("right")) {
      direction += 1;
    }

    if (direction !== 0) {
      player.facing = Math.sign(direction);
    }

    const controlledVx = direction * player.getMoveSpeed();

    this.#updatePlatformDropState(player, dt, input, world);

    if (!suppressJumpForMining && input.wasPressed("jump") && this.#canJump(player)) {
      this.#jump(player);
    }

    player.motion.gravity = GRAVITY;
    player.motion.maxFallSpeed = MAX_FALL_SPEED;
    player.vx = controlledVx + player.impulseVx;

    const physics = player.kinematicsSystem.update({
      transform: player.transform,
      motion: player.motion,
      world,
      dt,
      verticalCollisionOptions: {
        ignorePlatformCollision: (row) => this.#shouldIgnorePlatformCollision(player, row),
      },
    });

    if (!wasGrounded && player.grounded) {
      player.jumpLockout = JUMP_LAND_DELAY;
    }

    if (!suppressJumpForMining && jumpHeld && this.#canJump(player)) {
      this.#jump(player);
    }

    const pointerTarget = player.getMiningTarget(world, pointerWorld);
    const mining = input.isDown("mine");
    const directionalMiningTarget = mining && !pointerIsInPlayArea
      ? player.getDirectionalMiningTarget(world, movementVector)
      : null;
    const activeMiningTarget = pointerTarget ?? directionalMiningTarget;
    const hoverTarget = mining ? activeMiningTarget ?? pointerTarget : pointerTarget;
    if (hoverTarget) {
      player.facing = hoverTarget.column * TILE_SIZE + TILE_SIZE * 0.5 >= player.getCenter().x ? 1 : -1;
    }

    if (mining && activeMiningTarget) {
      player.animation = "mining";
      player.currentMiningTarget = activeMiningTarget;
    } else if (Math.abs(player.vx) > 1 && player.grounded) {
      player.animation = "walk";
      player.currentMiningTarget = null;
    } else {
      player.animation = "idle";
      player.currentMiningTarget = null;
    }

    if (player.animation !== "walk") {
      player.footstepDistance = 0;
    } else {
      player.footstepDistance += physics.movedX;
    }

    player.animationTime += dt;
    this.#decayHorizontalImpulse(player, dt);
    return hoverTarget;
  }

  #decayHorizontalImpulse(player, dt) {
    player.motion.decayHorizontalImpulse(dt, HORIZONTAL_IMPULSE_DECAY);
  }

  #jump(player) {
    player.motion.jump();
  }

  #getStandingPlatformRow(player, world) {
    if (!player.grounded) {
      return null;
    }

    const feetY = player.y + player.height + 1;
    const row = Math.floor(feetY / TILE_SIZE);
    const startColumn = Math.floor((player.x + 2) / TILE_SIZE);
    const endColumn = Math.floor((player.x + player.width - 2) / TILE_SIZE);

    for (let column = startColumn; column <= endColumn; column += 1) {
      if (!world.isPlatform(column, row)) {
        continue;
      }

      const platformY = row * TILE_SIZE + 8;
      const feetBottom = player.y + player.height;
      if (Math.abs(feetBottom - platformY) <= 1.5) {
        return row;
      }
    }

    return null;
  }

  #updatePlatformDropState(player, dt, input, world) {
    const standingPlatformRow = this.#getStandingPlatformRow(player, world);
    if (standingPlatformRow !== null && input.isDown("dropPlatform")) {
      player.dropThroughHoldTime += dt;
      if (player.dropThroughPlatformRow === null && player.dropThroughHoldTime >= DROP_THROUGH_HOLD_TIME) {
        player.dropThroughPlatformRow = standingPlatformRow;
        player.grounded = false;
        player.vy = Math.max(player.vy, 80);
        player.y += 2;
      }
    } else {
      player.dropThroughHoldTime = 0;
    }

    if (player.dropThroughPlatformRow !== null) {
      const platformBottomY = (player.dropThroughPlatformRow + 1) * TILE_SIZE;
      if (player.y >= platformBottomY) {
        player.dropThroughPlatformRow = null;
      }
    }
  }

  #shouldIgnorePlatformCollision(player, row) {
    return player.dropThroughPlatformRow === row;
  }

  #canJump(player) {
    return player.grounded && player.jumpLockout <= 0;
  }
}
