import { TILE_SIZE } from "../core/tile.js";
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
  collectStuckAfterSeconds: 0.5,
  collectBlacklistSeconds: 10,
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
const COLLECT_PROGRESS_EPSILON_PX = 2;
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
  constructor({ model, getGameState = null, pacing = {}, onEvent = null }) {
    this.model = model;
    this.getGameState = getGameState;
    this.onEvent = onEvent;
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
    this.collectBlacklist = new Map();
    this.bomb = null;
    this.bombTacticCooldownRemaining = 0;
    this.recoveryMineTarget = null;
    this.lastEmittedState = this.state;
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
    this.recoveryMineTarget = null;
  }

  update({ player, world, dt, output }) {
    this.timeSeconds += dt;
    if (this.state !== this.lastEmittedState) {
      this.#emit("exec-state", { from: this.lastEmittedState, to: this.state });
      this.lastEmittedState = this.state;
    }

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
    if (!this.#isStepStillViable(step, player)) {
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

  #isStepStillViable(step, player) {
    if (this.model.isDanger(step.column, step.row)) {
      return false;
    }

    if (step.kind === EDGE_KIND.DIG && step.params) {
      const stillSolid = !this.model.isOpen(step.params.digColumn, step.params.digRow);
      if (stillSolid && !Number.isFinite(this.model.getDigSeconds(step.params.digColumn, step.params.digRow))) {
        return false;
      }
    }

    if (
      (step.kind === EDGE_KIND.WALK || step.kind === EDGE_KIND.FALL || step.kind === EDGE_KIND.JUMP)
      && !this.model.isOpen(step.column, step.row)
    ) {
      return false;
    }

    // A drop-through-platform FALL step is only reachable while the player is
    // actually standing on the platform the plan expects them to drop through.
    // Physics drift (knockback, a dig-then-fall landing off-center) can leave
    // the player grounded on solid ground at the step's column instead — in
    // that case dropPlatform is a no-op and the step can never progress, so
    // invalidate immediately rather than let the watchdog stall out on it.
    if (step.kind === EDGE_KIND.FALL && step.params?.dropThroughPlatform && player.motion?.grounded) {
      const center = player.getCenter();
      const stepColumnCenterX = step.column * TILE_SIZE + TILE_SIZE * 0.5;
      const playerColumn = Math.floor(center.x / TILE_SIZE);
      const playerRow = Math.floor(center.y / TILE_SIZE);
      if (
        Math.abs(center.x - stepColumnCenterX) <= TILE_SIZE * 0.5
        && !this.model.world.isPlatform(playerColumn, playerRow + 1)
      ) {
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

    if (this.recoveryMineTarget) {
      const { column, row } = this.recoveryMineTarget;
      const tile = this.model.world.getTile(column, row);
      const hp = tile?.hp ?? null;
      if (hp !== this.lastDigHp) {
        this.lastDigHp = hp;
        this.stuckSeconds = 0;
        return null;
      }

      this.stuckSeconds += dt;
      return this.stuckSeconds >= this.pacing.stuckAfterSeconds ? this.#trip(step) : null;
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
    this.recoveryMineTarget = null;
    switch (step.kind) {
      case EDGE_KIND.WALK:
        this.state = EXEC_STATE.FOLLOW;
        this.#steerToward(step, player, output);
        this.#applyReactiveRecovery(player, output);
        break;
      case EDGE_KIND.FALL:
        this.state = EXEC_STATE.FOLLOW;
        this.#steerToward(step, player, output);
        if (step.params?.dropThroughPlatform) {
          const center = player.getCenter();
          const playerColumn = Math.floor(center.x / TILE_SIZE);
          const playerRow = Math.floor(center.y / TILE_SIZE);
          if (player.motion?.grounded && world.isPlatform(playerColumn, playerRow + 1)) {
            output.actions.add("dropPlatform");
          }
        }
        this.#applyReactiveRecovery(player, output);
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
      this.#applyReactiveRecovery(player, output);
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

  // Reactive obstacle recovery: the plan's step chain only encodes intent for the
  // destination cell, not the geometry between here and there. When the player's
  // real position has drifted off the planned cell chain (bomb knockback, a
  // dig-then-fall landing at a non-centered x, ...), a WALK/FALL step (or the
  // dig-open/steer branch of #driveDig) can keep commanding movement into a
  // 1-tile ledge or wall the plan never saw. Detect that here and either hop it
  // (if the cells above are clear) or chew through it (if it's mineable and in
  // reach). Returns true when it issued a mine action, so the caller/watchdog can
  // track that as progress instead of a stall.
  #applyReactiveRecovery(player, output) {
    if (output.movementX === 0 || !player.motion?.grounded) {
      return false;
    }

    const center = player.getCenter();
    const column = Math.floor(center.x / TILE_SIZE);
    const row = Math.floor(center.y / TILE_SIZE);
    const frontColumn = column + output.movementX;
    if (this.model.isOpen(frontColumn, row) || this.model.isDanger(frontColumn, row)) {
      return false;
    }

    // 1-tile step-up hop: front blocked, but the cells above are clear
    if (this.model.isOpen(frontColumn, row - 1) && this.model.isOpen(column, row - 1) && !this.model.isDanger(frontColumn, row - 1)) {
      output.actions.add("jump");
      return false;
    }

    // otherwise chew through the blocker when it's mineable and in reach
    const digSeconds = this.model.getDigSeconds(frontColumn, row);
    if (Number.isFinite(digSeconds)) {
      const target = cellCenter(frontColumn, row);
      if (Math.hypot(target.x - center.x, target.y - center.y) <= MINING_REACH_PX) {
        output.movementX = 0;
        output.pointerWorld = target;
        output.actions.add("mine");
        this.recoveryMineTarget = { column: frontColumn, row };
        return true;
      }
    }

    return false;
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

  #updateBombTactic({ player, world, dt, output }) {
    if (this.state === EXEC_STATE.BOMB_PLACE) {
      return this.#driveBombPlace({ player, output, dt });
    }

    if (this.state === EXEC_STATE.BOMB_RETREAT) {
      return this.#driveBombRetreat({ player, dt, output });
    }

    const trigger = this.#shouldStartBomb(player);
    if (!trigger) {
      return undefined;
    }

    this.state = EXEC_STATE.BOMB_PLACE;
    this.bomb = {
      bombsBefore: this.getGameState?.()?.bombs?.length ?? 0,
      retreatDirection: trigger.retreatDirection,
      originX: player.getCenter().x,
      attempts: 0,
      retryRemaining: 0,
      waitRemaining: this.pacing.bombWaitSeconds,
    };
    return this.#driveBombPlace({ player, output, dt });
  }

  #shouldStartBomb(player) {
    const gameState = this.getGameState?.();
    if (!gameState?.bombUnlockId || (gameState.bombCharges ?? 0) <= 0) {
      return undefined;
    }

    if (this.bombTacticCooldownRemaining > 0 || !this.plan) {
      return undefined;
    }

    let digSeconds = 0;
    let digCount = 0;
    let firstDig = null;
    for (let index = this.stepIndex; index < this.plan.steps.length; index += 1) {
      const step = this.plan.steps[index];
      if (step.kind !== EDGE_KIND.DIG) {
        break;
      }

      digSeconds += step.seconds;
      digCount += 1;
      firstDig ??= step;
    }

    if (digCount < 2 || digSeconds < this.pacing.bombMinDigSeconds || !firstDig?.params) {
      return undefined;
    }

    const center = player.getCenter();
    const digPoint = cellCenter(firstDig.params.digColumn, firstDig.params.digRow);
    if (Math.hypot(digPoint.x - center.x, digPoint.y - center.y) > MINING_REACH_PX * 1.5) {
      return undefined;
    }

    const direction = Math.sign(digPoint.x - center.x) || player.motion?.facing || 1;
    return { retreatDirection: -direction };
  }

  #driveBombPlace({ player, output, dt }) {
    const gameState = this.getGameState?.();
    const bombs = gameState?.bombs ?? [];
    this.bomb.retryRemaining = Math.max(0, this.bomb.retryRemaining - dt);

    if (bombs.length > this.bomb.bombsBefore) {
      this.state = EXEC_STATE.BOMB_RETREAT;
      return this.#driveBombRetreat({ player, dt, output });
    }

    if (this.bomb.attempts >= 3) {
      this.bombTacticCooldownRemaining = this.pacing.bombTacticCooldownSeconds;
      this.bomb = null;
      this.state = EXEC_STATE.FOLLOW;
      return null;
    }

    output.movementX = 0;
    output.placementAimWorld = { ...player.getCenter() };
    if (this.bomb.retryRemaining <= 0) {
      output.actions.add(this.#bombPlaceAction());
      this.bomb.attempts += 1;
      this.bomb.retryRemaining = this.pacing.bombRetrySeconds;
    }

    return null;
  }

  #driveBombRetreat({ player, dt, output }) {
    this.bomb.waitRemaining -= dt;
    const center = player.getCenter();
    const distance = Math.abs(center.x - this.bomb.originX);
    if (distance < this.pacing.bombRetreatTiles * TILE_SIZE) {
      const nextColumn = Math.floor(center.x / TILE_SIZE) + this.bomb.retreatDirection;
      const nextRow = Math.floor(center.y / TILE_SIZE);
      if (!this.model.isDanger(nextColumn, nextRow)) {
        output.movementX = this.bomb.retreatDirection;
      }
    }

    if (this.bomb.waitRemaining <= 0) {
      this.bombTacticCooldownRemaining = this.pacing.bombTacticCooldownSeconds;
      this.bomb = null;
      this.state = EXEC_STATE.FOLLOW;
      return "bomb-detonated";
    }

    return null;
  }

  #updateCollect({ player, world, dt, output }) {
    if (this.state === EXEC_STATE.COLLECT) {
      this.collect.remaining -= dt;
      const pickups = this.getGameState?.()?.pickups ?? world.getEntities?.("pickups") ?? [];
      if (!pickups.includes(this.collect.pickup)) {
        this.#emit("collect-end", { reason: "collected" });
        this.collect = null;
        this.state = EXEC_STATE.FOLLOW;
        return false;
      }

      if (this.collect.remaining <= 0) {
        this.#abandonCollect("timeout");
        return false;
      }

      const targetX = this.collect.pickup.transform.x + (this.collect.pickup.transform.width ?? 0) * 0.5;
      const dx = targetX - player.getCenter().x;
      const approach = Math.abs(dx);
      if (approach < this.collect.bestApproach - COLLECT_PROGRESS_EPSILON_PX) {
        this.collect.bestApproach = approach;
        this.collect.stuckSeconds = 0;
      } else {
        this.collect.stuckSeconds += dt;
        if (this.collect.stuckSeconds >= this.pacing.collectStuckAfterSeconds) {
          this.#abandonCollect("stuck");
          return false;
        }
      }

      if (approach > MOVE_DEADZONE_PX) {
        output.movementX = Math.sign(dx);
        // fetch drops on ledges instead of waiting for magnetism to drag them down
        this.#applyReactiveRecovery(player, output);
      }

      return true;
    }

    if (this.collectScanRemaining > 0) {
      return false;
    }

    this.collectScanRemaining = this.pacing.collectScanIntervalSeconds;
    const center = player.getCenter();
    const pickups = this.getGameState?.()?.pickups ?? world.getEntities?.("pickups") ?? [];
    let nearest = null;
    let nearestDx = Infinity;
    for (const pickup of pickups) {
      const transform = pickup.transform;
      if (!transform) {
        continue;
      }

      const bannedUntil = this.collectBlacklist.get(pickup);
      if (bannedUntil !== undefined) {
        if (bannedUntil > this.timeSeconds) {
          continue;
        }

        this.collectBlacklist.delete(pickup);
      }

      const pickupX = transform.x + (transform.width ?? 0) * 0.5;
      const pickupY = transform.y + (transform.height ?? transform.width ?? 0) * 0.5;
      const dx = Math.abs(pickupX - center.x);
      const dy = Math.abs(pickupY - center.y);
      if (dx > this.pacing.collectRangeTilesX * TILE_SIZE || dy > this.pacing.collectRangeTilesY * TILE_SIZE) {
        continue;
      }

      const column = Math.floor(pickupX / TILE_SIZE);
      const row = Math.floor(pickupY / TILE_SIZE);
      if (this.model.isDanger(column, row) || !this.model.isOpen(column, row)) {
        continue;
      }

      if (dx < nearestDx) {
        nearest = pickup;
        nearestDx = dx;
      }
    }

    if (!nearest) {
      return false;
    }

    const targetX = nearest.transform.x + (nearest.transform.width ?? 0) * 0.5;
    const targetY = nearest.transform.y + (nearest.transform.height ?? nearest.transform.width ?? 0) * 0.5;
    const dx = targetX - center.x;
    this.collect = {
      pickup: nearest,
      remaining: this.pacing.collectTimeoutSeconds,
      bestApproach: Math.abs(dx),
      stuckSeconds: 0,
    };
    this.state = EXEC_STATE.COLLECT;
    this.#emit("collect-start", {
      x: Math.round(targetX),
      y: Math.round(targetY),
      column: Math.floor(targetX / TILE_SIZE),
      row: Math.floor(targetY / TILE_SIZE),
    });
    if (Math.abs(dx) > MOVE_DEADZONE_PX) {
      output.movementX = Math.sign(dx);
    }

    return true;
  }

  #abandonCollect(reason) {
    this.collectBlacklist.set(this.collect.pickup, this.timeSeconds + this.pacing.collectBlacklistSeconds);
    this.#emit("collect-end", { reason });
    this.collect = null;
    this.state = EXEC_STATE.FOLLOW;
  }

  #emit(type, payload) {
    this.onEvent?.(type, payload);
  }
}
