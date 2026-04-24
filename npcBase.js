import { TILE_SIZE } from "./tile.js";
import { Entity, MotionComponent, TransformComponent } from "./ecsComponents.js";

const DEFAULT_GRAVITY = 1400;
const DEFAULT_MAX_FALL_SPEED = 920;

function sampleRange([min, max], randomValue) {
  if (max <= min) {
    return min;
  }

  return min + (max - min) * randomValue;
}

export class NpcBase {
  constructor({
    x,
    y,
    width,
    height,
    moveSpeed,
    jumpHeightBlocks,
    gravity = DEFAULT_GRAVITY,
    maxFallSpeed = DEFAULT_MAX_FALL_SPEED,
    idleDurationRange = [0.45, 0.95],
    wanderDurationRange = [0.9, 1.7],
    kinematicsSystem,
  }) {
    this.entity = new Entity();
    this.transform = this.entity.addComponent("transform", new TransformComponent({
      x,
      y,
      width,
      height,
    }));
    this.motion = this.entity.addComponent("motion", new MotionComponent({
      gravity,
      maxFallSpeed,
      jumpSpeed: Math.sqrt(2 * gravity * (jumpHeightBlocks * TILE_SIZE)),
      facing: 1,
      grounded: false,
      moveDirection: 0,
      behavior: "idle",
      behaviorTimeRemaining: 0,
      animationState: "idle",
      animationTime: 0,
      horizontalCollision: false,
    }));
    this.moveSpeed = moveSpeed;
    this.jumpHeightBlocks = jumpHeightBlocks;
    this.gravity = gravity;
    this.maxFallSpeed = maxFallSpeed;
    this.jumpSpeed = this.motion.jumpSpeed;
    this.idleDurationRange = idleDurationRange;
    this.wanderDurationRange = wanderDurationRange;
    this.ecs = this.entity;
    this.kinematicsSystem = kinematicsSystem;
  }

  get x() {
    return this.transform.x;
  }

  set x(value) {
    this.transform.x = value;
  }

  get y() {
    return this.transform.y;
  }

  set y(value) {
    this.transform.y = value;
  }

  get width() {
    return this.transform.width;
  }

  set width(value) {
    this.transform.width = value;
  }

  get height() {
    return this.transform.height;
  }

  set height(value) {
    this.transform.height = value;
  }

  get vx() {
    return this.motion.vx;
  }

  set vx(value) {
    this.motion.vx = value;
  }

  get vy() {
    return this.motion.vy;
  }

  set vy(value) {
    this.motion.vy = value;
  }

  get facing() {
    return this.motion.facing;
  }

  set facing(value) {
    this.motion.facing = value;
  }

  get grounded() {
    return this.motion.grounded;
  }

  set grounded(value) {
    this.motion.grounded = value;
  }

  get moveDirection() {
    return this.motion.moveDirection;
  }

  set moveDirection(value) {
    this.motion.moveDirection = value;
  }

  get behavior() {
    return this.motion.behavior;
  }

  set behavior(value) {
    this.motion.behavior = value;
  }

  get behaviorTimeRemaining() {
    return this.motion.behaviorTimeRemaining;
  }

  set behaviorTimeRemaining(value) {
    this.motion.behaviorTimeRemaining = value;
  }

  get animationState() {
    return this.motion.animationState;
  }

  set animationState(value) {
    this.motion.animationState = value;
  }

  get animationTime() {
    return this.motion.animationTime;
  }

  set animationTime(value) {
    this.motion.animationTime = value;
  }

  get horizontalCollision() {
    return this.motion.horizontalCollision;
  }

  set horizontalCollision(value) {
    this.motion.horizontalCollision = value;
  }

  get column() {
    return this.transform.column;
  }

  set column(value) {
    this.transform.column = value;
  }

  get row() {
    return this.transform.row;
  }

  set row(value) {
    this.transform.row = value;
  }

