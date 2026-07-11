# Attract Mode AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the attract mode CPU player with a dig-aware planning AI (planner + executor + world model) with live overlay, decision trace + offline viewer, and a headless sim harness.

**Architecture:** One Dijkstra flood over a graph where digging, platform placement, jumping, and falling are edges priced in seconds; goals scored as €/second; a thin executor turns plan steps into controller inputs. Spec: `docs/superpowers/specs/2026-07-10-attract-ai-design.md`.

**Tech Stack:** Plain ESM JavaScript, no build step, no new runtime dependencies. Tests via Node's built-in `node --test`. Node v26 is installed.

## Global Constraints

- Static site: no bundler, no npm packages. `package.json` may exist only with `{"type": "module"}` + scripts (needed so `node --test` treats `.js` as ESM).
- Flat module layout at repo root, matching existing style (`camelCase.js`, 2-space indent, double quotes, semicolons, trailing commas in multiline literals).
- Human input path must remain behavior-identical (`playerControllers.js`, `inputSystem.js`, keybindings untouched).
- The controller interface consumed by `player.js` / `playerActionSystem.js` / `attractModeSystem.js` / `main.js` must be kept: `kind`, `attachPlayer`, `setSession({world, template, player})`, `reset()`, `update(player, dt, world)`, `isDown`, `wasPressed`, `wasReleased`, `getMovementVector()`, `getPointerWorld(renderer)`, `getMiningAimWorld()`, `getPlacementAimWorld(context)`, `getDebugSnapshot()`, `endFrame()`.
- All AI edge costs are in **seconds**. Magma and a 1-tile buffer are infinite cost. Never dig a tile whose above neighbor is magma (magma flows down, see `world.js` `#flowMagmaIntoColumn`).
- Game constants to reuse, not re-invent: `TILE_SIZE = 32`; move speed 200 px/s; jump speed 460 px/s; gravity 1400; mining reach 3 tiles (center-to-center px distance); swing interval `0.6 / (1 + swingRate)`; swing damage `baseMiningPower × (1 + toolDamage) × 0.18`; platform/bomb placement range 6 tiles; bomb fuse 2 s; bombs knock back but do not damage the player.
- Run tests from repo root: `node --test` (PowerShell). (Bare auto-discovery finds `tests/*.test.js`; `node --test tests/` fails on Windows/Node 26 with `Cannot find module ...\tests`.)

## File Structure

| File | Status | Responsibility |
|---|---|---|
| `package.json` | create | `{"type":"module"}` + `test`/`sim` scripts |
| `attractAiWorldModel.js` | create | Danger field, dig costs, value targets, taints |
| `attractAiPlanner.js` | create | Edges, time-sliced Dijkstra, path build, goal scoring |
| `attractAiExecutor.js` | create | Plan steps → per-frame inputs; watchdog; pacing; tools |
| `attractAiTrace.js` | create | Ring-buffer decision trace, RLE grid, JSON export |
| `attractAiController.js` | create | Controller interface; owns model/planner/executor/trace |
| `tests/helpers/fakeWorld.js` | create | ASCII-map fake world + fake player for unit tests |
| `tests/*.test.js` | create | Unit tests per module |
| `tools/ai-sim.js` | create | Headless full-shift simulator + invariant checks |
| `tools/ai-trace-viewer.html` | create | Self-contained offline trace viewer |
| `main.js` | modify | Controller swap, tool-input resolver |
| `platformPlacement.js` / `bombSystem.js` | unchanged | (input resolver is injected from `main.js`) |
| `rendererEntitySubsystem.js` | modify | Rewrite `AiDebugRenderer` for new snapshot |
| `attractModeSystem.js` | modify | `export` the `ATTRACT_TEMPLATES` constant (for sim) |
| `attractModePlayerController.js` | delete | Replaced by `attractAiController.js` |
| `attractModeStateMachine.js` | delete | Replaced by planner/executor |
| `README.md` | modify | Document AI debug facilities |

---

### Task 1: Test scaffolding + AI world model

**Files:**
- Create: `package.json`
- Create: `tests/helpers/fakeWorld.js`
- Create: `attractAiWorldModel.js`
- Test: `tests/attractAiWorldModel.test.js`

**Interfaces:**
- Consumes: `world.js` read API (`getTile`, `isSolid`, `isPlatform`, `getOreDropRange`), `tile.js` (`TILE_TYPES`, `TILE_DEFINITIONS`, `TILE_SIZE`), `inventory.js` (`ITEM_DEFINITIONS`).
- Produces (used by planner/executor/controller):
  - `cellKey(column, row) → "c,r"`, `cellCenter(column, row) → {x, y}`
  - `class AttractAiWorldModel({ world, player })` with fields `columns`, `rows`, `world`, `player`, `damagePerSwing`, `swingInterval` and methods `rebuild()`, `inBounds(c,r)`, `isDanger(c,r)`, `isOpen(c,r)`, `isSupport(c,r)`, `isStandable(c,r)`, `isDigForbidden(c,r)`, `getDigSeconds(c,r) → seconds|Infinity`, `handleTileChanged(change)`, `getValueTargets() → iterator of {column,row,value,kind}`, `addTaint(c,r,penaltySeconds?)`, `getTaintPenalty(c,r) → seconds`, `update(dt)`.
  - `CHEST_TARGET_VALUE = 60`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "pocketminer",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test",
    "sim": "node tools/ai-sim.js"
  }
}
```

- [ ] **Step 2: Create the test helper `tests/helpers/fakeWorld.js`**

ASCII maps: `#` stone, `D` dirt, `.` empty, `M` magma, `P` platform, `o` coal, `g` gold, `C` chest.

```js
import { TILE_DEFINITIONS, TILE_SIZE, TILE_TYPES } from "../../tile.js";

const LEGEND = Object.freeze({
  "#": TILE_TYPES.STONE,
  "D": TILE_TYPES.DIRT,
  ".": TILE_TYPES.EMPTY,
  "M": TILE_TYPES.MAGMA,
  "P": TILE_TYPES.PLATFORM,
  "o": TILE_TYPES.COAL,
  "g": TILE_TYPES.GOLD,
  "C": TILE_TYPES.CHEST,
});

class FakeTile {
  constructor(type) {
    this.debrisType = null;
    this.setType(type);
  }

  setType(type) {
    this.type = type;
    this.definition = TILE_DEFINITIONS[type];
    this.solid = this.definition.solid;
    this.mineable = this.definition.mineable;
    this.hp = this.definition.hp;
  }

  damage(amount) {
    this.hp -= amount;
    return this.hp <= 0;
  }
}

export class FakeWorld {
  constructor(rowsOfText, { seed = 1 } = {}) {
    this.rows = rowsOfText.length;
    this.columns = rowsOfText[0].length;
    this.seed = seed;
    this.grid = rowsOfText.map((line) => [...line].map((ch) => new FakeTile(LEGEND[ch] ?? TILE_TYPES.EMPTY)));
    this.listeners = new Set();
    this.entities = { pickups: [] };
  }

  inBounds(column, row) {
    return column >= 0 && column < this.columns && row >= 0 && row < this.rows;
  }

  getTile(column, row) {
    return this.inBounds(column, row) ? this.grid[row][column] : null;
  }

  isSolid(column, row) {
    const tile = this.getTile(column, row);
    return Boolean(tile?.solid && tile.type !== TILE_TYPES.PLATFORM);
  }

  isPlatform(column, row) {
    return this.getTile(column, row)?.type === TILE_TYPES.PLATFORM;
  }

  canPlacePlatform(column, row) {
    return this.getTile(column, row)?.type === TILE_TYPES.EMPTY;
  }

  placePlatform(column, row) {
    if (!this.canPlacePlatform(column, row)) {
      return false;
    }

    this.setType(column, row, TILE_TYPES.PLATFORM);
    return true;
  }

  getOreDropRange() {
    return { min: 1, max: 1 };
  }

  getEntities(groupName) {
    return this.entities[groupName] ?? [];
  }

  onTileChanged(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setType(column, row, type) {
    const tile = this.getTile(column, row);
    const previousType = tile.type;
    tile.setType(type);
    for (const listener of this.listeners) {
      listener({ column, row, previousType, nextType: type, tile });
    }
  }

  random() {
    return 0.5;
  }
}

export function fakePlayer({ column = 1, row = 1, miningPower = 60, bonuses = {} } = {}) {
  const centerX = (column + 0.5) * TILE_SIZE;
  const centerY = (row + 0.5) * TILE_SIZE;
  return {
    progress: {
      baseMiningPower: miningPower,
      bonuses: { toolDamage: 0, swingRate: 0, luck: 0, moveSpeed: 0, jumpPower: 0, ...bonuses },
    },
    transform: { x: centerX - 11, y: centerY - 14, width: 22, height: 28 },
    motion: { grounded: true, facing: 1 },
    actions: { currentMiningTarget: null, mineCooldown: 0 },
    getCenter() {
      return { x: this.transform.x + this.transform.width * 0.5, y: this.transform.y + this.transform.height * 0.5 };
    },
  };
}
```

- [ ] **Step 3: Write the failing test `tests/attractAiWorldModel.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "./helpers/fakeWorld.js";
import { AttractAiWorldModel, CHEST_TARGET_VALUE } from "../attractAiWorldModel.js";

function buildModel(map, playerOptions) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  return { world, player, model: new AttractAiWorldModel({ world, player }) };
}

test("magma marks itself and a 1-tile buffer as danger", () => {
  const { model } = buildModel([
    ".....",
    "..M..",
    ".....",
  ]);
  assert.equal(model.isDanger(2, 1), true);
  assert.equal(model.isDanger(1, 0), true);
  assert.equal(model.isDanger(3, 2), true);
  assert.equal(model.isDanger(0, 0), false);
  assert.equal(model.isDanger(4, 2), false);
});

test("out-of-bounds cells are danger", () => {
  const { model } = buildModel(["..", ".."]);
  assert.equal(model.isDanger(-1, 0), true);
  assert.equal(model.isDanger(0, 99), true);
});

test("digging directly below magma is forbidden", () => {
  const { model } = buildModel([
    ".M.",
    "###",
    "###",
  ]);
  assert.equal(model.isDigForbidden(1, 1), true);
  assert.equal(Number.isFinite(model.getDigSeconds(1, 1)), false);
  // outside the magma buffer, digging is allowed
  assert.equal(model.isDigForbidden(1, 2), false);
});

test("dig seconds derive from tile hp and player stats", () => {
  const { model } = buildModel([
    "...",
    "D..",
  ], { miningPower: 60 });
  // damagePerSwing = 60 * 1 * 0.18 = 10.8; dirt hp 24 -> 3 swings * 0.6s
  assert.ok(Math.abs(model.getDigSeconds(0, 1) - 1.8) < 1e-9);
  assert.equal(Number.isFinite(model.getDigSeconds(1, 1)), false); // empty is not diggable
});

test("open/support/standable classification treats platforms as passable support", () => {
  const { model } = buildModel([
    "...",
    ".P.",
    "#.#",
  ]);
  assert.equal(model.isOpen(1, 1), true); // platform is passable
  assert.equal(model.isSupport(1, 1), true); // and is support
  assert.equal(model.isStandable(1, 0), true); // standing on the platform
  assert.equal(model.isStandable(0, 1), true); // standing on stone
  assert.equal(model.isStandable(1, 2), false); // open but nothing below in bounds
});

test("value targets found for ore and chest; removed on tile change", () => {
  const { world, model } = buildModel([
    "o.C",
    "###",
  ]);
  const targets = [...model.getValueTargets()];
  assert.equal(targets.length, 2);
  const chest = targets.find((target) => target.column === 2);
  assert.equal(chest.value, CHEST_TARGET_VALUE);
  const coal = targets.find((target) => target.column === 0);
  assert.ok(coal.value > 0);

  world.setType(0, 0, "empty");
  model.handleTileChanged({ column: 0, row: 0, previousType: "coal", nextType: "empty" });
  assert.equal([...model.getValueTargets()].length, 1);
});

test("magma appearing via tile change extends the danger field", () => {
  const { model } = buildModel([
    "...",
    "...",
  ]);
  assert.equal(model.isDanger(1, 1), false);
  model.handleTileChanged({ column: 1, row: 1, previousType: "empty", nextType: "magma" });
  assert.equal(model.isDanger(0, 0), true);
  assert.equal(model.isDanger(1, 1), true);
});

test("taints expire after their duration", () => {
  const { model } = buildModel(["...", "###"]);
  model.addTaint(1, 0, 8);
  assert.equal(model.getTaintPenalty(1, 0), 8);
  model.update(9.9);
  assert.equal(model.getTaintPenalty(1, 0), 8);
  model.update(0.2);
  assert.equal(model.getTaintPenalty(1, 0), 0);
});
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `node --test tests/attractAiWorldModel.test.js`
Expected: FAIL — `Cannot find module ... attractAiWorldModel.js`

- [ ] **Step 5: Implement `attractAiWorldModel.js`**

```js
import { ITEM_DEFINITIONS } from "./inventory.js";
import { TILE_SIZE, TILE_TYPES } from "./tile.js";

