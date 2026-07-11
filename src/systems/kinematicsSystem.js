export class KinematicsSystem {
  update({
    transform,
    motion,
    world,
    dt,
    onBeforeIntegrate = null,
    onAfterGroundCheck = null,
    verticalCollisionOptions = {},
  }) {
    const previousX = transform.x;
    const previousY = transform.y;

    if (typeof onBeforeIntegrate === "function") {
      onBeforeIntegrate({ transform, motion, world, dt });
    }

    if (typeof motion.gravity !== "number" || Number.isNaN(motion.gravity)) {
      throw new TypeError("KinematicsSystem.update requires motion.gravity to be a valid number.");
    }

    if (typeof motion.maxFallSpeed !== "number" || Number.isNaN(motion.maxFallSpeed)) {
      throw new TypeError("KinematicsSystem.update requires motion.maxFallSpeed to be a valid number.");
    }

    motion.vy = Math.min(motion.maxFallSpeed, motion.vy + motion.gravity * dt);
    transform.x += motion.vx * dt;
    motion.horizontalCollision = false;
    motion.resolveHorizontal(transform, world);

    const wasGrounded = motion.grounded;
    transform.y += motion.vy * dt;
    motion.grounded = false;
    motion.resolveVertical(transform, world, previousY, verticalCollisionOptions);
    motion.clampHorizontal(transform, world);
    transform.syncGridPosition();

    if (typeof onAfterGroundCheck === "function") {
      onAfterGroundCheck({ transform, motion, world, dt, previousX, previousY, wasGrounded });
    }

    return {
      previousX,
      previousY,
      wasGrounded,
      movedX: Math.abs(transform.x - previousX),
      movedY: Math.abs(transform.y - previousY),
    };
  }
}