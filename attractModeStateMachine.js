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

class AttractModeIdleState extends AttractModeStateBase {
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

export class AttractModeStateMachine {
  constructor() {
    this.states = new Map([
      [ATTRACT_STATE.PLANNING, new AttractModeIdleState()],
    ]);
  }

  tick(controller, dt) {
    controller.mineHoldRemaining = Math.max(0, controller.mineHoldRemaining - dt);
    controller.jumpDecisionRemaining = Math.max(0, controller.jumpDecisionRemaining - dt);
    controller.planRefreshRemaining = 0;
    controller.stateDwellRemaining = 0;
    controller.stuckRemaining = 0;
    controller.lastPlayerCenter = controller.player?.getCenter?.() ?? null;
    controller.currentTarget = null;
    controller.currentPlan = null;
    controller.routeIndex = 0;

    this.#transition(controller, ATTRACT_STATE.PLANNING);

    controller.blackboard.beginFrame();
    const state = this.states.get(ATTRACT_STATE.PLANNING);
    state?.update({ stateId: ATTRACT_STATE.PLANNING }, controller.blackboard);
  }

  handleWorldTileChanged(_controller, _change) {}

  resolveState(_context) {
    return ATTRACT_STATE.PLANNING;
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
}

export function createAttractModeStateMachine() {
  return new AttractModeStateMachine();
}
