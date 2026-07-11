import { TILE_SIZE, TILE_TYPES } from "../core/tile.js";

export const EDGE_KIND = Object.freeze({
  WALK: "walk",
  FALL: "fall",
  JUMP: "jump",
  DIG: "dig",
  PLATFORM: "platform",
});

const MOVE_SPEED_PX = 200;
const WALK_SECONDS = TILE_SIZE / MOVE_SPEED_PX;
const DIG_OVERHEAD_SECONDS = 0.25;
const JUMP_BASE_SECONDS = 0.5;
const JUMP_SECONDS_PER_TILE = 0.12;
const FALL_SECONDS_PER_TILE = 0.1;
const DROP_THROUGH_SECONDS = 0.3;
const PLATFORM_BASE_SECONDS = 0.9;
const PLATFORM_SCARCITY_SECONDS = 2;
const MAX_JUMP_UP_TILES = 2;
const MAX_JUMP_ACROSS_TILES = 3;
const MAX_FALL_TILES = 60;
const FLOOD_ITERATIONS_PER_BUDGET_CHECK = 128;
const JUMP_ARC_SAMPLES = 8;
const MIN_GOAL_SECONDS = 0.5;
const GOAL_TIME_BUFFER_SECONDS = 3;
// drops this close together get collected in one visit (magnet reach ~86px)
const PICKUP_CLUSTER_RADIUS_PX = 64;
const GOAL_TIME_DISCOUNT_FRACTION = 0.5;
const DEBUG_CANDIDATE_COUNT = 5;
// stance offsets from which an adjacent-but-not-entered tile can be mined
// (all within the 3-tile cursor reach; executor re-validates real reach)
const MINE_STANCE_OFFSETS = Object.freeze([
  { dx: -1, dy: 0 }, { dx: 1, dy: 0 }, { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
  { dx: -1, dy: 1 }, { dx: 1, dy: 1 }, { dx: 0, dy: 2 }, { dx: -1, dy: 2 }, { dx: 1, dy: 2 },
]);

class MinHeap {
  constructor() {
    this.items = [];
  }

  get size() {
    return this.items.length;
  }

  push(item) {
    const items = this.items;
    items.push(item);
    let index = items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (items[parent].cost <= items[index].cost) {
        break;
      }

      [items[parent], items[index]] = [items[index], items[parent]];
      index = parent;
    }
  }

  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < items.length && items[left].cost < items[smallest].cost) {
          smallest = left;
        }
        if (right < items.length && items[right].cost < items[smallest].cost) {
          smallest = right;
        }
        if (smallest === index) {
          break;
        }

        [items[smallest], items[index]] = [items[index], items[smallest]];
        index = smallest;
      }
    }

    return top;
  }
}

export class AttractAiPlanner {
  constructor({ model, getGameState = null }) {
    this.model = model;
    this.getGameState = getGameState;
    this.costGrid = new Float64Array(model.columns * model.rows);
    this.costGrid.fill(Infinity);
    this.visited = new Uint8Array(model.columns * model.rows);
    this.cameFrom = new Map();
    this.heap = null;
    this.floodDone = true;
    this.startColumn = -1;
    this.startRow = -1;
  }

  startFlood(startColumn, startRow) {
    this.costGrid.fill(Infinity);
    this.visited.fill(0);
    this.cameFrom.clear();
    this.heap = new MinHeap();
    this.floodDone = false;
    this.startColumn = startColumn;
    this.startRow = startRow;
    if (!this.model.inBounds(startColumn, startRow)) {
      this.floodDone = true;
      return;
    }

    const startIndex = this.#index(startColumn, startRow);
    this.costGrid[startIndex] = 0;
    this.heap.push({ cost: 0, index: startIndex });
  }

  isFloodDone() {
    return this.floodDone;
  }

