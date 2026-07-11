import { Vector2d } from "../core/vector.js";
import { TILE_DEFINITIONS, TILE_SIZE } from "../core/tile.js";
import { AttractAiWorldModel } from "./attractAiWorldModel.js";
import { AttractAiPlanner } from "./attractAiPlanner.js";
import { AttractAiExecutor, createAiOutput, resetAiOutput } from "./attractAiExecutor.js";
import { AttractAiTrace } from "./attractAiTrace.js";

const FLOOD_BUDGET_MS = 2;
const REFLOOD_INTERVAL_SECONDS = 2.5;
const REPLAN_RATE_ADVANTAGE = 1.25;
const REPLAN_MIN_INTERVAL_SECONDS = 1.5;
const DROP_SETTLE_SECONDS = 0.5;

export class AttractAiController {
  constructor({ getGameState = null } = {}) {
    this.kind = "npc";
    this.getGameState = getGameState;
    this.player = null;
    this.world = null;
    this.template = null;
    this.model = null;
    this.planner = null;
    this.executor = null;
    this.trace = new AttractAiTrace();
    this.output = createAiOutput();
    this.movementVector = new Vector2d();
    this.actionsDown = new Set();
    this.actionsPressed = new Set();
    this.actionsReleased = new Set();
    this.pointerWorld = null;
    this.placementAimWorld = null;
    this.refloodRemaining = 0;
    this.replanCooldownRemaining = 0;
    this.planCommitDelayRemaining = 0;
    this.pendingReplanReason = null;
    this.tileChangeUnsubscribe = null;

    if (typeof window !== "undefined") {
      window.__aiTrace = {
        get: () => this.trace.toJSON(),
        download: () => this.#downloadTrace(),
      };
    }
  }

  attachPlayer(player) {
    this.player = player;
  }

  setSession({ world, template, player } = {}) {
    this.#unsubscribe();
    this.world = world ?? this.world;
    this.template = template ?? this.template;
    this.player = player ?? this.player;
    if (!this.world || !this.player) {
      return;
    }

    this.model = new AttractAiWorldModel({ world: this.world, player: this.player });
    this.planner = new AttractAiPlanner({ model: this.model, getGameState: this.getGameState });
    this.executor = new AttractAiExecutor({
      model: this.model,
      getGameState: this.getGameState,
      onEvent: (type, payload) => this.trace.record(type, payload),
    });
    this.refloodRemaining = 0;
    this.replanCooldownRemaining = 0;
    this.planCommitDelayRemaining = 0;
    this.pendingReplanReason = "session-start";
    this.#clearOutputState();

    const gameState = this.getGameState?.();
    this.trace.beginShift({
      templateName: this.template?.name ?? "",
      seed: this.world.seed ?? 0,
      columns: this.world.columns,
      rows: this.world.rows,
      gridRle: AttractAiTrace.encodeGridRle(this.world),
      tileLegend: Object.fromEntries(
        Object.entries(TILE_DEFINITIONS).map(([type, definition]) => [definition.id, { type, label: definition.label, fill: definition.fill }]),
      ),
      timeLeft: gameState?.timeLeft ?? 0,
    });

    this.tileChangeUnsubscribe = this.world.onTileChanged?.((change) => this.#handleTileChanged(change));
  }

  reset() {
    this.#unsubscribe();
    this.world = null;
    this.template = null;
    this.player = null;
    this.model = null;
    this.planner = null;
    this.executor = null;
    this.pendingReplanReason = null;
    this.planCommitDelayRemaining = 0;
    this.#clearOutputState();
  }

  update(player = this.player, dt = 0, world = this.world) {
    this.player = player ?? this.player;
    this.world = world ?? this.world;
    this.actionsPressed.clear();
    this.actionsReleased.clear();

    if (!this.player || !this.world || !this.model) {
      this.#clearOutputState();
      return;
    }

    this.trace.advance(dt);
    this.model.update(dt);
    this.refloodRemaining -= dt;
    this.replanCooldownRemaining = Math.max(0, this.replanCooldownRemaining - dt);
    this.planCommitDelayRemaining = Math.max(0, this.planCommitDelayRemaining - dt);

    if (this.refloodRemaining <= 0) {
      const center = this.player.getCenter();
      this.planner.startFlood(Math.floor(center.x / TILE_SIZE), Math.floor(center.y / TILE_SIZE));
      this.refloodRemaining = REFLOOD_INTERVAL_SECONDS;
    }

    if (!this.planner.isFloodDone()) {
      this.planner.stepFlood(FLOOD_BUDGET_MS);
    }

    resetAiOutput(this.output);
    const replanReason = this.executor.update({ player: this.player, world: this.world, dt, output: this.output });
    if (replanReason) {
      // Breaking a tile realizes no value by itself — the drops do. Hold the
      // next plan commit for a settle window so the just-spawned drops land
      // and get vacuumed by the collect detour (or become pickup goals),
      // instead of instantly marching off to the next ore.
      const completedGoalKind = this.executor.plan?.goal.kind ?? null;
      this.planCommitDelayRemaining = replanReason === "plan-completed" && completedGoalKind !== "pickup"
        ? DROP_SETTLE_SECONDS
        : 0;
      this.trace.record("replan", { reason: replanReason });
      this.executor.setPlan(null, { reason: replanReason });
      this.pendingReplanReason = replanReason;
      const center = this.player.getCenter();
      this.planner.startFlood(Math.floor(center.x / TILE_SIZE), Math.floor(center.y / TILE_SIZE));
      this.refloodRemaining = REFLOOD_INTERVAL_SECONDS;
    }

    this.#maybeChoosePlan();

    this.trace.maybeSampleTick(() => {
      const center = this.player.getCenter();
      const step = this.executor.plan?.steps[this.executor.stepIndex] ?? null;
      return {
        x: Math.round(center.x),
        y: Math.round(center.y),
        grounded: Boolean(this.player.motion?.grounded),
        state: this.executor.state,
        stepIndex: this.executor.stepIndex,
        step: step ? { column: step.column, row: step.row, kind: step.kind } : null,
        pointer: this.output.pointerWorld
          ? { x: Math.round(this.output.pointerWorld.x), y: Math.round(this.output.pointerWorld.y) }
          : null,
        movementX: this.output.movementX,
        actions: [...this.output.actions],
      };
    });

    this.#applyOutput();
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
    return this.pointerWorld;
  }

  getPlacementAimWorld() {
    return this.placementAimWorld;
  }

  endFrame() {
    this.actionsPressed.clear();
    this.actionsReleased.clear();
  }

  getDebugSnapshot() {
    if (!this.model || !this.executor) {
      return { active: false };
    }

    const plan = this.executor.plan;
    const debugState = this.executor.getDebugState();
    return {
      active: true,
      state: debugState.state,
      plan: plan
        ? {
          goal: { ...plan.goal },
          rate: plan.rate,
          costSeconds: plan.costSeconds,
          stepIndex: this.executor.stepIndex,
          steps: plan.steps.map((step) => ({ column: step.column, row: step.row, kind: step.kind })),
        }
        : null,
      candidates: plan?.candidates ?? [],
      lastReplanReason: debugState.lastReplanReason,
      watchdog: { stuckSeconds: debugState.stuckSeconds, trips: debugState.trips },
      floodDone: this.planner.isFloodDone(),
      actionsDown: [...this.actionsDown],
      movementX: this.movementVector.x,
      pointerWorld: this.pointerWorld ? { ...this.pointerWorld } : null,
      placementAimWorld: this.placementAimWorld ? { ...this.placementAimWorld } : null,
      isDangerCell: (column, row) => this.model?.isDanger(column, row) ?? false,
    };
  }

  #maybeChoosePlan() {
    if (!this.planner.isFloodDone() || this.planCommitDelayRemaining > 0) {
      return;
    }

    const gameState = this.getGameState?.();
    const timeLeft = gameState?.timeLeft ?? Infinity;

    if (this.pendingReplanReason) {
      const plan = this.planner.choosePlan({ timeLeft });
      if (plan) {
        this.executor.setPlan(plan, { reason: this.pendingReplanReason });
        this.trace.record("plan", {
          reason: this.pendingReplanReason,
          goal: plan.goal,
          rate: Number(plan.rate.toFixed(3)),
          costSeconds: Number(plan.costSeconds.toFixed(2)),
          stepCount: plan.steps.length,
          candidates: plan.candidates,
        });
        this.pendingReplanReason = null;
        this.replanCooldownRemaining = REPLAN_MIN_INTERVAL_SECONDS;
      }

      return;
    }

    if (this.replanCooldownRemaining > 0 || !this.executor.plan) {
      return;
    }

    const candidate = this.planner.choosePlan({ timeLeft });
    if (
      candidate
      && candidate.rate > this.executor.plan.rate * REPLAN_RATE_ADVANTAGE
      && (candidate.goal.column !== this.executor.plan.goal.column || candidate.goal.row !== this.executor.plan.goal.row)
    ) {
      this.trace.record("replan", { reason: "better-goal" });
      this.executor.setPlan(candidate, { reason: "better-goal" });
      this.trace.record("plan", {
        reason: "better-goal",
        goal: candidate.goal,
        rate: Number(candidate.rate.toFixed(3)),
        costSeconds: Number(candidate.costSeconds.toFixed(2)),
        stepCount: candidate.steps.length,
        candidates: candidate.candidates,
      });
      this.replanCooldownRemaining = REPLAN_MIN_INTERVAL_SECONDS;
    }
  }

