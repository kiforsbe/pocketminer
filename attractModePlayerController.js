import { ITEM_DEFINITIONS } from "./inventory.js";
import { ORE_TILE_TYPES, TILE_SIZE, TILE_TYPES } from "./tile.js";
import { Vector2d } from "./vector.js";

export const ATTRACT_SCAN_RADIUS_X_TILES = 32;
export const ATTRACT_SCAN_RADIUS_Y_TILES = 20;
const ATTRACT_MINING_RANGE_TILES = 3;
export const ATTRACT_PLAN_SCAN_RADIUS_X_TILES = 80;
export const ATTRACT_PLAN_SCAN_RADIUS_Y_TILES = 48;
const ATTRACT_LOOKAHEAD_WAYPOINTS_MIN = 3;
const ATTRACT_LOOKAHEAD_WAYPOINTS_MAX = 5;
const ATTRACT_WAYPOINT_BEAM_WIDTH = 8;
const ATTRACT_WAYPOINT_CANDIDATE_LIMIT = 24;
const ATTRACT_PLAN_REFRESH_SECONDS = 0.45;
const ATTRACT_STATE_REFRESH_SECONDS = 0.16;
const ATTRACT_STATE_DWELL_SECONDS = 0.35;
const ATTRACT_JUMP_COOLDOWN_SECONDS = 0.45;
const ATTRACT_STUCK_REPLAN_SECONDS = 3;
const ATTRACT_EMPTY_STEP_THRESHOLD = TILE_SIZE * 0.4;
const ATTRACT_STUCK_MOVEMENT_THRESHOLD = TILE_SIZE * 0.08;
const ATTRACT_CLUSTER_MAX_SIZE_TILES = 6;
const ATTRACT_CLUSTER_VISUAL_LIMIT = 10;
const ATTRACT_CLUSTER_SWITCH_DISTANCE_TILES = 18;
const ATTRACT_CLUSTER_MIN_MINED_RATIO = 0.7;
const ATTRACT_VERTICAL_UP_COST_MULTIPLIER = 5;
const ATTRACT_VERTICAL_DOWN_COST_MULTIPLIER = 0.8;
const ATTRACT_STATE = Object.freeze({
  SEEKING: "seeking",
  MOVING: "moving",
  MINING: "mining",
});

function getTargetValue(tile) {
  if (!tile) {
    return 0;
  }

  if (tile.type === TILE_TYPES.CHEST) {
    return 1200;
  }

  return ITEM_DEFINITIONS[tile.definition?.drop]?.value ?? 0;
}

export class AttractModePlayerController {
  constructor({ getGameState = null } = {}) {
    this.kind = "npc";
    this.getGameState = getGameState;
    this.player = null;
    this.world = null;
    this.template = null;
    this.currentTarget = null;
    this.currentPlan = null;
    this.routeIndex = 0;
    this.state = ATTRACT_STATE.SEEKING;
    this.planRefreshRemaining = 0;
    this.jumpHoldRemaining = 0;
    this.stateDwellRemaining = 0;
    this.jumpDecisionRemaining = 0;
    this.stuckRemaining = 0;
    this.lastPlayerCenter = null;
    this.escapeMode = null;
    this.escapePlacementWorld = null;
    this.escapeMiningTargetWorld = null;
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.clusterScanOrigin = null;
    this.clusterScanBounds = null;
    this.clusterCache = [];
    this.clusterCacheDirty = true;
    this.clusterCacheRevision = 0;
    this.routePlanCache = new Map();
    this.worldTileChangeUnsubscribe = null;
    this.activeClusterKey = null;
    this.activeClusterTarget = null;
    this.activeClusterInitialValue = 0;
    this.clusterScans = [];
    this.movementVector = new Vector2d();
    this.actionsDown = new Set();
    this.actionsPressed = new Set();
    this.actionsReleased = new Set();
  }

  attachPlayer(player) {
    this.player = player;
  }

