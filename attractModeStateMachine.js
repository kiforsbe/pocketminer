import { ITEM_DEFINITIONS } from "./inventory.js";
import { TILE_SIZE, TILE_TYPES } from "./tile.js";

export const ATTRACT_STATE = Object.freeze({
  PLANNING: "planning",
  SEEKING: "seeking",
  MOVING: "moving",
  MINING: "mining",
});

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
const ATTRACT_SEEK_DISTANCE_TILES = 6;

function getTargetValue(tile) {
  if (!tile) {
    return 0;
  }

  if (tile.type === TILE_TYPES.CHEST) {
    return 1200;
  }

  return ITEM_DEFINITIONS[tile.definition?.drop]?.value ?? 0;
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

  update(_context, blackboard) {
    blackboard.setMovementX(0);
    blackboard.setPointerWorld(null);
    blackboard.setMiningTargetWorld(null);
    blackboard.setPlacementAimWorld(null);
  }
}

class AttractModeTravelState extends AttractModeStateBase {
  constructor(id, { allowJump = true } = {}) {
    super(id);
    this.allowJump = allowJump;
  }

  update(context, blackboard) {
    const {
      stateId,
      player,
      shouldHoldActions,
      playerCenter,
      focusCenter,
      hasValidMiningTarget,
      inMiningRange,
      shouldKeepMining,
      focusDistance,
      jumpDecisionRemaining,
      jumpCooldownSeconds = 0.45,
    } = context;

    if (shouldHoldActions || !focusCenter || !playerCenter) {
      blackboard.setMovementX(0);
      blackboard.setPointerWorld(null);
      blackboard.setMiningTargetWorld(null);
      blackboard.setPlacementAimWorld(null);
      return;
    }

    const direction = Math.sign(focusCenter.x - playerCenter.x);
    blackboard.setMovementX(direction);
    if (direction < 0) {
      blackboard.addAction("left");
    } else if (direction > 0) {
      blackboard.addAction("right");
    }

    const miningSwingInterval = player?.miningSystem?.getMiningSwingInterval?.(player) ?? 0.6;
    const desiredMineHold = Math.max(0.2, miningSwingInterval * 5);

    if (hasValidMiningTarget) {
      blackboard.setPointerWorld(focusCenter);
      blackboard.setMiningTargetWorld(focusCenter);
      blackboard.setPlacementAimWorld(null);
      blackboard.holdMineFor(desiredMineHold);
    } else {
      blackboard.setPointerWorld(null);
      blackboard.setMiningTargetWorld(null);
      blackboard.setPlacementAimWorld(null);
    }

    if ((inMiningRange || shouldKeepMining || stateId === ATTRACT_STATE.MINING) && hasValidMiningTarget) {
      blackboard.addAction("mine");
    }

    if (this.allowJump) {
      const shouldJump = (stateId === ATTRACT_STATE.SEEKING || stateId === ATTRACT_STATE.MOVING)
        && this.#shouldJumpTowardsTarget(player, direction, focusCenter.y)
        && jumpDecisionRemaining <= 0;
      if (shouldJump) {
        blackboard.addAction("jump");
        blackboard.setJumpCooldown(jumpCooldownSeconds);
      }
    }

    if (focusDistance <= TILE_SIZE * 0.4 && !hasValidMiningTarget) {
      blackboard.setPointerWorld(null);
      blackboard.setMiningTargetWorld(null);
      blackboard.setPlacementAimWorld(null);
    }
  }

  #shouldJumpTowardsTarget(player, direction, targetCenterY) {
    if (!player?.motion?.grounded || direction === 0) {
      return false;
    }

    return targetCenterY < player.getCenter().y - TILE_SIZE * 0.75;
  }
}

class AttractModeSeekingState extends AttractModeTravelState {
  constructor() {
    super(ATTRACT_STATE.SEEKING, { allowJump: true });
  }
}

class AttractModeMovingState extends AttractModeTravelState {
  constructor() {
    super(ATTRACT_STATE.MOVING, { allowJump: true });
  }
}

class AttractModeMiningState extends AttractModeTravelState {
  constructor() {
    super(ATTRACT_STATE.MINING, { allowJump: false });
  }
}

export class AttractModeStateMachine {
  constructor() {
    this.states = new Map([
      [ATTRACT_STATE.PLANNING, new AttractModePlanningState()],
      [ATTRACT_STATE.SEEKING, new AttractModeSeekingState()],
      [ATTRACT_STATE.MOVING, new AttractModeMovingState()],
      [ATTRACT_STATE.MINING, new AttractModeMiningState()],
    ]);
  }

