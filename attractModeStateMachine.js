import { ITEM_DEFINITIONS } from "./inventory.js";
import { ORE_TILE_TYPES, TILE_SIZE, TILE_TYPES } from "./tile.js";

export const ATTRACT_STATE = Object.freeze({
  PLANNING: "planning",
  MOVING: "moving",
  MINING: "mining",
});

export const ATTRACT_SCAN_RADIUS_X_TILES = 32;
export const ATTRACT_SCAN_RADIUS_Y_TILES = 20;
export const ATTRACT_PLAN_SCAN_RADIUS_X_TILES = 80;
export const ATTRACT_PLAN_SCAN_RADIUS_Y_TILES = 48;

const ATTRACT_PLAN_REFRESH_SECONDS = 0.35;
const ATTRACT_STUCK_REPLAN_SECONDS = 0.45;
const ATTRACT_STATE_DWELL_SECONDS = 0.12;
const ATTRACT_JUMP_COOLDOWN_SECONDS = 0.18;
const ATTRACT_MINING_HOLD_SECONDS = 0.12;
const ATTRACT_MOVE_TOLERANCE_PX = 12;
const ATTRACT_VERTICAL_TOLERANCE_PX = 18;
const ATTRACT_MINING_REACH_PX = TILE_SIZE * 3;
const ATTRACT_SAFE_MAGMA_BUFFER_TILES = 1;
const ATTRACT_CLUSTER_SEARCH_RADIUS_TILES = Math.ceil(ATTRACT_MINING_REACH_PX / TILE_SIZE);
const ATTRACT_CLUSTER_MERGE_RADIUS_TILES = 4;
const ATTRACT_MAX_CLUSTER_TILE_COUNT = 9;
const ATTRACT_MAX_JUMP_DISTANCE_TILES = 4;
const ATTRACT_MAX_JUMP_HEIGHT_TILES = 3;
const ATTRACT_MAX_DROP_DISTANCE_TILES = 8;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function makeCellKey(column, row) {
  return `${column},${row}`;
}

function parseCellKey(key) {
  const [column, row] = key.split(",").map((value) => Number.parseInt(value, 10));
  return { column, row };
}

function tileCenter(column, row) {
  return {
    x: column * TILE_SIZE + TILE_SIZE * 0.5,
    y: row * TILE_SIZE + TILE_SIZE * 0.5,
  };
}

function getPlayerMetrics(player) {
  const center = player?.getCenter?.() ?? { x: 0, y: 0 };
  const transform = player?.transform ?? { x: 0, y: 0, width: 0, height: 0 };
  const feetY = transform.y + transform.height;

  return {
    center,
    transform,
    feetY,
    centerColumn: Math.floor(center.x / TILE_SIZE),
    centerRow: Math.floor(center.y / TILE_SIZE),
    feetRow: Math.floor((feetY + 1) / TILE_SIZE),
    topRow: Math.floor((transform.y + 2) / TILE_SIZE),
  };
}

function isTileSafeOpen(tile) {
  return Boolean(tile) && !tile.solid && tile.type !== TILE_TYPES.MAGMA;
}

function isSafeSupport(world, column, row) {
  const tile = world.getTile(column, row);
  return Boolean(tile) && tile.type !== TILE_TYPES.MAGMA && (world.isSolid(column, row) || world.isPlatform(column, row));
}

function isStandableCell(world, column, row) {
  const tile = world.getTile(column, row);
  if (!isTileSafeOpen(tile)) {
    return false;
  }

  return isSafeSupport(world, column, row + 1);
}

function getVisibleBounds(controller) {
  const player = controller.player;
  const world = controller.world;
  const renderer = player?.rendererContext;

  if (renderer?.camera && renderer?.viewport && world?.getVisibleTileBounds) {
    return world.getVisibleTileBounds(renderer.camera, renderer.viewport.width, renderer.viewport.height);
  }

  const metrics = getPlayerMetrics(player);
  return {
    startColumn: clamp(metrics.centerColumn - ATTRACT_SCAN_RADIUS_X_TILES, 0, Math.max(0, world.columns - 1)),
    endColumn: clamp(metrics.centerColumn + ATTRACT_SCAN_RADIUS_X_TILES + 1, 0, world.columns),
    startRow: clamp(metrics.centerRow - ATTRACT_SCAN_RADIUS_Y_TILES, 0, Math.max(0, world.rows - 1)),
    endRow: clamp(metrics.centerRow + ATTRACT_SCAN_RADIUS_Y_TILES + 1, 0, world.rows),
  };
}

function getPlanBounds(controller) {
  const metrics = getPlayerMetrics(controller.player);
  const world = controller.world;
  return {
    startColumn: clamp(metrics.centerColumn - ATTRACT_PLAN_SCAN_RADIUS_X_TILES, 0, Math.max(0, world.columns - 1)),
    endColumn: clamp(metrics.centerColumn + ATTRACT_PLAN_SCAN_RADIUS_X_TILES + 1, 0, world.columns),
    startRow: clamp(metrics.centerRow - ATTRACT_PLAN_SCAN_RADIUS_Y_TILES, 0, Math.max(0, world.rows - 1)),
    endRow: clamp(metrics.centerRow + ATTRACT_PLAN_SCAN_RADIUS_Y_TILES + 1, 0, world.rows),
  };
}

function getTileEconomicValue(tile) {
  if (!tile) {
    return 0;
  }

  if (tile.type === TILE_TYPES.CHEST) {
    return 16;
  }

  return ITEM_DEFINITIONS[tile.definition?.drop]?.value ?? 0;
}

function getExpectedTileYieldValue(world, player, column, row, tile) {
  const tileValue = getTileEconomicValue(tile);
  if (tileValue <= 0) {
    return tileValue;
  }

  if (tile.type === TILE_TYPES.CHEST || typeof world?.getOreDropRange !== "function") {
    return tileValue;
  }

  const luck = Math.max(0, player?.progress?.bonuses?.luck ?? 0);
  const range = world.getOreDropRange(row, tile.type, { luck });
  if (!range) {
    return tileValue;
  }

  const expectedCount = (range.min + range.max) * 0.5;
  return tileValue * expectedCount;
}

