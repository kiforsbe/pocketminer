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

    motion.vy = Math.min(motion.maxFallSpeed ?? 920, motion.vy + (motion.gravity ?? 1400) * dt);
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