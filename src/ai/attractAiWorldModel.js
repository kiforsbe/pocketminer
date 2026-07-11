import { ITEM_DEFINITIONS } from "../core/inventory.js";
import { computeMoveSpeed } from "../core/player.js";
import { TILE_SIZE, TILE_TYPES } from "../core/tile.js";

export const CHEST_TARGET_VALUE = 60;
const MAGMA_BUFFER_TILES = 1;
const TAINT_DURATION_SECONDS = 10;
const DEFAULT_TAINT_PENALTY_SECONDS = 8;
const MINING_SWING_INTERVAL = 0.6;
const MINING_SWING_DAMAGE_WINDOW = 0.18;

export function cellKey(column, row) {
  return `${column},${row}`;
}

export function cellCenter(column, row) {
  return {
    x: column * TILE_SIZE + TILE_SIZE * 0.5,
    y: row * TILE_SIZE + TILE_SIZE * 0.5,
  };
}

export class AttractAiWorldModel {
  constructor({ world, player }) {
    this.world = world;
    this.player = player;
    this.columns = world.columns;
    this.rows = world.rows;
    this.dangerGrid = new Uint8Array(this.columns * this.rows);
    this.valueTargets = new Map();
    this.taints = new Map();
    this.damagePerSwing = 1;
    this.swingInterval = MINING_SWING_INTERVAL;
    this.walkSecondsPerTile = TILE_SIZE / computeMoveSpeed();
    this.rebuild();
  }

  rebuild() {
    const progress = this.player?.progress;
    const bonuses = progress?.bonuses ?? {};
    const miningPower = progress?.baseMiningPower ?? 60;
    this.damagePerSwing = Math.max(1, miningPower * (1 + (bonuses.toolDamage ?? 0)) * MINING_SWING_DAMAGE_WINDOW);
    this.swingInterval = MINING_SWING_INTERVAL / (1 + (bonuses.swingRate ?? 0));
    this.walkSecondsPerTile = TILE_SIZE / computeMoveSpeed(bonuses);
    this.dangerGrid.fill(0);
    this.valueTargets.clear();
    this.taints.clear();

    for (let row = 0; row < this.rows; row += 1) {
      for (let column = 0; column < this.columns; column += 1) {
        const tile = this.world.getTile(column, row);
        if (!tile) {
          continue;
        }

        if (tile.type === TILE_TYPES.MAGMA) {
          this.#markDangerAround(column, row);
        }

        const value = this.#getTargetValue(row, tile);
        if (value > 0) {
          this.valueTargets.set(cellKey(column, row), { column, row, value, kind: tile.type });
        }
      }
    }
  }

  inBounds(column, row) {
    return column >= 0 && column < this.columns && row >= 0 && row < this.rows;
  }

  isDanger(column, row) {
    if (!this.inBounds(column, row)) {
      return true;
    }

    return this.dangerGrid[row * this.columns + column] === 1;
  }

  isOpen(column, row) {
    const tile = this.world.getTile(column, row);
    if (!tile || tile.type === TILE_TYPES.MAGMA) {
      return false;
    }

    return !tile.solid || tile.type === TILE_TYPES.PLATFORM;
  }

  isSupport(column, row) {
    if (!this.inBounds(column, row)) {
      return false;
    }

    return this.world.isSolid(column, row) || this.world.isPlatform(column, row);
  }

  isStandable(column, row) {
    return this.isOpen(column, row) && !this.isDanger(column, row) && this.isSupport(column, row + 1);
  }

  isDigForbidden(column, row) {
    return this.world.getTile(column, row - 1)?.type === TILE_TYPES.MAGMA;
  }

  getDigSeconds(column, row) {
    const tile = this.world.getTile(column, row);
    if (!tile?.solid || !tile.mineable || tile.type === TILE_TYPES.MAGMA || tile.type === TILE_TYPES.PLATFORM) {
      return Infinity;
    }

    if (this.isDanger(column, row) || this.isDigForbidden(column, row)) {
      return Infinity;
    }

    const hp = tile.hp ?? tile.definition?.hp ?? 1;
    return Math.ceil(hp / this.damagePerSwing) * this.swingInterval;
  }

  handleTileChanged(change) {
    if (!change) {
      return;
    }

    if (change.nextType === TILE_TYPES.MAGMA) {
      this.#markDangerAround(change.column, change.row);
    }

    this.valueTargets.delete(cellKey(change.column, change.row));
  }

  getValueTargets() {
    return this.valueTargets.values();
  }

  addTaint(column, row, penaltySeconds = DEFAULT_TAINT_PENALTY_SECONDS) {
    this.taints.set(cellKey(column, row), { penaltySeconds, remaining: TAINT_DURATION_SECONDS });
  }

  getTaintPenalty(column, row) {
    return this.taints.get(cellKey(column, row))?.penaltySeconds ?? 0;
  }

  update(dt) {
    for (const [key, taint] of this.taints) {
      taint.remaining -= dt;
      if (taint.remaining <= 0) {
        this.taints.delete(key);
      }
    }
  }

  #markDangerAround(column, row) {
    for (let r = row - MAGMA_BUFFER_TILES; r <= row + MAGMA_BUFFER_TILES; r += 1) {
      for (let c = column - MAGMA_BUFFER_TILES; c <= column + MAGMA_BUFFER_TILES; c += 1) {
        if (this.inBounds(c, r)) {
          this.dangerGrid[r * this.columns + c] = 1;
        }
      }
    }
  }

  #getTargetValue(row, tile) {
    if (!tile.solid || !tile.mineable) {
      return 0;
    }

    if (tile.type === TILE_TYPES.CHEST) {
      return CHEST_TARGET_VALUE;
    }

    const drop = tile.definition?.drop;
    if (!drop) {
      return 0;
    }

    const itemValue = ITEM_DEFINITIONS[drop]?.value ?? 0;
    if (itemValue <= 0) {
      return 0;
    }

    const luck = Math.max(0, this.player?.progress?.bonuses?.luck ?? 0);
    const range = this.world.getOreDropRange?.(row, tile.type, { luck });
    const expectedCount = range ? (range.min + range.max) * 0.5 : 1;
    return itemValue * expectedCount;
  }
}