function estimateMiningSeconds(player, tile) {
  if (!player || !tile?.definition?.hp) {
    return Number.POSITIVE_INFINITY;
  }

  const bonuses = player.progress?.bonuses ?? {};
  const miningPower = (player.progress?.baseMiningPower ?? 60) * (1 + (bonuses.toolDamage ?? 0));
  const damagePerSwing = Math.max(1, miningPower * 0.18);
  const swingInterval = 0.6 / (1 + (bonuses.swingRate ?? 0));
  return Math.ceil(tile.definition.hp / damagePerSwing) * swingInterval;
}

function countOpenNeighbors(world, column, row) {
  const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let count = 0;
  for (const [dx, dy] of directions) {
    const tile = world.getTile(column + dx, row + dy);
    if (isTileSafeOpen(tile) || tile?.type === TILE_TYPES.PLATFORM) {
      count += 1;
    }
  }

  return count;
}

function findApproachOptions(world, column, row) {
  const options = [];
  const cells = [
    { column: column - 1, row, reason: "left-face" },
    { column: column + 1, row, reason: "right-face" },
    { column, row: row - 1, reason: "top-face" },
    { column, row: row + 1, reason: "bottom-face" },
  ];

  for (const cell of cells) {
    if (!world.inBounds?.(cell.column, cell.row)) {
      continue;
    }

    if (!isStandableCell(world, cell.column, cell.row)) {
      continue;
    }

    const worldPoint = tileCenter(cell.column, cell.row);
    options.push({
      ...cell,
      x: worldPoint.x,
      y: worldPoint.y,
    });
  }

  return options;
}

function isTargetStillValid(world, target) {
  if (!target) {
    return false;
  }

  const tile = world.getTile(target.column, target.row);
  return Boolean(tile?.solid && tile.mineable && tile.type !== TILE_TYPES.MAGMA);
}

function isTargetInMiningRange(player, target) {
  if (!player || !target) {
    return false;
  }

  const center = player.getCenter();
  const targetCenter = tileCenter(target.column, target.row);
  return Math.hypot(targetCenter.x - center.x, targetCenter.y - center.y) <= ATTRACT_MINING_REACH_PX;
}

function getImmediateObstructions(controller, plan, approach = plan?.approach ?? null) {
  const { player, world } = controller;
  const metrics = getPlayerMetrics(player);
  const aimColumn = approach?.column ?? plan?.goal?.column ?? metrics.centerColumn;
  const aimRow = approach?.row ?? plan?.goal?.row ?? metrics.centerRow;
  const direction = Math.sign(aimColumn - metrics.centerColumn);
  const candidates = [];
  const isMovingDownward = aimRow > metrics.feetRow && Math.abs(aimColumn - metrics.centerColumn) <= 1;
  const isMovingUpward = aimRow < metrics.centerRow && Math.abs(aimColumn - metrics.centerColumn) <= 1;

  if (direction !== 0) {
    const frontColumn = metrics.centerColumn + direction;

    for (let row = metrics.topRow; row <= metrics.feetRow; row += 1) {
      const tile = world.getTile(frontColumn, row);
      if (tile?.solid && tile.mineable && tile.type !== TILE_TYPES.MAGMA) {
        candidates.push({ column: frontColumn, row, reason: "front-wall" });
      }
    }
  }

  if (isMovingDownward) {
    for (const targetColumn of [metrics.centerColumn, metrics.centerColumn + direction]) {
      const tile = world.getTile(targetColumn, metrics.feetRow);
      if (tile?.solid && tile.mineable && tile.type !== TILE_TYPES.MAGMA) {
        candidates.push({ column: targetColumn, row: metrics.feetRow, reason: "dig-down" });
      }
    }
  }

  if (isMovingUpward) {
    const upTile = world.getTile(metrics.centerColumn, metrics.topRow - 1);
    if (upTile?.solid && upTile.mineable && upTile.type !== TILE_TYPES.MAGMA) {
      candidates.push({ column: metrics.centerColumn, row: metrics.topRow - 1, reason: "dig-up" });
    }
  }

  return candidates.filter((candidate, index, entries) => (
    entries.findIndex((entry) => entry.column === candidate.column && entry.row === candidate.row) === index
  ));
}


function isMagmaAdjacent(world, column, row) {
  for (let scanRow = row - ATTRACT_SAFE_MAGMA_BUFFER_TILES; scanRow <= row + ATTRACT_SAFE_MAGMA_BUFFER_TILES; scanRow += 1) {
    for (let scanColumn = column - ATTRACT_SAFE_MAGMA_BUFFER_TILES; scanColumn <= column + ATTRACT_SAFE_MAGMA_BUFFER_TILES; scanColumn += 1) {
      if (world.getTile(scanColumn, scanRow)?.type === TILE_TYPES.MAGMA) {
        return true;
      }
    }
  }

  return false;
}

function getStandingPlatformRow(player, world) {
  if (!player?.motion?.grounded) {
    return null;
  }

  const { transform } = player;
  const feetY = transform.y + transform.height + 1;
  const row = Math.floor(feetY / TILE_SIZE);
  const startColumn = Math.floor((transform.x + 2) / TILE_SIZE);
  const endColumn = Math.floor((transform.x + transform.width - 2) / TILE_SIZE);

  for (let column = startColumn; column <= endColumn; column += 1) {
    if (world.isPlatform(column, row)) {
      return row;
    }
  }

  return null;
}

function hasReachedRouteStep(player, step) {
  if (!player || !step) {
    return false;
  }

  const metrics = getPlayerMetrics(player);
  const dx = Math.abs(step.x - metrics.center.x);
  const dy = Math.abs(step.y - metrics.center.y);
  const stepColumnDelta = Math.abs((step.column ?? metrics.centerColumn) - metrics.centerColumn);
  const stepRowDelta = Math.abs((step.row ?? metrics.centerRow) - metrics.centerRow);
  const isJumpStep = step.reason === "jump-up" || step.reason === "jump-across";

  if (isJumpStep) {
    const landedNearStep = player.motion?.grounded
      && stepColumnDelta <= 1
      && stepRowDelta <= 1;
    const closeEnoughToJumpApex = dx <= TILE_SIZE * 0.9 && dy <= TILE_SIZE * 0.9;
    return landedNearStep || closeEnoughToJumpApex;
  }

  return dx <= ATTRACT_MOVE_TOLERANCE_PX && dy <= TILE_SIZE * 0.65;
}