  update(dt, world, { behaviorEnabled = true, forcedAnimationState = null } = {}) {
    if (behaviorEnabled) {
      this.updateBehavior(dt, world);
    } else {
      this.moveDirection = 0;
    }

    this.vx = this.moveDirection * this.moveSpeed;
    this.motion.gravity = this.gravity;
    this.motion.maxFallSpeed = this.maxFallSpeed;

    const physics = this.kinematicsSystem.update({
      transform: this.transform,
      motion: this.motion,
      world,
      dt,
    });

    this.afterPhysics(dt, world, { previousX: physics.previousX, previousY: physics.previousY });

    this.setAnimationState(forcedAnimationState ?? this.getDefaultAnimationState());
    this.animationTime += dt;
  }

  updateBehavior(dt, world) {
    const randomValue = typeof world?.random === "function" ? world.random() : Math.random();

    if (this.behaviorTimeRemaining <= 0) {
      this.chooseNextBehavior(randomValue);
    }

    this.behaviorTimeRemaining = Math.max(0, this.behaviorTimeRemaining - dt);

    if (this.behavior === "wander") {
      if (this.grounded && this.shouldJumpToNearbyBlock(world)) {
        this.jump();
      }
      this.moveDirection = this.facing;
    } else {
      this.moveDirection = 0;
    }
  }

  chooseNextBehavior(randomValue) {
    if (this.behavior === "wander") {
      this.behavior = "idle";
      this.behaviorTimeRemaining = sampleRange(this.idleDurationRange, randomValue);
      this.moveDirection = 0;
      return;
    }

    this.behavior = "wander";
    this.behaviorTimeRemaining = sampleRange(this.wanderDurationRange, randomValue);
    this.facing = randomValue < 0.5 ? -1 : 1;
    this.moveDirection = this.facing;
  }

  shouldJumpToNearbyBlock(world) {
    if (!this.grounded || this.moveDirection === 0) {
      return false;
    }

    const direction = this.moveDirection;
    const frontColumn = direction > 0
      ? Math.floor((this.x + this.width + 1) / TILE_SIZE)
      : Math.floor((this.x - 1) / TILE_SIZE);
    const supportRow = Math.floor((this.y + this.height + 1) / TILE_SIZE);
    const minSupportRow = Math.max(0, supportRow - this.jumpHeightBlocks);

    for (let candidateSupportRow = supportRow - 1; candidateSupportRow >= minSupportRow; candidateSupportRow -= 1) {
      if (!this.hasSupportTile(world, frontColumn, candidateSupportRow)) {
        continue;
      }

      const landingY = candidateSupportRow * TILE_SIZE - this.height - 0.01;
      const landingX = direction > 0
        ? frontColumn * TILE_SIZE + 1
        : (frontColumn + 1) * TILE_SIZE - this.width - 1;
      if (this.canOccupy(world, landingX, landingY)) {
        return true;
      }
    }

    return false;
  }

  hasSupportTile(world, column, row) {
    return world.isSolid(column, row) || world.isPlatform(column, row);
  }

  jump() {
    this.motion.jump();
  }

  canOccupy(world, x, y) {
    const inset = 1;
    const left = x + inset;
    const right = x + this.width - inset;
    const top = y + inset;
    const bottom = y + this.height - inset;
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

  afterPhysics(_dt, world) {
    if (this.horizontalCollision && this.grounded) {
      const randomValue = typeof world?.random === "function" ? world.random() : Math.random();
      this.behavior = "idle";
      this.behaviorTimeRemaining = sampleRange(this.idleDurationRange, randomValue);
      this.moveDirection = 0;
      this.facing *= -1;
    }
  }

  getDefaultAnimationState() {
    if (!this.grounded) {
      return "jump";
    }

    return Math.abs(this.vx) > 1 ? "walk" : "idle";
  }

  setAnimationState(nextAnimationState) {
    if (this.animationState === nextAnimationState) {
      return;
    }

    this.animationState = nextAnimationState;
    this.animationTime = 0;
  }

  getCenter() {
    return this.motion.getCenter(this.transform);
  }
}
