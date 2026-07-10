import { TILE_SIZE } from "./tile.js";
import { cellCenter } from "./attractAiWorldModel.js";
import { EDGE_KIND } from "./attractAiPlanner.js";

export const EXEC_STATE = Object.freeze({
  IDLE: "idle",
  REACT: "react",
  FOLLOW: "follow",
  DIG: "dig",
  PLATFORM: "platform",
  BOMB_PLACE: "bomb-place",
  BOMB_RETREAT: "bomb-retreat",
  COLLECT: "collect",
});

export const DEFAULT_PACING = Object.freeze({
  reactionDelaySeconds: 0.2,
  postBreakDwellSeconds: 0.15,
  stuckAfterSeconds: 0.6,
  digStuckAfterSeconds: 1.6,
  platformStuckAfterSeconds: 4,
  hardResetTripCount: 3,
  hardResetWindowSeconds: 5,
  platformRetrySeconds: 0.45,
  collectScanIntervalSeconds: 0.25,
  collectTimeoutSeconds: 2.5,
  collectRangeTilesX: 4,
  collectRangeTilesY: 2.5,
  bombMinDigSeconds: 4,
  bombRetreatTiles: 3,
  bombWaitSeconds: 2.6,
  bombRetrySeconds: 0.5,
  bombTacticCooldownSeconds: 3,
});

const MOVE_DEADZONE_PX = 4;
const MINING_REACH_PX = TILE_SIZE * 3;
const STUCK_PROGRESS_EPSILON_PX = 2;
const PLACEMENT_APPROACH_PX = TILE_SIZE * 5.5;

export function createAiOutput() {
  return { movementX: 0, actions: new Set(), pointerWorld: null, placementAimWorld: null };
}

export function resetAiOutput(output) {
  output.movementX = 0;
  output.actions.clear();
  output.pointerWorld = null;
  output.placementAimWorld = null;
}

export class AttractAiExecutor {
  constructor({ model, getGameState = null, pacing = {} }) {
    this.model = model;
    this.getGameState = getGameState;
    this.pacing = { ...DEFAULT_PACING, ...pacing };
    this.plan = null;
    this.stepIndex = 0;
    this.state = EXEC_STATE.IDLE;
    this.lastReplanReason = "init";
    this.reactRemaining = 0;
    this.dwellRemaining = 0;
    this.stuckSeconds = 0;
    this.bestStepDistance = Infinity;
    this.lastDigHp = null;
    this.tripTimes = [];
    this.timeSeconds = 0;
    this.platformRetryRemaining = 0;
    this.platformStateSeconds = 0;
    this.collect = null;
    this.collectScanRemaining = 0;
    this.bomb = null;
    this.bombTacticCooldownRemaining = 0;
  }

  setPlan(plan, { reason = "planned" } = {}) {
    this.plan = plan;
    this.stepIndex = 0;
    this.state = plan ? EXEC_STATE.REACT : EXEC_STATE.IDLE;
    this.reactRemaining = plan ? this.pacing.reactionDelaySeconds : 0;
    this.lastReplanReason = reason;
    this.dwellRemaining = 0;
    this.stuckSeconds = 0;
    this.bestStepDistance = Infinity;
    this.lastDigHp = null;
    this.platformStateSeconds = 0;
    this.bomb = null;
  }