  tick(controller, dt) {
    controller.mineHoldRemaining = Math.max(0, controller.mineHoldRemaining - dt);
    controller.planRefreshRemaining = Math.max(0, controller.planRefreshRemaining - dt);
    controller.stateDwellRemaining = Math.max(0, controller.stateDwellRemaining - dt);
    controller.jumpDecisionRemaining = Math.max(0, controller.jumpDecisionRemaining - dt);

    const playerCenter = controller.player.getCenter();
    this.#updateStuckTimer(controller, playerCenter, dt);

    if (!controller.currentTarget || !this.#isTargetStillValid(controller, controller.currentTarget)) {
      this.#acquireTarget(controller);
    }

    const context = this.#buildContext(controller, playerCenter);
    const nextState = this.resolveState(context);
    if (nextState !== controller.state && controller.stateDwellRemaining <= 0) {
      this.#transition(controller, nextState, {
        target: context.focusStep ? { ...context.focusStep } : null,
      });
      controller.stateDwellRemaining = ATTRACT_STATE_DWELL_SECONDS;
    }

    controller.blackboard.beginFrame();
    const state = this.states.get(controller.state) ?? this.states.get(ATTRACT_STATE.PLANNING);
    state?.update(context, controller.blackboard);

    if (context.reachedPoi) {
      controller.currentTarget = null;
      controller.currentPlan = null;
      controller.routeIndex = 0;
      controller.planRefreshRemaining = 0;
      this.#transition(controller, ATTRACT_STATE.PLANNING);
    }
  }

  handleWorldTileChanged(controller, change) {
    if (!change) {
      return;
    }

    if (controller.currentTarget
      && change.column === controller.currentTarget.column
      && change.row === controller.currentTarget.row) {
      controller.currentTarget = null;
      controller.currentPlan = null;
      controller.routeIndex = 0;
      controller.planRefreshRemaining = 0;
    }
  }

  resolveState(context) {
    if (!context?.hasTarget) {
      return ATTRACT_STATE.PLANNING;
    }

    if (context.reachedPoi) {
      return ATTRACT_STATE.PLANNING;
    }

    if (context.shouldKeepMining || context.inMiningRange) {
      return ATTRACT_STATE.MINING;
    }

    return context.focusDistance > TILE_SIZE * ATTRACT_SEEK_DISTANCE_TILES
      ? ATTRACT_STATE.SEEKING
      : ATTRACT_STATE.MOVING;
  }

  #buildContext(controller, playerCenter) {
    const focusStep = controller.currentTarget;
    const focusCenter = focusStep ? this.#getTileCenter(focusStep.column, focusStep.row) : null;
    const focusDistance = focusCenter
      ? Math.hypot(focusCenter.x - playerCenter.x, focusCenter.y - playerCenter.y)
      : Number.POSITIVE_INFINITY;
    const hasValidMiningTarget = Boolean(focusStep && focusCenter && controller.player.getMiningTarget(controller.world, focusCenter));
    if (!hasValidMiningTarget) {
      controller.mineHoldRemaining = 0;
    }

    const inMiningRange = Boolean(hasValidMiningTarget && focusDistance <= TILE_SIZE * ATTRACT_MINING_RANGE_TILES);
    const shouldKeepMining = Boolean(hasValidMiningTarget && controller.mineHoldRemaining > 0);
    const reachedPoi = Boolean(focusStep && !hasValidMiningTarget && focusDistance <= ATTRACT_EMPTY_STEP_THRESHOLD);

    return {
      stateId: controller.state,
      hasTarget: Boolean(focusStep),
      player: controller.player,
      playerCenter,
      focusStep,
      focusCenter,
      focusDistance,
      hasValidMiningTarget,
      inMiningRange,
      shouldKeepMining,
      reachedPoi,
      shouldHoldActions: controller.state === ATTRACT_STATE.PLANNING || reachedPoi,
      jumpDecisionRemaining: controller.jumpDecisionRemaining,
    };
  }

  #updateStuckTimer(controller, playerCenter, dt) {
    if (!playerCenter || !controller.currentTarget || controller.state === ATTRACT_STATE.PLANNING || controller.state === ATTRACT_STATE.MINING) {
      controller.stuckRemaining = 0;
      controller.lastPlayerCenter = playerCenter ? { x: playerCenter.x, y: playerCenter.y } : null;
      return;
    }

    const previousCenter = controller.lastPlayerCenter;
    const movementDelta = previousCenter
      ? Math.hypot(playerCenter.x - previousCenter.x, playerCenter.y - previousCenter.y)
      : Number.POSITIVE_INFINITY;

    if (!previousCenter || movementDelta > ATTRACT_STUCK_MOVEMENT_THRESHOLD) {
      controller.stuckRemaining = 0;
    } else {
      controller.stuckRemaining += dt;
      if (controller.stuckRemaining >= ATTRACT_STUCK_REPLAN_SECONDS) {
        controller.currentTarget = null;
        controller.currentPlan = null;
        controller.routeIndex = 0;
        controller.planRefreshRemaining = 0;
        controller.stuckRemaining = 0;
        this.#transition(controller, ATTRACT_STATE.PLANNING, { reason: "stuck" });
      }
    }

    controller.lastPlayerCenter = { x: playerCenter.x, y: playerCenter.y };
  }

  #acquireTarget(controller) {
    if (!controller.player || !controller.world) {
      controller.currentTarget = null;
      controller.currentPlan = null;
      controller.routeIndex = 0;
      controller.planRefreshRemaining = 0;
      this.#transition(controller, ATTRACT_STATE.PLANNING);
      return;
    }

    const target = this.#chooseTarget(controller);
    controller.currentTarget = target;
    controller.currentPlan = this.#buildPlanForTarget(controller, target);
    controller.routeIndex = target ? 1 : 0;
    controller.planRefreshRemaining = ATTRACT_PLAN_REFRESH_SECONDS;
    this.#transition(controller, target ? ATTRACT_STATE.SEEKING : ATTRACT_STATE.PLANNING);
  }

  #chooseTarget(controller) {
    const origin = this.#getPlayerTile(controller.player);
    const bounds = this.#getScanBounds(controller.world, origin);
    let bestTarget = null;
    let bestCandidate = null;

    for (let row = bounds.startRow; row <= bounds.endRow; row += 1) {
      for (let column = bounds.startColumn; column <= bounds.endColumn; column += 1) {
        const tile = controller.world.getTile(column, row);
        if (!tile?.solid || !tile.mineable) {
          continue;
        }

        const center = this.#getTileCenter(column, row);
        const candidate = {
          column,
          row,
          canMineNow: Boolean(controller.player.getMiningTarget(controller.world, center)),
          distance: Math.abs(column - origin.column) + Math.abs(row - origin.row),
          value: getTargetValue(tile),
        };

        if (!bestCandidate || this.#compareTargetCandidates(candidate, bestCandidate) < 0) {
          bestCandidate = candidate;
          bestTarget = { column, row };
        }
      }
    }

    return bestTarget;
  }

  #compareTargetCandidates(left, right) {
    if (left.canMineNow !== right.canMineNow) {
      return left.canMineNow ? -1 : 1;
    }

    if (left.distance !== right.distance) {
      return left.distance - right.distance;
    }

    if (left.row !== right.row) {
      return right.row - left.row;
    }

    if (left.value !== right.value) {
      return right.value - left.value;
    }

    if (left.column !== right.column) {
      return left.column - right.column;
    }

    return 0;
  }

  #buildPlanForTarget(controller, target) {
    if (!target || !controller.world || !controller.player) {
      return null;
    }

    const origin = this.#getPlayerTile(controller.player);
    const tile = controller.world.getTile(target.column, target.row);
    const score = getTargetValue(tile) - (Math.abs(target.column - origin.column) + Math.abs(target.row - origin.row)) * 4;
    const waypoint = {
      column: target.column,
      row: target.row,
      routeIndex: 1,
      tileCount: 1,
      totalWorth: getTargetValue(tile),
      exposedCount: this.#countOpenSides(controller.world, target.column, target.row),
      cost: 1,
      score,
      whatText: tile?.definition?.label ?? "Mineable tile",
      whyText: "State machine target selection",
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

  #transition(controller, nextState, details = {}) {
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
  }

  #isTargetStillValid(controller, target) {
    if (!target || !controller.world) {
      return false;
    }

    const tile = controller.world.getTile(target.column, target.row);
    return Boolean(tile?.solid && tile.mineable);
  }

  #countOpenSides(world, column, row) {
    let openSides = 0;

    for (const neighbor of this.#getNeighborCells(column, row)) {
      const tile = world.getTile(neighbor.column, neighbor.row);
      if (!tile || tile.type === TILE_TYPES.EMPTY) {
        openSides += 1;
      }
    }

    return openSides;
  }

  #getScanBounds(world, origin) {
    return {
      startColumn: Math.max(0, origin.column - ATTRACT_SCAN_RADIUS_X_TILES),
      endColumn: Math.min(world.columns - 1, origin.column + ATTRACT_SCAN_RADIUS_X_TILES),
      startRow: Math.max(world.surfaceRow + 1, origin.row - ATTRACT_SCAN_RADIUS_Y_TILES),
      endRow: Math.min(world.rows - 1, origin.row + ATTRACT_SCAN_RADIUS_Y_TILES),
    };
  }

  #getPlayerTile(player) {
    const playerCenter = player.getCenter();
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

export function createAttractModeStateMachine() {
  return new AttractModeStateMachine();
}
