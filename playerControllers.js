import { ITEM_DEFINITIONS } from "./inventory.js";
import { TILE_SIZE, TILE_TYPES } from "./tile.js";

const ATTRACT_TARGET_SCAN_RADIUS_TILES = 10;
const ATTRACT_JUMP_HOLD_SECONDS = 0.12;
const ATTRACT_MINE_HOLD_SECONDS = 0.18;
const ATTRACT_RESELECT_TARGET_SECONDS = 0.45;

function cloneVector(vector = { x: 0, y: 0 }) {
  return {
    x: Math.sign(vector.x ?? 0),
    y: Math.sign(vector.y ?? 0),
  };
}

function getTargetValue(tile) {
  if (!tile) {
    return 0;
  }

  if (tile.type === TILE_TYPES.CHEST) {
    return 1200;
  }

  const dropValue = ITEM_DEFINITIONS[tile.definition?.drop]?.value ?? 0;
  return dropValue * 140;
}

export class PlayerInputController {
  constructor(input) {
    this.input = input;
    this.kind = "player";
    this.player = null;
  }

  attachPlayer(player) {
    this.player = player;
  }

  update() {}

  isDown(action) {
    return this.input.isDown(action);
  }

  wasPressed(action) {
    return this.input.wasPressed(action);
  }

  wasReleased(action) {
    return this.input.wasReleased(action);
  }

  getMovementVector() {
    return cloneVector(this.input.getMovementVector?.());
  }

  getPointerWorld(renderer) {
    return this.input.getPointerWorld?.(renderer) ?? null;
  }

  getPlacementAimWorld(context) {
    return this.input.getPlacementAimWorld?.(context) ?? null;
  }

  endFrame() {}
}

export class AttractModePlayerController {
  constructor() {
    this.kind = "npc";
    this.player = null;
    this.world = null;
    this.template = null;
    this.currentTarget = null;
    this.targetReselectCooldown = 0;
    this.jumpHoldRemaining = 0;
    this.mineHoldRemaining = 0;
    this.pointerWorld = null;
    this.movementVector = { x: 0, y: 0 };
    this.actionsDown = new Set();
    this.actionsPressed = new Set();
    this.actionsReleased = new Set();
  }

  attachPlayer(player) {
    this.player = player;
  }

  setSession({ world, template, player } = {}) {
    this.world = world ?? this.world;
    this.template = template ?? this.template;
    this.player = player ?? this.player;
    this.currentTarget = null;
    this.targetReselectCooldown = 0;
    this.jumpHoldRemaining = 0;
    this.mineHoldRemaining = 0;
    this.pointerWorld = null;
    this.movementVector = { x: 0, y: 0 };
    this.actionsDown.clear();
    this.actionsPressed.clear();
    this.actionsReleased.clear();
  }

  reset() {
    this.setSession({ world: null, template: null, player: null });
  }

  update(player = this.player, dt = 0, world = this.world) {
    this.player = player ?? this.player;
    this.world = world ?? this.world;
    this.actionsPressed.clear();
    this.actionsReleased.clear();

    if (!this.player || !this.world) {
      this.actionsDown.clear();
      this.pointerWorld = null;
      this.movementVector = { x: 0, y: 0 };
      return;
    }

    this.targetReselectCooldown = Math.max(0, this.targetReselectCooldown - dt);
    this.jumpHoldRemaining = Math.max(0, this.jumpHoldRemaining - dt);
    this.mineHoldRemaining = Math.max(0, this.mineHoldRemaining - dt);

    if (!this.currentTarget || this.#shouldRetarget()) {
      this.currentTarget = this.#selectTarget();
      this.targetReselectCooldown = ATTRACT_RESELECT_TARGET_SECONDS;
    }

    const nextActionsDown = new Set();
    const nextMovement = { x: 0, y: 0 };
    const playerCenter = this.player.getCenter();

    if (this.currentTarget) {
      const targetCenterX = this.currentTarget.column * TILE_SIZE + TILE_SIZE * 0.5;
      const targetCenterY = this.currentTarget.row * TILE_SIZE + TILE_SIZE * 0.5;
      const distance = Math.hypot(targetCenterX - playerCenter.x, targetCenterY - playerCenter.y);
      const direction = Math.sign(targetCenterX - playerCenter.x);
      const targetInRange = distance <= TILE_SIZE * 3.15;

      this.pointerWorld = { x: targetCenterX, y: targetCenterY };
      nextMovement.x = direction;

      if (targetInRange) {
        this.mineHoldRemaining = Math.max(this.mineHoldRemaining, ATTRACT_MINE_HOLD_SECONDS);
      }

      if (this.mineHoldRemaining > 0) {
        nextActionsDown.add("mine");
      }

      const shouldJump = this.#shouldJumpTowardsTarget(direction, targetCenterY);
      if (shouldJump) {
        this.jumpHoldRemaining = Math.max(this.jumpHoldRemaining, ATTRACT_JUMP_HOLD_SECONDS);
      }

      if (this.jumpHoldRemaining > 0) {
        nextActionsDown.add("jump");
      }

      if (shouldJump && !this.actionsDown.has("jump")) {
        this.actionsPressed.add("jump");
      }
    } else {
      this.pointerWorld = null;
    }

    this.movementVector = cloneVector(nextMovement);

    const previousDown = this.actionsDown;
    this.actionsDown = nextActionsDown;

    for (const action of nextActionsDown) {
      if (!previousDown.has(action)) {
        this.actionsPressed.add(action);
      }
    }

    for (const action of previousDown) {
      if (!nextActionsDown.has(action)) {
        this.actionsReleased.add(action);
      }
    }
  }