  setSession({ world, template, player } = {}) {
    if (this.worldTileChangeUnsubscribe) {
      this.worldTileChangeUnsubscribe();
      this.worldTileChangeUnsubscribe = null;
    }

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
    this.stateDwellRemaining = 0;
    this.jumpDecisionRemaining = 0;
    this.stuckRemaining = 0;
    this.lastPlayerCenter = null;
    this.escapeMode = null;
    this.escapePlacementWorld = null;
    this.escapeMiningTargetWorld = null;
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.clusterScanOrigin = this.player ? this.#getPlayerTile() : null;
    this.clusterScanBounds = this.clusterScanOrigin ? this.#getScanBounds(this.clusterScanOrigin) : null;
    this.clusterCache = [];
    this.clusterCacheDirty = true;
    this.clusterCacheRevision = 0;
    this.routePlanCache = new Map();
    this.clusterScans = [];
    this.activeClusterKey = null;
    this.activeClusterTarget = null;
    this.activeClusterInitialValue = 0;
    this.movementVector.set(0, 0);
    this.actionsDown.clear();
    this.actionsPressed.clear();
    this.actionsReleased.clear();

    if (this.world?.onTileChanged) {
      this.worldTileChangeUnsubscribe = this.world.onTileChanged((change) => this.#handleWorldTileChanged(change));
    }

    this.#refreshClusterCache();
  }

  reset() {
    if (this.worldTileChangeUnsubscribe) {
      this.worldTileChangeUnsubscribe();
      this.worldTileChangeUnsubscribe = null;
    }

    this.world = null;
    this.template = null;
    this.player = null;
    this.currentTarget = null;
    this.currentPlan = null;
    this.routeIndex = 0;
    this.state = ATTRACT_STATE.SEEKING;
    this.planRefreshRemaining = 0;
    this.jumpHoldRemaining = 0;
    this.mineHoldRemaining = 0;
    this.stateDwellRemaining = 0;
    this.jumpDecisionRemaining = 0;
    this.stuckRemaining = 0;
    this.lastPlayerCenter = null;
    this.escapeMode = null;
    this.escapePlacementWorld = null;
    this.escapeMiningTargetWorld = null;
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.clusterScanOrigin = null;
    this.clusterScanBounds = null;
    this.clusterCache = [];
    this.clusterCacheDirty = true;
    this.clusterCacheRevision = 0;
    this.routePlanCache = new Map();
    this.activeClusterKey = null;
    this.activeClusterTarget = null;
    this.activeClusterInitialValue = 0;
    this.clusterScans = [];
    this.movementVector.set(0, 0);
    this.actionsDown.clear();
    this.actionsPressed.clear();
    this.actionsReleased.clear();
  }

  update(player = this.player, dt = 0, world = this.world) {
    this.player = player ?? this.player;
    this.world = world ?? this.world;
    this.actionsPressed.clear();
    this.actionsReleased.clear();

    if (!this.player || !this.world) {
      this.actionsDown.clear();
      this.pointerWorld = null;
      this.miningTargetWorld = null;
      this.placementAimWorld = null;
      this.clusterScans = [];
      this.movementVector.set(0, 0);
      return;
    }

    if (this.clusterCacheDirty) {
      this.#refreshClusterCache();
    }

    this.jumpHoldRemaining = Math.max(0, this.jumpHoldRemaining - dt);
    this.mineHoldRemaining = Math.max(0, this.mineHoldRemaining - dt);
    this.planRefreshRemaining = Math.max(0, this.planRefreshRemaining - dt);
    this.stateDwellRemaining = Math.max(0, this.stateDwellRemaining - dt);
    this.jumpDecisionRemaining = Math.max(0, this.jumpDecisionRemaining - dt);

    if (!this.currentPlan || this.#isPlanStale()) {
      this.#rebuildPlan();
    }

    const nextActionsDown = new Set();
    const nextMovement = this.movementVector.set(0, 0);
    const playerCenter = this.player.getCenter();
    this.#updateStuckReplan(playerCenter, dt);
    this.#advanceRouteProgress(playerCenter);
    this.#updateClusterFocus(playerCenter);
    const focusStep = this.#getFocusStep();
    const focusTile = focusStep ? this.world.getTile(focusStep.column, focusStep.row) : null;
    const focusCenter = focusStep ? this.#getTileCenter(focusStep.column, focusStep.row) : null;
    const focusDistance = focusCenter ? Math.hypot(focusCenter.x - playerCenter.x, focusCenter.y - playerCenter.y) : Number.POSITIVE_INFINITY;
    const hasValidMiningTarget = Boolean(focusStep && focusCenter && this.player.getMiningTarget(this.world, focusCenter));
    const escapeMode = this.escapeMode;
    if (!hasValidMiningTarget) {
      this.mineHoldRemaining = 0;
    }

    const inMiningRange = Boolean(hasValidMiningTarget && focusDistance <= TILE_SIZE * ATTRACT_MINING_RANGE_TILES);
    const shouldKeepMining = Boolean(hasValidMiningTarget && this.mineHoldRemaining > 0);
    const nextState = shouldKeepMining || inMiningRange
      ? ATTRACT_STATE.MINING
      : focusStep
      ? ATTRACT_STATE.MOVING
      : ATTRACT_STATE.SEEKING;
    const forceStateChange = Boolean(focusStep && !hasValidMiningTarget && this.state !== ATTRACT_STATE.MOVING);
    const stateChanged = forceStateChange || (nextState !== this.state && this.stateDwellRemaining <= 0);
    if (stateChanged) {
      this.state = nextState;
      this.stateDwellRemaining = forceStateChange ? 0 : ATTRACT_STATE_DWELL_SECONDS;
      this.planRefreshRemaining = Math.max(this.planRefreshRemaining, ATTRACT_STATE_DWELL_SECONDS);
    }

    if (focusStep && focusCenter) {
      const direction = Math.sign(focusCenter.x - playerCenter.x);
      nextMovement.x = direction;
      if (direction < 0) {
        nextActionsDown.add("left");
      } else if (direction > 0) {
        nextActionsDown.add("right");
      }

      const canMineFocus = hasValidMiningTarget;
      const miningSwingInterval = this.player?.miningSystem?.getMiningSwingInterval?.(this.player) ?? 0.6;
      const desiredMineHold = Math.max(ATTRACT_STATE_DWELL_SECONDS, miningSwingInterval * 5);

      if (escapeMode === "platform" && this.escapePlacementWorld) {
        this.pointerWorld = null;
        this.miningTargetWorld = null;
        this.placementAimWorld = { ...this.escapePlacementWorld };
        if (this.jumpDecisionRemaining <= 0) {
          nextActionsDown.add("usePrimaryTool");
          this.actionsPressed.add("usePrimaryTool");
          this.jumpDecisionRemaining = ATTRACT_JUMP_COOLDOWN_SECONDS;
        }
      } else if (escapeMode === "mine" && this.escapeMiningTargetWorld) {
        this.pointerWorld = { ...this.escapeMiningTargetWorld };
        this.miningTargetWorld = { ...this.escapeMiningTargetWorld };
        this.placementAimWorld = null;
        this.mineHoldRemaining = Math.max(this.mineHoldRemaining, desiredMineHold);
        nextActionsDown.add("mine");
      } else if (canMineFocus) {
        this.pointerWorld = { x: focusCenter.x, y: focusCenter.y };
        this.miningTargetWorld = { x: focusCenter.x, y: focusCenter.y };
        this.placementAimWorld = null;
        this.mineHoldRemaining = Math.max(this.mineHoldRemaining, desiredMineHold);
      } else {
        this.miningTargetWorld = null;
        this.placementAimWorld = null;
      }

      if (escapeMode !== "platform" && escapeMode !== "mine" && (inMiningRange || shouldKeepMining || this.state === ATTRACT_STATE.MINING) && this.mineHoldRemaining > 0) {
        nextActionsDown.add("mine");
      }

      if (escapeMode === null) {
        const shouldJump = (this.state === ATTRACT_STATE.SEEKING || this.state === ATTRACT_STATE.MOVING) && this.#shouldJumpTowardsTarget(direction, focusCenter.y);
        if (shouldJump && this.jumpDecisionRemaining <= 0) {
          nextActionsDown.add("jump");
          this.actionsPressed.add("jump");
          this.jumpDecisionRemaining = ATTRACT_JUMP_COOLDOWN_SECONDS;
        }

        if (shouldJump && !this.actionsDown.has("jump")) {
          this.actionsPressed.add("jump");
        }
      }
    } else {
      this.pointerWorld = null;
      this.miningTargetWorld = null;
      this.placementAimWorld = null;
    }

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

  getMiningAimWorld() {
    return this.miningTargetWorld;
  }

  getPlacementAimWorld() {
    return this.placementAimWorld ?? null;
  }

  getDebugSnapshot() {
    return {
      active: Boolean(this.currentPlan),
      state: this.state,
      routeIndex: this.routeIndex,
      planRefreshRemaining: this.planRefreshRemaining,
      jumpHoldRemaining: this.jumpHoldRemaining,
      mineHoldRemaining: this.mineHoldRemaining,
      stateDwellRemaining: this.stateDwellRemaining,
      target: this.currentTarget ? { ...this.currentTarget } : null,
      goal: this.currentPlan?.goal ? { ...this.currentPlan.goal } : null,
      waypoints: this.currentPlan?.waypoints?.map((waypoint, index) => ({ ...waypoint, index })) ?? [],
      clusterScans: this.clusterScans.map((cluster) => this.#decorateClusterScanForDebug(cluster)),
      route: this.currentPlan?.route?.map((step) => ({ ...step })) ?? [],
      routeCosts: this.currentPlan?.route?.map((step) => this.#getRouteStepCost(step)) ?? [],
      score: this.currentPlan?.score ?? 0,
      tileCount: this.currentPlan?.tileCount ?? 0,
      totalWorth: this.currentPlan?.totalWorth ?? 0,
      exposedCount: this.currentPlan?.exposedCount ?? 0,
      mineDown: this.actionsDown.has("mine"),
      jumpDown: this.actionsDown.has("jump"),
      mineHoldRemaining: this.mineHoldRemaining,
      pointerWorld: this.pointerWorld ? { ...this.pointerWorld } : null,
      miningTargetWorld: this.miningTargetWorld ? { ...this.miningTargetWorld } : null,
      activeClusterKey: this.activeClusterKey,
      activeClusterTarget: this.activeClusterTarget ? { ...this.activeClusterTarget } : null,
      focusTile: this.currentTarget ? this.world?.getTile(this.currentTarget.column, this.currentTarget.row)?.definition?.label ?? null : null,
      currentMiningTarget: this.player?.actions?.currentMiningTarget ? {
        column: this.player.actions.currentMiningTarget.column,
        row: this.player.actions.currentMiningTarget.row,
      } : null,
      mineCooldown: this.player?.actions?.mineCooldown ?? 0,
    };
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

  #updateStuckReplan(playerCenter, dt) {
    if (!playerCenter) {
      this.stuckRemaining = 0;
      this.lastPlayerCenter = null;
      this.escapeMode = null;
      this.escapePlacementWorld = null;
      this.escapeMiningTargetWorld = null;
      return;
    }

    if (!this.currentPlan) {
      this.stuckRemaining = 0;
      this.lastPlayerCenter = { x: playerCenter.x, y: playerCenter.y };
      this.escapeMode = null;
      this.escapePlacementWorld = null;
      this.escapeMiningTargetWorld = null;
      return;
    }

    const previousCenter = this.lastPlayerCenter;
    const movementDelta = previousCenter
      ? Math.hypot(playerCenter.x - previousCenter.x, playerCenter.y - previousCenter.y)
      : Number.POSITIVE_INFINITY;

    if (!previousCenter || movementDelta > ATTRACT_STUCK_MOVEMENT_THRESHOLD) {
      this.stuckRemaining = 0;
      this.escapeMode = null;
      this.escapePlacementWorld = null;
      this.escapeMiningTargetWorld = null;
    } else {
      this.stuckRemaining += dt;
      if (this.stuckRemaining >= ATTRACT_STUCK_REPLAN_SECONDS) {
        this.currentPlan = null;
        this.currentTarget = null;
        this.routeIndex = 0;
        this.planRefreshRemaining = 0;
        this.activeClusterTarget = null;
        this.activeClusterKey = null;
        this.activeClusterInitialValue = 0;
        this.jumpDecisionRemaining = Math.max(this.jumpDecisionRemaining, ATTRACT_JUMP_COOLDOWN_SECONDS * 4);
        this.escapePlacementWorld = this.#findEscapePlacementWorld();
        this.escapeMiningTargetWorld = this.#findEscapeMiningTargetWorld(playerCenter);
        this.escapeMode = this.#isPlatformPrimary() && this.escapePlacementWorld
          ? "platform"
          : this.escapeMiningTargetWorld
          ? "mine"
          : null;
        this.stuckRemaining = 0;
      }
    }

    this.lastPlayerCenter = { x: playerCenter.x, y: playerCenter.y };
  }

  #isPlatformPrimary() {
    return this.getGameState?.()?.primaryTool === "platform";
  }

  #findEscapePlacementWorld() {
    if (!this.#isPlatformPrimary()) {
      return null;
    }

    const playerTile = this.#getPlayerTile();
    const candidates = [
      { column: playerTile.column, row: playerTile.row },
      { column: playerTile.column, row: playerTile.row + 1 },
      { column: playerTile.column - 1, row: playerTile.row },
      { column: playerTile.column + 1, row: playerTile.row },
      { column: playerTile.column - 1, row: playerTile.row + 1 },
      { column: playerTile.column + 1, row: playerTile.row + 1 },
      { column: playerTile.column, row: playerTile.row - 1 },
      { column: playerTile.column - 1, row: playerTile.row - 1 },
      { column: playerTile.column + 1, row: playerTile.row - 1 },
    ];

    for (const cell of candidates) {
      if (!this.world?.canPlacePlatform?.(cell.column, cell.row)) {
        continue;
      }

      return this.#getTileCenter(cell.column, cell.row);
    }

    return null;
  }

  #findEscapeMiningTargetWorld(playerCenter) {
    if (!playerCenter) {
      return null;
    }

    const playerTile = this.#getPlayerTile();
    let bestCell = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let row = playerTile.row - 2; row <= playerTile.row + 2; row += 1) {
      for (let column = playerTile.column - 3; column <= playerTile.column + 3; column += 1) {
        const tile = this.world?.getTile(column, row);
        if (!tile?.solid || !tile.mineable) {
          continue;
        }

        const center = this.#getTileCenter(column, row);
        const distance = Math.hypot(center.x - playerCenter.x, center.y - playerCenter.y);
        const openSides = this.#getNeighborCells(column, row)
          .filter((neighbor) => this.world?.getTile(neighbor.column, neighbor.row)?.type === TILE_TYPES.EMPTY)
          .length;
        const score = distance - openSides * TILE_SIZE * 0.2;
        if (score < bestScore) {
          bestScore = score;
          bestCell = { column, row };
        }
      }
    }

    return bestCell ? this.#getTileCenter(bestCell.column, bestCell.row) : null;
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
    const planBounds = this.#getPlanBounds(origin);
    const clusters = this.clusterCache;

    let bestPlan = this.#findWaypointPlan(origin, clusters, planBounds);

    if (!bestPlan) {
      bestPlan = this.#findFallbackPlan(origin, planBounds);
      this.clusterScans = this.#buildFallbackClusterScans(origin, this.clusterScanBounds, bestPlan);
    }

    this.currentPlan = bestPlan;
    this.routeIndex = bestPlan?.route?.length > 1 ? 1 : 0;
    this.currentTarget = this.#getFocusStep();
    this.state = this.#determineState();
    const waypointCount = Math.max(1, bestPlan?.waypoints?.length ?? 0);
    this.planRefreshRemaining = Math.max(ATTRACT_PLAN_REFRESH_SECONDS, waypointCount * 1.25);
  }