  update({ player, world, dt, output }) {
    this.timeSeconds += dt;
    this.dwellRemaining = Math.max(0, this.dwellRemaining - dt);
    this.collectScanRemaining = Math.max(0, this.collectScanRemaining - dt);
    this.platformRetryRemaining = Math.max(0, this.platformRetryRemaining - dt);
    this.bombTacticCooldownRemaining = Math.max(0, this.bombTacticCooldownRemaining - dt);

    if (!player || !world) {
      this.state = EXEC_STATE.IDLE;
      return null;
    }

    if (this.state === EXEC_STATE.REACT) {
      this.reactRemaining -= dt;
      if (this.reactRemaining > 0) {
        return null;
      }

      this.state = EXEC_STATE.FOLLOW;
    }

    if (this.dwellRemaining > 0) {
      return null;
    }

    const bombResult = this.#updateBombTactic({ player, world, dt, output });
    if (bombResult !== undefined) {
      return bombResult;
    }

    if (this.#updateCollect({ player, world, dt, output })) {
      return null;
    }

    if (!this.plan) {
      this.state = EXEC_STATE.IDLE;
      return null;
    }

    while (this.stepIndex < this.plan.steps.length && this.#isStepDone(this.plan.steps[this.stepIndex], player)) {
      const doneStep = this.plan.steps[this.stepIndex];
      this.stepIndex += 1;
      this.stuckSeconds = 0;
      this.bestStepDistance = Infinity;
      this.lastDigHp = null;
      this.platformStateSeconds = 0;
      if (doneStep.kind === EDGE_KIND.DIG) {
        this.dwellRemaining = this.pacing.postBreakDwellSeconds;
        break;
      }
    }

    if (this.stepIndex >= this.plan.steps.length) {
      return "plan-completed";
    }

    if (this.dwellRemaining > 0) {
      return null;
    }

    const step = this.plan.steps[this.stepIndex];
    if (!this.#isStepStillViable(step)) {
      return "invalidated";
    }

    const watchdogResult = this.#updateWatchdog(step, player, dt);
    if (watchdogResult) {
      return watchdogResult;
    }

    this.#driveStep(step, player, world, output);
    return null;
  }

  getDebugState() {
    return {
      state: this.state,
      stepIndex: this.stepIndex,
      stepCount: this.plan?.steps.length ?? 0,
      stuckSeconds: this.stuckSeconds,
      trips: this.tripTimes.length,
      lastReplanReason: this.lastReplanReason,
      collecting: Boolean(this.collect),
    };
  }

  #isStepDone(step, player) {
    if (step.params?.mineOnly) {
      return this.model.isOpen(step.params.digColumn, step.params.digRow);
    }

    const center = player.getCenter();
    const column = Math.floor(center.x / TILE_SIZE);
    const row = Math.floor(center.y / TILE_SIZE);
    if (column !== step.column || row !== step.row) {
      return false;
    }

    if (step.kind === EDGE_KIND.DIG && step.params && !this.model.isOpen(step.params.digColumn, step.params.digRow)) {
      return false;
    }