function getStartStandNode(player, world, bounds) {
  const metrics = getPlayerMetrics(player);
  const candidateRows = [metrics.centerRow, metrics.feetRow - 1, metrics.centerRow - 1, metrics.centerRow + 1];
  const candidateColumns = [metrics.centerColumn, metrics.centerColumn - 1, metrics.centerColumn + 1];

  for (const row of candidateRows) {
    for (const column of candidateColumns) {
      if (
        column >= bounds.startColumn
        && column < bounds.endColumn
        && row >= bounds.startRow
        && row < bounds.endRow
        && isStandableCell(world, column, row)
      ) {
        return { column, row };
      }
    }
  }

  // Fallback: use the player's current tile even if not a perfect standable cell.
  // Handles mid-air spawns and unusual positions; pathfinding still works from here.
  if (
    metrics.centerColumn >= bounds.startColumn
    && metrics.centerColumn < bounds.endColumn
    && metrics.centerRow >= bounds.startRow
    && metrics.centerRow < bounds.endRow
  ) {
    return { column: metrics.centerColumn, row: metrics.centerRow };
  }

  return null;
}

function isClusterTile(tile) {
  return Boolean(
    tile?.solid
    && tile.mineable
    && (ORE_TILE_TYPES.includes(tile.type) || tile.type === TILE_TYPES.CHEST)
    && getTileEconomicValue(tile) > 0,
  );
}

function estimateClusterRadiusTiles(cluster) {
  if (!cluster?.tiles?.length) {
    return 1;
  }

  const area = cluster.tiles.length / Math.PI;
  return Math.max(1, Math.sqrt(area));
}

function createClusterTileInfo(world, player, column, row, tile) {
  const center = tileCenter(column, row);
  return {
    key: makeCellKey(column, row),
    column,
    row,
    x: center.x,
    y: center.y,
    worth: getExpectedTileYieldValue(world, player, column, row, tile),
    exposure: countOpenNeighbors(world, column, row),
    miningSeconds: estimateMiningSeconds(player, tile),
    tileType: tile.type,
  };
}

function pickClusterGoalTile(tiles) {
  return tiles
    .slice()
    .sort((left, right) => {
      const leftScore = left.worth + left.exposure * 8 - left.miningSeconds * 3;
      const rightScore = right.worth + right.exposure * 8 - right.miningSeconds * 3;
      return rightScore - leftScore || right.worth - left.worth || right.row - left.row;
    })[0] ?? null;
}

function finalizeShiftCluster(clusterIndex, tiles) {
  const totalWorth = tiles.reduce((sum, tile) => sum + tile.worth, 0);
  const totalMiningSeconds = tiles.reduce((sum, tile) => sum + (Number.isFinite(tile.miningSeconds) ? tile.miningSeconds : 0), 0);
  const exposedCount = tiles.reduce((sum, tile) => sum + tile.exposure, 0);
  const centroid = {
    x: tiles.reduce((sum, tile) => sum + tile.x, 0) / tiles.length,
    y: tiles.reduce((sum, tile) => sum + tile.y, 0) / tiles.length,
  };
  const goalTile = pickClusterGoalTile(tiles);

  return {
    key: `shift-cluster-${clusterIndex}-${goalTile.column},${goalTile.row}`,
    goalTile: {
      column: goalTile.column,
      row: goalTile.row,
      x: goalTile.x,
      y: goalTile.y,
      worth: goalTile.worth,
    },
    centroid,
    centroidColumn: Math.floor(centroid.x / TILE_SIZE),
    centroidRow: Math.floor(centroid.y / TILE_SIZE),
    tiles: tiles.map((tile) => ({ ...tile })),
    tileCount: tiles.length,
    totalWorth,
    totalMiningSeconds,
    exposedCount,
    radiusTiles: estimateClusterRadiusTiles({ tiles }),
    initialTileCount: tiles.length,
    initialTotalWorth: totalWorth,
  };
}

function collectShiftOreClusters(controller, bounds) {
  const { world, player } = controller;
  const oreTiles = [];
  for (let row = bounds.startRow; row < bounds.endRow; row += 1) {
    for (let column = bounds.startColumn; column < bounds.endColumn; column += 1) {
      const tile = world.getTile(column, row);
      if (!isClusterTile(tile) || isMagmaAdjacent(world, column, row)) {
        continue;
      }
      oreTiles.push(createClusterTileInfo(world, player, column, row, tile));
    }
  }

  oreTiles.sort((left, right) => right.worth - left.worth || right.row - left.row || left.column - right.column);
  const assigned = new Set();
  const clusters = [];

  for (const seed of oreTiles) {
    if (assigned.has(seed.key)) {
      continue;
    }

    const clusterTiles = [seed];
    assigned.add(seed.key);
    let centroidX = seed.x;
    let centroidY = seed.y;

    while (clusterTiles.length < ATTRACT_MAX_CLUSTER_TILE_COUNT) {
      let bestCandidate = null;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const candidate of oreTiles) {
        if (assigned.has(candidate.key)) {
          continue;
        }

        const distanceTiles = Math.hypot(candidate.x - centroidX, candidate.y - centroidY) / TILE_SIZE;
        if (distanceTiles > ATTRACT_CLUSTER_MERGE_RADIUS_TILES) {
          continue;
        }

        if (
          distanceTiles < bestDistance
          || (Math.abs(distanceTiles - bestDistance) < 0.001 && candidate.worth > (bestCandidate?.worth ?? -1))
        ) {
          bestCandidate = candidate;
          bestDistance = distanceTiles;
        }
      }

      if (!bestCandidate) {
        break;
      }

      clusterTiles.push(bestCandidate);
      assigned.add(bestCandidate.key);
      centroidX = clusterTiles.reduce((sum, tile) => sum + tile.x, 0) / clusterTiles.length;
      centroidY = clusterTiles.reduce((sum, tile) => sum + tile.y, 0) / clusterTiles.length;
    }

    clusters.push(finalizeShiftCluster(clusters.length, clusterTiles));
  }

  return clusters;
}