  stepFlood(budgetMs = 2) {
    if (this.floodDone) {
      return true;
    }

    const startedAt = performance.now();
    let iterations = 0;
    while (this.heap.size > 0) {
      iterations += 1;
      if (iterations % FLOOD_ITERATIONS_PER_BUDGET_CHECK === 0 && performance.now() - startedAt >= budgetMs) {
        return false;
      }

      const current = this.heap.pop();
      if (this.visited[current.index]) {
        continue;
      }

      this.visited[current.index] = 1;
      const column = current.index % this.model.columns;
      const row = Math.floor(current.index / this.model.columns);
      const baseCost = this.costGrid[current.index];

      for (const edge of this.buildEdges(column, row)) {
        const targetIndex = this.#index(edge.column, edge.row);
        if (this.visited[targetIndex]) {
          continue;
        }

        const nextCost = baseCost + edge.seconds + this.model.getTaintPenalty(edge.column, edge.row);
        if (nextCost >= this.costGrid[targetIndex]) {
          continue;
        }

        this.costGrid[targetIndex] = nextCost;
        this.cameFrom.set(targetIndex, {
          prevIndex: current.index,
          kind: edge.kind,
          seconds: edge.seconds,
          params: edge.params ?? null,
        });
        this.heap.push({ cost: nextCost, index: targetIndex });
      }
    }

    this.floodDone = true;
    return true;
  }

