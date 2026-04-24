import { PLATFORM_SURFACE_OFFSET, TILE_SIZE } from "./tile.js";
import { Entity, MotionComponent, TransformComponent } from "./ecsComponents.js";

const PLAYER_WIDTH = 22;
const PLAYER_HEIGHT = 28;
const MOVE_SPEED = 200;
const GRAVITY = 1400;
const JUMP_SPEED = 460;
const MAX_FALL_SPEED = 920;
const DEFAULT_MINING_POWER = 60;
const FOOTSTEP_DISTANCE = 56;
const MINING_RANGE_TILES = 3;
const MINING_SWING_INTERVAL = 0.6;
const MINING_SWING_DAMAGE_WINDOW = 0.18;
const MINING_CRIT_CHANCE_BASE = 0.05;
const MINING_CRIT_CHANCE_PER_MASTERY = 0.35;
const MINING_CRIT_DAMAGE_MULTIPLIER = 1.75;
const JUMP_LAND_DELAY = 0.1;
const DROP_THROUGH_HOLD_TIME = 0.075;
const HORIZONTAL_IMPULSE_DECAY = 1680;
const MAX_HORIZONTAL_IMPULSE_SPEED = 520;
const MAX_VERTICAL_IMPULSE_SPEED = 760;
const DEFAULT_PLAYER_BONUSES = Object.freeze({
  moveSpeed: 0,
  jumpPower: 0,
  swingRate: 0,
  pickupMagnetism: 0,
  luck: 0,
  mastery: 0,
  toolDamage: 0,
});

const ANIMATION_SETS = {
  idle: { start: 0, frames: 4, fps: 5 },
  walk: { start: 4, frames: 6, fps: 10 },
  mining: { start: 10, frames: 4 },
};

class PlayerActionComponent {
  constructor() {
    this.animation = "idle";
    this.animationTime = 0;
    this.jumpedThisFrame = false;
    this.footstepDistance = 0;
    this.mineCooldown = 0;
    this.currentMiningTarget = null;
    this.dropThroughHoldTime = 0;
    this.dropThroughPlatformRow = null;
  }
}

class PlayerProgressComponent {
  constructor({ miningPower, bonuses }) {
    this.baseMiningPower = miningPower;
    this.bonuses = { ...DEFAULT_PLAYER_BONUSES };
    this.setPermanentBonuses(bonuses);
  }

  setPermanentBonuses(bonuses = DEFAULT_PLAYER_BONUSES) {
    this.bonuses = {
      ...DEFAULT_PLAYER_BONUSES,
      ...bonuses,
    };
  }
}