function updateClusterCacheForTileChange(controller, change) {
  const clusterIndex = (controller.shiftClusters ?? []).findIndex((cluster) => (
    cluster.tiles.some((tile) => tile.column === change.column && tile.row === change.row)
  ));

  if (clusterIndex < 0) {
    return null;
  }

  const cluster = controller.shiftClusters[clusterIndex];
  const remainingTiles = cluster.tiles.filter((tile) => !(tile.column === change.column && tile.row === change.row));
  const goalTile = pickClusterGoalTile(remainingTiles) ?? cluster.goalTile;
  const totalWorth = remainingTiles.reduce((sum, tile) => sum + tile.worth, 0);
  const totalMiningSeconds = remainingTiles.reduce((sum, tile) => sum + (Number.isFinite(tile.miningSeconds) ? tile.miningSeconds : 0), 0);
  const exposedCount = remainingTiles.reduce((sum, tile) => sum + tile.exposure, 0);

  controller.shiftClusters[clusterIndex] = {
    ...cluster,
    tiles: remainingTiles,
    tileCount: remainingTiles.length,
    totalWorth,
    totalMiningSeconds,
    exposedCount,
    goalTile: goalTile
      ? {
        column: goalTile.column,
        row: goalTile.row,
        x: goalTile.x,
        y: goalTile.y,
        worth: goalTile.worth,
      }
      : cluster.goalTile,
  };

  controller.clusterScans = (controller.clusterScans ?? []).map((cachedScan) => {
    if (cachedScan.key !== cluster.key) {
      return cachedScan;
    }

    return {
      ...cachedScan,
      score: totalWorth,
      totalWorth,
      remainingValue: totalWorth,
      tileCount: remainingTiles.length,
      exposedCount,
      minedRatio: 1 - remainingTiles.length / Math.max(1, cluster.initialTileCount),
      goalColumn: goalTile?.column ?? cachedScan.goalColumn,
      goalRow: goalTile?.row ?? cachedScan.goalRow,
      status: remainingTiles.length > 0 ? cachedScan.status : "mined-out",
      reason: remainingTiles.length > 0 ? "mined-inside-cluster" : "depleted",
    };
  });

  return {
    clusterKey: cluster.key,
    depleted: remainingTiles.length === 0,
    goalChanged: goalTile?.column !== cluster.goalTile.column || goalTile?.row !== cluster.goalTile.row,
    changedTileWasGoal: change.column === cluster.goalTile.column && change.row === cluster.goalTile.row,
  };
}

function canMineClusterFromCell(cluster, column, row) {
  const standCenter = tileCenter(column, row);
  return cluster.tiles.some((tile) => {
    const tilePoint = tileCenter(tile.column, tile.row);
    return Math.hypot(tilePoint.x - standCenter.x, tilePoint.y - standCenter.y) <= ATTRACT_MINING_REACH_PX;
  });
}

function getClusterApproachOptions(world, cluster, bounds) {
  const options = new Map();

  for (const tile of cluster.tiles) {
    for (let row = tile.row - ATTRACT_CLUSTER_SEARCH_RADIUS_TILES; row <= tile.row + ATTRACT_CLUSTER_SEARCH_RADIUS_TILES; row += 1) {
      for (let column = tile.column - ATTRACT_CLUSTER_SEARCH_RADIUS_TILES; column <= tile.column + ATTRACT_CLUSTER_SEARCH_RADIUS_TILES; column += 1) {
        if (
          column < bounds.startColumn
          || column >= bounds.endColumn
          || row < bounds.startRow
          || row >= bounds.endRow
          || !isStandableCell(world, column, row)
          || isMagmaAdjacent(world, column, row)
          || !canMineClusterFromCell(cluster, column, row)
        ) {
          continue;
        }

        const key = makeCellKey(column, row);
        if (options.has(key)) {
          continue;
        }

        const point = tileCenter(column, row);
        options.set(key, {
          column,
          row,
          x: point.x,
          y: point.y,
          reason: "cluster-approach",
        });
      }
    }
  }

  return [...options.values()];
}

function sampleJumpArcClear(world, startColumn, startRow, endColumn, endRow) {
  const start = tileCenter(startColumn, startRow);
  const end = tileCenter(endColumn, endRow);
  const jumpHeightTiles = Math.max(1, Math.min(ATTRACT_MAX_JUMP_HEIGHT_TILES, Math.max(1, startRow - endRow + 1)));
  const controlY = Math.min(start.y, end.y) - jumpHeightTiles * TILE_SIZE;

  for (let step = 1; step <= 8; step += 1) {
    const t = step / 8;
    const inverseT = 1 - t;
    const sampleX = inverseT * inverseT * start.x + 2 * inverseT * t * ((start.x + end.x) * 0.5) + t * t * end.x;
    const sampleY = inverseT * inverseT * start.y + 2 * inverseT * t * controlY + t * t * end.y;
    const sampleColumn = Math.floor(sampleX / TILE_SIZE);
    const sampleRow = Math.floor(sampleY / TILE_SIZE);
    const sampleTile = world.getTile(sampleColumn, sampleRow);
    if (!sampleTile) {
      continue; // outside world bounds = open sky, don't block the jump
    }
    if ((sampleTile.solid && sampleTile.type !== TILE_TYPES.PLATFORM) || sampleTile.type === TILE_TYPES.MAGMA) {
      return false;
    }
  }

  return true;
}