  #handleTileChanged(change) {
    this.model?.handleTileChanged(change);
    this.refloodRemaining = Math.min(this.refloodRemaining, 0.25);
    const nextId = TILE_DEFINITIONS[change?.nextType]?.id ?? 0;
    this.trace.record("tile", { column: change.column, row: change.row, nextTypeId: nextId });
  }

  #applyOutput() {
    this.movementVector.set(this.output.movementX, 0);
    this.pointerWorld = this.output.pointerWorld ? { ...this.output.pointerWorld } : null;
    this.placementAimWorld = this.output.placementAimWorld ? { ...this.output.placementAimWorld } : null;

    const previousDown = this.actionsDown;
    const nextDown = new Set(this.output.actions);
    if (this.movementVector.x < 0) {
      nextDown.add("left");
    } else if (this.movementVector.x > 0) {
      nextDown.add("right");
    }

    this.actionsDown = nextDown;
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

  #clearOutputState() {
    resetAiOutput(this.output);
    this.movementVector.set(0, 0);
    this.pointerWorld = null;
    this.placementAimWorld = null;
    this.actionsDown.clear();
    this.actionsPressed.clear();
    this.actionsReleased.clear();
  }

  #unsubscribe() {
    if (this.tileChangeUnsubscribe) {
      this.tileChangeUnsubscribe();
      this.tileChangeUnsubscribe = null;
    }
  }

  #downloadTrace() {
    if (typeof document === "undefined") {
      return;
    }

    const json = JSON.stringify(this.trace.toJSON());
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const template = (this.template?.name ?? "shift").replaceAll(/\s+/g, "-").toLowerCase();
    link.href = url;
    link.download = `ai-trace-${template}-${this.world?.seed ?? 0}-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
}

export function createAttractAiController(options = {}) {
  return new AttractAiController(options);
}
