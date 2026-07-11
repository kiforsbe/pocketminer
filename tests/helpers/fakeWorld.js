import { TILE_DEFINITIONS, TILE_SIZE, TILE_TYPES } from "../../src/core/tile.js";

const LEGEND = Object.freeze({
  "#": TILE_TYPES.STONE,
  "D": TILE_TYPES.DIRT,
  ".": TILE_TYPES.EMPTY,
  "M": TILE_TYPES.MAGMA,
  "P": TILE_TYPES.PLATFORM,
  "o": TILE_TYPES.COAL,
  "g": TILE_TYPES.GOLD,
  "C": TILE_TYPES.CHEST,
});

class FakeTile {
  constructor(type) {
    this.debrisType = null;
    this.setType(type);
  }

  setType(type) {
    this.type = type;
    this.definition = TILE_DEFINITIONS[type];
    this.solid = this.definition.solid;
    this.mineable = this.definition.mineable;
    this.hp = this.definition.hp;
  }

  damage(amount) {
    this.hp -= amount;
    return this.hp <= 0;
  }
}

export class FakeWorld {
  constructor(rowsOfText, { seed = 1 } = {}) {
    this.rows = rowsOfText.length;
    this.columns = rowsOfText[0].length;
    this.seed = seed;
    this.grid = rowsOfText.map((line) => [...line].map((ch) => new FakeTile(LEGEND[ch] ?? TILE_TYPES.EMPTY)));
    this.listeners = new Set();
    this.entities = { pickups: [] };
  }

  inBounds(column, row) {
    return column >= 0 && column < this.columns && row >= 0 && row < this.rows;
  }

  getTile(column, row) {
    return this.inBounds(column, row) ? this.grid[row][column] : null;
  }

  isSolid(column, row) {
    const tile = this.getTile(column, row);
    return Boolean(tile?.solid && tile.type !== TILE_TYPES.PLATFORM);
  }

  isPlatform(column, row) {
    return this.getTile(column, row)?.type === TILE_TYPES.PLATFORM;
  }

  canPlacePlatform(column, row) {
    return this.getTile(column, row)?.type === TILE_TYPES.EMPTY;
  }

  placePlatform(column, row) {
    if (!this.canPlacePlatform(column, row)) {
      return false;
    }

    this.setType(column, row, TILE_TYPES.PLATFORM);
    return true;
  }

  getOreDropRange() {
    return { min: 1, max: 1 };
  }

  getEntities(groupName) {
    return this.entities[groupName] ?? [];
  }

  onTileChanged(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setType(column, row, type) {
    const tile = this.getTile(column, row);
    const previousType = tile.type;
    tile.setType(type);
    for (const listener of this.listeners) {
      listener({ column, row, previousType, nextType: type, tile });
    }
  }

  random() {
    return 0.5;
  }
}

export function fakePlayer({ column = 1, row = 1, miningPower = 60, bonuses = {} } = {}) {
  const centerX = (column + 0.5) * TILE_SIZE;
  const centerY = (row + 0.5) * TILE_SIZE;
  return {
    progress: {
      baseMiningPower: miningPower,
      bonuses: { toolDamage: 0, swingRate: 0, luck: 0, moveSpeed: 0, jumpPower: 0, ...bonuses },
    },
    transform: { x: centerX - 11, y: centerY - 14, width: 22, height: 28 },
    motion: { grounded: true, facing: 1 },
    actions: { currentMiningTarget: null, mineCooldown: 0 },
    getCenter() {
      return { x: this.transform.x + this.transform.width * 0.5, y: this.transform.y + this.transform.height * 0.5 };
    },
  };
}
