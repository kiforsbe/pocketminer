import { Tile, TILE_TYPES } from "./tile.js";

export const STRATA = Object.freeze([
  {
    name: "Topsoil Vein",
    bgmTrack: "Morning_Shift_at_the_Quarry",
    skyTheme: Object.freeze({
      name: "earth",
      horizon: "#5c6c46",
      depth: "#2c3522",
      glow: "#8f855c",
    }),
    maxDepth: 18,
    base: [
      { type: TILE_TYPES.DIRT, weight: 0.74 },
      { type: TILE_TYPES.STONE, weight: 0.2 },
      { type: TILE_TYPES.SHALE, weight: 0.06 },
    ],
    primaryOres: [
      { type: TILE_TYPES.COAL, weight: 0.085 },
      { type: TILE_TYPES.COPPER, weight: 0.058 },
    ],
    bonusFromPrev: [],
    bonusFromNext: [
      { type: TILE_TYPES.TIN, weight: 0.014 },
      { type: TILE_TYPES.IRON, weight: 0.008 },
    ],
    coreYield: { base: 2, variance: 1 },
    tunnelChance: 0.025,
    stratumStrength: 0.24,
  },
  {
    name: "Shale Shelf",
    bgmTrack: "Vein_of_Obsidian",
    skyTheme: Object.freeze({
      name: "stone",
      horizon: "#536170",
      depth: "#252f39",
      glow: "#788897",
    }),
    maxDepth: 52,
    base: [
      { type: TILE_TYPES.STONE, weight: 0.46 },
      { type: TILE_TYPES.SHALE, weight: 0.38 },
      { type: TILE_TYPES.DIRT, weight: 0.16 },
    ],
    primaryOres: [
      { type: TILE_TYPES.TIN, weight: 0.096 },
      { type: TILE_TYPES.IRON, weight: 0.088 },
    ],
    bonusFromPrev: [
      { type: TILE_TYPES.COAL, weight: 0.026 },
      { type: TILE_TYPES.COPPER, weight: 0.016 },
    ],
    bonusFromNext: [
      { type: TILE_TYPES.SILVER, weight: 0.016 },
      { type: TILE_TYPES.GOLD, weight: 0.01 },
    ],
    coreYield: { base: 3, variance: 1 },
    tunnelChance: 0.018,
    stratumStrength: 0.18,
  },
  {
    name: "Basalt Forge",
    bgmTrack: "Crucible_of_the_Deep",
    skyTheme: Object.freeze({
      name: "forge",
      horizon: "#8b472e",
      depth: "#341711",
      glow: "#b2764e",
    }),
    maxDepth: 108,
    base: [
      { type: TILE_TYPES.SHALE, weight: 0.26 },
      { type: TILE_TYPES.STONE, weight: 0.26 },
      { type: TILE_TYPES.BASALT, weight: 0.48 },
    ],
    primaryOres: [
      { type: TILE_TYPES.SILVER, weight: 0.094 },
      { type: TILE_TYPES.GOLD, weight: 0.072 },
    ],
    bonusFromPrev: [
      { type: TILE_TYPES.TIN, weight: 0.026 },
      { type: TILE_TYPES.IRON, weight: 0.024 },
    ],
    bonusFromNext: [
      { type: TILE_TYPES.RUBY, weight: 0.014 },
      { type: TILE_TYPES.SAPPHIRE, weight: 0.014 },
    ],
    coreYield: { base: 4, variance: 1 },
    tunnelChance: 0.012,
    stratumStrength: 0.12,
  },
  {
    name: "Abyssal Crown",
    bgmTrack: "Iron_Throat",
    skyTheme: Object.freeze({
      name: "fire",
      horizon: "#7f301b",
      depth: "#220907",
      glow: "#9b5a30",
    }),
    maxDepth: Infinity,
    base: [
      { type: TILE_TYPES.BASALT, weight: 0.5 },
      { type: TILE_TYPES.MAGMA, weight: 0.16 },
      { type: TILE_TYPES.SHALE, weight: 0.18 },
      { type: TILE_TYPES.STONE, weight: 0.16 },
    ],
    primaryOres: [
      { type: TILE_TYPES.RUBY, weight: 0.088 },
      { type: TILE_TYPES.SAPPHIRE, weight: 0.088 },
    ],
    bonusFromPrev: [
      { type: TILE_TYPES.SILVER, weight: 0.024 },
      { type: TILE_TYPES.GOLD, weight: 0.02 },
    ],
    bonusFromNext: [],
    coreYield: { base: 5, variance: 1 },
    tunnelChance: 0.008,
    stratumStrength: 0.08,
  },
]);

function getDepthProfile(depth) {
  return STRATA.find((stratum) => depth < stratum.maxDepth) ?? STRATA[STRATA.length - 1];
}

