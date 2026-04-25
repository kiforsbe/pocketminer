import { ITEM_DEFINITIONS } from "./inventory.js";
import { TILE_SIZE, TILE_TYPES } from "./tile.js";
import { Vector2d } from "./vector.js";
import { ATTRACT_STATE, createAttractModeStateMachine } from "./attractModeStateMachine.js";

export const ATTRACT_SCAN_RADIUS_X_TILES = 32;
export const ATTRACT_SCAN_RADIUS_Y_TILES = 20;
export const ATTRACT_PLAN_SCAN_RADIUS_X_TILES = 80;
export const ATTRACT_PLAN_SCAN_RADIUS_Y_TILES = 48;

const ATTRACT_MINING_RANGE_TILES = 3;
const ATTRACT_PLAN_REFRESH_SECONDS = 0.35;
const ATTRACT_STATE_DWELL_SECONDS = 0.2;
const ATTRACT_STUCK_REPLAN_SECONDS = 1.2;
const ATTRACT_STUCK_MOVEMENT_THRESHOLD = TILE_SIZE * 0.08;
const ATTRACT_EMPTY_STEP_THRESHOLD = TILE_SIZE * 0.45;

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
    this.stateMachine = createAttractModeStateMachine();
    this.worldTileChangeUnsubscribe = null;
    this.movementVector = new Vector2d();
    this.actionsDown = new Set();
    this.actionsPressed = new Set();
    this.actionsReleased = new Set();
    this.#resetRuntimeState();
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
    this.#resetRuntimeState();

    if (this.world?.onTileChanged) {
      this.worldTileChangeUnsubscribe = this.world.onTileChanged((change) => this.#handleWorldTileChanged(change));
    }
  }

  reset() {
    if (this.worldTileChangeUnsubscribe) {
      this.worldTileChangeUnsubscribe();
      this.worldTileChangeUnsubscribe = null;
    }

    this.world = null;
    this.template = null;
    this.player = null;
    this.#resetRuntimeState();
  }

  update(player = this.player, dt = 0, world = this.world) {
    this.player = player ?? this.player;
    this.world = world ?? this.world;
    this.actionsPressed.clear();
    this.actionsReleased.clear();

    if (!this.player || !this.world) {
      this.#clearActionsAndAims();
      return;
    }

    this.mineHoldRemaining = Math.max(0, this.mineHoldRemaining - dt);
    this.planRefreshRemaining = Math.max(0, this.planRefreshRemaining - dt);
    this.stateDwellRemaining = Math.max(0, this.stateDwellRemaining - dt);
    this.jumpDecisionRemaining = Math.max(0, this.jumpDecisionRemaining - dt);

    const playerCenter = this.player.getCenter();
    this.#updateStuckTimer(playerCenter, dt);

    if (!this.currentTarget || this.planRefreshRemaining <= 0 || !this.#isTargetStillValid(this.currentTarget)) {
      this.#rebuildPlan();
    }

    const focusStep = this.currentTarget;
    const focusCenter = focusStep ? this.#getTileCenter(focusStep.column, focusStep.row) : null;
    const focusDistance = focusCenter
      ? Math.hypot(focusCenter.x - playerCenter.x, focusCenter.y - playerCenter.y)
      : Number.POSITIVE_INFINITY;
    const hasValidMiningTarget = Boolean(focusStep && focusCenter && this.player.getMiningTarget(this.world, focusCenter));
    const inMiningRange = Boolean(hasValidMiningTarget && focusDistance <= TILE_SIZE * ATTRACT_MINING_RANGE_TILES);
    const shouldKeepMining = Boolean(hasValidMiningTarget && this.mineHoldRemaining > 0);
    const reachedPoi = Boolean(focusStep && !hasValidMiningTarget && focusDistance <= ATTRACT_EMPTY_STEP_THRESHOLD);

    if (!hasValidMiningTarget) {
      this.mineHoldRemaining = 0;
    }

    const nextState = this.stateMachine.resolveState({
      hasTarget: Boolean(focusStep),
      reachedPoi,
      inMiningRange,
      shouldKeepMining,
      focusDistance,
    });

    if (nextState !== this.state && this.stateDwellRemaining <= 0) {
      this.#setState(nextState, {
        target: focusStep ? { column: focusStep.column, row: focusStep.row } : null,
      });
      this.stateDwellRemaining = ATTRACT_STATE_DWELL_SECONDS;
    }

    const nextActionsDown = new Set();
    const nextMovement = this.movementVector.set(0, 0);
    this.stateMachine.update({
      controller: this,
      player: this.player,
      world: this.world,
      shouldHoldActions: this.state === ATTRACT_STATE.PLANNING || reachedPoi,
      playerCenter,
      focusStep,
      focusCenter,
      focusDistance,
      hasValidMiningTarget,
      inMiningRange,
      shouldKeepMining,
      nextActionsDown,
      nextMovement,
    });

    if (reachedPoi) {
      this.currentTarget = null;
      this.currentPlan = null;
      this.routeIndex = 0;
      this.planRefreshRemaining = 0;
      this.#setState(ATTRACT_STATE.PLANNING);
      this.#clearAims();
    }

    this.#commitActions(nextActionsDown);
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
    const debugTarget = this.currentTarget ? { ...this.currentTarget } : null;

    return {
      active: Boolean(this.currentTarget),
      state: this.state,
      routeIndex: this.routeIndex,
      planRefreshRemaining: this.planRefreshRemaining,
      jumpHoldRemaining: 0,
      mineHoldRemaining: this.mineHoldRemaining,
      stateDwellRemaining: this.stateDwellRemaining,
      target: debugTarget,
      goal: this.currentPlan?.goal ? { ...this.currentPlan.goal } : null,
      waypoints: this.currentPlan?.waypoints?.map((waypoint, index) => ({ ...waypoint, index })) ?? [],
      clusterScans: [],
      route: this.currentPlan?.route?.map((step) => ({ ...step })) ?? [],
      routeCosts: this.currentPlan?.routeCosts?.slice() ?? [],
      score: this.currentPlan?.score ?? 0,
      tileCount: this.currentPlan?.tileCount ?? 0,
      totalWorth: this.currentPlan?.totalWorth ?? 0,
      exposedCount: this.currentPlan?.exposedCount ?? 0,
      mineDown: this.actionsDown.has("mine"),
      jumpDown: this.actionsDown.has("jump"),
      pointerWorld: this.pointerWorld ? { ...this.pointerWorld } : null,
      miningTargetWorld: this.miningTargetWorld ? { ...this.miningTargetWorld } : null,
      activeClusterKey: null,
      activeClusterTarget: null,
      focusTile: debugTarget ? this.world?.getTile(debugTarget.column, debugTarget.row)?.definition?.label ?? null : null,
      currentMiningTarget: this.player?.actions?.currentMiningTarget
        ? {
          column: this.player.actions.currentMiningTarget.column,
          row: this.player.actions.currentMiningTarget.row,
        }
        : null,
      mineCooldown: this.player?.actions?.mineCooldown ?? 0,
    };
  }

  endFrame() {
    this.actionsPressed.clear();
    this.actionsReleased.clear();
  }

  #resetRuntimeState() {
    this.currentTarget = null;
    this.currentPlan = null;
    this.routeIndex = 0;
    this.state = ATTRACT_STATE.PLANNING;
    this.planRefreshRemaining = 0;
    this.mineHoldRemaining = 0;
    this.stateDwellRemaining = 0;
    this.jumpDecisionRemaining = 0;
    this.stuckRemaining = 0;
    this.lastPlayerCenter = null;
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.movementVector.set(0, 0);
    this.actionsDown.clear();
    this.actionsPressed.clear();
    this.actionsReleased.clear();
  }

  #clearActionsAndAims() {
    this.actionsDown.clear();
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.movementVector.set(0, 0);
  }

  #clearAims() {
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.movementVector.set(0, 0);
  }

  #commitActions(nextActionsDown) {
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

  #setState(nextState, details = {}) {
    if (this.state === nextState) {
      return false;
    }

    const previousState = this.state;
    this.state = nextState;
    if (this.getGameState?.()?.aiDebug?.visible) {
      console.info("[AI state]", {
        from: previousState,
        to: nextState,
        ...details,
      });
    }
    return true;
  }

  #updateStuckTimer(playerCenter, dt) {
    if (!playerCenter || !this.currentTarget || this.state === ATTRACT_STATE.PLANNING || this.state === ATTRACT_STATE.MINING) {
      this.stuckRemaining = 0;
      this.lastPlayerCenter = playerCenter ? { x: playerCenter.x, y: playerCenter.y } : null;
      return;
    }

    const previousCenter = this.lastPlayerCenter;
    const movementDelta = previousCenter
      ? Math.hypot(playerCenter.x - previousCenter.x, playerCenter.y - previousCenter.y)
      : Number.POSITIVE_INFINITY;

    if (!previousCenter || movementDelta > ATTRACT_STUCK_MOVEMENT_THRESHOLD) {
      this.stuckRemaining = 0;
    } else {
      this.stuckRemaining += dt;
      if (this.stuckRemaining >= ATTRACT_STUCK_REPLAN_SECONDS) {
        this.currentTarget = null;
        this.currentPlan = null;
        this.routeIndex = 0;
        this.planRefreshRemaining = 0;
        this.stuckRemaining = 0;
        this.#setState(ATTRACT_STATE.PLANNING, { reason: "stuck" });
      }
    }

    this.lastPlayerCenter = { x: playerCenter.x, y: playerCenter.y };
  }

  #rebuildPlan() {
    if (!this.player || !this.world) {
      this.currentTarget = null;
      this.currentPlan = null;
      this.routeIndex = 0;
      this.planRefreshRemaining = 0;
      this.#setState(ATTRACT_STATE.PLANNING);
      return;
    }

    const target = this.#chooseTarget();
    this.currentTarget = target;
    this.currentPlan = this.#buildPlanForTarget(target);
    this.routeIndex = target ? 1 : 0;
    this.planRefreshRemaining = ATTRACT_PLAN_REFRESH_SECONDS;
    this.#setState(target ? ATTRACT_STATE.SEEKING : ATTRACT_STATE.PLANNING);
  }

  #chooseTarget() {
    const origin = this.#getPlayerTile();
    const bounds = this.#getScanBounds(origin);
    let bestTarget = null;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let row = bounds.startRow; row <= bounds.endRow; row += 1) {
      for (let column = bounds.startColumn; column <= bounds.endColumn; column += 1) {
        const tile = this.world.getTile(column, row);
        if (!tile?.solid || !tile.mineable) {
          continue;
        }

        const value = getTargetValue(tile);
        const distance = Math.abs(column - origin.column) + Math.abs(row - origin.row);
        const verticalDelta = row - origin.row;
        const downwardBias = verticalDelta >= 0 ? Math.min(verticalDelta, 10) * 20 : -Math.abs(verticalDelta) * 35;
        const openSides = this.#countOpenSides(column, row);
        const center = this.#getTileCenter(column, row);
        const canMineNow = this.player.getMiningTarget(this.world, center) ? 220 : 0;
        const score = value * 12 + openSides * 120 + downwardBias + canMineNow - distance * 18;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = { column, row };
        }
      }
    }

    return bestTarget;
  }

  #buildPlanForTarget(target) {
    if (!target || !this.world || !this.player) {
      return null;
    }

    const origin = this.#getPlayerTile();
    const tile = this.world.getTile(target.column, target.row);
    const score = getTargetValue(tile) - (Math.abs(target.column - origin.column) + Math.abs(target.row - origin.row)) * 4;
    const waypoint = {
      column: target.column,
      row: target.row,
      routeIndex: 1,
      tileCount: 1,
      totalWorth: getTargetValue(tile),
      exposedCount: this.#countOpenSides(target.column, target.row),
      cost: 1,
      score,
      whatText: tile?.definition?.label ?? "Mineable tile",
      whyText: "Simple nearest-target heuristic",
    };

    return {
      route: [{ ...origin }, { ...target }],
      routeCosts: [0, 1],
      goal: { ...target },
      score,
      tileCount: 1,
      totalWorth: getTargetValue(tile),
      exposedCount: waypoint.exposedCount,
      waypoints: [waypoint],
    };
  }

  #handleWorldTileChanged(change) {
    if (!change) {
      return;
    }

    if (this.currentTarget && change.column === this.currentTarget.column && change.row === this.currentTarget.row) {
      this.planRefreshRemaining = 0;
    }
  }

  #isTargetStillValid(target) {
    if (!target || !this.world) {
      return false;
    }

    const tile = this.world.getTile(target.column, target.row);
    return Boolean(tile?.solid && tile.mineable);
  }

  #countOpenSides(column, row) {
    let openSides = 0;

    for (const neighbor of this.#getNeighborCells(column, row)) {
      const tile = this.world.getTile(neighbor.column, neighbor.row);
      if (!tile || tile.type === TILE_TYPES.EMPTY) {
        openSides += 1;
      }
    }

    return openSides;
  }

  #getScanBounds(origin) {
    return {
      startColumn: Math.max(0, origin.column - ATTRACT_SCAN_RADIUS_X_TILES),
      endColumn: Math.min(this.world.columns - 1, origin.column + ATTRACT_SCAN_RADIUS_X_TILES),
      startRow: Math.max(this.world.surfaceRow + 1, origin.row - ATTRACT_SCAN_RADIUS_Y_TILES),
      endRow: Math.min(this.world.rows - 1, origin.row + ATTRACT_SCAN_RADIUS_Y_TILES),
    };
  }

  #getPlayerTile() {
    const playerCenter = this.player.getCenter();
    return {
      column: Math.floor(playerCenter.x / TILE_SIZE),
      row: Math.floor(playerCenter.y / TILE_SIZE),
    };
  }

  #getTileCenter(column, row) {
    return {
      x: column * TILE_SIZE + TILE_SIZE * 0.5,
      y: row * TILE_SIZE + TILE_SIZE * 0.5,
    };
  }

  #getNeighborCells(column, row) {
    return [
      { column: column - 1, row },
      { column: column + 1, row },
      { column, row: row - 1 },
      { column, row: row + 1 },
    ];
  }
}

export function createAttractModeController(options = {}) {
  return new AttractModePlayerController(options);
}