  #findWaypointPlan(origin, clusters, bounds) {
    if (!clusters.length) {
      return null;
    }

    const candidates = clusters
      .map((cluster) => ({
        ...cluster,
        score: this.#scoreCluster(cluster, origin),
      }))
      .sort((left, right) => right.score - left.score)
      .slice(0, ATTRACT_WAYPOINT_CANDIDATE_LIMIT);

    if (!candidates.length) {
      return null;
    }

    const maxWaypoints = Math.min(ATTRACT_LOOKAHEAD_WAYPOINTS_MAX, candidates.length);
    const initialState = {
      position: origin,
      route: [origin],
      waypoints: [],
      usedKeys: new Set(),
      score: 0,
      tileCount: 0,
      totalWorth: 0,
      exposedCount: 0,
    };
    let beam = [initialState];
    let bestState = null;

    for (let depth = 0; depth < maxWaypoints; depth += 1) {
      const expansions = [];

      for (const state of beam) {
        for (const cluster of candidates) {
          const clusterKey = this.#getClusterKey(cluster);
          if (state.usedKeys.has(clusterKey)) {
            continue;
          }

          const routePlan = this.#findRouteToCluster(state.position, cluster, bounds);
          if (!routePlan) {
            continue;
          }

          const route = this.#mergeRouteSegments(state.route, routePlan.route);
          const waypointScore = cluster.score - routePlan.cost * 16;
          const waypointInfo = this.#createWaypointInfo(cluster, routePlan, state.waypoints.length);
          const waypoint = {
            clusterKey,
            column: routePlan.goal.column,
            row: routePlan.goal.row,
            routeIndex: route.length - 1,
            tileCount: cluster.tileCount,
            totalWorth: cluster.totalWorth,
            exposedCount: cluster.exposedCount,
            cost: routePlan.cost,
            score: waypointScore,
            ...waypointInfo,
          };
          const nextState = {
            position: routePlan.goal,
            route,
            waypoints: [...state.waypoints, waypoint],
            usedKeys: new Set(state.usedKeys).add(clusterKey),
            score: state.score + waypointScore,
            tileCount: state.tileCount + cluster.tileCount,
            totalWorth: state.totalWorth + cluster.totalWorth,
            exposedCount: state.exposedCount + cluster.exposedCount,
          };

          expansions.push(nextState);
          if (!bestState || this.#rankWaypointPlan(nextState) > this.#rankWaypointPlan(bestState)) {
            bestState = nextState;
          }
        }
      }

      if (expansions.length === 0) {
        break;
      }

      expansions.sort((left, right) => this.#rankWaypointPlan(right) - this.#rankWaypointPlan(left));
      beam = expansions.slice(0, ATTRACT_WAYPOINT_BEAM_WIDTH);
    }

    const viableStates = [
      ...beam.filter((state) => state.waypoints.length >= ATTRACT_LOOKAHEAD_WAYPOINTS_MIN),
      ...(bestState && bestState.waypoints.length >= ATTRACT_LOOKAHEAD_WAYPOINTS_MIN ? [bestState] : []),
    ];

    const chosenState = viableStates
      .sort((left, right) => {
        const leftWaypoints = left.waypoints?.length ?? 0;
        const rightWaypoints = right.waypoints?.length ?? 0;
        if (rightWaypoints !== leftWaypoints) {
          return rightWaypoints - leftWaypoints;
        }

        return this.#rankWaypointPlan(right) - this.#rankWaypointPlan(left);
      })[0]
      ?? bestState
      ?? beam[0]
      ?? null;

    if (!chosenState || chosenState.waypoints.length === 0) {
      this.clusterScans = this.#limitClusterScans(
        clusters.map((cluster) => this.#createClusterScanDebug(cluster, origin, bounds, [], new Set(), candidates)),
      );
      return null;
    }

    const selectedWaypoints = this.#orderWaypointsNearestToFarthest(chosenState.waypoints);
    const selectedKeys = new Set(selectedWaypoints.map((waypoint) => waypoint.clusterKey));
    this.clusterScans = this.#limitClusterScans(
      clusters.map((cluster) => this.#createClusterScanDebug(cluster, origin, bounds, selectedWaypoints, selectedKeys, candidates)),
    );

    return {
      tiles: chosenState.waypoints.map((waypoint) => ({ column: waypoint.column, row: waypoint.row })),
      boundaryTiles: chosenState.waypoints.map((waypoint) => ({ column: waypoint.column, row: waypoint.row })),
      tileCount: chosenState.tileCount,
      totalWorth: chosenState.totalWorth,
      exposedCount: chosenState.exposedCount,
      route: chosenState.route,
      goal: chosenState.waypoints[chosenState.waypoints.length - 1],
      score: chosenState.score,
      waypoints: chosenState.waypoints,
    };
  }