export const CHEST_TARGET_VALUE = 60;
const MAGMA_BUFFER_TILES = 1;
const TAINT_DURATION_SECONDS = 10;
const DEFAULT_TAINT_PENALTY_SECONDS = 8;
const MINING_SWING_INTERVAL = 0.6;
const MINING_SWING_DAMAGE_WINDOW = 0.18;

export function cellKey(column, row) {
  return `${column},${row}`;
}

export function cellCenter(column, row) {
  return {
    x: column * TILE_SIZE + TILE_SIZE * 0.5,
    y: row * TILE_SIZE + TILE_SIZE * 0.5,
  };
}

export class AttractAiWorldModel {
  constructor({ world, player }) {
    this.world = world;
    this.player = player;
    this.columns = world.columns;
    this.rows = world.rows;
    this.dangerGrid = new Uint8Array(this.columns * this.rows);
    this.valueTargets = new Map();
    this.taints = new Map();
    this.damagePerSwing = 1;
    this.swingInterval = MINING_SWING_INTERVAL;
    this.rebuild();
  }

  rebuild() {
    const progress = this.player?.progress;
    const bonuses = progress?.bonuses ?? {};
    const miningPower = progress?.baseMiningPower ?? 60;
    this.damagePerSwing = Math.max(1, miningPower * (1 + (bonuses.toolDamage ?? 0)) * MINING_SWING_DAMAGE_WINDOW);
    this.swingInterval = MINING_SWING_INTERVAL / (1 + (bonuses.swingRate ?? 0));
    this.dangerGrid.fill(0);
    this.valueTargets.clear();
    this.taints.clear();

    for (let row = 0; row < this.rows; row += 1) {
      for (let column = 0; column < this.columns; column += 1) {
        const tile = this.world.getTile(column, row);
        if (!tile) {
          continue;
        }

        if (tile.type === TILE_TYPES.MAGMA) {
          this.#markDangerAround(column, row);
        }

        const value = this.#getTargetValue(row, tile);
        if (value > 0) {
          this.valueTargets.set(cellKey(column, row), { column, row, value, kind: tile.type });
        }
      }
    }
  }

  inBounds(column, row) {
    return column >= 0 && column < this.columns && row >= 0 && row < this.rows;
  }

  isDanger(column, row) {
    if (!this.inBounds(column, row)) {
      return true;
    }

    return this.dangerGrid[row * this.columns + column] === 1;
  }

  isOpen(column, row) {
    const tile = this.world.getTile(column, row);
    if (!tile || tile.type === TILE_TYPES.MAGMA) {
      return false;
    }

    return !tile.solid || tile.type === TILE_TYPES.PLATFORM;
  }

  isSupport(column, row) {
    if (!this.inBounds(column, row)) {
      return false;
    }

    return this.world.isSolid(column, row) || this.world.isPlatform(column, row);
  }

  isStandable(column, row) {
    return this.isOpen(column, row) && !this.isDanger(column, row) && this.isSupport(column, row + 1);
  }

  isDigForbidden(column, row) {
    return this.world.getTile(column, row - 1)?.type === TILE_TYPES.MAGMA;
  }

  getDigSeconds(column, row) {
    const tile = this.world.getTile(column, row);
    if (!tile?.solid || !tile.mineable || tile.type === TILE_TYPES.MAGMA || tile.type === TILE_TYPES.PLATFORM) {
      return Infinity;
    }

    if (this.isDanger(column, row) || this.isDigForbidden(column, row)) {
      return Infinity;
    }

    const hp = tile.hp ?? tile.definition?.hp ?? 1;
    return Math.ceil(hp / this.damagePerSwing) * this.swingInterval;
  }

  handleTileChanged(change) {
    if (!change) {
      return;
    }

    if (change.nextType === TILE_TYPES.MAGMA) {
      this.#markDangerAround(change.column, change.row);
    }

    this.valueTargets.delete(cellKey(change.column, change.row));
  }

  getValueTargets() {
    return this.valueTargets.values();
  }

  addTaint(column, row, penaltySeconds = DEFAULT_TAINT_PENALTY_SECONDS) {
    this.taints.set(cellKey(column, row), { penaltySeconds, remaining: TAINT_DURATION_SECONDS });
  }

  getTaintPenalty(column, row) {
    return this.taints.get(cellKey(column, row))?.penaltySeconds ?? 0;
  }

  update(dt) {
    for (const [key, taint] of this.taints) {
      taint.remaining -= dt;
      if (taint.remaining <= 0) {
        this.taints.delete(key);
      }
    }
  }

  #markDangerAround(column, row) {
    for (let r = row - MAGMA_BUFFER_TILES; r <= row + MAGMA_BUFFER_TILES; r += 1) {
      for (let c = column - MAGMA_BUFFER_TILES; c <= column + MAGMA_BUFFER_TILES; c += 1) {
        if (this.inBounds(c, r)) {
          this.dangerGrid[r * this.columns + c] = 1;
        }
      }
    }
  }

  #getTargetValue(row, tile) {
    if (!tile.solid || !tile.mineable) {
      return 0;
    }

    if (tile.type === TILE_TYPES.CHEST) {
      return CHEST_TARGET_VALUE;
    }

    const drop = tile.definition?.drop;
    if (!drop) {
      return 0;
    }

    const itemValue = ITEM_DEFINITIONS[drop]?.value ?? 0;
    if (itemValue <= 0) {
      return 0;
    }

    const luck = Math.max(0, this.player?.progress?.bonuses?.luck ?? 0);
    const range = this.world.getOreDropRange?.(row, tile.type, { luck });
    const expectedCount = range ? (range.min + range.max) * 0.5 : 1;
    return itemValue * expectedCount;
  }
}
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `node --test tests/attractAiWorldModel.test.js`
Expected: PASS (8 tests)

- [ ] **Step 7: Commit**

```powershell
git add package.json tests/helpers/fakeWorld.js tests/attractAiWorldModel.test.js attractAiWorldModel.js
git commit -m "feat: add attract AI world model with danger field, dig costs, value targets"
```

---

### Task 2: Planner — edges, time-sliced Dijkstra, path reconstruction

**Files:**
- Create: `attractAiPlanner.js`
- Test: `tests/attractAiPlanner.test.js`

**Interfaces:**
- Consumes: `AttractAiWorldModel` from Task 1.
- Produces (used by executor/controller):
  - `EDGE_KIND = { WALK: "walk", FALL: "fall", JUMP: "jump", DIG: "dig", PLATFORM: "platform" }`
  - `class AttractAiPlanner({ model, getGameState })` with `startFlood(column, row)`, `stepFlood(budgetMs = 2) → boolean` (true when finished), `isFloodDone()`, `costTo(column, row) → seconds|Infinity`, `buildPath(column, row) → steps|null`, `buildEdges(column, row) → edge[]`.
  - A **step**/**edge** is `{column, row, kind, seconds, params}` where `params` is `null` or `{digColumn, digRow}` (DIG), `{placeColumn, placeRow, mode: "climb"|"bridge"}` (PLATFORM), `{dropThroughPlatform: true}` (FALL through a platform).
  - Step semantics: `(column,row)` is always the cell **the player ends up occupying** after the edge (dig edges that open a hole with no floor land at the fall landing cell).

- [ ] **Step 1: Write the failing test `tests/attractAiPlanner.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "./helpers/fakeWorld.js";
import { AttractAiWorldModel } from "../attractAiWorldModel.js";
import { AttractAiPlanner, EDGE_KIND } from "../attractAiPlanner.js";

function floodedPlanner(map, start, { gameState = null, playerOptions } = {}) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  const model = new AttractAiWorldModel({ world, player });
  const planner = new AttractAiPlanner({ model, getGameState: gameState ? () => gameState : null });
  planner.startFlood(start.column, start.row);
  while (!planner.stepFlood(50)) { /* flood to completion */ }
  return { world, model, planner };
}

test("walking along a floor costs walk seconds per tile", () => {
  const { planner } = floodedPlanner([
    ".....",
    "#####",
  ], { column: 0, row: 0 });
  const cost = planner.costTo(4, 0);
  assert.ok(Number.isFinite(cost));
  assert.ok(Math.abs(cost - 4 * (32 / 200)) < 1e-9);
});

test("digging through a wall is reachable and costs dig time", () => {
  const { planner } = floodedPlanner([
    "..D..",
    "#####",
  ], { column: 0, row: 0 });
  const cost = planner.costTo(4, 0);
  assert.ok(Number.isFinite(cost));
  assert.ok(cost > 1.8, `expected dig cost included, got ${cost}`); // dirt dig is 1.8s
  const path = planner.buildPath(4, 0);
  assert.ok(path.some((step) => step.kind === EDGE_KIND.DIG));
});

test("never digs a tile directly below magma", () => {
  const { planner } = floodedPlanner([
    ".M.",
    ".#.",
    ".#.",
    "###",
  ], { column: 0, row: 2 });
  // The column under the magma is unreachable by digging down through it
  assert.equal(Number.isFinite(planner.costTo(1, 1)), false);
});

test("cells inside the magma buffer are unreachable", () => {
  const { planner } = floodedPlanner([
    "....M",
    "#####",
  ], { column: 0, row: 0 });
  assert.ok(Number.isFinite(planner.costTo(2, 0)));
  assert.equal(Number.isFinite(planner.costTo(3, 0)), false); // buffer cell
});

test("fall edges land on the first support below", () => {
  const { planner } = floodedPlanner([
    "..",
    "#.",
    "#.",
    "##",
  ], { column: 0, row: 0 });
  const path = planner.buildPath(1, 2);
  assert.ok(path, "landing cell should be reachable");
  const fallStep = path.find((step) => step.kind === EDGE_KIND.FALL);
  assert.ok(fallStep);
  assert.equal(fallStep.column, 1);
  assert.equal(fallStep.row, 2);
});

test("jump-up reaches a 2-tile ledge", () => {
  const { planner } = floodedPlanner([
    "...",
    "..#",
    ".##",
    "###",
  ], { column: 0, row: 2 });
  // ledge top cell is (2,0), standing on (2,1)'s support
  const cost = planner.costTo(2, 0);
  assert.ok(Number.isFinite(cost));
  const path = planner.buildPath(2, 0);
  assert.ok(path.some((step) => step.kind === EDGE_KIND.JUMP || step.kind === EDGE_KIND.DIG));
});

test("platform climb ascends a vertical shaft when charges exist", () => {
  const gameState = { platformCharges: 3, platformCooldown: 0 };
  const { planner } = floodedPlanner([
    "#.#",
    "#.#",
    "#.#",
    "#.#",
    "###",
  ], { column: 1, row: 3 }, { gameState });
  const cost = planner.costTo(1, 1);
  assert.ok(Number.isFinite(cost), "shaft top should be reachable via platform climbs");
  const path = planner.buildPath(1, 1);
  assert.ok(path.some((step) => step.kind === EDGE_KIND.PLATFORM));
});

test("platform climb is unavailable with no charges and no cooldown ticking", () => {
  const gameState = { platformCharges: 0, platformCooldown: 0 };
  const { planner } = floodedPlanner([
    "#.#",
    "#.#",
    "#.#",
    "#.#",
    "###",
  ], { column: 1, row: 3 }, { gameState });
  assert.equal(Number.isFinite(planner.costTo(1, 1)), false);
});

test("taints add cost when the route must pass through the tainted cell", () => {
  // Same-row flat jumps (dy=0) never rise into the ceiling row, so a single tainted
  // column can be jumped clean over (max jump span is 3 tiles). Taint three
  // consecutive columns so no single jump (span <= 3) can clear the whole span
  // without landing on at least one tainted cell.
  const map = [
    "##########",
    "..........",
    "##########",
  ];
  const clean = floodedPlanner(map, { column: 0, row: 1 });
  const tainted = floodedPlanner(map, { column: 0, row: 1 });
  tainted.model.addTaint(4, 1, 8);
  tainted.model.addTaint(5, 1, 8);
  tainted.model.addTaint(6, 1, 8);
  tainted.planner.startFlood(0, 1);
  while (!tainted.planner.stepFlood(50)) { /* flood */ }
  assert.ok(Number.isFinite(clean.planner.costTo(9, 1)));
  assert.ok(tainted.planner.costTo(9, 1) > clean.planner.costTo(9, 1) + 7);
});