  costTo(column, row) {
    if (!this.model.inBounds(column, row)) {
      return Infinity;
    }

    return this.costGrid[this.#index(column, row)];
  }

  buildPath(column, row) {
    if (!Number.isFinite(this.costTo(column, row))) {
      return null;
    }

    const steps = [];
    let index = this.#index(column, row);
    while (this.cameFrom.has(index)) {
      const edge = this.cameFrom.get(index);
      steps.push({
        column: index % this.model.columns,
        row: Math.floor(index / this.model.columns),
        kind: edge.kind,
        seconds: edge.seconds,
        params: edge.params,
      });
      index = edge.prevIndex;
    }

    steps.reverse();
    return steps;
  }

  buildEdges(column, row) {
    const model = this.model;
    const edges = [];

    for (const direction of [-1, 1]) {
      const targetColumn = column + direction;

      if (model.isStandable(targetColumn, row)) {
        edges.push({ column: targetColumn, row, kind: EDGE_KIND.WALK, seconds: WALK_SECONDS, params: null });
      } else if (model.isOpen(targetColumn, row) && !model.isDanger(targetColumn, row)) {
        const landing = this.#findFallLanding(targetColumn, row);
        if (landing) {
          edges.push({
            column: targetColumn,
            row: landing.row,
            kind: EDGE_KIND.FALL,
            seconds: WALK_SECONDS + landing.fallTiles * FALL_SECONDS_PER_TILE,
            params: null,
          });
        } else if (model.world.canPlacePlatform(targetColumn, row + 1) && !model.isDanger(targetColumn, row + 1)) {
          const platformSeconds = this.#platformCostSeconds();
          if (Number.isFinite(platformSeconds)) {
            edges.push({
              column: targetColumn,
              row,
              kind: EDGE_KIND.PLATFORM,
              seconds: WALK_SECONDS + platformSeconds,
              params: { placeColumn: targetColumn, placeRow: row + 1, mode: "bridge" },
            });
          }
        }
      } else {
        const digSeconds = model.getDigSeconds(targetColumn, row);
        if (Number.isFinite(digSeconds)) {
          const landing = model.isSupport(targetColumn, row + 1)
            ? { row, fallTiles: 0 }
            : this.#findFallLanding(targetColumn, row, { assumeStartOpen: true });
          if (landing) {
            edges.push({
              column: targetColumn,
              row: landing.row,
              kind: EDGE_KIND.DIG,
              seconds: digSeconds + DIG_OVERHEAD_SECONDS + landing.fallTiles * FALL_SECONDS_PER_TILE,
              params: { digColumn: targetColumn, digRow: row },
            });
          }
        }
      }
    }

    const belowRow = row + 1;
    const digDownSeconds = model.getDigSeconds(column, belowRow);
    if (Number.isFinite(digDownSeconds)) {
      const landing = model.isSupport(column, belowRow + 1)
        ? { row: belowRow, fallTiles: 0 }
        : this.#findFallLanding(column, belowRow, { assumeStartOpen: true });
      if (landing) {
        edges.push({
          column,
          row: landing.row,
          kind: EDGE_KIND.DIG,
          seconds: digDownSeconds + DIG_OVERHEAD_SECONDS + landing.fallTiles * FALL_SECONDS_PER_TILE,
          params: { digColumn: column, digRow: belowRow },
        });
      }
    }

    if (model.world.isPlatform(column, row + 1) && model.isOpen(column, row + 2) && !model.isDanger(column, row + 2)) {
      const landing = this.#findFallLanding(column, row + 2);
      if (landing) {
        edges.push({
          column,
          row: landing.row,
          kind: EDGE_KIND.FALL,
          seconds: DROP_THROUGH_SECONDS + landing.fallTiles * FALL_SECONDS_PER_TILE,
          params: { dropThroughPlatform: true },
        });
      }
    }

    for (let dy = -MAX_JUMP_UP_TILES; dy <= 0; dy += 1) {
      for (let dx = -MAX_JUMP_ACROSS_TILES; dx <= MAX_JUMP_ACROSS_TILES; dx += 1) {
        if (dx === 0) {
          continue;
        }

        if (Math.abs(dx) <= 1 && dy === 0) {
          continue;
        }

        const targetColumn = column + dx;
        const targetRow = row + dy;
        if (!this.model.isStandable(targetColumn, targetRow)) {
          continue;
        }

        if (!this.#isJumpArcClear(column, row, targetColumn, targetRow)) {
          continue;
        }

        edges.push({
          column: targetColumn,
          row: targetRow,
          kind: EDGE_KIND.JUMP,
          seconds: JUMP_BASE_SECONDS + (Math.abs(dx) + Math.abs(dy)) * JUMP_SECONDS_PER_TILE,
          params: null,
        });
      }
    }

    const climb = this.#buildClimbEdge(column, row);
    if (climb) {
      edges.push(climb);
    }

    return edges;
  }

  choosePlan({ timeLeft = Infinity } = {}) {
    if (!this.floodDone) {
      return null;
    }

    let best = null;
    const candidates = [];
    for (const target of this.model.getValueTargets()) {
      const reach = this.#bestReach(target);
      if (!reach) {
        continue;
      }

      if (reach.totalSeconds > Math.max(0, timeLeft - GOAL_TIME_BUFFER_SECONDS)) {
        continue;
      }

      let rate = target.value / Math.max(MIN_GOAL_SECONDS, reach.totalSeconds);
      if (Number.isFinite(timeLeft) && reach.totalSeconds > timeLeft * 0.5) {
        rate *= GOAL_TIME_DISCOUNT_FRACTION;
      }

      const candidate = {
        column: target.column,
        row: target.row,
        value: target.value,
        kind: target.kind,
        reachSeconds: reach.totalSeconds,
        rate,
        stance: reach.stance,
      };
      candidates.push(candidate);
      if (!best || rate > best.rate) {
        best = candidate;
      }
    }

    // Stranded drops (e.g. tossed into walled-off pockets) are goals too:
    // their cells are reachable through ordinary dig edges. One visit sweeps
    // every drop within magnet reach, so a drop is valued as the cluster it
    // anchors — a bomb crater full of small drops is worth the trip even
    // though no single drop would be.
    const pickups = this.getGameState?.()?.pickups ?? [];
    for (const pickup of pickups) {
      const transform = pickup.transform;
      if (!transform) {
        continue;
      }

      const pickupX = transform.x + (transform.width ?? 0) * 0.5;
      const pickupY = transform.y + (transform.height ?? transform.width ?? 0) * 0.5;
      const column = Math.floor(pickupX / TILE_SIZE);
      const row = Math.floor(pickupY / TILE_SIZE);
      const reachSeconds = this.costTo(column, row);
      if (!Number.isFinite(reachSeconds) || reachSeconds <= 0) {
        continue;
      }

      if (reachSeconds > Math.max(0, timeLeft - GOAL_TIME_BUFFER_SECONDS)) {
        continue;
      }

      let value = 0;
      for (const other of pickups) {
        const otherTransform = other.transform;
        if (!otherTransform) {
          continue;
        }

        const otherX = otherTransform.x + (otherTransform.width ?? 0) * 0.5;
        const otherY = otherTransform.y + (otherTransform.height ?? otherTransform.width ?? 0) * 0.5;
        if (Math.hypot(otherX - pickupX, otherY - pickupY) <= PICKUP_CLUSTER_RADIUS_PX) {
          value += Math.max(1, other.physics?.massValue ?? other.massValue ?? 1);
        }
      }

      let rate = value / Math.max(MIN_GOAL_SECONDS, reachSeconds);
      if (Number.isFinite(timeLeft) && reachSeconds > timeLeft * 0.5) {
        rate *= GOAL_TIME_DISCOUNT_FRACTION;
      }

      const candidate = { column, row, value, kind: "pickup", reachSeconds, rate, stance: null, isPickup: true };
      candidates.push(candidate);
      if (!best || rate > best.rate) {
        best = candidate;
      }
    }

    if (!best) {
      return null;
    }

    const steps = this.#buildGoalSteps(best);
    if (!steps || steps.length === 0) {
      return null;
    }

    candidates.sort((left, right) => right.rate - left.rate);
    return {
      goal: { column: best.column, row: best.row, value: best.value, kind: best.kind },
      rate: best.rate,
      costSeconds: best.reachSeconds,
      steps,
      candidates: candidates.slice(0, DEBUG_CANDIDATE_COUNT).map(({ stance, ...rest }) => rest),
    };
  }

  #bestReach(target) {
    const digSeconds = this.model.getDigSeconds(target.column, target.row);
    let best = null;

    const directCost = this.costTo(target.column, target.row);
    if (Number.isFinite(directCost)) {
      best = { totalSeconds: directCost, stance: null };
    }

    // Breaking a tile only pays off if its drops can reach the player. A
    // stance-mine (no line-of-sight requirement) on fully enclosed ore seals
    // the drop in a rock pocket, so it is only allowed when the tile has an
    // open face for the drop to escape through. Enclosed ore stays reachable
    // via the direct route above, which tunnels in and opens its own face.
    if (Number.isFinite(digSeconds) && this.#hasOpenFaceNeighbor(target.column, target.row)) {
      for (const { dx, dy } of MINE_STANCE_OFFSETS) {
        const stanceColumn = target.column + dx;
        const stanceRow = target.row + dy;
        const stanceCost = this.costTo(stanceColumn, stanceRow);
        if (!Number.isFinite(stanceCost)) {
          continue;
        }

        const totalSeconds = stanceCost + digSeconds;
        if (!best || totalSeconds < best.totalSeconds) {
          best = { totalSeconds, stance: { column: stanceColumn, row: stanceRow } };
        }
      }
    }

    return best;
  }

