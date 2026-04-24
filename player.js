import { TILE_SIZE } from "./tile.js";
import { Entity, MotionComponent, PlayerActionComponent, PlayerProgressComponent, TransformComponent } from "./ecsComponents.js";
import { PlayerActionSystem } from "./playerActionSystem.js";
import { PlayerMiningSystem } from "./playerMiningSystem.js";

const PLAYER_WIDTH = 22;
const PLAYER_HEIGHT = 28;
const MOVE_SPEED = 200;
const JUMP_SPEED = 460;
const DEFAULT_MINING_POWER = 60;
const FOOTSTEP_DISTANCE = 56;
const MINING_RANGE_TILES = 3;
const MINING_SWING_INTERVAL = 0.6;
const MINING_SWING_DAMAGE_WINDOW = 0.18;
const MINING_CRIT_CHANCE_BASE = 0.05;
const MINING_CRIT_CHANCE_PER_MASTERY = 0.35;
const MINING_CRIT_DAMAGE_MULTIPLIER = 1.75;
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

export class Player {
  constructor({ x, y, miningPower = DEFAULT_MINING_POWER, bonuses = DEFAULT_PLAYER_BONUSES, kinematicsSystem, actionSystem = null, miningSystem = null }) {
    this.entity = new Entity();
    this.transform = this.entity.addComponent("transform", new TransformComponent({
      x,
      y,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
    }));
    this.motion = this.entity.addComponent("motion", new MotionComponent({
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
      defaultBonuses: DEFAULT_PLAYER_BONUSES,
    });
    this.progress = this.entity.addComponent("progress", this.progress);
    this.ecs = this.entity;
    this.kinematicsSystem = kinematicsSystem;
    this.actionSystem = actionSystem ?? new PlayerActionSystem();
    this.miningSystem = miningSystem ?? new PlayerMiningSystem();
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
    return this.actionSystem.update(this, dt, input, world);
  }

  getMiningTarget(world, pointerWorld) {
    return this.miningSystem.getMiningTarget(this, world, pointerWorld);
  }

  getDirectionalMiningTarget(world, direction) {
    return this.miningSystem.getDirectionalMiningTarget(this, world, direction);
  }

  mine(dt, world) {
    return this.miningSystem.mine(this, dt, world);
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

  getMoveSpeed() {
    return MOVE_SPEED * (1 + this.bonuses.moveSpeed);
  }

  getJumpSpeed() {
    return JUMP_SPEED * (1 + this.bonuses.jumpPower);
  }

  getCenter() {
    return this.motion.getCenter(this.transform);
  }

  applyImpulse({ x = 0, y = 0 } = {}) {
    this.motion.applyImpulse({ x, y });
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

}