test("dig-down into a pre-existing shaft lands at the fall landing cell", () => {
  const { planner } = floodedPlanner([
    ".#",
    "D#",
    ".#",
    ".#",
    "##",
  ], { column: 0, row: 0 });
  // digging the dirt at (0,1) opens into an air shaft; the edge must land at (0,3)
  const cost = planner.costTo(0, 3);
  assert.ok(Number.isFinite(cost), "landing cell below the dug hole must be reachable");
  const path = planner.buildPath(0, 3);
  const digStep = path.find((step) => step.kind === EDGE_KIND.DIG);
  assert.ok(digStep);
  assert.equal(digStep.row, 3);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/attractAiPlanner.test.js`
Expected: FAIL — `Cannot find module ... attractAiPlanner.js`

- [ ] **Step 3: Implement `attractAiPlanner.js` (edges + flood + path; goal scoring comes in Task 3)**

```js
import { TILE_SIZE, TILE_TYPES } from "./tile.js";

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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/attractAiPlanner.test.js`
Expected: PASS (10 tests). If the jump test fails, check `#isJumpArcClear` sample tolerance before touching edge generation — the arc must skip the start/end cells.

- [ ] **Step 5: Run the whole suite**

Run: `node --test`
Expected: PASS (all tests from Tasks 1-2)

- [ ] **Step 6: Commit**

```powershell
git add attractAiPlanner.js tests/attractAiPlanner.test.js
git commit -m "feat: add dig-aware time-sliced Dijkstra planner for attract AI"
```

---

### Task 3: Planner — goal scoring and plan selection

**Files:**
- Modify: `attractAiPlanner.js` (add methods to `AttractAiPlanner`)
- Test: `tests/attractAiPlannerGoals.test.js`

**Interfaces:**
- Consumes: flood results from Task 2, `model.getValueTargets()`.
- Produces (used by controller/executor/overlay/trace):
  - `choosePlan({ timeLeft = Infinity }) → plan|null` where **plan** is `{ goal: {column,row,value,kind}, rate, costSeconds, steps, candidates }`; `candidates` is the top-5 `{column,row,value,kind,reachSeconds,rate}` for debugging.
  - The final step of `steps` always mines the goal tile: either the goal cell was dug en route, or a synthetic `{kind:"dig", params:{digColumn,digRow,mineOnly:true}}` step is appended (mine from a stance without entering).

- [ ] **Step 1: Write the failing test `tests/attractAiPlannerGoals.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "./helpers/fakeWorld.js";
import { AttractAiWorldModel } from "../attractAiWorldModel.js";
import { AttractAiPlanner, EDGE_KIND } from "../attractAiPlanner.js";

function plannerFor(map, start) {
  const world = new FakeWorld(map);
  const player = fakePlayer();
  const model = new AttractAiWorldModel({ world, player });
  const planner = new AttractAiPlanner({ model });
  planner.startFlood(start.column, start.row);
  while (!planner.stepFlood(50)) { /* flood */ }
  return { world, model, planner };
}

test("chooses the closer of two equal-value ores", () => {
  const { planner } = plannerFor([
    "o.....o",
    "#######",
  ], { column: 2, row: 0 });
  const plan = planner.choosePlan({});
  assert.ok(plan);
  assert.equal(plan.goal.column, 0);
  assert.ok(plan.candidates.length >= 2);
  assert.ok(plan.candidates[0].rate >= plan.candidates[1].rate);
});

test("prefers high value over slightly closer low value", () => {
  const { planner } = plannerFor([
    "o...g..",
    "#######",
  ], { column: 2, row: 0 });
  // gold (value 14) two tiles away beats coal (value 1) two tiles away
  const plan = planner.choosePlan({});
  assert.equal(plan.goal.column, 4);
});

test("plan ends with a step that mines the goal tile", () => {
  const { planner } = plannerFor([
    "..o",
    "###",
  ], { column: 0, row: 0 });
  const plan = planner.choosePlan({});
  const lastStep = plan.steps[plan.steps.length - 1];
  assert.equal(lastStep.kind, EDGE_KIND.DIG);
  assert.equal(lastStep.params.digColumn, 2);
  assert.equal(lastStep.params.digRow, 0);
});

test("ceiling ore is reachable via a mineOnly stance below it", () => {
  const { planner } = plannerFor([
    "#o#",
    "...",
    "...",
    "###",
  ], { column: 0, row: 2 });
  const plan = planner.choosePlan({});
  assert.ok(plan, "ceiling ore should be minable from the floor below");
  const lastStep = plan.steps[plan.steps.length - 1];
  assert.equal(lastStep.params?.mineOnly, true);
});

test("targets whose cost exceeds remaining time are excluded", () => {
  const { planner } = plannerFor([
    "......o",
    "#######",
  ], { column: 0, row: 0 });
  const plan = planner.choosePlan({ timeLeft: 3.5 }); // reach ~0.96s + dig, buffer 3s excludes it
  assert.equal(plan, null);
});

test("returns null when no value targets remain", () => {
  const { planner } = plannerFor([
    "...",
    "###",
  ], { column: 0, row: 0 });
  assert.equal(planner.choosePlan({}), null);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/attractAiPlannerGoals.test.js`
Expected: FAIL — `planner.choosePlan is not a function`

- [ ] **Step 3: Add goal scoring to `attractAiPlanner.js`**

Add these constants near the top (after the existing ones):

```js
const MIN_GOAL_SECONDS = 0.5;
const GOAL_TIME_BUFFER_SECONDS = 3;
const GOAL_TIME_DISCOUNT_FRACTION = 0.5;
const DEBUG_CANDIDATE_COUNT = 5;
// stance offsets from which an adjacent-but-not-entered tile can be mined
// (all within the 3-tile cursor reach; executor re-validates real reach)
const MINE_STANCE_OFFSETS = Object.freeze([
  { dx: -1, dy: 0 }, { dx: 1, dy: 0 }, { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
  { dx: -1, dy: 1 }, { dx: 1, dy: 1 }, { dx: 0, dy: 2 }, { dx: -1, dy: 2 }, { dx: 1, dy: 2 },
]);
```

Add these methods to `AttractAiPlanner`:

```js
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

    if (Number.isFinite(digSeconds)) {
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

  #buildGoalSteps(candidate) {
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
```

Note: when the goal is dug en route (`stance === null`), the path's own final DIG edge mines it. When the start cell IS the stance (path length 0), the pushed mineOnly step makes `steps.length === 1`, which is valid.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/attractAiPlannerGoals.test.js`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```powershell
git add attractAiPlanner.js tests/attractAiPlannerGoals.test.js
git commit -m "feat: add goal scoring and plan selection to attract AI planner"
```

---

### Task 4: Decision trace ring buffer

**Files:**
- Create: `attractAiTrace.js`
- Test: `tests/attractAiTrace.test.js`

**Interfaces:**
- Consumes: nothing (plain data; `encodeGridRle` reads the world's tile grid).
- Produces (used by controller, sim, viewer):
  - `class AttractAiTrace({ capacity = 10000 })` with `beginShift(meta)`, `advance(dt)`, `record(type, payload)`, `maybeSampleTick(buildPayload)` (throttles to 10 Hz), `toJSON() → {version, shift, events}`.
  - `AttractAiTrace.encodeGridRle(world) → "count:tileId,count:tileId,..."` row-major runs.
  - Event shape: `{t, tick, type, payload}`; `t` is shift-relative seconds.
  - Trace JSON `shift` meta must include: `templateName`, `seed`, `columns`, `rows`, `gridRle`, `tileLegend` (`{[tileId]: {type, label, fill}}`), `timeLeft`.

- [ ] **Step 1: Write the failing test `tests/attractAiTrace.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld } from "./helpers/fakeWorld.js";
import { AttractAiTrace } from "../attractAiTrace.js";

test("records events with shift-relative time and tick", () => {
  const trace = new AttractAiTrace();
  trace.beginShift({ templateName: "t", seed: 1 });
  trace.advance(0.5);
  trace.record("plan", { rate: 2 });
  const json = trace.toJSON();
  assert.equal(json.version, 1);
  assert.equal(json.events.length, 2); // shift-start + plan
  assert.equal(json.events[1].type, "plan");
  assert.ok(Math.abs(json.events[1].t - 0.5) < 1e-6);
  assert.equal(json.events[1].tick, 1);
});

test("ring buffer keeps the newest entries in order", () => {
  const trace = new AttractAiTrace({ capacity: 4 });
  trace.beginShift({});
  for (let i = 0; i < 10; i += 1) {
    trace.advance(0.1);
    trace.record("event", { i });
  }
  const events = trace.toJSON().events;
  assert.equal(events.length, 4);
  assert.deepEqual(events.map((event) => event.payload.i), [6, 7, 8, 9]);
});

test("tick samples throttle to 10 Hz", () => {
  const trace = new AttractAiTrace();
  trace.beginShift({});
  let built = 0;
  for (let i = 0; i < 60; i += 1) {
    trace.advance(1 / 60);
    trace.maybeSampleTick(() => {
      built += 1;
      return { i };
    });
  }
  assert.ok(built >= 10 && built <= 11, `expected ~10 samples, got ${built}`);
});

test("encodeGridRle round-trips a small grid", () => {
  const world = new FakeWorld([
    "##",
    "..",
  ]);
  // stone id is 2, empty id is 0
  assert.equal(AttractAiTrace.encodeGridRle(world), "2:2,2:0");
});

test("beginShift resets time and events", () => {
  const trace = new AttractAiTrace();
  trace.beginShift({});
  trace.advance(5);
  trace.record("event", {});
  trace.beginShift({ templateName: "next" });
  const json = trace.toJSON();
  assert.equal(json.events.length, 1);
  assert.equal(json.events[0].type, "shift-start");
  assert.equal(json.shift.templateName, "next");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/attractAiTrace.test.js`
Expected: FAIL — `Cannot find module ... attractAiTrace.js`

- [ ] **Step 3: Implement `attractAiTrace.js`**

```js
const DEFAULT_CAPACITY = 10000;
const TICK_SAMPLE_INTERVAL_SECONDS = 0.1;

export class AttractAiTrace {
  constructor({ capacity = DEFAULT_CAPACITY } = {}) {
    this.capacity = capacity;
    this.entries = [];
    this.writeIndex = 0;
    this.shift = null;
    this.timeSeconds = 0;
    this.tickCounter = 0;
    this.tickSampleRemaining = 0;
  }

  beginShift(meta = {}) {
    this.entries = [];
    this.writeIndex = 0;
    this.timeSeconds = 0;
    this.tickCounter = 0;
    this.tickSampleRemaining = 0;
    this.shift = { ...meta };
    this.record("shift-start", { templateName: meta.templateName ?? "", seed: meta.seed ?? 0 });
  }

  advance(dt) {
    this.timeSeconds += dt;
    this.tickCounter += 1;
    this.tickSampleRemaining -= dt;
  }

  record(type, payload = {}) {
    const entry = {
      t: Number(this.timeSeconds.toFixed(3)),
      tick: this.tickCounter,
      type,
      payload,
    };
    if (this.entries.length < this.capacity) {
      this.entries.push(entry);
    } else {
      this.entries[this.writeIndex] = entry;
      this.writeIndex = (this.writeIndex + 1) % this.capacity;
    }
  }

  maybeSampleTick(buildPayload) {
    if (this.tickSampleRemaining > 0) {
      return;
    }

    this.tickSampleRemaining += TICK_SAMPLE_INTERVAL_SECONDS;
    this.record("tick", buildPayload());
  }

  toJSON() {
    const events = this.entries.length < this.capacity
      ? this.entries.slice()
      : [...this.entries.slice(this.writeIndex), ...this.entries.slice(0, this.writeIndex)];
    return { version: 1, shift: this.shift, events };
  }

  static encodeGridRle(world) {
    const runs = [];
    let currentId = null;
    let count = 0;
    for (let row = 0; row < world.rows; row += 1) {
      for (let column = 0; column < world.columns; column += 1) {
        const id = world.getTile(column, row)?.definition?.id ?? 0;
        if (id === currentId) {
          count += 1;
        } else {
          if (currentId !== null) {
            runs.push(`${count}:${currentId}`);
          }

          currentId = id;
          count = 1;
        }
      }
    }

    if (currentId !== null) {
      runs.push(`${count}:${currentId}`);
    }

    return runs.join(",");
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/attractAiTrace.test.js`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```powershell
git add attractAiTrace.js tests/attractAiTrace.test.js
git commit -m "feat: add attract AI decision trace ring buffer with RLE grid snapshot"
```

---

### Task 5: Executor — plan following, watchdog, pacing

**Files:**
- Create: `attractAiExecutor.js`
- Test: `tests/attractAiExecutor.test.js`

**Interfaces:**
- Consumes: `AttractAiWorldModel` (Task 1), `EDGE_KIND` + plan object (Tasks 2-3).
- Produces (used by controller, extended in Task 6):
  - `EXEC_STATE = { IDLE, REACT, FOLLOW, DIG, PLATFORM, BOMB_PLACE: "bomb-place", BOMB_RETREAT: "bomb-retreat", COLLECT }` (string values are the lowercase names shown).
  - `DEFAULT_PACING` — one config object holding every demo-feel and watchdog constant.
  - `createAiOutput() → {movementX, actions: Set, pointerWorld, placementAimWorld}` and `resetAiOutput(output)`.
  - `class AttractAiExecutor({ model, getGameState, pacing })` with `setPlan(plan, {reason})`, `update({player, world, dt, output}) → string|null` (a string is a replan request: `"plan-completed"`, `"stuck"`, `"hard-reset"`, `"invalidated"`, `"bomb-detonated"`), fields `plan`, `stepIndex`, `state`, `lastReplanReason`, and `getDebugState()`.

- [ ] **Step 1: Write the failing test `tests/attractAiExecutor.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "./helpers/fakeWorld.js";
import { AttractAiWorldModel } from "../attractAiWorldModel.js";
import { EDGE_KIND } from "../attractAiPlanner.js";
import { AttractAiExecutor, EXEC_STATE, createAiOutput, resetAiOutput } from "../attractAiExecutor.js";

const DT = 1 / 60;

function setup(map, playerOptions, { pacing, gameState } = {}) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  const model = new AttractAiWorldModel({ world, player });
  const executor = new AttractAiExecutor({ model, pacing, getGameState: gameState ? () => gameState : null });
  const output = createAiOutput();
  return { world, player, model, executor, output };
}

function tick(executor, player, world, output, dt = DT) {
  resetAiOutput(output);
  return executor.update({ player, world, dt, output });
}

function makePlan(steps, goal = { column: steps.at(-1).column, row: steps.at(-1).row, value: 1, kind: "coal" }) {
  return { goal, rate: 1, costSeconds: 1, steps, candidates: [] };
}

test("react delay holds still, then walk step steers toward the target", () => {
  const { player, world, executor, output } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0.1 } });
  executor.setPlan(makePlan([{ column: 2, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  assert.equal(executor.state, EXEC_STATE.REACT);
  tick(executor, player, world, output);
  assert.equal(output.movementX, 0);
  for (let i = 0; i < 8; i += 1) {
    tick(executor, player, world, output);
  }
  assert.equal(output.movementX, 1);
  assert.equal(executor.state, EXEC_STATE.FOLLOW);
});

test("dig step within reach aims the pointer and mines", () => {
  const { player, world, executor, output } = setup([
    ".D..",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.DIG,
    seconds: 2,
    params: { digColumn: 1, digRow: 0 },
  }]));
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.DIG);
  assert.ok(output.actions.has("mine"));
  assert.equal(output.movementX, 0);
  assert.ok(Math.abs(output.pointerWorld.x - 48) < 1e-9); // center of column 1
});

test("mineOnly step completes when the tile opens without entering it", () => {
  const { player, world, executor, output } = setup([
    ".o",
    "##",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{
    column: 0,
    row: 0,
    kind: EDGE_KIND.DIG,
    seconds: 2,
    params: { digColumn: 1, digRow: 0, mineOnly: true },
  }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("mine"));
  world.setType(1, 0, "empty");
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "plan-completed");
});

test("jump step holds jump and steers", () => {
  const { player, world, executor, output } = setup([
    "...",
    "..#",
    "###",
  ], { column: 0, row: 1 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{ column: 2, row: 0, kind: EDGE_KIND.JUMP, seconds: 0.7, params: null }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("jump"));
  assert.equal(output.movementX, 1);
});

test("watchdog trips on no progress, taints the step cell, escalates to hard-reset", () => {
  const { player, world, executor, output, model } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0, stuckAfterSeconds: 0.2, hardResetTripCount: 3, hardResetWindowSeconds: 10 } });
  const plan = () => makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]);

  executor.setPlan(plan());
  let reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output); // player never moves
  }
  assert.equal(reason, "stuck");
  assert.ok(model.getTaintPenalty(3, 0) > 0);

  executor.setPlan(plan());
  reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output);
  }
  assert.equal(reason, "stuck");

  executor.setPlan(plan());
  reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output);
  }
  assert.equal(reason, "hard-reset");
});