function buildPathNeighbors(world, node, bounds) {
  const neighbors = [];

  for (const direction of [-1, 1]) {
    const walkColumn = node.column + direction;
    if (
      walkColumn >= bounds.startColumn
      && walkColumn < bounds.endColumn
      && isStandableCell(world, walkColumn, node.row)
      && !isMagmaAdjacent(world, walkColumn, node.row)
    ) {
      neighbors.push({ column: walkColumn, row: node.row, moveCost: 1, reason: "walk" });
    }
  }

  for (let drop = 1; drop <= ATTRACT_MAX_DROP_DISTANCE_TILES; drop += 1) {
    const targetRow = node.row + drop;
    if (targetRow >= bounds.endRow) {
      break;
    }

    const midTile = world.getTile(node.column, node.row + drop);
    if (midTile?.solid && midTile.type !== TILE_TYPES.PLATFORM) {
      break;
    }

    if (isStandableCell(world, node.column, targetRow) && !isMagmaAdjacent(world, node.column, targetRow)) {
      neighbors.push({ column: node.column, row: targetRow, moveCost: 1 + drop * 0.6, reason: "drop" });
      break;
    }
  }

  for (let dy = -ATTRACT_MAX_JUMP_HEIGHT_TILES; dy <= 1; dy += 1) {
    for (let dx = -ATTRACT_MAX_JUMP_DISTANCE_TILES; dx <= ATTRACT_MAX_JUMP_DISTANCE_TILES; dx += 1) {
      if (dx === 0 && dy === 0) {
        continue;
      }

      const targetColumn = node.column + dx;
      const targetRow = node.row + dy;
      if (
        targetColumn < bounds.startColumn
        || targetColumn >= bounds.endColumn
        || targetRow < bounds.startRow
        || targetRow >= bounds.endRow
        || !isStandableCell(world, targetColumn, targetRow)
        || isMagmaAdjacent(world, targetColumn, targetRow)
      ) {
        continue;
      }

      if (Math.abs(dx) <= 1 && dy === 0) {
        continue;
      }

      if (!sampleJumpArcClear(world, node.column, node.row, targetColumn, targetRow)) {
        continue;
      }

      neighbors.push({
        column: targetColumn,
        row: targetRow,
        moveCost: 1.5 + Math.abs(dx) * 0.45 + Math.max(0, -dy) * 0.75,
        reason: dy < 0 ? "jump-up" : "jump-across",
      });
    }
  }

  return neighbors;
}

function reconstructRoute(cameFrom, endKey) {
  const route = [];
  const routeCosts = [];
  let currentKey = endKey;

  while (cameFrom.has(currentKey)) {
    const step = cameFrom.get(currentKey);
    const { column, row } = parseCellKey(currentKey);
    const point = tileCenter(column, row);
    route.push({
      column,
      row,
      x: point.x,
      y: point.y,
      reason: step.reason,
    });
    routeCosts.push(step.costFromStart);
    currentKey = step.previousKey;
  }

  route.reverse();
  routeCosts.reverse();
  return { route, routeCosts };
}

function findPathToAnyApproach(world, startNode, approaches, bounds) {
  if (!startNode || approaches.length === 0) {
    return null;
  }

  const approachMap = new Map(approaches.map((approach) => [makeCellKey(approach.column, approach.row), approach]));
  const open = [{ key: makeCellKey(startNode.column, startNode.row), column: startNode.column, row: startNode.row, score: 0 }];
  const bestCosts = new Map([[open[0].key, 0]]);
  const cameFrom = new Map();
  const closed = new Set();

  const heuristic = (column, row) => approaches.reduce((best, approach) => {
    const cost = Math.abs(approach.column - column) + Math.abs(approach.row - row) * 1.35;
    return Math.min(best, cost);
  }, Number.POSITIVE_INFINITY);

  while (open.length > 0) {
    open.sort((left, right) => left.score - right.score);
    const current = open.shift();
    if (!current || closed.has(current.key)) {
      continue;
    }

    if (approachMap.has(current.key)) {
      const { route, routeCosts } = reconstructRoute(cameFrom, current.key);
      return {
        approach: approachMap.get(current.key),
        route,
        routeCosts,
        travelCost: bestCosts.get(current.key) ?? 0,
      };
    }

    closed.add(current.key);
    const currentCost = bestCosts.get(current.key) ?? 0;
    for (const neighbor of buildPathNeighbors(world, current, bounds)) {
      const neighborKey = makeCellKey(neighbor.column, neighbor.row);
      if (closed.has(neighborKey)) {
        continue;
      }

      const tentativeCost = currentCost + neighbor.moveCost;
      if (tentativeCost >= (bestCosts.get(neighborKey) ?? Number.POSITIVE_INFINITY)) {
        continue;
      }

      cameFrom.set(neighborKey, {
        previousKey: current.key,
        reason: neighbor.reason,
        costFromStart: tentativeCost,
      });
      bestCosts.set(neighborKey, tentativeCost);
      open.push({
        key: neighborKey,
        column: neighbor.column,
        row: neighbor.row,
        score: tentativeCost + heuristic(neighbor.column, neighbor.row),
      });
    }
  }

  return null;
}

function describeClusterStatus(cluster, selectedKey, blockedKeys) {
  if (cluster.key === selectedKey) {
    return "selected";
  }

  if (blockedKeys.has(cluster.key)) {
    return "blocked";
  }

  return "rejected";
}

export class AttractModeBlackboard {
  constructor() {
    this.actionsDown = new Set();
    this.beginFrame();
  }

  beginFrame() {
    this.movementX = 0;
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.actionsDown.clear();
    this.mineHoldSeconds = 0;
    this.jumpCooldownSeconds = null;
  }

  setMovementX(value) {
    this.movementX = value;
  }

  setPointerWorld(point) {
    this.pointerWorld = point ? { ...point } : null;
  }

  setMiningTargetWorld(point) {
    this.miningTargetWorld = point ? { ...point } : null;
  }

  setPlacementAimWorld(point) {
    this.placementAimWorld = point ? { ...point } : null;
  }

  addAction(action) {
    this.actionsDown.add(action);
  }

  holdMineFor(seconds) {
    this.mineHoldSeconds = Math.max(this.mineHoldSeconds, seconds);
  }

  setJumpCooldown(seconds) {
    this.jumpCooldownSeconds = Math.max(this.jumpCooldownSeconds ?? 0, seconds);
  }
}

class AttractModeStateBase {
  constructor(id) {
    this.id = id;
  }

