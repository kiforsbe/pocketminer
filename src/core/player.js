import { TILE_SIZE } from "./tile.js";
import { Entity, MotionComponent, PlayerActionComponent, PlayerProgressComponent, TransformComponent } from "./ecsComponents.js";
import { PlayerActionSystem } from "../systems/playerActionSystem.js";
import { PlayerMiningSystem } from "../systems/playerMiningSystem.js";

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
export function computeMoveSpeed(bonuses) {
  return MOVE_SPEED * (1 + (bonuses?.moveSpeed ?? 0));
}

const DEFAULT_PLAYER_BONUSES = Object.freeze({
  moveSpeed: 0,
  jumpPower: 0,
  swingRate: 0,
  pickupMagnetism: 0,
  luck: 0,
  mastery: 0,
  toolDamage: 0,
});

export class Player extends Entity {
  constructor({ x, y, miningPower = DEFAULT_MINING_POWER, bonuses = DEFAULT_PLAYER_BONUSES, kinematicsSystem, actionSystem = null, miningSystem = null, controller = null }) {
    super();
    this.transform = this.addComponent("transform", new TransformComponent({
      x,
      y,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
    }));
    this.motion = this.addComponent("motion", new MotionComponent({
      jumpSpeed: JUMP_SPEED,
      facing: 1,
      grounded: false,
      jumpLockout: 0,
      jumpedThisFrame: false,
      impulseVx: 0,
    }));
    this.actions = new PlayerActionComponent();
    this.actions = this.addComponent("actions", this.actions);
    this.progress = new PlayerProgressComponent({
      miningPower,
      bonuses,
      defaultBonuses: DEFAULT_PLAYER_BONUSES,
    });
    this.progress = this.addComponent("progress", this.progress);
    this.kinematicsSystem = kinematicsSystem;
    this.actionSystem = actionSystem ?? new PlayerActionSystem();
    this.miningSystem = miningSystem ?? new PlayerMiningSystem();
    this.rendererContext = null;
    this.controller = controller;
  }

  setController(controller) {
    this.controller = controller;
    controller?.attachPlayer?.(this);
  }

  update(dt, world) {
    this.controller?.update?.(this, dt, world);
    return this.actionSystem.update(this, dt, this.controller, world);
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
    if (!this.motion.grounded || this.actions.animation !== "walk") {
      return false;
    }

    if (this.actions.footstepDistance < FOOTSTEP_DISTANCE) {
      return false;
    }

    this.actions.footstepDistance = 0;
    return true;
  }

  consumeJump() {
    if (!this.actions.jumpedThisFrame) {
      return false;
    }

    this.actions.jumpedThisFrame = false;
    return true;
  }

  getMoveSpeed() {
    return computeMoveSpeed(this.progress.bonuses);
  }

  getJumpSpeed() {
    return JUMP_SPEED * (1 + this.progress.bonuses.jumpPower);
  }

  getCenter() {
    return this.motion.getCenter(this.transform);
  }

  applyImpulse({ x = 0, y = 0 } = {}) {
    this.motion.applyImpulse({ x, y });
  }

  touchesTileType(world, tileType, inset = 0.5) {
    const left = this.transform.x + inset;
    const right = this.transform.x + this.transform.width - inset;
    const top = this.transform.y + inset;
    const bottom = this.transform.y + this.transform.height - inset;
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