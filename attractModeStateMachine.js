import { ITEM_DEFINITIONS } from "./inventory.js";
import { ORE_TILE_TYPES, TILE_SIZE, TILE_TYPES } from "./tile.js";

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

const ATTRACT_PLAN_REFRESH_SECONDS = 0.35;
const ATTRACT_STUCK_REPLAN_SECONDS = 0.45;
const ATTRACT_STATE_DWELL_SECONDS = 0.12;
const ATTRACT_JUMP_COOLDOWN_SECONDS = 0.18;
const ATTRACT_MINING_HOLD_SECONDS = 0.12;
const ATTRACT_MOVE_TOLERANCE_PX = 12;
const ATTRACT_VERTICAL_TOLERANCE_PX = 18;
const ATTRACT_MINING_REACH_PX = TILE_SIZE * 3;
const ATTRACT_SAFE_MAGMA_BUFFER_TILES = 1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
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

function getImmediateObstructions(controller, plan) {
  const { player, world } = controller;
  const metrics = getPlayerMetrics(player);
  const direction = Math.sign((plan?.approach?.column ?? metrics.centerColumn) - metrics.centerColumn);
  const candidates = [];

  if (direction !== 0) {
    const frontColumn = direction > 0
      ? Math.floor((metrics.transform.x + metrics.transform.width + 2) / TILE_SIZE)
      : Math.floor((metrics.transform.x - 2) / TILE_SIZE);

    for (let row = metrics.topRow; row <= metrics.feetRow; row += 1) {
      const tile = world.getTile(frontColumn, row);
      if (tile?.solid && tile.mineable && tile.type !== TILE_TYPES.MAGMA) {
        candidates.push({ column: frontColumn, row, reason: "front-wall" });
      }
    }
  }

  for (const targetColumn of [metrics.centerColumn, metrics.centerColumn + direction]) {
    const tile = world.getTile(targetColumn, metrics.feetRow);
    if (tile?.solid && tile.mineable && tile.type !== TILE_TYPES.MAGMA) {
      candidates.push({ column: targetColumn, row: metrics.feetRow, reason: "dig-down" });
    }
  }

  if (plan?.goal?.row < metrics.centerRow) {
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

class AttractModeSeekingState extends AttractModeStateBase {
  constructor() {
    super(ATTRACT_STATE.SEEKING);
  }

  update(context, blackboard) {
    context.machine.updateTravelState(context, blackboard, { seeking: true });
  }
}

class AttractModeMovingState extends AttractModeStateBase {
  constructor() {
    super(ATTRACT_STATE.MOVING);
  }

  update(context, blackboard) {
    context.machine.updateTravelState(context, blackboard, { seeking: false });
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
      [ATTRACT_STATE.SEEKING, new AttractModeSeekingState()],
      [ATTRACT_STATE.MOVING, new AttractModeMovingState()],
      [ATTRACT_STATE.MINING, new AttractModeMiningState()],
    ]);
  }

  tick(controller, dt) {
    controller.mineHoldRemaining = Math.max(0, controller.mineHoldRemaining - dt);
    controller.jumpDecisionRemaining = Math.max(0, controller.jumpDecisionRemaining - dt);
    controller.planRefreshRemaining = Math.max(0, controller.planRefreshRemaining - dt);
    controller.stateDwellRemaining = Math.max(0, controller.stateDwellRemaining - dt);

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
      this.#transition(controller, ATTRACT_STATE.PLANNING);
    }

    controller.blackboard.beginFrame();
    const stateId = controller.state ?? ATTRACT_STATE.PLANNING;
    const state = this.states.get(stateId);
    state?.update({ machine: this, controller, stateId }, controller.blackboard);
    controller.lastCommandMovementX = controller.blackboard.movementX;
  }

  handleWorldTileChanged(controller, change) {
    if (!change || !controller.currentTarget) {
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

    return controller.currentPlan.kind === "seek" ? ATTRACT_STATE.SEEKING : ATTRACT_STATE.MOVING;
  }

  updatePlanningState(context, blackboard) {
    const { controller } = context;
    const plan = this.#buildPlan(controller);

    controller.currentPlan = plan;
    controller.currentTarget = plan?.goal ?? null;
    controller.routeIndex = 0;
    controller.planRefreshRemaining = ATTRACT_PLAN_REFRESH_SECONDS;

    if (!plan) {
      blackboard.setMovementX(0);
      this.#transition(controller, ATTRACT_STATE.PLANNING, { reason: "no-plan" });
      return;
    }

    const nextState = isTargetInMiningRange(controller.player, plan.goal)
      ? ATTRACT_STATE.MINING
      : plan.kind === "seek"
      ? ATTRACT_STATE.SEEKING
      : ATTRACT_STATE.MOVING;

    this.#transition(controller, nextState, {
      target: `${plan.goal.column},${plan.goal.row}`,
      score: Math.round(plan.score),
      kind: plan.kind,
    });

    const state = this.states.get(nextState);
    state?.update({ machine: this, controller, stateId: nextState }, blackboard);
  }

  updateTravelState(context, blackboard, { seeking }) {
    const { controller } = context;
    const plan = controller.currentPlan;

    if (!plan || !isTargetStillValid(controller.world, plan.goal)) {
      controller.currentPlan = null;
      controller.currentTarget = null;
      this.#transition(controller, ATTRACT_STATE.PLANNING, { reason: "invalid-target" });
      this.states.get(ATTRACT_STATE.PLANNING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.PLANNING }, blackboard);
      return;
    }

    if (controller.planRefreshRemaining <= 0 || controller.stuckRemaining >= ATTRACT_STUCK_REPLAN_SECONDS) {
      this.#transition(controller, ATTRACT_STATE.PLANNING, {
        reason: controller.stuckRemaining >= ATTRACT_STUCK_REPLAN_SECONDS ? "stuck" : "refresh",
      });
      this.states.get(ATTRACT_STATE.PLANNING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.PLANNING }, blackboard);
      return;
    }

    if (isTargetInMiningRange(controller.player, plan.goal)) {
      this.#transition(controller, ATTRACT_STATE.MINING, { reason: "in-range" });
      this.states.get(ATTRACT_STATE.MINING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.MINING }, blackboard);
      return;
    }

    this.#driveTowardPlan(controller, blackboard, { seeking });
  }

  updateMiningState(context, blackboard) {
    const { controller } = context;
    const plan = controller.currentPlan;

    if (!plan || !isTargetStillValid(controller.world, plan.goal)) {
      controller.currentPlan = null;
      controller.currentTarget = null;
      this.#transition(controller, ATTRACT_STATE.PLANNING, { reason: "mined-out" });
      this.states.get(ATTRACT_STATE.PLANNING)?.update({ machine: this, controller, stateId: ATTRACT_STATE.PLANNING }, blackboard);
      return;
    }

    if (!isTargetInMiningRange(controller.player, plan.goal)) {
      const nextState = plan.kind === "seek" ? ATTRACT_STATE.SEEKING : ATTRACT_STATE.MOVING;
      this.#transition(controller, nextState, { reason: "lost-range" });
      this.states.get(nextState)?.update({ machine: this, controller, stateId: nextState }, blackboard);
      return;
    }

    blackboard.setMiningTargetWorld(tileCenter(plan.goal.column, plan.goal.row));
    blackboard.addAction("mine");
    blackboard.holdMineFor(ATTRACT_MINING_HOLD_SECONDS);
    blackboard.setMovementX(0);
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

    controller.stateDwellRemaining = ATTRACT_STATE_DWELL_SECONDS;
  }

  #buildPlan(controller) {
    const { player, world } = controller;
    if (!player || !world) {
      return null;
    }

    const metrics = getPlayerMetrics(player);
    const visibleBounds = getVisibleBounds(controller);
    const planBounds = getPlanBounds(controller);
    const targetCandidates = [];
    let bestTarget = null;
    let bestSeek = null;

    for (let row = planBounds.startRow; row < planBounds.endRow; row += 1) {
      for (let column = planBounds.startColumn; column < planBounds.endColumn; column += 1) {
        const tile = world.getTile(column, row);
        if (!tile?.solid || !tile.mineable || tile.type === TILE_TYPES.MAGMA || isMagmaAdjacent(world, column, row)) {
          continue;
        }

        const approachOptions = findApproachOptions(world, column, row);
        const exposedCount = countOpenNeighbors(world, column, row);
        const tileValue = getTileEconomicValue(tile);
        const isPremiumTarget = tile.type === TILE_TYPES.CHEST || ORE_TILE_TYPES.includes(tile.type);

        if (!approachOptions.length && !exposedCount) {
          continue;
        }

        const bestApproach = approachOptions
          .map((option) => ({
            ...option,
            distanceTiles: Math.hypot(option.x - metrics.center.x, option.y - metrics.center.y) / TILE_SIZE,
          }))
          .sort((left, right) => left.distanceTiles - right.distanceTiles)[0] ?? null;

        if (!bestApproach) {
          continue;
        }

        const visible = column >= visibleBounds.startColumn
          && column < visibleBounds.endColumn
          && row >= visibleBounds.startRow
          && row < visibleBounds.endRow;
        const depth = Math.max(0, row - world.surfaceRow);
        const miningSeconds = estimateMiningSeconds(player, tile);
        const distancePenalty = bestApproach.distanceTiles * 8;
        const hardnessPenalty = miningSeconds * 6;
        const exposureBonus = exposedCount * 12;
        const depthBonus = depth * 2.5;

        const score = isPremiumTarget
          ? tileValue * 90 + (tile.type === TILE_TYPES.CHEST ? 140 : 0) + depthBonus + exposureBonus - distancePenalty - hardnessPenalty
          : depth * 4 + exposureBonus - distancePenalty - hardnessPenalty + (row > metrics.centerRow ? 24 : 0);

        const candidate = {
          visible,
          kind: isPremiumTarget ? "target" : "seek",
          score,
          column,
          row,
          tileType: tile.type,
          exposedCount,
          totalWorth: tileValue,
          tileCount: 1,
          approach: bestApproach,
        };

        if (visible) {
          targetCandidates.push(candidate);
        }

        if (isPremiumTarget) {
          if (!bestTarget || candidate.score > bestTarget.score) {
            bestTarget = candidate;
          }
        } else if (!bestSeek || candidate.score > bestSeek.score) {
          bestSeek = candidate;
        }
      }
    }

    controller.clusterScans = targetCandidates
      .sort((left, right) => right.score - left.score)
      .slice(0, 8)
      .map((candidate) => ({
        column: candidate.column,
        row: candidate.row,
        score: candidate.score,
        totalWorth: candidate.totalWorth,
        tileCount: candidate.tileCount,
        exposedCount: candidate.exposedCount,
      }));

    const choice = bestTarget ?? bestSeek;
    if (!choice) {
      return null;
    }

    const goalPoint = tileCenter(choice.column, choice.row);
    return {
      kind: choice.kind,
      goal: {
        column: choice.column,
        row: choice.row,
        x: goalPoint.x,
        y: goalPoint.y,
      },
      score: choice.score,
      totalWorth: choice.totalWorth,
      tileCount: choice.tileCount,
      exposedCount: choice.exposedCount,
      approach: choice.approach,
      route: [
        {
          column: choice.approach.column,
          row: choice.approach.row,
          x: choice.approach.x,
          y: choice.approach.y,
          reason: choice.approach.reason,
        },
      ],
      routeCosts: [Math.round(Math.hypot(choice.approach.x - metrics.center.x, choice.approach.y - metrics.center.y))],
      waypoints: [
        {
          column: choice.approach.column,
          row: choice.approach.row,
          x: choice.approach.x,
          y: choice.approach.y,
          routeIndex: 0,
          reason: choice.kind === "seek" ? "dig-deeper" : "mine-best-visible",
        },
      ],
    };
  }

  #driveTowardPlan(controller, blackboard, { seeking }) {
    const { player, world } = controller;
    const plan = controller.currentPlan;
    const metrics = getPlayerMetrics(player);
    const approach = plan?.approach;

    if (!approach) {
      this.#transition(controller, ATTRACT_STATE.PLANNING, { reason: "missing-approach" });
      return;
    }

    const obstruction = this.#selectObstruction(controller, plan);
    if (obstruction && isTargetInMiningRange(player, obstruction)) {
      blackboard.setMovementX(0);
      blackboard.setMiningTargetWorld(tileCenter(obstruction.column, obstruction.row));
      blackboard.addAction("mine");
      blackboard.holdMineFor(ATTRACT_MINING_HOLD_SECONDS);
      return;
    }

    const dx = approach.x - metrics.center.x;
    const dy = approach.y - metrics.center.y;
    const horizontalDirection = Math.abs(dx) <= ATTRACT_MOVE_TOLERANCE_PX ? 0 : Math.sign(dx);
    blackboard.setMovementX(horizontalDirection);

    if (Math.abs(dx) <= ATTRACT_MOVE_TOLERANCE_PX && isTargetInMiningRange(player, plan.goal)) {
      this.#transition(controller, ATTRACT_STATE.MINING, { reason: "aligned" });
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
      && dy < -ATTRACT_VERTICAL_TOLERANCE_PX
      && (Math.abs(dx) <= TILE_SIZE * 1.5 || horizontalDirection !== 0);

    if (shouldJump) {
      blackboard.addAction("jump");
      blackboard.setJumpCooldown(ATTRACT_JUMP_COOLDOWN_SECONDS);
    }

    if (seeking && horizontalDirection === 0) {
      const downTile = world.getTile(metrics.centerColumn, metrics.feetRow);
      if (downTile?.solid && downTile.mineable && downTile.type !== TILE_TYPES.MAGMA) {
        blackboard.setMiningTargetWorld(tileCenter(metrics.centerColumn, metrics.feetRow));
        blackboard.addAction("mine");
        blackboard.holdMineFor(ATTRACT_MINING_HOLD_SECONDS);
      }
    }
  }

  #selectObstruction(controller, plan) {
    const candidates = getImmediateObstructions(controller, plan)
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