function pickBaseTile(baseDefinitions, noise) {
  let threshold = Math.min(0.999, Math.max(0, noise));
  let cursor = 0;

  for (const definition of baseDefinitions) {
    cursor += definition.weight;
    if (threshold <= cursor) {
      return definition.type;
    }
  }

  return baseDefinitions[baseDefinitions.length - 1].type;
}

function rollWeighted(options, roll) {
  const totalWeight = options.reduce((sum, option) => sum + option.weight, 0);
  if (totalWeight <= 0 || roll > totalWeight) {
    return null;
  }

  let cursor = 0;
  for (const option of options) {
    cursor += option.weight;
    if (roll <= cursor) {
      return option.type;
    }
  }

  return null;
}

function sampleNoise(column, row, columnScale, rowScale, phaseOffset, offset) {
  const shiftedColumn = column + offset.column;
  const shiftedRow = row + offset.row;
  const shiftedPhase = phaseOffset + offset.phase;
  const a = Math.sin(shiftedColumn * columnScale + shiftedRow * rowScale + shiftedPhase);
  const b = Math.sin(
    shiftedColumn * (columnScale * 0.47) - shiftedRow * (rowScale * 1.83) + shiftedPhase * 1.7,
  );
  const c = Math.cos(
    shiftedColumn * (columnScale * 1.31) + shiftedRow * (rowScale * 0.42) - shiftedPhase * 0.6,
  );
  return (a + b + c + 3) / 6;
}

function createNoiseOffset(random) {
  return Object.freeze({
    column: random() * 1000,
    row: random() * 1000,
    phase: random() * Math.PI * 2,
  });
}

function pickType({ column, row, surfaceRow, random, noiseOffsets }) {
  if (row < surfaceRow) {
    return TILE_TYPES.EMPTY;
  }

  if (row === surfaceRow) {
    return random() < 0.2 ? TILE_TYPES.STONE : TILE_TYPES.DIRT;
  }

  const depth = row - surfaceRow;
  const profile = getDepthProfile(depth);
  const stratumNoise = sampleNoise(column, row, 0.17, 0.11, 0.09, noiseOffsets.stratum);
  const veinNoise = sampleNoise(column, row, 0.63, 0.24, 0.32, noiseOffsets.vein);
  const pocketNoise = sampleNoise(column, row, 1.14, 0.57, 0.51, noiseOffsets.pocket);
  const roll = random();
  const tunnelChance = row > surfaceRow + 2 ? profile.tunnelChance : 0;

  if (roll < tunnelChance) {
    return TILE_TYPES.EMPTY;
  }

  const oreWeights = profile.primaryOres.map((ore) => ({
    type: ore.type,
    weight: ore.weight + Math.max(0, veinNoise - 0.54) * 0.11 + Math.max(0, pocketNoise - 0.72) * 0.08,
  }));
  const bonusWeights = [...profile.bonusFromPrev, ...profile.bonusFromNext].map((ore) => ({
    type: ore.type,
    weight: ore.weight + Math.max(0, pocketNoise - 0.8) * 0.025,
  }));
  const oreType = rollWeighted([...oreWeights, ...bonusWeights], random());
  if (oreType) {
    return oreType;
  }

  return pickBaseTile(profile.base, stratumNoise);
}

function carveStarterPocket(grid, surfaceRow) {
  for (let row = surfaceRow - 1; row <= surfaceRow + 1; row += 1) {
    for (let column = 0; column <= 2; column += 1) {
      grid[row][column].setType(TILE_TYPES.EMPTY);
    }
  }

  for (let column = 0; column <= 2; column += 1) {
    grid[surfaceRow + 2][column].setType(TILE_TYPES.STONE);
  }

  grid[surfaceRow][3].setType(TILE_TYPES.DIRT);
  grid[surfaceRow + 1][3].setType(TILE_TYPES.COAL);
}

// Pure terrain grid: tile types + the starter pocket carve-out. Chest placement and
// surface-treatment assignment stay in World — they're interleaved with this step in a
// specific order (chests placed, then surface treatments computed against the
// post-chest grid) and chest placement also depends on live chest entities, not just
// grid state, so splitting them out here would change generation order/results.
export function generateBaseGrid({ columns, rows, surfaceRow, random }) {
  const noiseOffsets = {
    stratum: createNoiseOffset(random),
    vein: createNoiseOffset(random),
    pocket: createNoiseOffset(random),
  };

  const grid = Array.from({ length: rows }, (_, row) => (
    Array.from({ length: columns }, (_, column) => new Tile(pickType({ column, row, surfaceRow, random, noiseOffsets })))
  ));

  carveStarterPocket(grid, surfaceRow);
  return grid;
}