export class Player {
  constructor({ x, y, miningPower = DEFAULT_MINING_POWER, bonuses = DEFAULT_PLAYER_BONUSES, kinematicsSystem }) {
    this.entity = new Entity();
    this.transform = this.entity.addComponent("transform", new TransformComponent({
      x,
      y,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
    }));
    this.motion = this.entity.addComponent("motion", new MotionComponent({
      gravity: GRAVITY,
      maxFallSpeed: MAX_FALL_SPEED,
      jumpSpeed: JUMP_SPEED,
      facing: 1,
      grounded: false,
      jumpLockout: 0,
      jumpedThisFrame: false,
      impulseVx: 0,
    }));
    this.actions = new PlayerActionComponent();
    this.actions = this.entity.addComponent("actions", this.actions);
    this.progress = new PlayerProgressComponent({
      miningPower,
      bonuses,
    });
    this.progress = this.entity.addComponent("progress", this.progress);
    this.ecs = this.entity;
    this.kinematicsSystem = kinematicsSystem;
    this.rendererContext = null;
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

  get impulseVx() {
    return this.motion.impulseVx;
  }

  set impulseVx(value) {
    this.motion.impulseVx = value;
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

  get jumpLockout() {
    return this.motion.jumpLockout;
  }

  set jumpLockout(value) {
    this.motion.jumpLockout = value;
  }

  get animation() {
    return this.actions.animation;
  }

  set animation(value) {
    this.actions.animation = value;
  }

  get animationTime() {
    return this.actions.animationTime;
  }

  set animationTime(value) {
    this.actions.animationTime = value;
  }

  get jumpedThisFrame() {
    return this.actions.jumpedThisFrame;
  }

  set jumpedThisFrame(value) {
    this.actions.jumpedThisFrame = value;
  }

  get footstepDistance() {
    return this.actions.footstepDistance;
  }

  set footstepDistance(value) {
    this.actions.footstepDistance = value;
  }

  get mineCooldown() {
    return this.actions.mineCooldown;
  }

  set mineCooldown(value) {
    this.actions.mineCooldown = value;
  }

  get currentMiningTarget() {
    return this.actions.currentMiningTarget;
  }

  set currentMiningTarget(value) {
    this.actions.currentMiningTarget = value;
  }

  get dropThroughHoldTime() {
    return this.actions.dropThroughHoldTime;
  }

  set dropThroughHoldTime(value) {
    this.actions.dropThroughHoldTime = value;
  }

  get dropThroughPlatformRow() {
    return this.actions.dropThroughPlatformRow;
  }

  set dropThroughPlatformRow(value) {
    this.actions.dropThroughPlatformRow = value;
  }

  get baseMiningPower() {
    return this.progress.baseMiningPower;
  }

  set baseMiningPower(value) {
    this.progress.baseMiningPower = value;
  }

  get bonuses() {
    return this.progress.bonuses;
  }

  set bonuses(value) {
    this.progress.bonuses = value;
  }

  update(dt, input, world) {
    this.mineCooldown = Math.max(0, this.mineCooldown - dt);
    this.jumpLockout = Math.max(0, this.jumpLockout - dt);
    this.jumpedThisFrame = false;
    const jumpHeld = input.isDown("jump");
    const movementVector = input.getMovementVector?.() ?? { x: 0, y: 0 };
    const pointerWorld = input.getPointerWorld?.(this.rendererContext);
    const pointerIsInPlayArea = Boolean(pointerWorld);
    const directionalMining = input.isDown("mine") && !pointerIsInPlayArea;
    const suppressJumpForMining = directionalMining && movementVector.y < 0;
    const wasGrounded = this.grounded;

    let direction = 0;
    if (input.isDown("left")) {
      direction -= 1;
    }
    if (input.isDown("right")) {
      direction += 1;
    }

    if (direction !== 0) {
      this.facing = Math.sign(direction);
    }

    const controlledVx = direction * this.getMoveSpeed();

    this.#updatePlatformDropState(dt, input, world);

    if (!suppressJumpForMining && input.wasPressed("jump") && this.#canJump()) {
      this.#jump();
    }

    this.motion.gravity = GRAVITY;
    this.motion.maxFallSpeed = MAX_FALL_SPEED;
    this.vx = controlledVx + this.impulseVx;

    const physics = this.kinematicsSystem.update({
      transform: this.transform,
      motion: this.motion,
      world,
      dt,
      verticalCollisionOptions: {
        ignorePlatformCollision: (row) => this.#shouldIgnorePlatformCollision(row),
      },
    });

    if (!wasGrounded && this.grounded) {
      this.jumpLockout = JUMP_LAND_DELAY;
    }

    if (!suppressJumpForMining && jumpHeld && this.#canJump()) {
      this.#jump();
    }

    const pointerTarget = this.getMiningTarget(world, pointerWorld);
    const mining = input.isDown("mine");
    const directionalMiningTarget = mining && !pointerIsInPlayArea
      ? this.getDirectionalMiningTarget(world, movementVector)
      : null;
    const activeMiningTarget = pointerTarget ?? directionalMiningTarget;
    const hoverTarget = mining ? activeMiningTarget ?? pointerTarget : pointerTarget;
    if (hoverTarget) {
      this.facing = hoverTarget.column * TILE_SIZE + TILE_SIZE * 0.5 >= this.getCenter().x ? 1 : -1;
    }

    if (mining && activeMiningTarget) {
      this.animation = "mining";
      this.currentMiningTarget = activeMiningTarget;
    } else if (Math.abs(this.vx) > 1 && this.grounded) {
      this.animation = "walk";
      this.currentMiningTarget = null;
    } else {
      this.animation = "idle";
      this.currentMiningTarget = null;
    }

    if (this.animation !== "walk") {
      this.footstepDistance = 0;
    } else {
      this.footstepDistance += physics.movedX;
    }

    this.animationTime += dt;
    this.#decayHorizontalImpulse(dt);
    return hoverTarget;
  }

  getMiningTarget(world, pointerWorld) {
    if (!pointerWorld) {
      return null;
    }

    const column = Math.floor(pointerWorld.x / TILE_SIZE);
    const row = Math.floor(pointerWorld.y / TILE_SIZE);
    return this.#getMiningTargetAt(world, column, row);
  }

  getDirectionalMiningTarget(world, direction) {
    if (!direction || (direction.x === 0 && direction.y === 0)) {
      return null;
    }

    const playerCenter = this.getCenter();
    const originColumn = Math.floor(playerCenter.x / TILE_SIZE);
    const originRow = Math.floor(playerCenter.y / TILE_SIZE);

    for (let step = 1; step <= MINING_RANGE_TILES; step += 1) {
      const target = this.#getMiningTargetAt(
        world,
        originColumn + direction.x * step,
        originRow + direction.y * step,
      );
      if (target) {
        return target;
      }
    }

    return null;
  }

  #getMiningTargetAt(world, column, row) {
    const tile = world.getTile(column, row);
    if (!tile?.solid || !tile.mineable) {
      return null;
    }

    const playerCenter = this.getCenter();
    const tileCenterX = column * TILE_SIZE + TILE_SIZE * 0.5;
    const tileCenterY = row * TILE_SIZE + TILE_SIZE * 0.5;
    const reach = MINING_RANGE_TILES * TILE_SIZE;
    const distance = Math.hypot(tileCenterX - playerCenter.x, tileCenterY - playerCenter.y);
    if (distance > reach) {
      return null;
    }

    return { column, row, tile, distance };
  }