  isDown(action) {
    return this.actionsDown.has(action);
  }

  wasPressed(action) {
    return this.actionsPressed.has(action);
  }

  wasReleased(action) {
    return this.actionsReleased.has(action);
  }

  getMovementVector() {
    return this.movementVector;
  }

  getPointerWorld() {
    return this.pointerWorld;
  }

  getPlacementAimWorld() {
    return null;
  }

  endFrame() {
    this.actionsPressed.clear();
    this.actionsReleased.clear();
  }

  #shouldRetarget() {
    if (!this.currentTarget || !this.world) {
      return true;
    }

    const tile = this.world.getTile(this.currentTarget.column, this.currentTarget.row);
    return !tile?.solid || this.targetReselectCooldown <= 0;
  }

  #selectTarget() {
    if (!this.player || !this.world) {
      return null;
    }

    const playerCenter = this.player.getCenter();
    const originColumn = Math.floor(playerCenter.x / TILE_SIZE);
    const originRow = Math.floor(playerCenter.y / TILE_SIZE);
    const startColumn = Math.max(0, originColumn - ATTRACT_TARGET_SCAN_RADIUS_TILES);
    const endColumn = Math.min(this.world.columns - 1, originColumn + ATTRACT_TARGET_SCAN_RADIUS_TILES);
    const startRow = Math.max(this.world.surfaceRow + 1, originRow - ATTRACT_TARGET_SCAN_RADIUS_TILES);
    const endRow = Math.min(this.world.rows - 1, originRow + ATTRACT_TARGET_SCAN_RADIUS_TILES);

    let bestTarget = null;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let row = startRow; row <= endRow; row += 1) {
      for (let column = startColumn; column <= endColumn; column += 1) {
        const tile = this.world.getTile(column, row);
        if (!tile?.solid || !tile.mineable) {
          continue;
        }

        const tileCenterX = column * TILE_SIZE + TILE_SIZE * 0.5;
        const tileCenterY = row * TILE_SIZE + TILE_SIZE * 0.5;
        const distance = Math.hypot(tileCenterX - playerCenter.x, tileCenterY - playerCenter.y);
        const score = getTargetValue(tile) - distance + Math.max(0, row - this.world.surfaceRow) * 10;

        if (score > bestScore) {
          bestScore = score;
          bestTarget = {
            column,
            row,
            tile,
          };
        }
      }
    }

    return bestTarget;
  }

  #shouldJumpTowardsTarget(direction, targetCenterY) {
    if (!this.player?.motion?.grounded || direction === 0) {
      return false;
    }

    const player = this.player;
    const world = this.world;
    const frontX = direction > 0
      ? player.transform.x + player.transform.width + 4
      : player.transform.x - 4;
    const frontColumn = Math.floor(frontX / TILE_SIZE);
    const footRow = Math.floor((player.transform.y + player.transform.height + 1) / TILE_SIZE);
    const headRow = Math.floor((player.transform.y + 4) / TILE_SIZE);
    const bodyBlocked = world.isSolid(frontColumn, footRow) || world.isSolid(frontColumn, headRow);
    const needsVerticalGain = targetCenterY < player.getCenter().y - TILE_SIZE * 0.75;

    return bodyBlocked || needsVerticalGain;
  }
}

export function createPlayerInputController(input) {
  return new PlayerInputController(input);
}

export function createAttractModeController() {
  return new AttractModePlayerController();
}