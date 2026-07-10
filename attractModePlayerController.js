import { Vector2d } from "./vector.js";
import {
  ATTRACT_PLAN_SCAN_RADIUS_X_TILES,
  ATTRACT_PLAN_SCAN_RADIUS_Y_TILES,
  ATTRACT_SCAN_RADIUS_X_TILES,
  ATTRACT_SCAN_RADIUS_Y_TILES,
  ATTRACT_STATE,
  AttractModeBlackboard,
  createAttractModeStateMachine,
} from "./attractModeStateMachine.js";

export {
  ATTRACT_PLAN_SCAN_RADIUS_X_TILES,
  ATTRACT_PLAN_SCAN_RADIUS_Y_TILES,
  ATTRACT_SCAN_RADIUS_X_TILES,
  ATTRACT_SCAN_RADIUS_Y_TILES,
};

export class AttractModePlayerController {
  constructor({ getGameState = null } = {}) {
    this.kind = "npc";
    this.getGameState = getGameState;
    this.player = null;
    this.world = null;
    this.template = null;
    this.stateMachine = createAttractModeStateMachine();
    this.blackboard = new AttractModeBlackboard();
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
    this.stateMachine.initializeShiftClusters(this);

    if (this.world?.onTileChanged) {
      this.worldTileChangeUnsubscribe = this.world.onTileChanged((change) => this.stateMachine.handleWorldTileChanged(this, change));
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
      this.#clearOutput();
      return;
    }

    this.stateMachine.tick(this, dt);
    this.#applyBlackboard();
    this.#commitActions(this.blackboard.actionsDown);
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
    const clusterScans = this.clusterScans?.map((cluster) => ({ ...cluster })) ?? [];

    return {
      active: Boolean(this.currentTarget) || clusterScans.length > 0,
      state: this.state,
      routeIndex: this.routeIndex,
      planRefreshRemaining: this.planRefreshRemaining,
      jumpHoldRemaining: 0,
      mineHoldRemaining: this.mineHoldRemaining,
      stateDwellRemaining: this.stateDwellRemaining,
      target: debugTarget,
      goal: this.currentPlan?.goal ? { ...this.currentPlan.goal } : null,
      waypoints: this.currentPlan?.waypoints?.map((waypoint, index) => ({ ...waypoint, index })) ?? [],
      clusterScans,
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
      activeClusterKey: this.currentPlan?.cluster?.key ?? null,
      activeClusterTarget: this.currentPlan?.cluster?.goalTile ? { ...this.currentPlan.cluster.goalTile } : null,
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
    this.lastCommandMovementX = 0;
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.clusterScans ??= [];
    this.shiftClusters ??= [];
    this.movementVector.set(0, 0);
    this.actionsDown.clear();
    this.actionsPressed.clear();
    this.actionsReleased.clear();
    this.blackboard.beginFrame();
  }

  #clearOutput() {
    this.actionsDown.clear();
    this.pointerWorld = null;
    this.miningTargetWorld = null;
    this.placementAimWorld = null;
    this.movementVector.set(0, 0);
    this.blackboard.beginFrame();
  }

  #applyBlackboard() {
    this.movementVector.set(this.blackboard.movementX, 0);
    this.pointerWorld = this.blackboard.pointerWorld ? { ...this.blackboard.pointerWorld } : null;
    this.miningTargetWorld = this.blackboard.miningTargetWorld ? { ...this.blackboard.miningTargetWorld } : null;
    this.placementAimWorld = this.blackboard.placementAimWorld ? { ...this.blackboard.placementAimWorld } : null;
    this.mineHoldRemaining = Math.max(this.mineHoldRemaining, this.blackboard.mineHoldSeconds);
    if (this.blackboard.jumpCooldownSeconds !== null) {
      this.jumpDecisionRemaining = Math.max(this.jumpDecisionRemaining, this.blackboard.jumpCooldownSeconds);
    }
  }

  #commitActions(nextActionsDown) {
    const previousDown = this.actionsDown;
    const resolvedActionsDown = new Set(nextActionsDown);
    if (this.movementVector.x < 0) {
      resolvedActionsDown.add("left");
    } else if (this.movementVector.x > 0) {
      resolvedActionsDown.add("right");
    }

    this.actionsDown = resolvedActionsDown;

    for (const action of this.actionsDown) {
      if (!previousDown.has(action)) {
        this.actionsPressed.add(action);
      }
    }

    for (const action of previousDown) {
      if (!this.actionsDown.has(action)) {
        this.actionsReleased.add(action);
      }
    }
  }
}

export function createAttractModeController(options = {}) {
  return new AttractModePlayerController(options);
}