  mine(dt, world) {
    const target = this.currentMiningTarget;

    if (!target) {
      return { active: false, hit: false, broken: false, resource: null, target: null };
    }

    this.currentMiningTarget = target;
    if (this.mineCooldown > 0) {
      return { active: true, hit: false, broken: false, resource: null, target };
    }

    this.mineCooldown = this.getMiningSwingInterval();
    const critical = this.#rollCriticalHit(world);
    const damage = this.getMiningDamage() * (critical ? MINING_CRIT_DAMAGE_MULTIPLIER : 1);
    const result = world.damageTile(target.column, target.row, damage, { luck: this.bonuses.luck });
    return { active: true, target, critical, ...result };
  }

  setMiningPower(miningPower) {
    this.baseMiningPower = miningPower;
  }

  setPermanentBonuses(bonuses = DEFAULT_PLAYER_BONUSES) {
    this.progress.setPermanentBonuses(bonuses);
  }

  setRendererContext(renderer) {
    this.rendererContext = renderer;
  }

  consumeFootstep() {
    if (!this.grounded || this.animation !== "walk") {
      return false;
    }

    if (this.footstepDistance < FOOTSTEP_DISTANCE) {
      return false;
    }

    this.footstepDistance = 0;
    return true;
  }

  consumeJump() {
    if (!this.jumpedThisFrame) {
      return false;
    }

    this.jumpedThisFrame = false;
    return true;
  }

  getAnimationFrame() {
    const animationSet = ANIMATION_SETS[this.animation] ?? ANIMATION_SETS.idle;
    const fps = this.animation === "mining"
      ? animationSet.frames / this.getMiningSwingInterval()
      : animationSet.fps;
    const { start, frames } = animationSet;
    const frame = Math.floor(this.animationTime * fps) % frames;
    return start + frame;
  }

