import { ITEM_DEFINITIONS } from "./inventory.js";
import { TILE_SIZE, TILE_TYPES } from "./tile.js";

const ATTRACT_TARGET_SCAN_RADIUS_TILES = 10;
const ATTRACT_JUMP_HOLD_SECONDS = 0.12;
const ATTRACT_MINE_HOLD_SECONDS = 0.18;
const ATTRACT_RESELECT_TARGET_SECONDS = 0.45;
const ATTRACT_SCAN_RADIUS_X_TILES = 12;
const ATTRACT_SCAN_RADIUS_Y_TILES = 8;
const ATTRACT_MINING_RANGE_TILES = 3;
const ATTRACT_PLAN_REFRESH_SECONDS = 0.45;
const ATTRACT_STATE_REFRESH_SECONDS = 0.16;
const ATTRACT_EMPTY_STEP_THRESHOLD = TILE_SIZE * 0.4;
const ATTRACT_STATE = Object.freeze({
  SEEKING: "seeking",
  MINING: "mining",
});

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

  return ITEM_DEFINITIONS[tile.definition?.drop]?.value ?? 0;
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
    this.currentPlan = null;
    this.routeIndex = 0;
    this.state = ATTRACT_STATE.SEEKING;
    this.planRefreshRemaining = 0;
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
    this.currentPlan = null;
    this.routeIndex = 0;
    this.state = ATTRACT_STATE.SEEKING;
    this.planRefreshRemaining = 0;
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

    this.jumpHoldRemaining = Math.max(0, this.jumpHoldRemaining - dt);
    this.mineHoldRemaining = Math.max(0, this.mineHoldRemaining - dt);
    this.planRefreshRemaining = Math.max(0, this.planRefreshRemaining - dt);

    if (!this.currentPlan || this.planRefreshRemaining <= 0 || this.#isPlanStale()) {
      this.#rebuildPlan();
    }

    const nextActionsDown = new Set();
    const nextMovement = { x: 0, y: 0 };
    const playerCenter = this.player.getCenter();
    this.#advanceRouteProgress(playerCenter);
    const focusStep = this.#getFocusStep();
    const focusTile = focusStep ? this.world.getTile(focusStep.column, focusStep.row) : null;
    const focusCenter = focusStep ? this.#getTileCenter(focusStep.column, focusStep.row) : null;
    const focusDistance = focusCenter ? Math.hypot(focusCenter.x - playerCenter.x, focusCenter.y - playerCenter.y) : Number.POSITIVE_INFINITY;
    const inMiningRange = Boolean(focusTile?.solid && focusTile.mineable && focusDistance <= TILE_SIZE * ATTRACT_MINING_RANGE_TILES);
    const nextState = inMiningRange ? ATTRACT_STATE.MINING : ATTRACT_STATE.SEEKING;

    if (nextState !== this.state) {
      this.state = nextState;
      this.planRefreshRemaining = Math.min(this.planRefreshRemaining || ATTRACT_PLAN_REFRESH_SECONDS, ATTRACT_STATE_REFRESH_SECONDS);
    }

    if (focusStep && focusCenter) {
      const direction = Math.sign(focusCenter.x - playerCenter.x);
      nextMovement.x = direction;

      if (this.state === ATTRACT_STATE.MINING) {
        this.pointerWorld = { x: focusCenter.x, y: focusCenter.y };
        this.mineHoldRemaining = Math.max(this.mineHoldRemaining, ATTRACT_MINE_HOLD_SECONDS);
      } else {
        this.pointerWorld = null;
      }

      if (this.state === ATTRACT_STATE.MINING && this.mineHoldRemaining > 0) {
        nextActionsDown.add("mine");
      }

      const shouldJump = this.#shouldJumpTowardsTarget(direction, focusCenter.y);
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
    this.currentTarget = focusStep;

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

  #isPlanStale() {
    if (!this.currentPlan?.route || this.currentPlan.route.length === 0) {
      return true;
    }

    const focusStep = this.#getFocusStep();
    if (!focusStep) {
      return true;
    }

    const focusTile = this.world.getTile(focusStep.column, focusStep.row);
    return Boolean(focusTile?.solid && !focusTile.mineable);
  }

  #rebuildPlan() {
    if (!this.player || !this.world) {
      this.currentPlan = null;
      this.currentTarget = null;
      this.routeIndex = 0;
      this.state = ATTRACT_STATE.SEEKING;
      this.planRefreshRemaining = 0;
      return;
    }

    const origin = this.#getPlayerTile();
    const bounds = this.#getSearchBounds(origin);
    const clusters = this.#collectClusters(bounds);

    let bestPlan = null;

    for (const cluster of clusters) {
      const routePlan = this.#findRouteToTargets(origin, cluster.boundaryTiles.length > 0 ? cluster.boundaryTiles : cluster.tiles, bounds);
      if (!routePlan) {
        continue;
      }

      const score = cluster.totalWorth * 24
        + cluster.tileCount * 10
        + cluster.exposedCount * 14
        - routePlan.cost * 16;

      if (!bestPlan || score > bestPlan.score) {
        bestPlan = {
          ...cluster,
          ...routePlan,
          score,
        };
      }
    }

    if (!bestPlan) {
      bestPlan = this.#findFallbackPlan(origin, bounds);
    }

    this.currentPlan = bestPlan;
    this.routeIndex = bestPlan?.route?.length > 1 ? 1 : 0;
    this.currentTarget = this.#getFocusStep();
    this.state = this.#determineState();
    this.planRefreshRemaining = this.state === ATTRACT_STATE.MINING ? ATTRACT_STATE_REFRESH_SECONDS : ATTRACT_PLAN_REFRESH_SECONDS;
  }

  #advanceRouteProgress(playerCenter = this.player?.getCenter()) {
    if (!this.currentPlan?.route) {
      return;
    }

    let advanced = false;

    while (this.routeIndex < this.currentPlan.route.length) {
      const step = this.currentPlan.route[this.routeIndex];
      if (!step) {
        this.routeIndex += 1;
        advanced = true;
        continue;
      }

      const tile = this.world.getTile(step.column, step.row);
      if (!tile) {
        this.routeIndex += 1;
        advanced = true;
        continue;
      }

      if (!tile.solid) {
        if (this.#isRouteStepReached(step, playerCenter)) {
          this.routeIndex += 1;
          advanced = true;
          continue;
        }
        break;
      }

      if (!tile.mineable) {
        this.planRefreshRemaining = 0;
      }

      break;
    }

    if (advanced) {
      this.planRefreshRemaining = Math.min(this.planRefreshRemaining || ATTRACT_PLAN_REFRESH_SECONDS, ATTRACT_STATE_REFRESH_SECONDS);
    }

    this.currentTarget = this.#getFocusStep();
  }

  #determineState(playerCenter = this.player?.getCenter()) {
    const focusStep = this.#getFocusStep();
    if (!focusStep || !playerCenter) {
      return ATTRACT_STATE.SEEKING;
    }

    const focusTile = this.world.getTile(focusStep.column, focusStep.row);
    if (!focusTile?.solid || !focusTile.mineable) {
      return ATTRACT_STATE.SEEKING;
    }

    return this.#isStepInMiningRange(focusStep, playerCenter) ? ATTRACT_STATE.MINING : ATTRACT_STATE.SEEKING;
  }

  #findFallbackPlan(origin, bounds) {
    let bestTarget = null;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let row = bounds.startRow; row <= bounds.endRow; row += 1) {
      for (let column = bounds.startColumn; column <= bounds.endColumn; column += 1) {
        const tile = this.world.getTile(column, row);
        if (!tile?.solid || !tile.mineable) {
          continue;
        }

        const worth = getTargetValue(tile);
        const distance = Math.abs(column - origin.column) + Math.abs(row - origin.row);
        const score = worth * 16 - distance * 3;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = { column, row };
        }
      }
    }

    const routePlan = bestTarget ? this.#findRouteToTargets(origin, [bestTarget], bounds) : null;
    return {
      tiles: bestTarget ? [bestTarget] : [],
      boundaryTiles: bestTarget ? [bestTarget] : [],
      tileCount: bestTarget ? 1 : 0,
      totalWorth: bestTarget ? getTargetValue(this.world.getTile(bestTarget.column, bestTarget.row)) : 0,
      exposedCount: bestTarget ? 1 : 0,
      route: routePlan?.route ?? (bestTarget ? [origin, bestTarget] : [origin]),
      cost: routePlan?.cost ?? 0,
      goal: routePlan?.goal ?? bestTarget ?? origin,
      score: bestScore,
    };
  }

  #collectClusters(bounds) {
    const visited = new Set();
    const clusters = [];

    for (let row = bounds.startRow; row <= bounds.endRow; row += 1) {
      for (let column = bounds.startColumn; column <= bounds.endColumn; column += 1) {
        const key = this.#getCellKey(column, row);
        if (visited.has(key)) {
          continue;
        }

        const tile = this.world.getTile(column, row);
        if (!this.#isClusterTile(tile)) {
          continue;
        }

        const cluster = {
          tiles: [],
          boundaryTiles: [],
          tileCount: 0,
          totalWorth: 0,
          exposedCount: 0,
        };
        const queue = [{ column, row }];
        visited.add(key);

        while (queue.length > 0) {
          const current = queue.pop();
          const currentTile = this.world.getTile(current.column, current.row);
          if (!this.#isClusterTile(currentTile)) {
            continue;
          }

          cluster.tiles.push(current);
          cluster.tileCount += 1;
          cluster.totalWorth += getTargetValue(currentTile);

          let isBoundary = false;
          for (const neighbor of this.#getNeighborCells(current.column, current.row)) {
            if (!this.#isWithinBounds(neighbor.column, neighbor.row, bounds)) {
              isBoundary = true;
              continue;
            }

            const neighborKey = this.#getCellKey(neighbor.column, neighbor.row);
            const neighborTile = this.world.getTile(neighbor.column, neighbor.row);
            if (!this.#isClusterTile(neighborTile)) {
              isBoundary = true;
              continue;
            }

            if (!visited.has(neighborKey)) {
              visited.add(neighborKey);
              queue.push(neighbor);
            }
          }

          if (isBoundary) {
            cluster.boundaryTiles.push(current);
            cluster.exposedCount += 1;
          }
        }

        clusters.push(cluster);
      }
    }

    return clusters;
  }

  #findRouteToTargets(origin, goals, bounds) {
    if (!goals || goals.length === 0) {
      return null;
    }

    const goalKeys = new Set(goals.map((goal) => this.#getCellKey(goal.column, goal.row)));
    const startKey = this.#getCellKey(origin.column, origin.row);
    const openNodes = [{
      column: origin.column,
      row: origin.row,
      key: startKey,
      g: 0,
      f: this.#getHeuristic(origin, goals),
    }];
    const cameFrom = new Map();
    const gScore = new Map([[startKey, 0]]);

    while (openNodes.length > 0) {
      openNodes.sort((left, right) => left.f - right.f || left.g - right.g);
      const current = openNodes.shift();
      if (goalKeys.has(current.key)) {
        return {
          route: this.#reconstructRoute(cameFrom, current.key),
          cost: current.g,
          goal: { column: current.column, row: current.row },
        };
      }

      for (const neighbor of this.#getNeighborCells(current.column, current.row)) {
        if (!this.#isWithinBounds(neighbor.column, neighbor.row, bounds)) {
          continue;
        }

        const tile = this.world.getTile(neighbor.column, neighbor.row);
        const stepCost = this.#getTraversalCost(tile);
        if (!Number.isFinite(stepCost)) {
          continue;
        }

        const neighborKey = this.#getCellKey(neighbor.column, neighbor.row);
        const tentativeCost = current.g + stepCost;
        if (tentativeCost >= (gScore.get(neighborKey) ?? Number.POSITIVE_INFINITY)) {
          continue;
        }

        cameFrom.set(neighborKey, current.key);
        gScore.set(neighborKey, tentativeCost);
        openNodes.push({
          column: neighbor.column,
          row: neighbor.row,
          key: neighborKey,
          g: tentativeCost,
          f: tentativeCost + this.#getHeuristic(neighbor, goals),
        });
      }
    }

    return null;
  }

  #reconstructRoute(cameFrom, goalKey) {
    const route = [];
    let currentKey = goalKey;

    while (currentKey) {
      const [column, row] = currentKey.split(":").map((value) => Number.parseInt(value, 10));
      route.unshift({ column, row });
      currentKey = cameFrom.get(currentKey);
    }

    return route;
  }

  #getTraversalCost(tile) {
    if (!tile) {
      return Number.POSITIVE_INFINITY;
    }

    if (!tile.solid) {
      return 1;
    }

    if (!tile.mineable) {
      return Number.POSITIVE_INFINITY;
    }

    const worth = getTargetValue(tile);
    const hp = tile.definition?.hp ?? 40;
    const pattern = tile.definition?.pattern;
    const patternBias = pattern === "ore-gem" ? 1.15 : pattern === "ore-cluster" ? 0.85 : pattern === "gem-shard" ? 1.45 : 0;
    const worthBias = Math.min(6, worth / 6);
    return Math.max(1.1, 2.1 + (hp / 34) - (worthBias * 0.35) - patternBias);
  }

  #getHeuristic(cell, goals) {
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const goal of goals) {
      const distance = Math.abs(goal.column - cell.column) + Math.abs(goal.row - cell.row);
      if (distance < bestDistance) {
        bestDistance = distance;
      }
    }

    return bestDistance;
  }

  #getPlayerTile() {
    const playerCenter = this.player.getCenter();
    return {
      column: Math.floor(playerCenter.x / TILE_SIZE),
      row: Math.floor(playerCenter.y / TILE_SIZE),
    };
  }

  #getSearchBounds(origin) {
    return {
      startColumn: Math.max(0, origin.column - ATTRACT_SCAN_RADIUS_X_TILES),
      endColumn: Math.min(this.world.columns - 1, origin.column + ATTRACT_SCAN_RADIUS_X_TILES),
      startRow: Math.max(this.world.surfaceRow + 1, origin.row - ATTRACT_SCAN_RADIUS_Y_TILES),
      endRow: Math.min(this.world.rows - 1, origin.row + ATTRACT_SCAN_RADIUS_Y_TILES),
    };
  }

  #isClusterTile(tile) {
    return Boolean(tile?.solid && tile.mineable);
  }

  #isWithinBounds(column, row, bounds) {
    return column >= bounds.startColumn && column <= bounds.endColumn && row >= bounds.startRow && row <= bounds.endRow;
  }

  #getNeighborCells(column, row) {
    return [
      { column: column - 1, row },
      { column: column + 1, row },
      { column, row: row - 1 },
      { column, row: row + 1 },
    ];
  }

  #getCellKey(column, row) {
    return `${column}:${row}`;
  }

  #getTileCenter(column, row) {
    return {
      x: column * TILE_SIZE + TILE_SIZE * 0.5,
      y: row * TILE_SIZE + TILE_SIZE * 0.5,
    };
  }

  #getFocusStep() {
    if (!this.currentPlan?.route || this.currentPlan.route.length === 0 || this.routeIndex >= this.currentPlan.route.length) {
      return null;
    }

    return this.currentPlan.route[this.routeIndex] ?? null;
  }

  #isRouteStepReached(step, playerCenter) {
    if (!step || !playerCenter) {
      return false;
    }

    const tileCenter = this.#getTileCenter(step.column, step.row);
    const distance = Math.hypot(tileCenter.x - playerCenter.x, tileCenter.y - playerCenter.y);
    return distance <= ATTRACT_EMPTY_STEP_THRESHOLD;
  }

  #isStepInMiningRange(step, playerCenter) {
    if (!step || !playerCenter) {
      return false;
    }

    const tileCenter = this.#getTileCenter(step.column, step.row);
    const distance = Math.hypot(tileCenter.x - playerCenter.x, tileCenter.y - playerCenter.y);
    return distance <= TILE_SIZE * ATTRACT_MINING_RANGE_TILES;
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