test("steps complete as the player reaches each cell; finishing returns plan-completed", () => {
  const { player, world, executor, output } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([
    { column: 1, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null },
    { column: 2, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null },
  ]));
  tick(executor, player, world, output);
  assert.equal(executor.stepIndex, 0);
  player.transform.x = 1.5 * 32 - 11; // move center into column 1
  tick(executor, player, world, output);
  assert.equal(executor.stepIndex, 1);
  player.transform.x = 2.5 * 32 - 11;
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "plan-completed");
});

test("a step whose cell became danger invalidates the plan", () => {
  const { player, world, executor, output, model } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  world.setType(3, 0, "magma");
  model.handleTileChanged({ column: 3, row: 0, previousType: "empty", nextType: "magma" });
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "invalidated");
});

test("a walk step whose cell became solid invalidates the plan", () => {
  const { player, world, executor, output } = setup([
    "....",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  executor.setPlan(makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  world.setType(3, 0, "stone"); // terrain resettled into the planned route
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "invalidated");
});

test("dig watchdog trips when tile hp never decreases", () => {
  const { player, world, executor, output, model } = setup([
    ".D..",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0, digStuckAfterSeconds: 0.3 } });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.DIG,
    seconds: 2,
    params: { digColumn: 1, digRow: 0 },
  }]));
  let reason = null;
  for (let i = 0; i < 40 && !reason; i += 1) {
    reason = tick(executor, player, world, output); // nothing ever damages the tile
  }
  assert.equal(reason, "stuck");
  assert.ok(model.getTaintPenalty(1, 0) > 0);
});

test("platform watchdog trips after the placement timeout", () => {
  const gameState = { primaryTool: "platform", platformCharges: 0 };
  const { player, world, executor, output } = setup([
    "#.#",
    "#.#",
    "#.#",
    "###",
  ], { column: 1, row: 2 }, { pacing: { reactionDelaySeconds: 0, platformStuckAfterSeconds: 0.3 }, gameState });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.PLATFORM,
    seconds: 3,
    params: { placeColumn: 1, placeRow: 1, mode: "climb" },
  }]));
  let reason = null;
  for (let i = 0; i < 40 && !reason; i += 1) {
    reason = tick(executor, player, world, output); // no charges -> placement never succeeds
  }
  assert.equal(reason, "stuck");
});

test("dwell holds the same frame a dig completes and setPlan clears stale dwell", () => {
  const { player, world, executor, output } = setup([
    ".D..",
    "####",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0, postBreakDwellSeconds: 0.2 } });
  executor.setPlan(makePlan([
    { column: 1, row: 0, kind: EDGE_KIND.DIG, seconds: 2, params: { digColumn: 1, digRow: 0 } },
    { column: 2, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null },
  ]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("mine"));
  // the dig completes: tile opens and the player is moved into the landing cell
  world.setType(1, 0, "empty");
  player.transform.x = 1.5 * 32 - 11;
  tick(executor, player, world, output);
  assert.equal(output.movementX, 0, "same-frame dwell must suppress driving the next step");
  assert.ok(executor.dwellRemaining > 0);
  // a fresh plan must not inherit the dwell
  executor.setPlan(makePlan([{ column: 3, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  assert.equal(executor.dwellRemaining, 0);
});

test("reactive recovery hops a 1-tile ledge the plan did not encode", () => {
  const { player, world, executor, output } = setup([
    "....",
    "..#.",
    "####",
  ], { column: 1, row: 1 }, { pacing: { reactionDelaySeconds: 0 } });
  // walk step targets (3,1)... which is blocked by the ledge at (2,1); above it (2,0) is open
  executor.setPlan(makePlan([{ column: 3, row: 1, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  assert.equal(output.movementX, 1);
  assert.ok(output.actions.has("jump"), "must hop the unplanned ledge");
});

test("reactive recovery mines through an unplanned blocker when it cannot hop", () => {
  const { player, world, executor, output } = setup([
    "#..#",
    ".D..",
    "####",
  ], { column: 0, row: 1 }, { pacing: { reactionDelaySeconds: 0 } });
  // walk step targets (3,1); dirt at (1,1) blocks; ceiling at (0,0) prevents the hop
  // (hop needs (1,0) and (0,0) open — (0,0) is solid, so hop unavailable; dirt within reach -> mine)
  executor.setPlan(makePlan([{ column: 3, row: 1, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("mine"), "must chew through the blocker");
  assert.equal(output.movementX, 0);
});

test("drop-through step invalidates when the player is not standing on the platform", () => {
  const { player, world, executor, output } = setup([
    ".",
    "#",
    ".",
    "#",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  // player stands on SOLID ground at (0,0), not a platform (row 1 is "#")
  executor.setPlan(makePlan([{
    column: 0,
    row: 2,
    kind: EDGE_KIND.FALL,
    seconds: 0.5,
    params: { dropThroughPlatform: true },
  }]));
  const reason = tick(executor, player, world, output);
  assert.equal(reason, "invalidated");
  assert.equal(output.actions.has("dropPlatform"), false);
});

test("drop-through step drives dropPlatform when the player is actually on the platform", () => {
  const { player, world, executor, output } = setup([
    ".",
    "P",
    ".",
    "#",
  ], { column: 0, row: 0 }, { pacing: { reactionDelaySeconds: 0 } });
  // player stands on a real PLATFORM at (0,0) (row 1 is "P")
  executor.setPlan(makePlan([{
    column: 0,
    row: 2,
    kind: EDGE_KIND.FALL,
    seconds: 0.5,
    params: { dropThroughPlatform: true },
  }]));
  const reason = tick(executor, player, world, output);
  assert.notEqual(reason, "invalidated");
  assert.ok(output.actions.has("dropPlatform"));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/attractAiExecutor.test.js`
Expected: FAIL — `Cannot find module ... attractAiExecutor.js`

- [ ] **Step 3: Implement `attractAiExecutor.js`**

```js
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
    this.recoveryMineTarget = null;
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

  // Bomb tactic and pickup collection are added in the next task.
  #updateBombTactic() {
    return undefined;
  }

  #updateCollect() {
    return false;
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/attractAiExecutor.test.js`
Expected: PASS (13 tests)

- [ ] **Step 5: Commit**

```powershell
git add attractAiExecutor.js tests/attractAiExecutor.test.js
git commit -m "feat: add attract AI executor with step driving, watchdog, pacing"
```

---

### Task 6: Executor — bomb tactic, pickup collection, platform sequencing tests

**Files:**
- Modify: `attractAiExecutor.js` (replace the two stub methods, add helpers)
- Test: `tests/attractAiExecutorTools.test.js`

**Interfaces:**
- Consumes: `gameState` fields `bombUnlockId`, `bombCharges`, `bombs` (array of bomb entities with `.transform.column/.row`), `primaryTool`, `pickups` (production path — the world's own entity registry never receives pickups, so `gameState.pickups` is read first, with `world.getEntities("pickups")` kept only as a standalone-use fallback; entries have `.transform.x/.y/.width`).
- Produces: `update()` may now return `"bomb-detonated"`; `EXEC_STATE.BOMB_PLACE/BOMB_RETREAT/COLLECT` become reachable. No signature changes.

- [ ] **Step 1: Write the failing test `tests/attractAiExecutorTools.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "./helpers/fakeWorld.js";
import { AttractAiWorldModel } from "../attractAiWorldModel.js";
import { EDGE_KIND } from "../attractAiPlanner.js";
import { AttractAiExecutor, EXEC_STATE, createAiOutput, resetAiOutput } from "../attractAiExecutor.js";

const DT = 1 / 60;

function setup(map, playerOptions, { pacing, gameState } = {}) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  const model = new AttractAiWorldModel({ world, player });
  const executor = new AttractAiExecutor({
    model,
    getGameState: gameState ? () => gameState : null,
    pacing: { reactionDelaySeconds: 0, ...pacing },
  });
  const output = createAiOutput();
  return { world, player, model, executor, output };
}

function tick(executor, player, world, output, dt = DT) {
  resetAiOutput(output);
  return executor.update({ player, world, dt, output });
}

function makePlan(steps) {
  const last = steps[steps.length - 1];
  return { goal: { column: last.column, row: last.row, value: 1, kind: "coal" }, rate: 1, costSeconds: 1, steps, candidates: [] };
}

function digStep(column, row, seconds = 3) {
  return { column, row, kind: EDGE_KIND.DIG, seconds, params: { digColumn: column, digRow: row } };
}

test("platform climb: digs blocked cells above, then places, then jumps", () => {
  const gameState = { primaryTool: "platform", platformCharges: 3 };
  const { world, player, executor, output } = setup([
    "#D#",
    "#D#",
    "#.#",
    "###",
  ], { column: 1, row: 2 }, { gameState });
  executor.setPlan(makePlan([{
    column: 1,
    row: 0,
    kind: EDGE_KIND.PLATFORM,
    seconds: 3,
    params: { placeColumn: 1, placeRow: 1, mode: "climb" },
  }]));

  // phase 1: mine the cell that will hold the platform
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.PLATFORM);
  assert.ok(output.actions.has("mine"));
  assert.ok(Math.abs(output.pointerWorld.y - 48) < 1e-9); // row 1 center

  // open both cells, expect a placement attempt
  world.setType(1, 1, "empty");
  world.setType(1, 0, "empty");
  tick(executor, player, world, output);
  assert.ok(output.actions.has("placePlatform"));
  assert.ok(Math.abs(output.placementAimWorld.y - 48) < 1e-9);

  // platform appears -> jump
  world.setType(1, 1, "platform");
  tick(executor, player, world, output);
  assert.ok(output.actions.has("jump"));
});

test("platform placement uses placeBomb action when bomb is primary", () => {
  const gameState = { primaryTool: "bomb", platformCharges: 3 };
  const { world, player, executor, output } = setup([
    "...",
    "...",
    "#..",
  ], { column: 0, row: 1 }, { gameState });
  executor.setPlan(makePlan([{
    column: 1,
    row: 1,
    kind: EDGE_KIND.PLATFORM,
    seconds: 1.5,
    params: { placeColumn: 1, placeRow: 2, mode: "bridge" },
  }]));
  tick(executor, player, world, output);
  assert.ok(output.actions.has("placeBomb"), "platform key is placeBomb when bomb is primary");
});

test("bomb tactic triggers on a long dig run, places, retreats, then requests replan", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 2, bombs: [] };
  const { world, player, executor, output } = setup([
    "..DDD.",
    "######",
  ], { column: 1, row: 0 }, {
    gameState,
    pacing: { bombMinDigSeconds: 4, bombWaitSeconds: 0.2, bombRetreatTiles: 1 },
  });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.BOMB_PLACE);
  assert.ok(output.actions.has("placeBomb"), "platform primary -> bomb key is placeBomb");
  assert.ok(output.placementAimWorld);

  // the bomb system "spawns" a bomb
  gameState.bombs.push({ transform: { column: 1, row: 0 } });
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.BOMB_RETREAT);
  assert.equal(output.movementX, -1, "retreats away from the dig direction");

  let reason = null;
  for (let i = 0; i < 30 && !reason; i += 1) {
    reason = tick(executor, player, world, output);
  }
  assert.equal(reason, "bomb-detonated");
});

test("bomb tactic does not trigger without charges or below the dig threshold", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 0, bombs: [] };
  const { world, player, executor, output } = setup([
    "..DDD.",
    "######",
  ], { column: 1, row: 0 }, { gameState });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.BOMB_PLACE);

  gameState.bombCharges = 2;
  executor.setPlan(makePlan([digStep(2, 0, 1)])); // 1s of digging, under threshold
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.BOMB_PLACE);
});

test("bomb placement aborts after 3 failed attempts and applies the tactic cooldown", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 2, bombs: [] };
  const { world, player, executor, output } = setup([
    "..DDD.",
    "######",
  ], { column: 1, row: 0 }, {
    gameState,
    pacing: { bombMinDigSeconds: 4, bombRetrySeconds: 0.05, bombTacticCooldownSeconds: 3 },
  });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.BOMB_PLACE);
  // no bomb ever appears; run until the tactic gives up
  let sawAbort = false;
  for (let i = 0; i < 60; i += 1) {
    tick(executor, player, world, output);
    if (executor.state !== EXEC_STATE.BOMB_PLACE && executor.state !== EXEC_STATE.BOMB_RETREAT) {
      sawAbort = true;
      break;
    }
  }
  assert.ok(sawAbort, "3 failed placements must abort the bomb tactic");
  assert.equal(executor.bomb, null);
  assert.ok(executor.bombTacticCooldownRemaining > 0, "abort must start the tactic cooldown");
  // cooldown blocks an immediate re-trigger
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.BOMB_PLACE);
});