  update() {}
}

class AttractModePlanningState extends AttractModeStateBase {
  constructor() {
    super(ATTRACT_STATE.PLANNING);
  }

  update(context, blackboard) {
    context.machine.updatePlanningState(context, blackboard);
  }
}

class AttractModeMovingState extends AttractModeStateBase {
  constructor() {
    super(ATTRACT_STATE.MOVING);
  }

  update(context, blackboard) {
    context.machine.updateTravelState(context, blackboard);
  }
}

class AttractModeMiningState extends AttractModeStateBase {
  constructor() {
    super(ATTRACT_STATE.MINING);
  }

  update(context, blackboard) {
    context.machine.updateMiningState(context, blackboard);
  }
}

export class AttractModeStateMachine {
  constructor() {
    this.states = new Map([
      [ATTRACT_STATE.PLANNING, new AttractModePlanningState()],
      [ATTRACT_STATE.MOVING, new AttractModeMovingState()],
      [ATTRACT_STATE.MINING, new AttractModeMiningState()],
    ]);
  }

  initializeShiftClusters(controller) {
    if (!controller?.player || !controller?.world) {
      controller.shiftClusters = [];
      controller.clusterScans = [];
      return;
    }

    const bounds = getPlanBounds(controller);
    const scannedClusters = collectShiftOreClusters(controller, bounds);
    controller.shiftClusters = scannedClusters;
    controller.clusterScans = controller.shiftClusters.map((cluster) => ({
      key: cluster.key,
      column: cluster.centroidColumn,
      row: cluster.centroidRow,
      x: cluster.centroid.x,
      y: cluster.centroid.y,
      score: cluster.totalWorth,
      totalWorth: cluster.totalWorth,
      initialValue: cluster.initialTotalWorth,
      remainingValue: cluster.totalWorth,
      tileCount: cluster.tileCount,
      exposedCount: cluster.exposedCount,
      radiusTiles: cluster.radiusTiles,
      minedRatio: 0,
      goalColumn: cluster.goalTile.column,
      goalRow: cluster.goalTile.row,
      status: "queued",
      reason: "shift-scan",
    }));
  }

  tick(controller, dt) {
    controller.mineHoldRemaining = Math.max(0, controller.mineHoldRemaining - dt);
    controller.jumpDecisionRemaining = Math.max(0, controller.jumpDecisionRemaining - dt);
    controller.stateDwellRemaining = Math.max(0, controller.stateDwellRemaining - dt);
    controller.planRefreshRemaining = Math.max(0, controller.planRefreshRemaining - dt);

    const currentCenter = controller.player?.getCenter?.() ?? null;
    if (controller.lastPlayerCenter && currentCenter && controller.player?.motion?.grounded && Math.abs(controller.lastCommandMovementX ?? 0) > 0.25) {
      const movedX = Math.abs(currentCenter.x - controller.lastPlayerCenter.x);
      controller.stuckRemaining = movedX < 1.5
        ? controller.stuckRemaining + dt
        : Math.max(0, controller.stuckRemaining - dt * 2);
    } else {
      controller.stuckRemaining = Math.max(0, controller.stuckRemaining - dt * 2);
    }
    controller.lastPlayerCenter = currentCenter;

    if (!this.states.has(controller.state)) {
      this.transition(controller, ATTRACT_STATE.PLANNING);
    }

    controller.blackboard.beginFrame();

    if (controller.state === ATTRACT_STATE.PLANNING && controller.planRefreshRemaining > 0) {
      controller.blackboard.setMovementX(0);
      controller.lastCommandMovementX = 0;
      return;
    }

    const stateId = controller.state ?? ATTRACT_STATE.PLANNING;
    const state = this.states.get(stateId);
    state?.update({ machine: this, controller, stateId }, controller.blackboard);
    controller.lastCommandMovementX = controller.blackboard.movementX;

    controller._debugLogTimer = (controller._debugLogTimer ?? 0) + dt;
    if (controller._debugLogTimer >= 2) {
      controller._debugLogTimer = 0;
      const m = getPlayerMetrics(controller.player);
      const plan = controller.currentPlan;
      const obs = plan ? this.selectObstruction(controller, plan) : null;
      const goalStr = plan ? `${plan.goal.column},${plan.goal.row}` : "none";
      const obsStr = obs ? `${obs.column},${obs.row}` : "none";
      const mine = controller.blackboard.actionsDown.has("mine");
      console.info(`[AI tick] state=${controller.state} col=${m.centerColumn} row=${m.centerRow} movX=${controller.blackboard.movementX.toFixed(1)} stuck=${controller.stuckRemaining.toFixed(2)} goal=${goalStr} obs=${obsStr} mine=${mine}`);
    }
  }

  handleWorldTileChanged(controller, change) {
    if (!change) {
      return;
    }

    const clusterChange = updateClusterCacheForTileChange(controller, change);

    if (clusterChange && controller.currentPlan?.cluster?.key === clusterChange.clusterKey) {
      controller.currentPlan = null;
      controller.currentTarget = null;
      controller.routeIndex = 0;
      return;
    }

    if (!controller.currentTarget) {
      return;
    }

    if (change.column === controller.currentTarget.column && change.row === controller.currentTarget.row) {
      controller.planRefreshRemaining = 0;
      if (!isTargetStillValid(controller.world, controller.currentTarget)) {
        controller.currentTarget = null;
        controller.currentPlan = null;
        controller.routeIndex = 0;
      }
    }

  }

  resolveState(context) {
    const { controller } = context;
    if (!controller.currentPlan || !controller.currentTarget) {
      return ATTRACT_STATE.PLANNING;
    }

    if (isTargetInMiningRange(controller.player, controller.currentTarget)) {
      return ATTRACT_STATE.MINING;
    }

    return ATTRACT_STATE.MOVING;
  }