  #hasOpenFaceNeighbor(column, row) {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const neighborColumn = column + dc;
      const neighborRow = row + dr;
      if (this.model.isOpen(neighborColumn, neighborRow) && !this.model.isDanger(neighborColumn, neighborRow)) {
        return true;
      }
    }

    return false;
  }

  #buildGoalSteps(candidate) {
    if (candidate.isPickup) {
      return this.buildPath(candidate.column, candidate.row);
    }

    if (!candidate.stance) {
      return this.buildPath(candidate.column, candidate.row);
    }

    const steps = this.buildPath(candidate.stance.column, candidate.stance.row);
    if (!steps) {
      return null;
    }

    steps.push({
      column: candidate.stance.column,
      row: candidate.stance.row,
      kind: EDGE_KIND.DIG,
      seconds: this.model.getDigSeconds(candidate.column, candidate.row),
      params: { digColumn: candidate.column, digRow: candidate.row, mineOnly: true },
    });
    return steps;
  }

  #index(column, row) {
    return row * this.model.columns + column;
  }

  #findFallLanding(column, startRow, { assumeStartOpen = false } = {}) {
    const model = this.model;
    if (model.isDanger(column, startRow)) {
      return null;
    }

    if (!assumeStartOpen && !model.isOpen(column, startRow)) {
      return null;
    }

    let row = startRow;
    for (let fall = 0; fall <= MAX_FALL_TILES; fall += 1) {
      if (model.isDanger(column, row)) {
        return null;
      }

      if (model.isSupport(column, row + 1)) {
        return { row, fallTiles: row - startRow };
      }

      if (!model.isOpen(column, row + 1)) {
        return null;
      }

      row += 1;
    }

    return null;
  }

  #isJumpArcClear(startColumn, startRow, endColumn, endRow) {
    const start = { x: (startColumn + 0.5) * TILE_SIZE, y: (startRow + 0.5) * TILE_SIZE };
    const end = { x: (endColumn + 0.5) * TILE_SIZE, y: (endRow + 0.5) * TILE_SIZE };
    const apexTiles = Math.min(MAX_JUMP_UP_TILES, Math.max(1, startRow - endRow + 1));
    const controlY = Math.min(start.y, end.y) - apexTiles * TILE_SIZE;

    for (let sample = 1; sample < JUMP_ARC_SAMPLES; sample += 1) {
      const t = sample / JUMP_ARC_SAMPLES;
      const inverse = 1 - t;
      const x = inverse * inverse * start.x + 2 * inverse * t * ((start.x + end.x) * 0.5) + t * t * end.x;
      const y = inverse * inverse * start.y + 2 * inverse * t * controlY + t * t * end.y;
      const column = Math.floor(x / TILE_SIZE);
      const row = Math.floor(y / TILE_SIZE);
      if ((column === startColumn && row === startRow) || (column === endColumn && row === endRow)) {
        continue;
      }

      if (!this.model.inBounds(column, row)) {
        continue;
      }

      if (this.model.isDanger(column, row) || !this.model.isOpen(column, row)) {
        return false;
      }
    }

    return true;
  }

  #buildClimbEdge(column, row) {
    const model = this.model;
    const passRow = row - 1;
    const standRow = row - 2;
    if (!model.inBounds(column, standRow)) {
      return null;
    }

    if (model.isDanger(column, passRow) || model.isDanger(column, standRow)) {
      return null;
    }

    const platformSeconds = this.#platformCostSeconds();
    if (!Number.isFinite(platformSeconds)) {
      return null;
    }

    let digSeconds = 0;
    for (const digRow of [passRow, standRow]) {
      if (model.isOpen(column, digRow)) {
        continue;
      }

      const cellDigSeconds = model.getDigSeconds(column, digRow);
      if (!Number.isFinite(cellDigSeconds)) {
        return null;
      }

      digSeconds += cellDigSeconds + DIG_OVERHEAD_SECONDS;
    }

    const passTile = model.world.getTile(column, passRow);
    if (!passTile) {
      return null;
    }

    const passPlaceable = passTile.type === TILE_TYPES.EMPTY || Number.isFinite(model.getDigSeconds(column, passRow));
    if (!passPlaceable) {
      return null;
    }

    return {
      column,
      row: standRow,
      kind: EDGE_KIND.PLATFORM,
      seconds: digSeconds + platformSeconds,
      params: { placeColumn: column, placeRow: passRow, mode: "climb" },
    };
  }

  #platformCostSeconds() {
    const gameState = this.getGameState?.();
    if (!gameState) {
      return PLATFORM_BASE_SECONDS;
    }

    const charges = gameState.platformCharges ?? 0;
    if (charges > 0) {
      return PLATFORM_BASE_SECONDS + PLATFORM_SCARCITY_SECONDS / charges;
    }

    const cooldown = gameState.platformCooldown ?? 0;
    return cooldown > 0 ? PLATFORM_BASE_SECONDS + PLATFORM_SCARCITY_SECONDS + cooldown * 2 : Infinity;
  }
}