  #scoreCluster(cluster, origin) {
    const clusterCenter = this.#getClusterCenter(cluster);
    const horizontalDistance = clusterCenter ? Math.abs(clusterCenter.column - origin.column) : 0;
    const verticalDistance = clusterCenter ? clusterCenter.row - origin.row : 0;
    const upwardTraversalPenalty = verticalDistance < 0 ? Math.abs(verticalDistance) * 48 : 0;
    const downwardTraversalPenalty = verticalDistance > 0 ? verticalDistance * 16 : 0;
    const horizontalTraversalPenalty = horizontalDistance * 24;
    const traversalPenalty = horizontalTraversalPenalty + upwardTraversalPenalty + downwardTraversalPenalty;

    return cluster.totalWorth * 24
      + cluster.tileCount * 10
      + cluster.exposedCount * 14
      - traversalPenalty;
  }

  #buildFallbackClusterScans(origin, bounds, bestPlan) {
    const fallbackTarget = bestPlan?.goal ? [bestPlan.goal] : [];
    const fallbackCluster = fallbackTarget.length > 0
      ? [{
        tiles: fallbackTarget,
        tileCount: fallbackTarget.length,
        totalWorth: bestPlan?.totalWorth ?? 0,
        exposedCount: bestPlan?.exposedCount ?? 0,
      }]
      : [];

    return this.#limitClusterScans(fallbackCluster.map((cluster) => this.#createClusterScanDebug(cluster, origin, bounds, [], new Set(), [])));
  }

  #createClusterScanDebug(cluster, origin, bounds, selectedWaypoints, selectedKeys, candidates) {
    const clusterKey = this.#getClusterKey(cluster);
    const clusterCenter = this.#getClusterCenter(cluster) ?? this.#getTileCenter(origin.column, origin.row);
    const bbox = this.#getClusterBounds(cluster);
    const candidateIndex = candidates.findIndex((candidate) => this.#getClusterKey(candidate) === clusterKey);
    const isSelected = Boolean(selectedKeys?.has?.(clusterKey));
    const routeFromOrigin = this.#findRouteToCluster(origin, cluster, bounds);
    const status = isSelected
      ? "selected"
      : candidateIndex < 0
      ? "not-top"
      : routeFromOrigin
      ? "rejected"
      : "blocked";
    const reason = isSelected
      ? `on waypoint ${this.#getWaypointIndexForCluster(clusterKey, selectedWaypoints) + 1}`
      : candidateIndex < 0
      ? "below candidate cut"
      : routeFromOrigin
      ? "lost to stronger chain"
      : "no route";

    return {
      clusterKey,
      column: clusterCenter.column,
      row: clusterCenter.row,
      radiusTiles: Math.max(1.5, this.#getClusterRadiusTiles(bbox)),
      tileCount: cluster.tileCount ?? cluster.tiles?.length ?? 0,
      totalWorth: cluster.totalWorth ?? 0,
      score: cluster.score ?? this.#scoreCluster(cluster, origin),
      status,
      reason,
      candidateIndex,
      waypointIndex: this.#getWaypointIndexForCluster(clusterKey, selectedWaypoints),
    };
  }

  #getWaypointIndexForCluster(clusterKey, selectedWaypoints) {
    if (!selectedWaypoints?.length) {
      return -1;
    }

    return selectedWaypoints.findIndex((waypoint) => waypoint.clusterKey === clusterKey);
  }

  #decorateClusterScanForDebug(clusterScan) {
    if (!clusterScan) {
      return null;
    }

    const currentCluster = this.#getClusterByKey(clusterScan.clusterKey);
    const initialValue = Number(clusterScan.totalWorth ?? 0);
    const remainingValue = currentCluster ? this.#getRemainingClusterValue(currentCluster) : 0;
    const remainingTileCount = currentCluster?.tileCount ?? 0;
    const minedRatio = initialValue > 0 ? Math.max(0, Math.min(1, 1 - (remainingValue / initialValue))) : 1;

    return {
      ...clusterScan,
      initialValue,
      remainingValue,
      remainingTileCount,
      minedRatio,
      minedOut: remainingValue <= 0 || remainingTileCount === 0,
    };
  }

  #orderWaypointsNearestToFarthest(waypoints) {
    const origin = this.#getPlayerTile();
    return [...(waypoints ?? [])].sort((left, right) => {
      if ((left.routeIndex ?? 0) !== (right.routeIndex ?? 0)) {
        return (left.routeIndex ?? 0) - (right.routeIndex ?? 0);
      }

      const leftDistance = Math.abs((left.column ?? origin.column) - origin.column) + Math.abs((left.row ?? origin.row) - origin.row);
      const rightDistance = Math.abs((right.column ?? origin.column) - origin.column) + Math.abs((right.row ?? origin.row) - origin.row);
      return leftDistance - rightDistance;
    });
  }

  #getClusterBounds(cluster) {
    if (!cluster?.tiles?.length) {
      return null;
    }

    let minColumn = Number.POSITIVE_INFINITY;
    let maxColumn = Number.NEGATIVE_INFINITY;
    let minRow = Number.POSITIVE_INFINITY;
    let maxRow = Number.NEGATIVE_INFINITY;

    for (const cell of cluster.tiles) {
      if (cell.column < minColumn) minColumn = cell.column;
      if (cell.column > maxColumn) maxColumn = cell.column;
      if (cell.row < minRow) minRow = cell.row;
      if (cell.row > maxRow) maxRow = cell.row;
    }

    return { minColumn, maxColumn, minRow, maxRow };
  }

  #getClusterRadiusTiles(bounds) {
    if (!bounds) {
      return 1.5;
    }

    const width = bounds.maxColumn - bounds.minColumn + 1;
    const height = bounds.maxRow - bounds.minRow + 1;
    return Math.max(width, height) * 0.5;
  }

  #getClusterCenter(cluster) {
    if (!cluster?.tiles?.length) {
      return null;
    }

    const total = cluster.tiles.reduce((accumulator, cell) => ({
      column: accumulator.column + cell.column,
      row: accumulator.row + cell.row,
      count: accumulator.count + 1,
    }), { column: 0, row: 0, count: 0 });

    if (total.count === 0) {
      return null;
    }

    return {
      column: total.column / total.count,
      row: total.row / total.count,
    };
  }

  #getNearestClusterTargets(cluster, origin) {
    const orderedCells = [...(cluster?.boundaryTiles?.length ? cluster.boundaryTiles : cluster?.tiles ?? [])].sort((left, right) => {
      const leftDistance = Math.abs(left.column - origin.column) + Math.abs(left.row - origin.row);
      const rightDistance = Math.abs(right.column - origin.column) + Math.abs(right.row - origin.row);
      return leftDistance - rightDistance;
    });

    return orderedCells;
  }

  #createWaypointInfo(cluster, routePlan, sequenceIndex) {
    const whatText = this.#describeCluster(cluster);
    const valueText = this.#formatShortNumber(cluster.totalWorth);
    const costText = this.#formatShortNumber(routePlan.cost);
    const scoreText = this.#formatShortNumber(Math.max(0, Math.round(cluster.score - routePlan.cost * 16)));

    return {
      whatText: `${sequenceIndex + 1}. ${whatText}`,
      whyText: `Why: ${valueText} value, ${costText} route cost, ${scoreText} score`,
    };
  }

  #createFallbackWaypointInfo(target, routePlan, score) {
    const tile = this.world.getTile(target.column, target.row);
    const whatText = tile?.definition?.label ?? "Mineable tile";
    const valueText = this.#formatShortNumber(getTargetValue(tile));
    const costText = this.#formatShortNumber(routePlan?.cost ?? 0);
    const scoreText = this.#formatShortNumber(Math.max(0, Math.round(score)));

    return {
      whatText: `1. ${whatText}`,
      whyText: `Why: ${valueText} value, ${costText} route cost, ${scoreText} score`,
    };
  }

  #describeCluster(cluster) {
    const counts = new Map();
    let oreCount = 0;
    let chestCount = 0;

    for (const cell of cluster.tiles) {
      const tile = this.world.getTile(cell.column, cell.row);
      if (!tile) {
        continue;
      }

      counts.set(tile.type, (counts.get(tile.type) ?? 0) + 1);
      if (tile.type === TILE_TYPES.CHEST) {
        chestCount += 1;
      }

      if (ORE_TILE_TYPES.includes(tile.type)) {
        oreCount += 1;
      }
    }

    const rankedTypes = [...counts.entries()].sort((left, right) => right[1] - left[1]);
    const dominantType = rankedTypes[0]?.[0] ?? null;
    const dominantCount = rankedTypes[0]?.[1] ?? 0;
    const dominantTile = cluster.tiles.find((cell) => this.world.getTile(cell.column, cell.row)?.type === dominantType);
    const dominantLabel = dominantTile ? (this.world.getTile(dominantTile.column, dominantTile.row)?.definition?.label ?? "Mineable tile") : "Mineable tile";

    if (chestCount > 0) {
      return cluster.tileCount > 1 ? "Treasure-rich pocket" : "Treasure chest";
    }

    if (ORE_TILE_TYPES.includes(dominantType)) {
      if (dominantCount === cluster.tileCount) {
        return `${dominantLabel} cluster`;
      }

      if (oreCount >= Math.max(2, Math.ceil(cluster.tileCount * 0.5))) {
        return `${dominantLabel} vein`;
      }

      return `${dominantLabel} pocket`;
    }

    if (oreCount > 0) {
      return `Ore-bearing ${dominantLabel.toLowerCase()} pocket`;
    }

    return cluster.tileCount > 1 ? `${dominantLabel} pocket` : dominantLabel;
  }

  #formatShortNumber(value) {
    const numericValue = Number(value) || 0;
    const absoluteValue = Math.abs(numericValue);
    const sign = numericValue < 0 ? "-" : "";

    if (absoluteValue >= 1000) {
      const scaled = absoluteValue / 1000;
      const precision = scaled >= 10 ? 0 : 1;
      return `${sign}${scaled.toFixed(precision).replace(/\.0$/, "")}k`;
    }

    return `${sign}${Math.round(absoluteValue)}`;
  }

  #rankWaypointPlan(plan) {
    if (!plan) {
      return Number.NEGATIVE_INFINITY;
    }

    const waypointCount = plan.waypoints?.length ?? 0;
    const waypointBonus = waypointCount * 2200;
    const chainBonus = waypointCount >= 2 ? waypointCount * waypointCount * 500 : 0;
    const minimumBonus = waypointCount >= ATTRACT_LOOKAHEAD_WAYPOINTS_MIN ? 8000 : 0;
    const firstWaypointDistance = waypointCount > 0
      ? Math.abs(plan.waypoints[0].column - this.#getPlayerTile().column) + Math.abs(plan.waypoints[0].row - this.#getPlayerTile().row)
      : 0;

    return plan.score + waypointBonus + chainBonus + minimumBonus + firstWaypointDistance * 50;
  }

  #mergeRouteSegments(route, segment) {
    if (!route || route.length === 0) {
      return segment.map((step) => ({ ...step }));
    }

    if (!segment || segment.length === 0) {
      return route.map((step) => ({ ...step }));
    }

    const merged = route.map((step) => ({ ...step }));
    const last = merged[merged.length - 1];
    const startIndex = segment[0]?.column === last?.column && segment[0]?.row === last?.row ? 1 : 0;

    for (let index = startIndex; index < segment.length; index += 1) {
      merged.push({ ...segment[index] });
    }

    return merged;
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
        const waypoint = this.#getWaypointForRouteStep(step);
        if (waypoint) {
          if (!this.activeClusterKey) {
            this.activeClusterKey = waypoint.clusterKey;
            this.activeClusterInitialValue = this.#getRemainingClusterOreValue(this.#getClusterByKey(waypoint.clusterKey));
            this.activeClusterTarget = null;
          }

          break;
        }

        if (this.#isRouteWaypointStep(step)) {
          this.routeIndex += 1;
          advanced = true;
          continue;
        }

        if (this.#isRouteStepReached(step, playerCenter)) {
          this.routeIndex += 1;
          advanced = true;
          continue;
        }
        break;
      }

      const cluster = this.#getClusterAtCell(step.column, step.row);
      if (cluster) {
        const clusterKey = this.#getClusterKey(cluster);
        if (!this.activeClusterKey) {
          this.activeClusterKey = clusterKey;
          this.activeClusterInitialValue = this.#getRemainingClusterValue(cluster);
        }

        if (this.activeClusterKey === clusterKey) {
          this.activeClusterTarget = { column: step.column, row: step.row };
          break;
        }
      }

      if (tile.mineable) {
        this.activeClusterTarget = { column: step.column, row: step.row };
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

  #updateClusterFocus(playerCenter) {
    if (!this.activeClusterKey) {
      return;
    }

    const activeCluster = this.#getClusterByKey(this.activeClusterKey);
    if (!activeCluster) {
      this.routeIndex = Math.min(this.routeIndex + 1, this.currentPlan?.route?.length ?? this.routeIndex + 1);
      this.activeClusterKey = null;
      this.activeClusterTarget = null;
      this.activeClusterInitialValue = 0;
      this.currentPlan = null;
      this.currentTarget = null;
      this.planRefreshRemaining = 0;
      return;
    }

    const remainingTiles = this.#getRemainingClusterTiles(activeCluster);
    if (remainingTiles.length === 0) {
      this.routeIndex = 0;
      this.activeClusterKey = null;
      this.activeClusterTarget = null;
      this.activeClusterInitialValue = 0;
      this.currentPlan = null;
      this.currentTarget = null;
      this.planRefreshRemaining = 0;
      return;
    }

    if (!this.#hasMinedEnoughOfActiveCluster(activeCluster)) {
      this.activeClusterTarget = this.#selectClusterMiningTarget(activeCluster, playerCenter) ?? this.activeClusterTarget;
      return;
    }

    const betterCluster = this.#findBetterNearbyCluster(activeCluster, playerCenter);
    if (betterCluster) {
      this.activeClusterKey = null;
      this.activeClusterTarget = null;
      this.activeClusterInitialValue = 0;
      this.currentPlan = null;
      this.currentTarget = null;
      this.routeIndex = 0;
      this.planRefreshRemaining = 0;
      return;
    }

    this.activeClusterTarget = this.#selectClusterMiningTarget(activeCluster, playerCenter, this.player) ?? this.activeClusterTarget;
  }

  #determineState(playerCenter = this.player?.getCenter()) {
    const focusStep = this.#getFocusStep();
    if (!focusStep || !playerCenter) {
      return ATTRACT_STATE.SEEKING;
    }

    const focusTile = this.world.getTile(focusStep.column, focusStep.row);
    if (!focusTile?.solid || !focusTile.mineable) {
      return ATTRACT_STATE.MOVING;
    }

    return this.#isStepInMiningRange(focusStep, playerCenter) ? ATTRACT_STATE.MINING : ATTRACT_STATE.MOVING;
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
    const waypoint = bestTarget
      ? {
        column: bestTarget.column,
        row: bestTarget.row,
        routeIndex: routePlan?.route?.length ? routePlan.route.length - 1 : 0,
        tileCount: 1,
        totalWorth: getTargetValue(this.world.getTile(bestTarget.column, bestTarget.row)),
        exposedCount: 1,
        cost: routePlan?.cost ?? 0,
        score: bestScore,
        ...this.#createFallbackWaypointInfo(bestTarget, routePlan, bestScore),
      }
      : null;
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
      waypoints: waypoint ? [waypoint] : [],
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
          minColumn: column,
          maxColumn: column,
          minRow: row,
          maxRow: row,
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
          if (current.column < cluster.minColumn) cluster.minColumn = current.column;
          if (current.column > cluster.maxColumn) cluster.maxColumn = current.column;
          if (current.row < cluster.minRow) cluster.minRow = current.row;
          if (current.row > cluster.maxRow) cluster.maxRow = current.row;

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

            if (this.#wouldClusterExceedSize(cluster, neighbor)) {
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

  #wouldClusterExceedSize(cluster, cell) {
    const minColumn = Math.min(cluster.minColumn, cell.column);
    const maxColumn = Math.max(cluster.maxColumn, cell.column);
    const minRow = Math.min(cluster.minRow, cell.row);
    const maxRow = Math.max(cluster.maxRow, cell.row);
    const width = maxColumn - minColumn + 1;
    const height = maxRow - minRow + 1;
    return width > ATTRACT_CLUSTER_MAX_SIZE_TILES || height > ATTRACT_CLUSTER_MAX_SIZE_TILES;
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

        const verticalCostMultiplier = neighbor.row < current.row
          ? ATTRACT_VERTICAL_UP_COST_MULTIPLIER
          : neighbor.row > current.row
          ? ATTRACT_VERTICAL_DOWN_COST_MULTIPLIER
          : 1;

        const neighborKey = this.#getCellKey(neighbor.column, neighbor.row);
        const tentativeCost = current.g + stepCost * verticalCostMultiplier;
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

  #getRouteStepCost(step) {
    if (!step || !this.world) {
      return Number.POSITIVE_INFINITY;
    }

    const tile = this.world.getTile(step.column, step.row);
    if (!tile) {
      return Number.POSITIVE_INFINITY;
    }

    return this.#getTraversalCost(tile);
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

  #limitClusterScans(clusterScans) {
    return [...clusterScans]
      .sort((left, right) => (right.score ?? 0) - (left.score ?? 0))
      .slice(0, ATTRACT_CLUSTER_VISUAL_LIMIT);
  }

  #refreshClusterCache() {
    if (!this.clusterScanBounds) {
      this.clusterCache = [];
      this.clusterCacheDirty = false;
      this.routePlanCache.clear();
      return;
    }

    this.clusterCache = this.#collectClusters(this.clusterScanBounds);
    this.clusterCacheDirty = false;
    this.clusterCacheRevision += 1;
    this.routePlanCache.clear();
  }

  #handleWorldTileChanged(change) {
    if (!this.clusterScanBounds || !change) {
      return;
    }

    if (!this.#isWithinBounds(change.column, change.row, this.clusterScanBounds)) {
      return;
    }

    this.clusterCacheDirty = true;
    this.planRefreshRemaining = 0;
  }

  #getScanBounds(origin) {
    return {
      startColumn: Math.max(0, origin.column - ATTRACT_SCAN_RADIUS_X_TILES),
      endColumn: Math.min(this.world.columns - 1, origin.column + ATTRACT_SCAN_RADIUS_X_TILES),
      startRow: Math.max(this.world.surfaceRow + 1, origin.row - ATTRACT_SCAN_RADIUS_Y_TILES),
      endRow: Math.min(this.world.rows - 1, origin.row + ATTRACT_SCAN_RADIUS_Y_TILES),
    };
  }

  #getPlanBounds(origin) {
    return {
      startColumn: Math.max(0, origin.column - ATTRACT_PLAN_SCAN_RADIUS_X_TILES),
      endColumn: Math.min(this.world.columns - 1, origin.column + ATTRACT_PLAN_SCAN_RADIUS_X_TILES),
      startRow: Math.max(this.world.surfaceRow + 1, origin.row - ATTRACT_PLAN_SCAN_RADIUS_Y_TILES),
      endRow: Math.min(this.world.rows - 1, origin.row + ATTRACT_PLAN_SCAN_RADIUS_Y_TILES),
    };
  }

  #getBoundsKey(bounds) {
    if (!bounds) {
      return "none";
    }

    return `${bounds.startColumn}:${bounds.endColumn}:${bounds.startRow}:${bounds.endRow}`;
  }

  #findRouteToCluster(origin, cluster, bounds) {
    const clusterKey = this.#getClusterKey(cluster);
    if (!clusterKey) {
      return null;
    }

    const cacheKey = `${this.clusterCacheRevision}|${this.#getBoundsKey(bounds)}|${origin.column},${origin.row}|${clusterKey}`;
    if (this.routePlanCache.has(cacheKey)) {
      return this.routePlanCache.get(cacheKey);
    }

    const routePlan = this.#findRouteToTargets(origin, this.#getNearestClusterTargets(cluster, origin), bounds);
    this.routePlanCache.set(cacheKey, routePlan);
    return routePlan;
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

  #getClusterKey(cluster) {
    if (!cluster?.tiles?.length) {
      return "";
    }

    const anchor = cluster.tiles[0];
    return this.#getCellKey(anchor.column, anchor.row);
  }

  #getClusterByKey(clusterKey) {
    return this.clusterCache.find((cluster) => this.#getClusterKey(cluster) === clusterKey) ?? null;
  }

  #getClusterAtCell(column, row) {
    return this.clusterCache.find((cluster) => (cluster?.tiles ?? []).some((cell) => cell.column === column && cell.row === row)) ?? null;
  }

  #getWaypointForRouteStep(step) {
    if (!step || !this.currentPlan?.waypoints?.length) {
      return null;
    }

    return this.currentPlan.waypoints.find((waypoint) => waypoint.routeIndex === this.routeIndex && waypoint.column === step.column && waypoint.row === step.row) ?? null;
  }

  #getRemainingClusterTiles(cluster) {
    return (cluster?.tiles ?? [])
      .map((cell) => ({ ...cell, tile: this.world.getTile(cell.column, cell.row) }))
      .filter((cell) => Boolean(cell.tile?.solid && cell.tile.mineable));
  }

  #selectClusterMiningTarget(cluster, playerCenter, player = this.player) {
    const remainingTiles = this.#getRemainingClusterTiles(cluster)
      .filter((cell) => ORE_TILE_TYPES.includes(cell.tile.type));
    if (remainingTiles.length === 0) {
      return null;
    }

    const miningRange = TILE_SIZE * ATTRACT_MINING_RANGE_TILES;
    const rankedTiles = remainingTiles
      .map((cell) => ({
        ...cell,
        value: getTargetValue(cell.tile),
        distance: playerCenter ? Math.hypot(this.#getTileCenter(cell.column, cell.row).x - playerCenter.x, this.#getTileCenter(cell.column, cell.row).y - playerCenter.y) : 0,
        canMineNow: Boolean(player?.getMiningTarget?.(this.world, this.#getTileCenter(cell.column, cell.row))),
        reachDistance: playerCenter ? Math.hypot(this.#getTileCenter(cell.column, cell.row).x - playerCenter.x, this.#getTileCenter(cell.column, cell.row).y - playerCenter.y) : Number.POSITIVE_INFINITY,
      }))
      .sort((left, right) => {
        if (left.canMineNow !== right.canMineNow) {
          return left.canMineNow ? -1 : 1;
        }

        if (left.distance !== right.distance) {
          return left.distance - right.distance;
        }

        return right.value - left.value;
      });

    const reachableTile = rankedTiles.find((cell) => cell.reachDistance <= miningRange);
    const bestTile = reachableTile ?? rankedTiles[0];
    return bestTile ? { column: bestTile.column, row: bestTile.row } : null;
  }

  #findBetterNearbyCluster(activeCluster, playerCenter) {
    if (!activeCluster || !playerCenter) {
      return null;
    }

    const activeValue = this.#getRemainingClusterValue(activeCluster);
    const activeCenter = this.#getClusterCenter(activeCluster) ?? this.#getTileCenter(Math.floor(playerCenter.x / TILE_SIZE), Math.floor(playerCenter.y / TILE_SIZE));

    let bestCluster = null;
    let bestValue = activeValue;

    for (const cluster of this.clusterCache) {
      if (this.#getClusterKey(cluster) === this.#getClusterKey(activeCluster)) {
        continue;
      }

      const remainingValue = this.#getRemainingClusterValue(cluster);
      if (remainingValue <= bestValue) {
        continue;
      }

      const clusterCenter = this.#getClusterCenter(cluster);
      if (!clusterCenter) {
        continue;
      }

      const distance = Math.hypot(clusterCenter.column - activeCenter.column, clusterCenter.row - activeCenter.row);
      if (distance > ATTRACT_CLUSTER_SWITCH_DISTANCE_TILES) {
        continue;
      }

      bestCluster = cluster;
      bestValue = remainingValue;
    }

    return bestCluster;
  }

  #getRemainingClusterValue(cluster) {
    return this.#getRemainingClusterTiles(cluster).reduce((total, cell) => total + getTargetValue(cell.tile), 0);
  }

  #getRemainingClusterOreValue(cluster) {
    return this.#getRemainingClusterTiles(cluster)
      .filter((cell) => ORE_TILE_TYPES.includes(cell.tile.type))
      .reduce((total, cell) => total + getTargetValue(cell.tile), 0);
  }

  #hasMinedEnoughOfActiveCluster(activeCluster) {
    if (!activeCluster) {
      return true;
    }

    const initialValue = this.activeClusterInitialValue > 0
      ? this.activeClusterInitialValue
      : this.#getRemainingClusterOreValue(activeCluster);
    if (initialValue <= 0) {
      return true;
    }

    const remainingValue = this.#getRemainingClusterOreValue(activeCluster);
    const minedRatio = 1 - (remainingValue / initialValue);
    return minedRatio >= ATTRACT_CLUSTER_MIN_MINED_RATIO;
  }

  #getTileCenter(column, row) {
    return {
      x: column * TILE_SIZE + TILE_SIZE * 0.5,
      y: row * TILE_SIZE + TILE_SIZE * 0.5,
    };
  }

  #getFocusStep() {
    if (!this.currentPlan?.route || this.currentPlan.route.length === 0 || this.routeIndex >= this.currentPlan.route.length) {
      return this.activeClusterTarget ?? null;
    }

    const currentStep = this.currentPlan.route[this.routeIndex] ?? null;
    if (!currentStep) {
      return this.activeClusterTarget ?? null;
    }

    const currentTile = this.world.getTile(currentStep.column, currentStep.row);
    if (currentTile?.solid && currentTile.mineable) {
      return currentStep;
    }

    for (let index = this.routeIndex + 1; index < this.currentPlan.route.length; index += 1) {
      const step = this.currentPlan.route[index];
      if (!step) {
        continue;
      }

      const tile = this.world.getTile(step.column, step.row);
      if (tile?.solid && tile.mineable) {
        return step;
      }
    }

    return this.activeClusterTarget ?? currentStep;
  }

  #isRouteWaypointStep(step) {
    if (!step || !this.currentPlan?.waypoints?.length) {
      return false;
    }

    return this.currentPlan.waypoints.some((waypoint) => waypoint.column === step.column && waypoint.row === step.row);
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

    return targetCenterY < this.player.getCenter().y - TILE_SIZE * 0.75;
  }
}

export function createAttractModeController(options = {}) {
  return new AttractModePlayerController(options);
}
