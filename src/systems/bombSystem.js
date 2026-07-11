import { TILE_SIZE } from "../core/tile.js";
import { BOMB_CAPACITY_ROOT_ID, BOMB_TYPE_ROOT_ID, getToolDefinition } from "../core/tools.js";
import { SHEEP_BOMB_KIND, SheepBombEntity } from "./sheepBombEcs.js";
import { Entity, BombStateComponent, MotionComponent, TransformComponent } from "../core/ecsComponents.js";
import { BombRuntimeSystem } from "./bombRuntimeSystem.js";
import { SheepBombSystem } from "./sheepBombSystem.js";

const BOMB_PLACE_RANGE_TILES = 6;
const BOMB_FALL_GRAVITY = 1400;
const BOMB_COOLDOWN_SECONDS = 3;
const BOMB_BLAST_RADIUS = 1;
const DEFAULT_BOMB_DAMAGE = 10;
const DEFAULT_BOMB_BLAST_RADIUS = 1;
const BOMB_PLAYER_IMPULSE_RADIUS = TILE_SIZE * 2.25;
const BOMB_PLAYER_MAX_IMPULSE = 540;

export const BOMB_FUSE_SECONDS = 2;

export class BombEntity extends Entity {
  constructor({ x, y, column, row, damage, blastRadius, spriteRow = 0 }) {
    super();
    this.transform = this.addComponent("transform", new TransformComponent({
      x,
      y,
      width: TILE_SIZE,
      height: TILE_SIZE,
    }));
    this.state = this.addComponent("state", new BombStateComponent({
      fuseRemaining: BOMB_FUSE_SECONDS,
      damage,
      blastRadius,
      spriteRow,
    }));
    this.motion = this.addComponent("motion", new MotionComponent({
      vx: 0,
      vy: 0,
      gravity: BOMB_FALL_GRAVITY,
      maxFallSpeed: 920,
      grounded: false,
    }));
    this.transform.column = column;
    this.transform.row = row;
  }
}

export class BombSystem {
  constructor({
    gameState,
    input,
    renderer,
    audio,
    getPlayer,
    getWorld,
    floatingTextSystem,
    particleSystem,
    onBrokenTileResult,
    kinematicsSystem,
  }) {
    this.gameState = gameState;
    this.input = input;
    this.renderer = renderer;
    this.audio = audio;
    this.getPlayer = getPlayer;
    this.getWorld = getWorld;
    this.floatingTextSystem = floatingTextSystem;
    this.particleSystem = particleSystem;
    this.onBrokenTileResult = onBrokenTileResult;
    this.kinematicsSystem = kinematicsSystem;
    this.sheepBombSystem = new SheepBombSystem({ kinematicsSystem });
    this.bombRuntimeSystem = new BombRuntimeSystem({
      getWorld,
      detonateBomb: (bomb) => this.#detonateBomb(bomb),
      sheepBombSystem: this.sheepBombSystem,
      kinematicsSystem,
    });
  }