    return Boolean(player.motion?.grounded);
  }

  #isStepStillViable(step) {
    if (this.model.isDanger(step.column, step.row)) {
      return false;
    }

    if (step.kind === EDGE_KIND.DIG && step.params) {
      const stillSolid = !this.model.isOpen(step.params.digColumn, step.params.digRow);
      if (stillSolid && !Number.isFinite(this.model.getDigSeconds(step.params.digColumn, step.params.digRow))) {
        return false;
      }
    }

    return true;
  }

  #updateWatchdog(step, player, dt) {
    if (step.kind === EDGE_KIND.DIG && step.params && !this.model.isOpen(step.params.digColumn, step.params.digRow)) {
      const tile = this.model.world.getTile(step.params.digColumn, step.params.digRow);
      const hp = tile?.hp ?? null;
      if (hp !== this.lastDigHp) {
        this.lastDigHp = hp;
        this.stuckSeconds = 0;
        return null;
      }

      this.stuckSeconds += dt;
      return this.stuckSeconds >= this.pacing.digStuckAfterSeconds ? this.#trip(step) : null;
    }

    if (step.kind === EDGE_KIND.PLATFORM) {
      this.platformStateSeconds += dt;
      return this.platformStateSeconds >= this.pacing.platformStuckAfterSeconds ? this.#trip(step) : null;
    }

    if (!player.motion?.grounded) {
      return null;
    }

    const stepPoint = cellCenter(step.column, step.row);
    const center = player.getCenter();
    const distance = Math.hypot(stepPoint.x - center.x, stepPoint.y - center.y);
    if (distance < this.bestStepDistance - STUCK_PROGRESS_EPSILON_PX) {
      this.bestStepDistance = distance;
      this.stuckSeconds = 0;
      return null;
    }

    this.stuckSeconds += dt;
    return this.stuckSeconds >= this.pacing.stuckAfterSeconds ? this.#trip(step) : null;
  }

  #trip(step) {
    this.model.addTaint(step.column, step.row);
    if (step.params?.digColumn !== undefined) {
      this.model.addTaint(step.params.digColumn, step.params.digRow);
    }

    this.tripTimes.push(this.timeSeconds);
    this.tripTimes = this.tripTimes.filter((time) => this.timeSeconds - time <= this.pacing.hardResetWindowSeconds);
    return this.tripTimes.length >= this.pacing.hardResetTripCount ? "hard-reset" : "stuck";
  }

  #driveStep(step, player, world, output) {
    switch (step.kind) {
      case EDGE_KIND.WALK:
        this.state = EXEC_STATE.FOLLOW;
        this.#steerToward(step, player, output);
        break;
      case EDGE_KIND.FALL:
        this.state = EXEC_STATE.FOLLOW;
        this.#steerToward(step, player, output);
        if (step.params?.dropThroughPlatform) {
          output.actions.add("dropPlatform");
        }
        break;
      case EDGE_KIND.JUMP:
        this.state = EXEC_STATE.FOLLOW;
        this.#steerToward(step, player, output, { alwaysMove: true });
        output.actions.add("jump");
        break;
      case EDGE_KIND.DIG:
        this.#driveDig(step, player, output);
        break;
      case EDGE_KIND.PLATFORM:
        this.#drivePlatform(step, player, world, output);
        break;
      default:
        this.state = EXEC_STATE.FOLLOW;
        this.#steerToward(step, player, output);
        break;
    }
  }

  #steerToward(step, player, output, { alwaysMove = false } = {}) {
    const target = cellCenter(step.column, step.row);
    const dx = target.x - player.getCenter().x;
    if (Math.abs(dx) > MOVE_DEADZONE_PX) {
      output.movementX = Math.sign(dx);
    } else if (alwaysMove) {
      output.movementX = Math.sign(dx) || player.motion?.facing || 1;
    }
  }

  #driveDig(step, player, output) {
    const dig = step.params;
    if (this.model.isOpen(dig.digColumn, dig.digRow)) {
      this.state = EXEC_STATE.FOLLOW;
      this.#steerToward(step, player, output);
      return;
    }

    const target = cellCenter(dig.digColumn, dig.digRow);
    const center = player.getCenter();
    if (Math.hypot(target.x - center.x, target.y - center.y) <= MINING_REACH_PX) {
      this.state = EXEC_STATE.DIG;
      output.movementX = 0;
      output.pointerWorld = target;
      output.actions.add("mine");
      return;
    }

    this.state = EXEC_STATE.FOLLOW;
    this.#steerToward({ column: dig.digColumn, row: dig.digRow }, player, output);
  }

  #drivePlatform(step, player, world, output) {
    this.state = EXEC_STATE.PLATFORM;
    const { placeColumn, placeRow, mode } = step.params;
    const center = player.getCenter();

    if (world.isPlatform(placeColumn, placeRow)) {
      if (mode === "climb") {
        const dx = cellCenter(step.column, step.row).x - center.x;
        if (Math.abs(dx) > MOVE_DEADZONE_PX) {
          output.movementX = Math.sign(dx);
        }

        output.actions.add("jump");
      } else {
        this.#steerToward(step, player, output);
      }

      return;
    }

    if (mode === "climb") {
      for (const digRow of [placeRow, placeRow - 1]) {
        if (this.model.isOpen(placeColumn, digRow)) {
          continue;
        }

        output.movementX = 0;
        output.pointerWorld = cellCenter(placeColumn, digRow);
        output.actions.add("mine");
        return;
      }
    }

    const placePoint = cellCenter(placeColumn, placeRow);
    if (Math.hypot(placePoint.x - center.x, placePoint.y - center.y) > PLACEMENT_APPROACH_PX) {
      this.#steerToward({ column: placeColumn, row: placeRow }, player, output);
      return;
    }

    output.placementAimWorld = placePoint;
    if (this.platformRetryRemaining <= 0) {
      output.actions.add(this.#platformPlaceAction());
      this.platformRetryRemaining = this.pacing.platformRetrySeconds;
    }
  }

  #platformPlaceAction() {
    const gameState = this.getGameState?.();
    return (gameState?.primaryTool ?? "platform") === "platform" ? "placePlatform" : "placeBomb";
  }

  #bombPlaceAction() {
    const gameState = this.getGameState?.();
    return gameState?.primaryTool === "bomb" ? "placePlatform" : "placeBomb";
  }

  // Bomb tactic and pickup collection are added in the next task.
  #updateBombTactic() {
    return undefined;
  }

  #updateCollect() {
    return false;
  }
}