  updatePlanningState(context, blackboard) {
    const { controller } = context;
    const plan = this.buildPlan(controller);

    controller.currentPlan = plan;
    controller.currentTarget = plan?.goal ?? null;
    controller.routeIndex = 0;

    if (!plan) {
      blackboard.setMovementX(0);
      controller.planRefreshRemaining = ATTRACT_PLAN_REFRESH_SECONDS;
      return;
    }

    const nextState = isTargetInMiningRange(controller.player, plan.goal)
      ? ATTRACT_STATE.MINING
      : ATTRACT_STATE.MOVING;

    this.transition(controller, nextState, {
      target: `${plan.goal.column},${plan.goal.row}`,
      score: Math.round(plan.score),
      kind: plan.kind,
    });

    const state = this.states.get(nextState);
    state?.update({ machine: this, controller, stateId: nextState }, blackboard);
  }

  updateTravelState(context, blackboard) {
    const { controller } = context;
    const plan = controller.currentPlan;

    if (!plan || !isTargetStillValid(controller.world, plan.goal)) {
      controller.currentPlan = null;
      controller.currentTarget = null;
      this.transition(controller, ATTRACT_STATE.PLANNING, { reason: "invalid-target" });
      this.states.get(ATTRACT_STATE.PLANNING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.PLANNING }, blackboard);
      return;
    }