  #isBombsUnlocked() {
    return Boolean(this.gameState.bombUnlockId);
  }

  #getCurrentBombTypeDefinition() {
    if (!this.#isBombsUnlocked()) {
      return null;
    }

    return getToolDefinition(this.gameState.bombTypeUpgradeId ?? BOMB_TYPE_ROOT_ID);
  }

  #getCurrentBombCapacityDefinition() {
    if (!this.#isBombsUnlocked()) {
      return null;
    }

    return getToolDefinition(this.gameState.bombCapacityUpgradeId ?? BOMB_CAPACITY_ROOT_ID);
  }

  #getBlastDistanceLimit(blastRadius) {
    return blastRadius <= 1 ? Math.SQRT2 : blastRadius;
  }

  #getBlastOffsets(blastRadius) {
    const distanceLimit = this.#getBlastDistanceLimit(blastRadius);
    const maxOffset = Math.ceil(distanceLimit);
    const offsets = [];

    for (let rowOffset = -maxOffset; rowOffset <= maxOffset; rowOffset += 1) {
      for (let columnOffset = -maxOffset; columnOffset <= maxOffset; columnOffset += 1) {
        if (columnOffset === 0 && rowOffset === 0) {
          continue;
        }

        if (Math.hypot(columnOffset, rowOffset) > distanceLimit) {
          continue;
        }

        offsets.push({ columnOffset, rowOffset });
      }
    }

    return offsets;
  }

  #hasLineOfSightToCell(origin, target, targetColumn, targetRow) {
    const world = this.getWorld();
    const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
    const steps = Math.max(1, Math.ceil(distance / 8));
    for (let step = 1; step <= steps; step += 1) {
      const progress = step / steps;
      const sampleX = origin.x + (target.x - origin.x) * progress;
      const sampleY = origin.y + (target.y - origin.y) * progress;
      const column = Math.floor(sampleX / TILE_SIZE);
      const row = Math.floor(sampleY / TILE_SIZE);
      if (column === targetColumn && row === targetRow) {
        return true;
      }
      if (world.isSolid(column, row)) {
        return false;
      }
    }

    return true;
  }

  #hasExplosionLineOfSight(origin, target) {
    const world = this.getWorld();
    const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
    const steps = Math.max(1, Math.ceil(distance / 8));
    for (let step = 1; step < steps; step += 1) {
      const progress = step / steps;
      const sampleX = origin.x + (target.x - origin.x) * progress;
      const sampleY = origin.y + (target.y - origin.y) * progress;
      const column = Math.floor(sampleX / TILE_SIZE);
      const row = Math.floor(sampleY / TILE_SIZE);
      if (world.isSolid(column, row)) {
        return false;
      }
    }

    return true;
  }

  #hasBombAt(column, row) {
    return this.gameState.bombs.some((bomb) => bomb.transform?.column === column && bomb.transform?.row === row);
  }

  #playerOccupiesCell(column, row) {
    const player = this.getPlayer();
    const { transform } = player;
    const left = column * TILE_SIZE;
    const top = row * TILE_SIZE;
    const right = left + TILE_SIZE;
    const bottom = top + TILE_SIZE;
    return !(
      transform.x + transform.width <= left
      || transform.x >= right
      || transform.y + transform.height <= top
      || transform.y >= bottom
    );
  }

  #getPlacementTarget() {
    const world = this.getWorld();
    const player = this.getPlayer();
    const aimWorld = this.input.getPlacementAimWorld?.({
      player,
      renderer: this.renderer,
      maxRangeTiles: BOMB_PLACE_RANGE_TILES,
    });
    if (!aimWorld) {
      return null;
    }

    const column = Math.floor(aimWorld.x / TILE_SIZE);
    const row = Math.floor(aimWorld.y / TILE_SIZE);

    if ((!world.canPlacePlatform(column, row) && !this.#playerOccupiesCell(column, row)) || this.#hasBombAt(column, row)) {
      return null;
    }

    const playerCenter = player.getCenter();
    const targetCenterX = column * TILE_SIZE + TILE_SIZE * 0.5;
    const targetCenterY = row * TILE_SIZE + TILE_SIZE * 0.5;
    if (Math.hypot(targetCenterX - playerCenter.x, targetCenterY - playerCenter.y) > BOMB_PLACE_RANGE_TILES * TILE_SIZE) {
      return null;
    }

    if (!this.#hasLineOfSightToCell(playerCenter, { x: targetCenterX, y: targetCenterY }, column, row)) {
      return null;
    }

    return {
      column,
      row,
      x: column * TILE_SIZE,
      y: row * TILE_SIZE,
    };
  }

  #refillChargesIfReady() {
    const capacity = this.getCapacity();
    if (capacity <= 0) {
      this.gameState.bombCharges = 0;
      this.gameState.bombCooldown = 0;
      return;
    }

    if (this.gameState.bombCharges > capacity) {
      this.gameState.bombCharges = capacity;
    }

    if (this.gameState.bombCharges >= capacity) {
      this.gameState.bombCooldown = 0;
      return;
    }

    if (this.gameState.bombCooldown <= 0) {
      this.gameState.bombCharges += 1;
      this.gameState.bombCooldown = this.gameState.bombCharges < capacity ? this.getCooldownDuration() : 0;
    }
  }

  #getBombOrigin(bomb) {
    if (bomb?.transform) {
      return bomb.transform.getBlastOrigin();
    }

    return {
      x: bomb.transform.column * TILE_SIZE + TILE_SIZE * 0.5,
      y: bomb.transform.row * TILE_SIZE + TILE_SIZE * 0.5,
    };
  }

  #createBombEntity(target, currentBomb) {
    const damage = currentBomb?.bombDamage ?? DEFAULT_BOMB_DAMAGE;
    const blastRadius = currentBomb?.bombBlastRadius ?? DEFAULT_BOMB_BLAST_RADIUS;

    if (currentBomb?.bombKind === SHEEP_BOMB_KIND) {
      return this.sheepBombSystem.initialize(new SheepBombEntity({
        x: target.x + 4,
        y: target.y + 8,
        damage,
        blastRadius,
      }));
    }

    return new BombEntity({
      x: target.x,
      y: target.y,
      column: target.column,
      row: target.row,
      damage,
      blastRadius,
      spriteRow: currentBomb?.bombSpriteRow ?? 0,
    });
  }

  #placeBomb() {
    const bombIsPrimary = this.gameState.primaryTool === "bomb";
    const usingPrimaryTool = bombIsPrimary && this.input.wasPressed("usePrimaryTool");
    const usingBombKey = bombIsPrimary ? this.input.wasPressed("placePlatform") : this.input.wasPressed("placeBomb");
    const usingGamepadTool = (bombIsPrimary && this.input.wasReleased("leftTool"))
      || (!bombIsPrimary && this.input.wasReleased("rightTool"));
    if (
      this.gameState.phase !== "playing"
      || this.getCapacity() <= 0
      || this.gameState.bombCharges <= 0
      || !(usingBombKey || usingPrimaryTool || usingGamepadTool)
    ) {
      return;
    }

    const target = this.#getPlacementTarget();
    const currentBomb = this.#getCurrentBombTypeDefinition();
    if (!target) {
      return;
    }

    this.gameState.bombs.push(this.#createBombEntity(target, currentBomb));
    this.gameState.bombCharges = Math.max(0, this.gameState.bombCharges - 1);
    if (this.gameState.bombCharges < this.getCapacity() && this.gameState.bombCooldown <= 0) {
      this.gameState.bombCooldown = this.getCooldownDuration();
    }
    this.audio.playSound("bombFuse", { volume: 0.28 });
  }

  #applyImpulseToPlayer(bomb) {
    const player = this.getPlayer();
    const bombCenter = this.#getBombOrigin(bomb);
    const playerCenter = player.getCenter();
    const dx = playerCenter.x - bombCenter.x;
    const dy = playerCenter.y - bombCenter.y;
    const distance = Math.hypot(dx, dy);

    if (distance > BOMB_PLAYER_IMPULSE_RADIUS) {
      return;
    }

    if (!this.#hasExplosionLineOfSight(bombCenter, playerCenter)) {
      return;
    }

    const falloff = Math.max(0, 1 - distance / BOMB_PLAYER_IMPULSE_RADIUS);
    if (falloff <= 0) {
      return;
    }

    const safeDistance = Math.max(6, distance);
    const directionX = distance < 6 ? 0 : dx / safeDistance;
    const directionY = distance < 6 ? -1 : dy / safeDistance;
    const force = BOMB_PLAYER_MAX_IMPULSE * falloff;
    player.applyImpulse({
      x: directionX * force,
      y: directionY * force,
    });
  }

  #detonateBomb(bomb) {
    const world = this.getWorld();
    let brokeAnyTile = false;
    let clearedAnyDebris = false;
    const blastTargets = [];
    const bombTransform = bomb.transform;
    const bombState = bomb.state ?? bomb.countdown;
    const blastRadius = Math.max(0, bombState?.blastRadius ?? BOMB_BLAST_RADIUS);

    const bombCenter = this.#getBombOrigin(bomb);

    this.audio.playSound("bombExplode", { volume: 0.34 });
    this.particleSystem.spawnExplosionBurst(bombCenter);

    for (const { columnOffset, rowOffset } of this.#getBlastOffsets(blastRadius)) {
      blastTargets.push({
        column: bombTransform.column + columnOffset,
        row: bombTransform.row + rowOffset,
      });
    }

    blastTargets
      .sort((left, right) => {
        if (left.row !== right.row) {
          return right.row - left.row;
        }

        return left.column - right.column;
      })
      .forEach(({ column, row }) => {
        if (world.clearDebris(column, row)) {
          clearedAnyDebris = true;
        }

        const bombDamage = (bombState?.damage ?? DEFAULT_BOMB_DAMAGE) * (1 + (this.gameState.playerBonuses.bombDamage ?? 0));
        const miningResult = world.damageTile(column, row, bombDamage, { luck: this.gameState.playerBonuses.luck });
        if (miningResult.hit) {
          this.floatingTextSystem.spawnCombatText({
            ...miningResult,
            target: {
              column,
              row,
            },
          });
        }

        if (!miningResult.broken) {
          return;
        }

        brokeAnyTile = true;
        this.onBrokenTileResult(miningResult);
      });

    if (brokeAnyTile || clearedAnyDebris) {
      this.renderer.markTerrainDirty();
    }

    this.#applyImpulseToPlayer(bomb);
  }

  update(dt) {
    if (this.gameState.phase !== "playing") {
      return;
    }

    const bombIsPrimary = this.gameState.primaryTool === "bomb";
    const previewingGamepadTool = (bombIsPrimary && this.input.isDown("leftTool"))
      || (!bombIsPrimary && this.input.isDown("rightTool"));
    if (previewingGamepadTool) {
      this.gameState.hoverTarget = this.#getPlacementTarget();
    }

    this.gameState.bombCooldown = Math.max(0, this.gameState.bombCooldown - dt);
    this.#refillChargesIfReady();
    this.#placeBomb();
    const bombs = this.gameState.bombs;
    const remainingBombs = this.bombRuntimeSystem.update(bombs, dt);
    bombs.splice(0, bombs.length, ...remainingBombs);
  }

  refillCharges() {
    this.#refillChargesIfReady();
  }

  getCapacity() {
    return this.#getCurrentBombCapacityDefinition()?.bombCapacity ?? 0;
  }

  getCooldownDuration() {
    return BOMB_COOLDOWN_SECONDS / (1 + (this.gameState.playerBonuses.bombRestock ?? 0));
  }
}

export function createBombSystem(options) {
  return new BombSystem(options);
}