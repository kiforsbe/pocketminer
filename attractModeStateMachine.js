import { TILE_SIZE } from "./tile.js";

export const ATTRACT_STATE = Object.freeze({
  PLANNING: "planning",
  SEEKING: "seeking",
  MOVING: "moving",
  MINING: "mining",
});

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

  update(context) {
    const { controller, nextMovement } = context;
    nextMovement.set(0, 0);
    controller.pointerWorld = null;
    controller.miningTargetWorld = null;
    controller.placementAimWorld = null;
  }
}

class AttractModeTravelState extends AttractModeStateBase {
  constructor(id, { allowJump = true } = {}) {
    super(id);
    this.allowJump = allowJump;
  }

  update(context) {
    const {
      controller,
      player,
      shouldHoldActions,
      playerCenter,
      focusStep,
      focusCenter,
      hasValidMiningTarget,
      inMiningRange,
      shouldKeepMining,
      nextActionsDown,
      nextMovement,
      focusDistance,
      jumpCooldownSeconds = 0.45,
    } = context;

    if (shouldHoldActions) {
      nextMovement.set(0, 0);
      controller.pointerWorld = null;
      controller.miningTargetWorld = null;
      controller.placementAimWorld = null;
      return;
    }

    if (!focusStep || !focusCenter || !playerCenter) {
      nextMovement.set(0, 0);
      controller.pointerWorld = null;
      controller.miningTargetWorld = null;
      controller.placementAimWorld = null;
      return;
    }

    const direction = Math.sign(focusCenter.x - playerCenter.x);
    nextMovement.x = direction;
    if (direction < 0) {
      nextActionsDown.add("left");
    } else if (direction > 0) {
      nextActionsDown.add("right");
    }

    const canMineFocus = hasValidMiningTarget;
    const miningSwingInterval = player?.miningSystem?.getMiningSwingInterval?.(player) ?? 0.6;
    const desiredMineHold = Math.max(0.2, miningSwingInterval * 5);

    if (canMineFocus) {
      controller.pointerWorld = { x: focusCenter.x, y: focusCenter.y };
      controller.miningTargetWorld = { x: focusCenter.x, y: focusCenter.y };
      controller.placementAimWorld = null;
      controller.mineHoldRemaining = Math.max(controller.mineHoldRemaining, desiredMineHold);
    } else {
      controller.pointerWorld = null;
      controller.miningTargetWorld = null;
      controller.placementAimWorld = null;
    }

    if ((inMiningRange || shouldKeepMining || controller.state === ATTRACT_STATE.MINING) && controller.mineHoldRemaining > 0) {
      nextActionsDown.add("mine");
    }

    if (this.allowJump) {
      const shouldJump = (controller.state === ATTRACT_STATE.SEEKING || controller.state === ATTRACT_STATE.MOVING)
        && this.#shouldJumpTowardsTarget(player, direction, focusCenter.y);
      if (shouldJump && controller.jumpDecisionRemaining <= 0) {
        nextActionsDown.add("jump");
        controller.jumpDecisionRemaining = jumpCooldownSeconds;
      }
    }

    if (focusDistance <= TILE_SIZE * 0.4 && !hasValidMiningTarget) {
      controller.pointerWorld = null;
      controller.miningTargetWorld = null;
      controller.placementAimWorld = null;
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

    return ATTRACT_STATE.MOVING;
  }

  update(context) {
    const state = this.states.get(context?.controller?.state) ?? this.states.get(ATTRACT_STATE.SEEKING);
    state?.update(context);
  }
}

export function createAttractModeStateMachine() {
  return new AttractModeStateMachine();
}