    if (controller.stuckRemaining >= ATTRACT_STUCK_REPLAN_SECONDS) {
      controller.currentPlan = null;
      controller.currentTarget = null;
      controller.routeIndex = 0;
      this.transition(controller, ATTRACT_STATE.PLANNING, {
        reason: "stuck",
      });
      this.states.get(ATTRACT_STATE.PLANNING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.PLANNING }, blackboard);
      return;
    }

    if (isTargetInMiningRange(controller.player, plan.goal)) {
      this.transition(controller, ATTRACT_STATE.MINING, { reason: "in-range" });
      this.states.get(ATTRACT_STATE.MINING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.MINING }, blackboard);
      return;
    }

    this.driveTowardPlan(controller, blackboard);
  }

  updateMiningState(context, blackboard) {
    const { controller } = context;
    const plan = controller.currentPlan;

    if (!plan || !isTargetStillValid(controller.world, plan.goal)) {
      controller.currentPlan = null;
      controller.currentTarget = null;
      this.transition(controller, ATTRACT_STATE.PLANNING, { reason: "mined-out" });
      this.states.get(ATTRACT_STATE.PLANNING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.PLANNING }, blackboard);
      return;
    }

    if (!isTargetInMiningRange(controller.player, plan.goal)) {
      this.transition(controller, ATTRACT_STATE.MOVING, { reason: "lost-range" });
      this.states.get(ATTRACT_STATE.MOVING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.MOVING }, blackboard);
      return;
    }

    blackboard.setMiningTargetWorld(tileCenter(plan.goal.column, plan.goal.row));
    blackboard.addAction("mine");
    blackboard.holdMineFor(ATTRACT_MINING_HOLD_SECONDS);
    blackboard.setMovementX(0);
  }

  transition(controller, nextState, details = {}) {
    if (controller.state === nextState) {
      return;
    }

    const previousState = controller.state;
    controller.state = nextState;
    if (controller.getGameState?.()?.aiDebug?.visible) {
      console.info("[AI state]", {
        from: previousState,
        to: nextState,
        ...details,
      });
    }

    controller.stateDwellRemaining = ATTRACT_STATE_DWELL_SECONDS;
  }

  buildPlan(controller) {
    const { player, world } = controller;
    if (!player || !world) {
      return null;
    }

    const metrics = getPlayerMetrics(player);
    const planBounds = getPlanBounds(controller);
    const startNode = getStartStandNode(player, world, planBounds);
    if (!startNode) {
      console.warn("[AI buildPlan] No start node — player at tile", metrics.centerColumn, metrics.centerRow, "may be out of bounds");
      return null;
    }

    const cachedClusters = controller.shiftClusters ?? [];
    if (cachedClusters.length === 0) {
      console.warn("[AI buildPlan] No shift clusters found in scan bounds");
      return null;
    }

    const blockedKeys = new Set();
    let bestPlan = null;

    for (const cluster of cachedClusters) {
      if (!cluster.tiles?.length || cluster.totalWorth <= 0) {
        continue;
      }

      const approaches = getClusterApproachOptions(world, cluster, planBounds);
      if (approaches.length === 0) {
        console.warn("[AI buildPlan] No approach options for cluster", cluster.key);
        blockedKeys.add(cluster.key);
        continue;
      }

      const path = findPathToAnyApproach(world, startNode, approaches, planBounds);
      if (!path) {
        console.warn("[AI buildPlan] No path to cluster", cluster.key, "from", startNode.column, startNode.row);
        blockedKeys.add(cluster.key);
        continue;
      }

      const distanceTiles = Math.hypot(path.approach.x - metrics.center.x, path.approach.y - metrics.center.y) / TILE_SIZE;
      const averageMiningSeconds = cluster.totalMiningSeconds / Math.max(1, cluster.tileCount);
      const depthBonus = Math.max(0, cluster.goalTile.row - world.surfaceRow) * 2;
      const compactnessBonus = cluster.tileCount * 20 + cluster.exposedCount * 4;
      const score = cluster.totalWorth * 12 + compactnessBonus + depthBonus
        - path.travelCost * 18
        - averageMiningSeconds * 10;

      if (!bestPlan || score > bestPlan.score) {
        bestPlan = {
          kind: "target",
          score,
          totalWorth: cluster.totalWorth,
          tileCount: cluster.tileCount,
          exposedCount: cluster.exposedCount,
          cluster,
          approach: path.approach,
          route: path.route,
          routeCosts: path.routeCosts,
          goal: {
            column: cluster.goalTile.column,
            row: cluster.goalTile.row,
            x: cluster.goalTile.x,
            y: cluster.goalTile.y,
          },
          waypoints: path.route.map((step, index) => ({
            column: step.column,
            row: step.row,
            x: step.x,
            y: step.y,
            routeIndex: index,
            reason: step.reason,
          })),
          distanceTiles,
        };
      }
    }

    if (!bestPlan) {
      // A* found no route through open tunnels — fall back to nearest cluster by
      // direct distance. driveTowardPlan + selectObstruction will mine through rock.
      const nearest = cachedClusters
        .filter((c) => c.tiles?.length > 0 && c.totalWorth > 0)
        .sort((a, b) => {
          const da = Math.hypot(a.centroid.x - metrics.center.x, a.centroid.y - metrics.center.y);
          const db = Math.hypot(b.centroid.x - metrics.center.x, b.centroid.y - metrics.center.y);
          return da - db;
        })[0] ?? null;

      if (!nearest) {
        console.warn("[AI buildPlan] All", cachedClusters.length, "clusters blocked — no plan");
        return null;
      }

      const goalPoint = { column: nearest.goalTile.column, row: nearest.goalTile.row, x: nearest.goalTile.x, y: nearest.goalTile.y };
      console.info(`[AI fallback] goalTile col=${nearest.goalTile.column} row=${nearest.goalTile.row} tileX=${nearest.goalTile.x} tileY=${nearest.goalTile.y} playerCenterX=${metrics.center.x.toFixed(0)} playerCol=${metrics.centerColumn}`);
      bestPlan = {
        kind: "target",
        score: nearest.totalWorth,
        totalWorth: nearest.totalWorth,
        tileCount: nearest.tileCount,
        exposedCount: nearest.exposedCount,
        cluster: nearest,
        approach: goalPoint,
        route: [],
        routeCosts: [],
        goal: goalPoint,
        waypoints: [],
        distanceTiles: Math.hypot(nearest.centroid.x - metrics.center.x, nearest.centroid.y - metrics.center.y) / TILE_SIZE,
      };
    }

    return {
      ...bestPlan,
    };
  }

  driveTowardPlan(controller, blackboard) {
    const { player, world } = controller;
    const plan = controller.currentPlan;
    const metrics = getPlayerMetrics(player);
    const route = plan?.route ?? [];

    if (route.length > 0) {
      while (controller.routeIndex < route.length) {
        const step = route[controller.routeIndex];
        if (!hasReachedRouteStep(player, step)) {
          break;
        }

        controller.routeIndex += 1;
      }
    }

    const approach = route[controller.routeIndex] ?? plan?.approach;

    if (!approach) {
      this.transition(controller, ATTRACT_STATE.PLANNING, { reason: "missing-approach" });
      return;
    }

    const obstruction = this.selectObstruction(controller, plan, approach);
    if (obstruction && isTargetInMiningRange(player, obstruction)) {
      blackboard.setMovementX(0);
      blackboard.setMiningTargetWorld(tileCenter(obstruction.column, obstruction.row));
      blackboard.addAction("mine");
      blackboard.holdMineFor(ATTRACT_MINING_HOLD_SECONDS);
      return;
    }

    const dx = approach.x - metrics.center.x;
    const dy = approach.y - metrics.center.y;
    const routeColumnDirection = Math.sign((approach.column ?? metrics.centerColumn) - metrics.centerColumn);
    const isJumpStep = approach.reason === "jump-up" || approach.reason === "jump-across";
    const horizontalDirection = isJumpStep && routeColumnDirection !== 0
      ? routeColumnDirection
      : Math.abs(dx) <= ATTRACT_MOVE_TOLERANCE_PX
      ? 0
      : Math.sign(dx);
    blackboard.setMovementX(horizontalDirection);
    console.info(`[AI drive] col=${metrics.centerColumn},${metrics.centerRow} dx=${dx.toFixed(0)} hDir=${horizontalDirection} movX=${blackboard.movementX}`);

    if (Math.abs(dx) <= ATTRACT_MOVE_TOLERANCE_PX && controller.routeIndex >= route.length && isTargetInMiningRange(player, plan.goal)) {
      this.transition(controller, ATTRACT_STATE.MINING, { reason: "aligned" });
      blackboard.setMiningTargetWorld(tileCenter(plan.goal.column, plan.goal.row));
      blackboard.addAction("mine");
      blackboard.holdMineFor(ATTRACT_MINING_HOLD_SECONDS);
      return;
    }

    const standingPlatformRow = getStandingPlatformRow(player, world);
    if (dy > TILE_SIZE && Math.abs(dx) <= TILE_SIZE * 0.75 && standingPlatformRow !== null) {
      blackboard.addAction("dropPlatform");
    }

    const shouldJump = player.motion?.grounded
      && controller.jumpDecisionRemaining <= 0
      && (approach.reason === "jump-up" || approach.reason === "jump-across" || dy < -ATTRACT_VERTICAL_TOLERANCE_PX)
      && (Math.abs(dx) <= TILE_SIZE * 1.5 || horizontalDirection !== 0);

    if (shouldJump) {
      if (routeColumnDirection !== 0) {
        blackboard.setMovementX(routeColumnDirection);
      }
      blackboard.addAction("jump");
      blackboard.setJumpCooldown(ATTRACT_JUMP_COOLDOWN_SECONDS);
    } else if (horizontalDirection !== 0 && player.motion?.grounded && controller.jumpDecisionRemaining <= 0) {
      // Reactive: jump over non-mineable walls (e.g. platforms) the A* route didn't encode.
      const frontColumn = metrics.centerColumn + horizontalDirection;
      const frontBody = world.getTile(frontColumn, metrics.centerRow);
      const frontFeet = world.getTile(frontColumn, metrics.feetRow - 1);
      if ((frontBody?.solid && !frontBody.mineable) || (frontFeet?.solid && !frontFeet.mineable)) {
        blackboard.addAction("jump");
        blackboard.setJumpCooldown(ATTRACT_JUMP_COOLDOWN_SECONDS);
      }
    }

  }

  selectObstruction(controller, plan, approach = plan?.approach ?? null) {
    const candidates = getImmediateObstructions(controller, plan, approach)
      .filter((candidate) => isTargetStillValid(controller.world, candidate))
      .map((candidate) => ({
        ...candidate,
        score: Math.abs(candidate.column - plan.goal.column) + Math.abs(candidate.row - plan.goal.row),
      }))
      .sort((left, right) => left.score - right.score);

    return candidates[0] ?? null;
  }
}

export function createAttractModeStateMachine() {
  return new AttractModeStateMachine();
}