  getMoveSpeed() {
    return MOVE_SPEED * (1 + this.bonuses.moveSpeed);
  }

  getJumpSpeed() {
    return JUMP_SPEED * (1 + this.bonuses.jumpPower);
  }

  getMiningSwingInterval() {
    return MINING_SWING_INTERVAL / (1 + this.bonuses.swingRate);
  }

  getMiningDamage() {
    return this.baseMiningPower * (1 + this.bonuses.toolDamage) * MINING_SWING_DAMAGE_WINDOW;
  }

  #getMiningCriticalChance() {
    return Math.min(0.9, MINING_CRIT_CHANCE_BASE + this.bonuses.mastery * MINING_CRIT_CHANCE_PER_MASTERY);
  }

  #rollCriticalHit(world) {
    const roll = typeof world?.random === "function" ? world.random() : Math.random();
    return roll < this.#getMiningCriticalChance();
  }

  getCenter() {
    return this.motion.getCenter(this.transform);
  }

  applyImpulse({ x = 0, y = 0 } = {}) {
    this.motion.applyImpulse({ x, y });
    this.jumpLockout = Math.max(this.jumpLockout, JUMP_LAND_DELAY);
  }

  touchesTileType(world, tileType, inset = 0.5) {
    const left = this.x + inset;
    const right = this.x + this.width - inset;
    const top = this.y + inset;
    const bottom = this.y + this.height - inset;
    const startColumn = Math.floor(left / TILE_SIZE);
    const endColumn = Math.floor(right / TILE_SIZE);
    const startRow = Math.floor(top / TILE_SIZE);
    const endRow = Math.floor(bottom / TILE_SIZE);

    for (let row = startRow; row <= endRow; row += 1) {
      for (let column = startColumn; column <= endColumn; column += 1) {
        if (world.getTile(column, row)?.type === tileType) {
          return true;
        }
      }
    }

    return false;
  }

  #decayHorizontalImpulse(dt) {
    this.motion.decayHorizontalImpulse(dt, HORIZONTAL_IMPULSE_DECAY);
  }

  #jump() {
    this.motion.jump();
  }

  #getStandingPlatformRow(world) {
    if (!this.grounded) {
      return null;
    }

    const feetY = this.y + this.height + 1;
    const row = Math.floor(feetY / TILE_SIZE);
    const startColumn = Math.floor((this.x + 2) / TILE_SIZE);
    const endColumn = Math.floor((this.x + this.width - 2) / TILE_SIZE);

    for (let column = startColumn; column <= endColumn; column += 1) {
      if (!world.isPlatform(column, row)) {
        continue;
      }

      const platformY = row * TILE_SIZE + PLATFORM_SURFACE_OFFSET;
      const feetBottom = this.y + this.height;
      if (Math.abs(feetBottom - platformY) <= 1.5) {
        return row;
      }
    }

    return null;
  }

  #updatePlatformDropState(dt, input, world) {
    const standingPlatformRow = this.#getStandingPlatformRow(world);
    if (standingPlatformRow !== null && input.isDown("dropPlatform")) {
      this.dropThroughHoldTime += dt;
      if (this.dropThroughPlatformRow === null && this.dropThroughHoldTime >= DROP_THROUGH_HOLD_TIME) {
        this.dropThroughPlatformRow = standingPlatformRow;
        this.grounded = false;
        this.vy = Math.max(this.vy, 80);
        this.y += 2;
      }
    } else {
      this.dropThroughHoldTime = 0;
    }

    if (this.dropThroughPlatformRow !== null) {
      const platformBottomY = (this.dropThroughPlatformRow + 1) * TILE_SIZE;
      if (this.y >= platformBottomY) {
        this.dropThroughPlatformRow = null;
      }
    }
  }

  #shouldIgnorePlatformCollision(row) {
    return this.dropThroughPlatformRow === row;
  }

  #canJump() {
    return this.grounded && this.jumpLockout <= 0;
  }
}