test("bomb retreat refuses to walk into a danger cell", () => {
  const gameState = { primaryTool: "platform", bombUnlockId: "bomb-1", bombCharges: 2, bombs: [] };
  const { world, player, executor, output } = setup([
    "M.DDD.",
    "######",
  ], { column: 1, row: 0 }, {
    gameState,
    pacing: { bombMinDigSeconds: 4, bombWaitSeconds: 0.5, bombRetreatTiles: 3 },
  });
  executor.setPlan(makePlan([digStep(2, 0), digStep(3, 0), digStep(4, 0)]));
  tick(executor, player, world, output); // triggers BOMB_PLACE
  gameState.bombs.push({ transform: { column: 1, row: 0 } });
  tick(executor, player, world, output); // transitions to BOMB_RETREAT
  assert.equal(executor.state, EXEC_STATE.BOMB_RETREAT);
  // retreat direction is -1 (away from digs) but (0,0) is inside the magma buffer -> must stand still
  assert.equal(output.movementX, 0, "retreat must not step into the danger buffer");
});

test("pickup nearby triggers a collect detour that steers toward it and times out", () => {
  const { world, player, executor, output } = setup([
    "......",
    "######",
  ], { column: 1, row: 0 }, { pacing: { collectTimeoutSeconds: 0.2 } });
  world.entities.pickups = [{ transform: { x: 3 * 32, y: 8, width: 20 } }];
  executor.setPlan(makePlan([{ column: 0, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));

  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT);
  assert.equal(output.movementX, 1);

  let sawFollow = false;
  for (let i = 0; i < 30; i += 1) {
    tick(executor, player, world, output);
    if (executor.state !== EXEC_STATE.COLLECT) {
      sawFollow = true;
      break;
    }
  }
  assert.ok(sawFollow, "collect detour must time out and resume the plan");
});

test("collected pickup ends the detour immediately", () => {
  const { world, player, executor, output } = setup([
    "......",
    "######",
  ], { column: 1, row: 0 });
  const pickup = { transform: { x: 3 * 32, y: 8, width: 20 } };
  world.entities.pickups = [pickup];
  executor.setPlan(makePlan([{ column: 0, row: 0, kind: EDGE_KIND.WALK, seconds: 0.16, params: null }]));
  tick(executor, player, world, output);
  assert.equal(executor.state, EXEC_STATE.COLLECT);
  world.entities.pickups = [];
  tick(executor, player, world, output);
  assert.notEqual(executor.state, EXEC_STATE.COLLECT);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/attractAiExecutorTools.test.js`
Expected: FAIL — bomb/collect assertions fail (stubs return `undefined`/`false`; platform climb test may pass already)

- [ ] **Step 3: Replace the two stubs in `attractAiExecutor.js`**

Replace `#updateBombTactic()` and `#updateCollect()` with:

```js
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
    return null;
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
      return null;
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
      const stillThere = pickups.includes(this.collect.pickup);
      if (!stillThere || this.collect.remaining <= 0) {
        this.collect = null;
        this.state = EXEC_STATE.FOLLOW;
        return false;
      }

      const targetX = this.collect.pickup.transform.x + (this.collect.pickup.transform.width ?? 0) * 0.5;
      const dx = targetX - player.getCenter().x;
      if (Math.abs(dx) > MOVE_DEADZONE_PX) {
        output.movementX = Math.sign(dx);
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

      const pickupX = transform.x + (transform.width ?? 0) * 0.5;
      const dx = Math.abs(pickupX - center.x);
      const dy = Math.abs(transform.y - center.y);
      if (dx > this.pacing.collectRangeTilesX * TILE_SIZE || dy > this.pacing.collectRangeTilesY * TILE_SIZE) {
        continue;
      }

      const column = Math.floor(pickupX / TILE_SIZE);
      const row = Math.floor(transform.y / TILE_SIZE);
      if (this.model.isDanger(column, row)) {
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

    this.collect = { pickup: nearest, remaining: this.pacing.collectTimeoutSeconds };
    this.state = EXEC_STATE.COLLECT;
    const targetX = nearest.transform.x + (nearest.transform.width ?? 0) * 0.5;
    const dx = targetX - center.x;
    if (Math.abs(dx) > MOVE_DEADZONE_PX) {
      output.movementX = Math.sign(dx);
    }

    return true;
  }
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/attractAiExecutorTools.test.js` then `node --test`
Expected: PASS (6 new tests; full suite green)

- [ ] **Step 5: Commit**

```powershell
git add attractAiExecutor.js tests/attractAiExecutorTools.test.js
git commit -m "feat: add bomb tactic and pickup collection to attract AI executor"
```

---

### Task 7: Controller — integration of model, planner, executor, trace

**Files:**
- Create: `attractAiController.js`
- Test: `tests/attractAiController.test.js`

**Interfaces:**
- Consumes: everything from Tasks 1-6.
- Produces (consumed by `player.js`, `playerActionSystem.js`, `attractModeSystem.js`, `main.js`, overlay):
  - `class AttractAiController({ getGameState })` and `createAttractAiController(options)` implementing the full controller contract from Global Constraints.
  - `getDebugSnapshot()` shape (single source of truth for overlay + trace):
    `{ active, state, plan: {goal, rate, costSeconds, stepIndex, steps} | null, candidates, lastReplanReason, watchdog: {stuckSeconds, trips}, floodDone, actionsDown: string[], movementX, pointerWorld, placementAimWorld, isDangerCell(column,row) }`
  - Browser hook: `window.__aiTrace = { get(), download() }`.

- [ ] **Step 1: Write the failing test `tests/attractAiController.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld, fakePlayer } from "./helpers/fakeWorld.js";
import { AttractAiController, createAttractAiController } from "../attractAiController.js";

const DT = 1 / 60;

function setup(map, playerOptions, gameState = { timeLeft: 120 }) {
  const world = new FakeWorld(map);
  const player = fakePlayer(playerOptions);
  const controller = createAttractAiController({ getGameState: () => gameState });
  controller.setSession({ world, template: { name: "Test" }, player });
  return { world, player, controller, gameState };
}

test("controller exposes the npc controller contract", () => {
  const controller = new AttractAiController({});
  for (const method of ["attachPlayer", "setSession", "reset", "update", "isDown", "wasPressed", "wasReleased", "getMovementVector", "getPointerWorld", "getMiningAimWorld", "getPlacementAimWorld", "getDebugSnapshot", "endFrame"]) {
    assert.equal(typeof controller[method], "function", `missing ${method}`);
  }
  assert.equal(controller.kind, "npc");
});

test("plans toward the only ore and emits movement", () => {
  const { world, player, controller } = setup([
    "....o",
    "#####",
  ], { column: 0, row: 0 });
  // several frames: flood completes, plan chosen, react delay elapses
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  assert.equal(controller.getMovementVector().x, 1);
  assert.ok(controller.isDown("right"));
  const snapshot = controller.getDebugSnapshot();
  assert.equal(snapshot.active, true);
  assert.equal(snapshot.plan.goal.column, 4);
});

test("pressed/released edges derive from actionsDown transitions", () => {
  const { world, player, controller } = setup([
    ".o",
    "##",
  ], { column: 0, row: 0 });
  let sawPressed = false;
  for (let i = 0; i < 60; i += 1) {
    controller.update(player, DT, world);
    if (controller.wasPressed("mine")) {
      sawPressed = true;
      break;
    }
    controller.endFrame();
  }
  assert.ok(sawPressed, "mine must register as pressed on its first frame");
});

test("mining the goal triggers a replan and trace records it", () => {
  const { world, player, controller } = setup([
    ".o..o",
    "#####",
  ], { column: 0, row: 0 });
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  world.setType(1, 0, "empty"); // goal mined externally
  for (let i = 0; i < 40; i += 1) {
    controller.update(player, DT, world);
    controller.endFrame();
  }
  const snapshot = controller.getDebugSnapshot();
  assert.equal(snapshot.plan.goal.column, 4, "should retarget the remaining ore");
  const events = controller.trace.toJSON().events;
  assert.ok(events.some((event) => event.type === "plan"));
  assert.ok(events.some((event) => event.type === "replan"));
});

test("reset clears session and snapshot goes inactive", () => {
  const { world, player, controller } = setup([
    ".o",
    "##",
  ], { column: 0, row: 0 });
  controller.update(player, DT, world);
  controller.reset();
  assert.equal(controller.getDebugSnapshot().active, false);
  assert.equal(controller.getMovementVector().x, 0);
  // update after reset must not throw
  controller.update(null, DT, null);
});

test("trace begins a shift with grid snapshot on setSession", () => {
  const { controller } = setup([
    "..",
    "##",
  ], { column: 0, row: 0 });
  const json = controller.trace.toJSON();
  assert.equal(json.shift.columns, 2);
  assert.equal(json.shift.rows, 2);
  assert.ok(json.shift.gridRle.length > 0);
  assert.ok(json.shift.tileLegend);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/attractAiController.test.js`
Expected: FAIL — `Cannot find module ... attractAiController.js`

- [ ] **Step 3: Implement `attractAiController.js`**

```js
import { Vector2d } from "./vector.js";
import { TILE_DEFINITIONS, TILE_SIZE } from "./tile.js";
import { AttractAiWorldModel } from "./attractAiWorldModel.js";
import { AttractAiPlanner } from "./attractAiPlanner.js";
import { AttractAiExecutor, createAiOutput, resetAiOutput } from "./attractAiExecutor.js";
import { AttractAiTrace } from "./attractAiTrace.js";

const FLOOD_BUDGET_MS = 2;
const REFLOOD_INTERVAL_SECONDS = 2.5;
const REPLAN_RATE_ADVANTAGE = 1.25;
const REPLAN_MIN_INTERVAL_SECONDS = 1.5;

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
    this.executor = new AttractAiExecutor({ model: this.model, getGameState: this.getGameState });
    this.refloodRemaining = 0;
    this.replanCooldownRemaining = 0;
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
      this.trace.record("replan", { reason: replanReason });
      this.executor.setPlan(null, { reason: replanReason });
      this.pendingReplanReason = replanReason;
      // Start a fresh flood from the player's current cell immediately, rather than
      // just zeroing refloodRemaining and falling through to #maybeChoosePlan(): that
      // would let plan selection use the PREVIOUS flood (origin up to 2.5s old), so
      // the new plan's step chain would start where the player used to be, causing a
      // backtracking wobble. Starting a fresh flood here makes isFloodDone() go false
      // so plan selection waits the 1-2 frames for current data.
      const center = this.player.getCenter();
      this.planner.startFlood(Math.floor(center.x / TILE_SIZE), Math.floor(center.y / TILE_SIZE));
      this.refloodRemaining = REFLOOD_INTERVAL_SECONDS;
    }

    this.#maybeChoosePlan();

    this.trace.maybeSampleTick(() => {
      const center = this.player.getCenter();
      return {
        x: Math.round(center.x),
        y: Math.round(center.y),
        grounded: Boolean(this.player.motion?.grounded),
        state: this.executor.state,
        stepIndex: this.executor.stepIndex,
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
    if (!this.planner.isFloodDone()) {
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test tests/attractAiController.test.js` then `node --test`
Expected: PASS (6 new tests; full suite green)

- [ ] **Step 5: Commit**

```powershell
git add attractAiController.js tests/attractAiController.test.js
git commit -m "feat: add attract AI controller integrating planner, executor, trace"
```

---

### Task 8: Game wiring — controller swap, tool-input resolver, delete old AI

**Files:**
- Modify: `main.js:31` (import), `main.js:181-183` (controller creation), `main.js:365-387` (system construction)
- Modify: `rendererEntitySubsystem.js:1-7` (imports) and its `AiDebugRenderer` (temporary no-op; full rewrite is Task 9)
- Delete: `attractModePlayerController.js`, `attractModeStateMachine.js`

**Interfaces:**
- Consumes: `createAttractAiController` (Task 7).
- Produces: `toolInputSource` — an input facade passed to `platformPlacementSystem` and `bombSystem` so NPC controllers can place tools. `platformPlacement.js` and `bombSystem.js` themselves stay untouched.

- [ ] **Step 1: Swap the controller import and construction in `main.js`**

Replace line 31:

```js
import { createAttractModeController } from "./attractModePlayerController.js";
```

with:

```js
import { createAttractAiController } from "./attractAiController.js";
```

Replace lines 181-183:

```js
const attractModeController = createAttractModeController({
  getGameState: () => gameState,
});
```

with:

```js
const attractModeController = createAttractAiController({
  getGameState: () => gameState,
});
```

- [ ] **Step 2: Add the tool-input resolver and route both tool systems through it**

In `main.js`, directly above `const platformPlacementSystem = createPlatformPlacementSystem({` (line ~365), insert:

```js
// Tool systems must read from the AI controller when an NPC drives the player,
// and from hardware input otherwise. Same call surface as `input`.
function activeToolInput() {
  return player?.controller?.kind === "npc" ? player.controller : input;
}

const toolInputSource = {
  isDown: (action) => activeToolInput().isDown(action),
  wasPressed: (action) => activeToolInput().wasPressed(action),
  wasReleased: (action) => activeToolInput().wasReleased?.(action) ?? false,
  getPlacementAimWorld: (context) => activeToolInput().getPlacementAimWorld?.(context) ?? null,
};
```

Then change `input: input` (or shorthand `input,`) to `input: toolInputSource,` in **both** the `createPlatformPlacementSystem({...})` and `createBombSystem({...})` option objects.

Note: `player` is declared with `let` later in `main.js`; `activeToolInput` reads it lazily at call time, so the ordering is safe (both systems only call it inside `update()`).

- [ ] **Step 3: Detach the renderer from the deleted module**

In `rendererEntitySubsystem.js`, delete the import of `ATTRACT_PLAN_SCAN_RADIUS_X_TILES` / `ATTRACT_SCAN_RADIUS_X_TILES` from `./attractModePlayerController.js` (lines 2-5). Then replace the entire `AiDebugRenderer` class body with a temporary minimal version (Task 9 rewrites it fully):

```js
class AiDebugRenderer extends EntityTypeRenderer {
  draw(aiDebug, player) {
    if (!aiDebug?.active || !player) {
      return;
    }
    // Rewritten in the overlay task.
  }
}
```

Delete all its old private methods (`#drawClusterScans`, `#drawPath`, `#drawCurrentTarget`, `#drawWaypoints`, `#drawStateLabel`, and any helpers only they used). Keep the class export/wiring untouched.

- [ ] **Step 4: Delete the old AI files**

```powershell
git rm attractModePlayerController.js attractModeStateMachine.js
```

- [ ] **Step 5: Verify no stale references remain**

Run: `Select-String -Path *.js -Pattern "attractModePlayerController|attractModeStateMachine|ATTRACT_SCAN_RADIUS|ATTRACT_PLAN_SCAN"`
Expected: no matches.

Run: `node --test`
Expected: PASS.

- [ ] **Step 6: Smoke-test in the browser**

```powershell
python -m http.server 8000
```

Open `http://localhost:8000/`, wait 5 s on the title screen without touching anything. Expected: attract mode starts, the AI walks/digs toward ore (it will be invisible-debug for now — Task 9 adds the overlay back). Watch the console for errors. Press any key: returns to title.

- [ ] **Step 7: Commit**

```powershell
git add main.js rendererEntitySubsystem.js
git commit -m "feat: wire attract AI controller into game, route tool input through controller, remove old AI"
```

---

### Task 9: Live debug overlay rewrite

**Files:**
- Modify: `rendererEntitySubsystem.js` (the `AiDebugRenderer` class only)

**Interfaces:**
- Consumes: `getDebugSnapshot()` shape from Task 7 (`plan.steps[].kind`, `candidates[].rate`, `watchdog`, `isDangerCell`, ...). `this.ctx`, `this.camera`, `this.viewport` are provided by `EntityTypeRenderer`/`RendererSubsystem` exactly as the old code used them.
- Produces: on-screen overlay when `gameState.aiDebug.visible` (existing `toggleAiDebug` keybinding; wiring in `main.js:1305` already passes the snapshot).

- [ ] **Step 1: Replace the `AiDebugRenderer` class with the full implementation**

```js
const AI_EDGE_COLORS = Object.freeze({
  walk: "#7fd77f",
  fall: "#7fbfff",
  jump: "#ffd77f",
  dig: "#ff9f5f",
  platform: "#df8fff",
});

class AiDebugRenderer extends EntityTypeRenderer {
  draw(aiDebug, player) {
    if (!aiDebug?.active || !player) {
      return;
    }

    this.#drawDanger(aiDebug);
    this.#drawPlan(aiDebug);
    this.#drawCandidates(aiDebug);
    this.#drawAim(aiDebug);
    this.#drawStatus(aiDebug, player);
  }

  #cellScreen(column, row) {
    return {
      x: column * TILE_SIZE - this.camera.x,
      y: row * TILE_SIZE - this.camera.y,
    };
  }

  #drawDanger(aiDebug) {
    if (typeof aiDebug.isDangerCell !== "function") {
      return;
    }

    const startColumn = Math.floor(this.camera.x / TILE_SIZE);
    const endColumn = Math.ceil((this.camera.x + this.viewport.width) / TILE_SIZE);
    const startRow = Math.floor(this.camera.y / TILE_SIZE);
    const endRow = Math.ceil((this.camera.y + this.viewport.height) / TILE_SIZE);
    this.ctx.save();
    this.ctx.fillStyle = "rgba(255, 40, 40, 0.14)";
    for (let row = startRow; row < endRow; row += 1) {
      for (let column = startColumn; column < endColumn; column += 1) {
        if (aiDebug.isDangerCell(column, row)) {
          const point = this.#cellScreen(column, row);
          this.ctx.fillRect(point.x, point.y, TILE_SIZE, TILE_SIZE);
        }
      }
    }
    this.ctx.restore();
  }

  #drawPlan(aiDebug) {
    const plan = aiDebug.plan;
    if (!plan?.steps?.length) {
      return;
    }

    this.ctx.save();
    this.ctx.lineWidth = 2;
    let previous = null;
    for (let index = 0; index < plan.steps.length; index += 1) {
      const step = plan.steps[index];
      const point = this.#cellScreen(step.column, step.row);
      const centerX = point.x + TILE_SIZE * 0.5;
      const centerY = point.y + TILE_SIZE * 0.5;
      const color = AI_EDGE_COLORS[step.kind] ?? "#ffffff";
      const isCurrent = index === plan.stepIndex;

      if (previous) {
        this.ctx.strokeStyle = color;
        this.ctx.globalAlpha = index < plan.stepIndex ? 0.25 : 0.9;
        this.ctx.beginPath();
        this.ctx.moveTo(previous.x, previous.y);
        this.ctx.lineTo(centerX, centerY);
        this.ctx.stroke();
      }

      this.ctx.globalAlpha = index < plan.stepIndex ? 0.25 : 1;
      this.ctx.fillStyle = color;
      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, isCurrent ? 5 : 3, 0, Math.PI * 2);
      this.ctx.fill();
      previous = { x: centerX, y: centerY };
    }

    const goal = this.#cellScreen(plan.goal.column, plan.goal.row);
    this.ctx.globalAlpha = 1;
    this.ctx.strokeStyle = "#ffe14d";
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(goal.x + 2, goal.y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    this.ctx.fillStyle = "#ffe14d";
    this.ctx.font = "10px monospace";
    this.ctx.fillText(`${plan.rate.toFixed(1)} €/s`, goal.x, goal.y - 4);
    this.ctx.restore();
  }

  #drawCandidates(aiDebug) {
    const candidates = aiDebug.candidates ?? [];
    this.ctx.save();
    this.ctx.font = "9px monospace";
    for (let index = 1; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      const point = this.#cellScreen(candidate.column, candidate.row);
      this.ctx.globalAlpha = 0.55;
      this.ctx.strokeStyle = "#9ad1ff";
      this.ctx.strokeRect(point.x + 6, point.y + 6, TILE_SIZE - 12, TILE_SIZE - 12);
      this.ctx.fillStyle = "#9ad1ff";
      this.ctx.fillText(candidate.rate.toFixed(1), point.x + 2, point.y - 2);
    }
    this.ctx.restore();
  }

  #drawAim(aiDebug) {
    this.ctx.save();
    if (aiDebug.pointerWorld) {
      const x = aiDebug.pointerWorld.x - this.camera.x;
      const y = aiDebug.pointerWorld.y - this.camera.y;
      this.ctx.strokeStyle = "#ff6a5f";
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.arc(x, y, 7, 0, Math.PI * 2);
      this.ctx.stroke();
    }

    if (aiDebug.placementAimWorld) {
      const x = aiDebug.placementAimWorld.x - this.camera.x;
      const y = aiDebug.placementAimWorld.y - this.camera.y;
      this.ctx.strokeStyle = "#df8fff";
      this.ctx.lineWidth = 2;
      this.ctx.strokeRect(x - 8, y - 8, 16, 16);
    }
    this.ctx.restore();
  }

  #drawStatus(aiDebug, player) {
    const lines = [
      `AI ${String(aiDebug.state ?? "?").toUpperCase()}  step ${aiDebug.plan ? `${aiDebug.plan.stepIndex + 1}/${aiDebug.plan.steps.length}` : "-"}`,
      `rate ${aiDebug.plan ? aiDebug.plan.rate.toFixed(2) : "-"} €/s  cost ${aiDebug.plan ? aiDebug.plan.costSeconds.toFixed(1) : "-"}s`,
      `replan: ${aiDebug.lastReplanReason ?? "-"}  flood: ${aiDebug.floodDone ? "done" : "..."}`,
      `stuck ${aiDebug.watchdog ? aiDebug.watchdog.stuckSeconds.toFixed(2) : "0"}s  trips ${aiDebug.watchdog?.trips ?? 0}`,
      `in: [${(aiDebug.actionsDown ?? []).join(" ")}] mov ${aiDebug.movementX ?? 0}`,
    ];

    this.ctx.save();
    this.ctx.font = "11px monospace";
    const width = 250;
    const x = 8;
    let y = 64;
    this.ctx.fillStyle = "rgba(10, 12, 20, 0.72)";
    this.ctx.fillRect(x - 4, y - 12, width, lines.length * 14 + 8);
    this.ctx.fillStyle = "#d8f0ff";
    for (const line of lines) {
      this.ctx.fillText(line, x, y);
      y += 14;
    }
    this.ctx.restore();
  }
}
```

`TILE_SIZE` is already imported in this file. No other class in the file changes.

- [ ] **Step 2: Verify visually**

Serve (`python -m http.server 8000`), idle into attract mode, press the `toggleAiDebug` key (check `inputMethod.js` `DEFAULT_BINDINGS` for the binding — search `toggleAiDebug`). Expected: colored path polyline, gold goal box with €/s, dim blue candidate boxes, red danger tint near magma, status block top-left updating live.

- [ ] **Step 3: Run the suite (no regressions)**

Run: `node --test`
Expected: PASS.

- [ ] **Step 4: Commit**

```powershell
git add rendererEntitySubsystem.js
git commit -m "feat: rewrite AI debug overlay for planner snapshot"
```

---

### Task 10: Headless sim harness

**Files:**
- Create: `attractTemplates.js` (templates extracted so Node never imports DOM-touching modules)
- Modify: `attractModeSystem.js` (import templates from the new file)
- Create: `tools/ai-sim.js`

**Interfaces:**
- Consumes: real `World`, `Player`, `KinematicsSystem`, `createPlatformPlacementSystem`, `createBombSystem`, `createAttractAiController`, `getToolDefinition`, `ITEM_DEFINITIONS`.
- Produces: `node tools/ai-sim.js [--shifts N] [--seed S] [--template <name>] [--duration secs] [--trace path.json]` — exit 0 with a summary, exit 1 if any invariant fails. Trace JSON is viewer-compatible.

- [ ] **Step 1: Extract templates**

Create `attractTemplates.js` containing the entire `ATTRACT_TEMPLATES` array currently at `attractModeSystem.js:17-115`, verbatim, with `export`:

```js
import { BOMB_UNLOCK_ROOT_ID } from "./tools.js";

export const ATTRACT_TEMPLATES = Object.freeze([
  // ... the three frozen template objects copied EXACTLY from attractModeSystem.js:17-115 ...
]);
```

In `attractModeSystem.js`: delete the `ATTRACT_TEMPLATES` const and add `import { ATTRACT_TEMPLATES } from "./attractTemplates.js";`. Keep the `BOMB_UNLOCK_ROOT_ID` import there only if still referenced elsewhere in the file (it is — `applyAttractProgress` uses it).

Verify: `node -e "const m = await import('./attractTemplates.js'); console.log(m.ATTRACT_TEMPLATES.length)"`
Expected: `3`

- [ ] **Step 2: Implement `tools/ai-sim.js`**

```js
import fs from "node:fs";
import { World } from "../world.js";
import { Player } from "../player.js";
import { KinematicsSystem } from "../kinematicsSystem.js";
import { TILE_TYPES } from "../tile.js";
import { ITEM_DEFINITIONS } from "../inventory.js";
import { getToolDefinition } from "../tools.js";
import { createPlatformPlacementSystem } from "../platformPlacement.js";
import { createBombSystem } from "../bombSystem.js";
import { createAttractAiController } from "../attractAiController.js";
import { ATTRACT_TEMPLATES } from "../attractTemplates.js";

const PLATFORM_COOLDOWN_SECONDS = 3;
const DT = 1 / 60;
const STUCK_WINDOW_SECONDS = 5;
const STUCK_MOVEMENT_MIN_PX = 8;
const MAX_HARD_RESETS = 2;

function parseArgs(argv) {
  const args = { shifts: 3, seed: 1000, template: null, duration: 180, trace: null };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === "--shifts") args.shifts = Number(value);
    if (key === "--seed") args.seed = Number(value);
    if (key === "--template") args.template = value;
    if (key === "--duration") args.duration = Number(value);
    if (key === "--trace") args.trace = value;
    if (["--shifts", "--seed", "--template", "--duration", "--trace"].includes(key)) i += 1;
  }
  return args;
}

function getSimPlatformCapacity(template) {
  return getToolDefinition(template.platformUpgradeId)?.platformCapacity ?? 2;
}

function getSimPlatformCooldownDuration(gameState) {
  return PLATFORM_COOLDOWN_SECONDS / (1 + (gameState.playerBonuses.platformCooldown ?? 0));
}

function createSimGameState(template) {
  const bombUnlocked = Boolean(template.bombUnlockId);
  return {
    phase: "playing",
    primaryTool: bombUnlocked ? (template.primaryTool ?? "platform") : "platform",
    bombUnlockId: template.bombUnlockId ?? null,
    bombTypeUpgradeId: template.bombTypeUpgradeId ?? null,
    bombCapacityUpgradeId: template.bombCapacityUpgradeId ?? null,
    platformUpgradeId: template.platformUpgradeId ?? null,
    platformCharges: getSimPlatformCapacity(template),
    platformCooldown: 0,
    bombCharges: 0,
    bombCooldown: 0,
    bombs: [],
    pickups: [],
    hoverTarget: null,
    timeLeft: 0,
    aiDebug: { visible: false },
    attractMode: { active: true },
    playerBonuses: {
      moveSpeed: 0, jumpPower: 0, swingRate: 0, platformCooldown: 0, bombDamage: 0,
      bombRestock: 0, pickupMagnetism: 0, luck: 0, mastery: 0, toolDamage: 0,
      ...template.bonuses,
    },
  };
}

function runShift({ template, seed, durationSeconds, tracePath }) {
  const kinematicsSystem = new KinematicsSystem();
  const world = new World({ seed, kinematicsSystem });
  const gameState = createSimGameState(template);
  const controller = createAttractAiController({ getGameState: () => gameState });
  const tool = getToolDefinition(template.equippedToolId);
  const player = new Player({
    ...world.getSpawnPosition(),
    miningPower: tool?.miningPower ?? 60,
    bonuses: gameState.playerBonuses,
    kinematicsSystem,
    controller,
  });
  player.setController(controller);
  controller.setSession({ world, template, player });

  const platformCapacity = getSimPlatformCapacity(template);
  const getPlatformCapacity = () => platformCapacity;
  const getPlatformCooldownDuration = () => getSimPlatformCooldownDuration(gameState);

  const audio = { playSound() {}, playPlayerDeath() {} };
  let earnings = 0;
  let brokeTileThisFrame = false;
  const onBrokenTileResult = (result) => {
    brokeTileThisFrame = true;
    if (result?.resource) {
      earnings += (ITEM_DEFINITIONS[result.resource]?.value ?? 0) * (result.dropCount ?? 1);
    }
  };

  const platformSystem = createPlatformPlacementSystem({
    gameState,
    input: controller,
    renderer: {},
    audio,
    getPlayer: () => player,
    getWorld: () => world,
    getPlatformCapacity,
    getPlatformCooldownDuration,
  });

  const bombSystem = createBombSystem({
    gameState,
    input: controller,
    renderer: { markTerrainDirty() {} },
    audio,
    getPlayer: () => player,
    getWorld: () => world,
    floatingTextSystem: { spawnCombatText() {} },
    particleSystem: { spawnExplosionBurst() {} },
    onBrokenTileResult,
    kinematicsSystem,
  });
  gameState.bombCharges = bombSystem.getCapacity();

  const violations = [];
  const totalSteps = Math.ceil(durationSeconds / DT);
  let secondsSinceProgress = 0;
  let progressAnchorX = player.getCenter().x;
  let progressAnchorY = player.getCenter().y;

  for (let step = 0; step < totalSteps; step += 1) {
    const t = step * DT;
    brokeTileThisFrame = false;
    gameState.timeLeft = durationSeconds - t;
    gameState.platformCooldown = Math.max(0, gameState.platformCooldown - DT);
    if (gameState.platformCharges < platformCapacity && gameState.platformCooldown <= 0) {
      gameState.platformCharges += 1;
      if (gameState.platformCharges < platformCapacity) {
        gameState.platformCooldown = getPlatformCooldownDuration();
      }
    }

    player.update(DT, world);
    world.updateFallingDebris(DT);
    platformSystem.update();
    bombSystem.update(DT);

    if (controller.isDown("mine")) {
      const result = player.mine(DT, world);
      if (result.broken) {
        onBrokenTileResult(result);
      }
    }

    if (player.touchesTileType(world, TILE_TYPES.MAGMA, 0)) {
      violations.push(`touched magma at t=${t.toFixed(1)}s`);
      break;
    }

    const center = player.getCenter();
    const movedPx = Math.abs(center.x - progressAnchorX) + Math.abs(center.y - progressAnchorY);
    if (movedPx >= STUCK_MOVEMENT_MIN_PX || brokeTileThisFrame) {
      secondsSinceProgress = 0;
      progressAnchorX = center.x;
      progressAnchorY = center.y;
    } else {
      secondsSinceProgress += DT;
    }

    if (secondsSinceProgress >= STUCK_WINDOW_SECONDS && controller.executor?.plan) {
      violations.push(`stuck for ${STUCK_WINDOW_SECONDS}s around t=${t.toFixed(1)}s`);
      secondsSinceProgress = 0;
    }

    controller.endFrame();
  }

  const events = controller.trace.toJSON().events;
  const hardResets = events.filter((event) => event.type === "replan" && event.payload.reason === "hard-reset").length;
  if (hardResets > MAX_HARD_RESETS) {
    violations.push(`${hardResets} hard resets (max ${MAX_HARD_RESETS})`);
  }

  if (tracePath) {
    fs.writeFileSync(tracePath, JSON.stringify(controller.trace.toJSON()));
  }

  return { earnings, violations, hardResets };
}

const args = parseArgs(process.argv.slice(2));
const templates = args.template
  ? ATTRACT_TEMPLATES.filter((template) => template.name.toLowerCase().includes(args.template.toLowerCase()))
  : ATTRACT_TEMPLATES;

if (templates.length === 0) {
  console.error(`No template matches "${args.template}". Available: ${ATTRACT_TEMPLATES.map((t) => t.name).join(", ")}`);
  process.exit(2);
}

let anyViolation = false;
for (let shift = 0; shift < args.shifts; shift += 1) {
  const template = templates[shift % templates.length];
  const seed = args.seed + shift;
  const tracePath = args.trace ? args.trace.replace(/\.json$/i, `-${shift}.json`) : null;
  const startedAt = performance.now();
  const result = runShift({ template, seed, durationSeconds: args.duration, tracePath });
  const wallMs = Math.round(performance.now() - startedAt);
  const status = result.violations.length === 0 ? "OK " : "FAIL";
  console.log(`[${status}] shift ${shift} template="${template.name}" seed=${seed} earnings=${result.earnings}€ hardResets=${result.hardResets} wall=${wallMs}ms`);
  for (const violation of result.violations) {
    console.log(`       - ${violation}`);
    anyViolation = true;
  }
}

process.exit(anyViolation ? 1 : 0);
```

- [ ] **Step 3: Run it**

Run: `node tools/ai-sim.js --shifts 3 --seed 1234 --duration 120`
Expected: three `[OK]` lines with nonzero earnings and wall time well under real time. If `[FAIL]` lines appear, export the failing seed's trace (`--shifts 1 --seed <failing> --trace scratch-trace.json`) and debug with the viewer (Task 11) — do not loosen the invariants.

If import fails with a DOM error (e.g. `document is not defined`), find which module in the chain touches DOM at top level and report it — the design expects the world/player/tool chain to be DOM-free.

- [ ] **Step 4: Run the whole suite**

Run: `node --test`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add attractTemplates.js attractModeSystem.js tools/ai-sim.js
git commit -m "feat: add headless attract AI sim harness with invariant checks"
```

---

### Task 11: Trace viewer

**Files:**
- Create: `tools/ai-trace-viewer.html`

**Interfaces:**
- Consumes: trace JSON (`{version, shift: {columns, rows, gridRle, tileLegend, templateName, seed}, events: [{t, tick, type, payload}]}`) with event types `shift-start`, `tick`, `plan`, `replan`, `tile`.
- Produces: a single self-contained HTML file (inline CSS/JS, zero external requests) opened from disk.

- [ ] **Step 1: Create `tools/ai-trace-viewer.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Pocket Miner AI Trace Viewer</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font: 13px/1.4 ui-monospace, monospace; background: #10131c; color: #d8e0f0; display: grid; grid-template-columns: 1fr 340px; grid-template-rows: auto auto 1fr; gap: 8px; padding: 8px; height: 100vh; box-sizing: border-box; }
  #drop { grid-column: 1 / 3; border: 1px dashed #46506a; border-radius: 6px; padding: 10px; text-align: center; }
  #drop.small { padding: 4px; font-size: 11px; }
  #scrub-row { grid-column: 1 / 3; display: flex; gap: 10px; align-items: center; }
  #scrub { flex: 1; }
  #map-wrap { overflow: auto; border: 1px solid #2a3145; border-radius: 6px; background: #05070c; }
  canvas { image-rendering: pixelated; display: block; }
  #side { overflow: auto; border: 1px solid #2a3145; border-radius: 6px; padding: 8px; }
  #info { white-space: pre; color: #9ad1ff; margin-bottom: 8px; }
  .event { padding: 2px 4px; border-radius: 3px; cursor: pointer; }
  .event:hover { background: #232a3d; }
  .event.sel { background: #34405e; }
  .event .t { color: #7fd77f; }
  .event.plan .type { color: #ffd77f; }
  .event.replan .type { color: #ff9f5f; }
  .event.tile .type { color: #7fbfff; }
</style>
</head>
<body>
<div id="drop">Drop a trace JSON here, or <input type="file" id="file" accept=".json"></div>
<div id="scrub-row">
  <input type="range" id="scrub" min="0" max="0" step="0.05" value="0" disabled>
  <span id="scrub-label">t = 0.0s</span>
</div>
<div id="map-wrap"><canvas id="map" width="10" height="10"></canvas></div>
<div id="side"><div id="info">No trace loaded.</div><div id="events"></div></div>
<script>
"use strict";
const SCALE = 4;
let trace = null;
let grid = null;           // Uint16Array of tile ids (initial state)
let tileEvents = [];       // sorted "tile" events
let tickEvents = [];       // sorted "tick" events
let planEvents = [];       // sorted "plan" events
let listedEvents = [];     // plan/replan/tile/shift-start for the side list

const mapCanvas = document.getElementById("map");
const ctx = mapCanvas.getContext("2d");
const scrub = document.getElementById("scrub");
const scrubLabel = document.getElementById("scrub-label");
const infoEl = document.getElementById("info");
const eventsEl = document.getElementById("events");
const dropEl = document.getElementById("drop");

document.getElementById("file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) loadFile(file);
});
dropEl.addEventListener("dragover", (event) => event.preventDefault());
dropEl.addEventListener("drop", (event) => {
  event.preventDefault();
  const file = event.dataTransfer.files[0];
  if (file) loadFile(file);
});

function loadFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      load(JSON.parse(reader.result));
    } catch (error) {
      infoEl.textContent = "Failed to parse: " + error.message;
    }
  };
  reader.readAsText(file);
}

function decodeRle(rle, size) {
  const out = new Uint16Array(size);
  let index = 0;
  for (const run of rle.split(",")) {
    const [count, id] = run.split(":").map(Number);
    out.fill(id, index, index + count);
    index += count;
  }
  return out;
}

function load(json) {
  trace = json;
  const { columns, rows, gridRle } = json.shift;
  grid = decodeRle(gridRle, columns * rows);
  tileEvents = json.events.filter((e) => e.type === "tile");
  tickEvents = json.events.filter((e) => e.type === "tick");
  planEvents = json.events.filter((e) => e.type === "plan");
  listedEvents = json.events.filter((e) => e.type !== "tick");
  const lastT = json.events.length ? json.events[json.events.length - 1].t : 0;
  scrub.max = String(Math.ceil(lastT * 20) / 20);
  scrub.value = "0";
  scrub.disabled = false;
  mapCanvas.width = columns * SCALE;
  mapCanvas.height = rows * SCALE;
  dropEl.classList.add("small");
  dropEl.firstChild.textContent = `${json.shift.templateName ?? "?"} seed=${json.shift.seed} — drop another file to replace. `;
  renderEventList();
  render(0);
}

scrub.addEventListener("input", () => render(Number(scrub.value)));

function lastBefore(list, t) {
  let result = null;
  for (const entry of list) {
    if (entry.t > t) break;
    result = entry;
  }
  return result;
}

function render(t) {
  scrubLabel.textContent = `t = ${t.toFixed(2)}s`;
  const { columns, rows, tileLegend } = trace.shift;

  // terrain: initial grid + tile events up to t
  const current = grid.slice();
  for (const event of tileEvents) {
    if (event.t > t) break;
    current[event.payload.row * columns + event.payload.column] = event.payload.nextTypeId;
  }

  ctx.fillStyle = "#05070c";
  ctx.fillRect(0, 0, mapCanvas.width, mapCanvas.height);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const id = current[row * columns + column];
      if (id === 0) continue;
      ctx.fillStyle = tileLegend?.[id]?.fill ?? "#666";
      ctx.fillRect(column * SCALE, row * SCALE, SCALE, SCALE);
    }
  }

  // player trail up to t
  ctx.strokeStyle = "#ffffff";
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  let started = false;
  for (const tick of tickEvents) {
    if (tick.t > t) break;
    const x = tick.payload.x / 32 * SCALE;
    const y = tick.payload.y / 32 * SCALE;
    if (!started) { ctx.moveTo(x, y); started = true; } else { ctx.lineTo(x, y); }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // active plan at t
  const plan = lastBefore(planEvents, t);
  if (plan?.payload.goal) {
    ctx.strokeStyle = "#ffe14d";
    ctx.lineWidth = 2;
    ctx.strokeRect(plan.payload.goal.column * SCALE - 2, plan.payload.goal.row * SCALE - 2, SCALE + 4, SCALE + 4);
    ctx.lineWidth = 1;
  }

  // player position at t
  const tick = lastBefore(tickEvents, t);
  if (tick) {
    ctx.fillStyle = "#ff6a5f";
    ctx.beginPath();
    ctx.arc(tick.payload.x / 32 * SCALE, tick.payload.y / 32 * SCALE, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  infoEl.textContent = [
    `t=${t.toFixed(2)}s tick=${tick?.tick ?? "-"}`,
    `pos=${tick ? `${Math.round(tick.payload.x / 32)},${Math.round(tick.payload.y / 32)}` : "-"} state=${tick?.payload.state ?? "-"}`,
    `actions=[${(tick?.payload.actions ?? []).join(" ")}] mov=${tick?.payload.movementX ?? 0}`,
    plan ? `plan: goal ${plan.payload.goal.column},${plan.payload.goal.row} rate=${plan.payload.rate} cost=${plan.payload.costSeconds}s (${plan.payload.reason})` : "plan: none",
  ].join("\n");

  for (const el of eventsEl.children) {
    el.classList.toggle("sel", Number(el.dataset.t) <= t && (!el.nextElementSibling || Number(el.nextElementSibling.dataset.t) > t));
  }
}

function renderEventList() {
  eventsEl.innerHTML = "";
  for (const event of listedEvents) {
    const div = document.createElement("div");
    div.className = `event ${event.type}`;
    div.dataset.t = String(event.t);
    let detail = "";
    if (event.type === "plan") detail = `goal ${event.payload.goal.column},${event.payload.goal.row} rate=${event.payload.rate} (${event.payload.reason})`;
    if (event.type === "replan") detail = event.payload.reason;
    if (event.type === "tile") detail = `${event.payload.column},${event.payload.row} -> ${event.payload.nextTypeId}`;
    if (event.type === "shift-start") detail = event.payload.templateName ?? "";
    const timeSpan = document.createElement("span");
    timeSpan.className = "t";
    timeSpan.textContent = `${event.t.toFixed(2)}s`;
    const typeSpan = document.createElement("span");
    typeSpan.className = "type";
    typeSpan.textContent = event.type;
    div.append(timeSpan, " ", typeSpan, " ", detail);
    div.addEventListener("click", () => {
      scrub.value = String(event.t);
      render(event.t);
    });
    eventsEl.appendChild(div);
  }
}
</script>
</body>
</html>
```

- [ ] **Step 2: Verify with a sim trace**

Run: `node tools/ai-sim.js --shifts 1 --seed 1234 --duration 60 --trace scratch-trace.json`
Open `tools/ai-trace-viewer.html` in a browser (double-click works — no fetches needed), drop `scratch-trace-0.json` on it.
Expected: minimap of the world renders; scrubbing moves the red player dot along its white trail, terrain holes appear as tiles get mined, gold box tracks the active goal, event list scrolls/click-jumps. Delete `scratch-trace-0.json` afterwards (do not commit it).

- [ ] **Step 3: Commit**

```powershell
git add tools/ai-trace-viewer.html
git commit -m "feat: add offline AI trace viewer"
```

---

### Task 12: Trace download button, README, final verification

**Files:**
- Modify: `main.js` (trace download button)
- Modify: `README.md` (debug facilities section)

- [ ] **Step 1: Add the trace download button**

In `main.js`, near the other top-level DOM setup (after the `attractModeSystem` construction is fine), add:

```js
const aiTraceButton = document.createElement("button");
aiTraceButton.id = "ai-trace-download";
aiTraceButton.textContent = "Save AI trace";
aiTraceButton.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:40;display:none;";
aiTraceButton.addEventListener("click", () => window.__aiTrace?.download());
document.body.appendChild(aiTraceButton);
```

In the `render()` function (`main.js:1302`), add one line before `renderer.render({...})`:

```js
  aiTraceButton.style.display = gameState.aiDebug.visible ? "block" : "none";
```

- [ ] **Step 2: Document the debug facilities in `README.md`**

Add this section after "Optional Cheats":

```markdown
## Attract Mode AI Debugging

The attract mode player is driven by a planning AI (`attractAiController.js`).

- Press the AI debug key (see `toggleAiDebug` in `inputMethod.js`) during attract
  mode to show the live overlay: the planned route color-coded by edge kind,
  candidate goals with €/s rates, the danger field, and executor status.
- While the overlay is visible, a "Save AI trace" button appears (also
  `window.__aiTrace.download()` in the console). The JSON trace records the
  initial terrain, every planning decision with alternatives, replan reasons,
  and 10 Hz movement samples.
- Open `tools/ai-trace-viewer.html` in any browser and drop a trace on it to
  scrub through the shift on a reconstructed minimap.
- `node tools/ai-sim.js --shifts 5` runs full headless shifts and fails on
  invariant violations (magma touch, stuck episodes, excessive hard resets).
  Add `--trace out.json` to inspect a run in the viewer.
```

- [ ] **Step 3: Full verification pass**

1. `node --test` → all green.
2. `node tools/ai-sim.js --shifts 6 --seed 42 --duration 180` → all `[OK]`, earnings > 0 on every shift.
3. Serve the game, idle into attract mode, watch two full shift transitions with the overlay on. Confirm: AI digs toward ore, collects drops, places platforms to climb, uses bombs on the bomb-equipped templates, never enters magma, banner + "press any button" exit still work, trace button downloads a file the viewer can open.
4. Confirm normal human play is unaffected (start a run, mine, place a platform, pause).

- [ ] **Step 4: Commit**

```powershell
git add main.js README.md
git commit -m "feat: add AI trace download button and document AI debug facilities"
```

---

## Post-Merge Addendum (2026-07-11)

The code blocks above reflect the implementation as merged. One post-merge fix
round changed behavior beyond these blocks — the source files are
authoritative for:

- **Collect detour failure memory** (`attractAiExecutor.js`): pickups are
  blacklisted for `collectBlacklistSeconds` (10 s) when a detour times out or
  makes no approach progress for `collectStuckAfterSeconds` (0.5 s); the scan
  also skips pickups whose cell is not open. Root cause: drops tossed into
  walled-off pockets (which debris overlays paint to look solid) caused an
  infinite re-lock loop — the player pinned against a wall, landing one
  pickaxe swing per detour cycle.
- **Pickups as planner goals** (`attractAiPlanner.js` `choosePlan`): stranded
  drops (valued at `physics.massValue`) become `kind: "pickup"` goals reached
  via normal dig-aware pathing, so walled-off drops get dug out.
- **Trace enrichment**: new events `exec-state`, `collect-start`,
  `collect-end` (executor → controller `onEvent` hook); tick samples carry
  `step` and `pointer`. The viewer renders the new events and fields.
- **Sim pickups** (`tools/ai-sim.js`): static pickups spawn on broken ore and
  collect by proximity, so COLLECT and pickup-goals are exercised headlessly.

## Plan Self-Review Notes

- **Spec coverage:** world model (T1), planner+scoring (T2-3), trace (T4), executor+watchdog+pacing (T5), platforms/bombs/collect (T6), controller+hysteresis+window hook (T7), input routing + old-code removal (T8), overlay (T9), sim harness + invariants (T10), viewer (T11), export button + docs + end-to-end verification (T12).
- **Known simplifications vs. spec (intentional):** bombable segments are detected by the executor at runtime instead of planner tagging (same observable behavior, less coupling); sim uses fixed platform capacity/cooldown constants rather than reading tool definitions.
- **Type consistency spot-checks:** plan object `{goal, rate, costSeconds, steps, candidates}` is produced in T3 and consumed with those exact names in T5/T7/T9/T11; step params names (`digColumn`, `digRow`, `mineOnly`, `placeColumn`, `placeRow`, `mode`, `dropThroughPlatform`) match between T2/T3 producers and T5/T6 consumers; trace event names (`shift-start`, `tick`, `plan`, `replan`, `tile`) match between T7 producer and T10/T11 consumers.
- Spec's idle pointer-drift humanization intentionally descoped.

