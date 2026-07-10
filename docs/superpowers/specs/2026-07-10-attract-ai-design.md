# Attract Mode AI — Design Spec

Date: 2026-07-10
Status: Approved for implementation planning

## Goal

Replace the attract mode CPU player with a dig-aware planning AI that plays a
convincing, competent demo of Pocket Miner: it moves purposefully, mines the
most valuable ore it can reach per unit time, collects the drops, uses
platforms and bombs, never plans into magma, and never wedges itself into an
unrecoverable spot. It must be debuggable live (in-game overlay) and after the
fact (exported decision trace + standalone viewer), and verifiable headlessly
(scripted simulation of full shifts).

Priorities, in order: (1) robustness — never stuck, never dies to magma;
(2) demo feel — reads as a competent human player; (3) earnings per shift.

## Why the old implementation failed

The previous AI (`attractModeStateMachine.js`) pathfound with A* over
*already-open standable tiles* (walk/jump/drop edges only). At shift start a
fresh world has almost no open tunnels, so pathfinding nearly always failed,
dropping into a "walk at nearest cluster and mine whatever blocks you"
fallback. That reactive fallback stalled, oscillated, and could not reach
anything non-trivial. The architecture — not a bug — was the problem: in a
game whose core verb is digging, the terrain must be part of the search
space, not an obstacle to it.

## Core idea

One planning graph where every edge cost is measured in **seconds**:

- Moving through open space costs travel time.
- Digging through a solid mineable tile costs its mining time
  (`ceil(hp / swingDamage) × swingInterval`, from live player stats).
- Placing a platform costs a small base plus a scarcity penalty.
- Magma tiles and a 1-tile buffer around them cost infinity.

A single time-sliced Dijkstra flood from the player's cell yields the true
cost-in-seconds to reach every tile in the world. Ore targets are scored as
`expected drop value / (reach seconds + dig seconds)` — €/second — and the
best rate wins. Hard-to-reach veins, corner avoidance, and magma safety all
fall out of the cost model instead of needing special-case rules.

## Scope

### In scope

- Full replacement of the attract AI brain (planner + executor + world model).
- Platform placement and bomb usage by the AI.
- Input routing fix so `platformPlacementSystem` and `bombSystem` read from
  the active player's controller instead of raw hardware input.
- Live debug overlay (rewrite of the existing one).
- Decision trace ring buffer, JSON export, and a standalone HTML viewer.
- Headless simulation harness and unit tests for the pure planner parts.

### Out of scope

- Any change to human-player controls, physics, world generation, or balance.
- Store purchasing decisions between attract shifts (templates already define
  loadouts; `attractModeSystem` shift-cycling stays as is).
- Deterministic full-game replay (the trace records what happened; it does not
  re-simulate).

## Module layout

Flat files, matching repo convention. Each unit has one purpose and a small
interface; the controller is the only piece the rest of the game touches.

| Module | Purpose | Depends on |
|---|---|---|
| `attractAiController.js` | Implements the existing player-controller interface (`isDown`, `wasPressed`, `wasReleased`, `getMovementVector`, `getPointerWorld`, `getMiningAimWorld`, `getPlacementAimWorld`, `attachPlayer`, `setSession`, `reset`, `update`, `endFrame`, `getDebugSnapshot`). Owns and sequences the world model, planner, executor, and trace. Replaces `attractModePlayerController.js`. | all below |
| `attractAiWorldModel.js` | The AI's view of the map: passability, per-tile dig cost, magma danger field, live registry of value tiles (ore + chests), edge taints. Built once per shift, updated incrementally from `world.onTileChanged`. | `world.js` (read-only), `tile.js`, `inventory.js` |
| `attractAiPlanner.js` | Time-sliced Dijkstra flood, goal scoring, plan construction. Output: a plan object (goal, rate, step list, cost breakdown, alternatives considered). | world model |
| `attractAiExecutor.js` | Turns the current plan into per-frame controller outputs. Micro-states, reactive drop collection, stuck watchdog, humanization pacing. | world model, plan object |
| `attractAiTrace.js` | Ring buffer of decisions/events/tick samples; JSON export. | none (plain data) |
| `tools/ai-trace-viewer.html` | Self-contained offline viewer for exported traces. | none (single file, no CDN) |
| `tools/ai-sim.js` | Headless Node harness: runs full shifts with the real world + physics + AI, asserts invariants, emits traces. | game modules (DOM-free path) |

Also touched: `rendererEntitySubsystem.js` (overlay rewrite),
`platformPlacement.js` + `bombSystem.js` (input source resolver),
`main.js` (wiring), `attractModeSystem.js` (unchanged behavior; minor wiring
only if needed). Deleted: `attractModeStateMachine.js`.

## World model

- Grid mirror of `world` at tile granularity. The player (22×28 px) fits in
  one 32 px tile, so clearance is a single cell.
- Per cell: `passable` (open, non-magma), `diggable` (solid + mineable +
  not magma), `digSeconds` (from tile hp and live player stats; recomputed
  when stats change, i.e. once per shift), `danger` (magma or within 1 tile
  of magma → forbidden), `debrisRisk` (cells whose supporting neighbors are
  falling-debris types get a dig-up penalty).
- Value registry: every ore/chest tile with
  `expectedValue = itemValue × expected drop count` using
  `world.getOreDropRange(row, type, { luck })`; chests use a fixed high value.
  Updated on tile change (mined-out tiles leave the registry).
- Edge taints: `(cellKey → penaltySeconds, expiry)` added by the executor's
  stuck watchdog; read by the planner; expire after ~10 s of game time.

## Planner

### Graph edges (costs in seconds)

- **walk**: to horizontally adjacent passable cell with support under it.
  Cost = `TILE_SIZE / moveSpeed`.
- **fall**: drop off an edge or through a dug hole; any height (no fall
  damage exists; magma landing is already forbidden by the danger field).
  Cost = fall time approximation.
- **jump-up**: ≤ 2 tiles vertically with headroom; **jump-across**: gaps
  ≤ 4 tiles validated by sampling the parabola against the current grid.
- **dig**: enter an adjacent diggable cell. Cost = `digSeconds + overhead`.
  The planner only requires adjacency; the executor handles actual 3-tile
  cursor reach when swinging.
- **platform**: create support where none exists — bridging a 1–2 tile gap
  or re-ascending a vertical shaft (place platform overhead, jump on it,
  repeat). Cost = base (~0.8 s) + scarcity penalty scaled by
  `(1 - charges/capacity)` and remaining cooldown. Unavailable at 0 charges
  with long cooldown remaining.
- Cells with taints add their penalty to all edges into the cell.

### Flood and goal scoring

- One Dijkstra flood from the player's cell over the whole world
  (~192×180 = 34,560 cells), time-sliced with a ~2 ms per-frame budget;
  typically completes within 1–2 frames. While a flood is in progress the
  executor keeps following the previous plan.
- Score every registry tile: `rate = expectedValue / (reachSeconds + digSeconds)`.
- Shift-clock discount: targets whose total cost exceeds remaining shift time
  are excluded; targets consuming a large fraction of remaining time are
  discounted, so the AI stays busy near the player as the clock runs out.
- Anti-dither hysteresis: a voluntary retarget requires the new goal's rate
  to beat the current plan's remaining rate by ≥ 25%, and at least 1.5 s
  since the last voluntary replan.

### Plan object

`{ goal, rate, steps: [{column, row, kind: walk|fall|jump|dig|platform, params}],
costBreakdown: {reachSeconds, digSeconds}, alternatives: top-5 scored goals,
plannedAt, floodId }` — the same object feeds the executor, the debug
snapshot, and the trace.

### Replan triggers

- Goal tile mined/collected (natural completion).
- A tile on the plan's step list changed externally (debris, bomb).
- Stuck watchdog trip (with edge taint).
- Hysteresis-passing better opportunity.
- Bomb/platform preconditions vanished (no charges when step reached).

### Bombs

Bombs are not graph edges. After a plan is built, contiguous dig segments
with total dig cost above a threshold (~4 s) are tagged **bombable** if bomb
charges are available and the blast pattern of the equipped bomb type covers
a useful portion of the segment without the blast reaching the player's
retreat cell. The executor converts a tagged segment into: move to placement
cell → aim → place bomb → retreat along already-cleared path → wait for
detonation → resume plan (replan after the blast reshapes terrain). This
keeps the search simple while still producing flashy, sensible bomb play.

## Executor

Micro-states (not a strategic FSM — strategy lives in the planner):

- **FollowStep**: horizontal steering toward the current step's cell center
  with a tolerance band; issues `jump` for jump edges (with headroom
  re-check), `dropPlatform` to descend through platforms.
- **DigStep**: stand within cursor reach (3 tiles), set `pointerWorld` to the
  target tile center, hold `mine` until the tile breaks; re-validate the
  target each frame.
- **PlacePlatform**: aim `placementAimWorld` at the planned cell, emit a
  `placePlatform` press, confirm placement via world change, then continue.
- **PlaceBomb**: the bombable-segment sequence above.
- **CollectDetour**: reactive — if pickups lie within ~4 tiles and the detour
  costs under ~2 s, walk over them (magnetism does the rest), then resume.
  Detours never enter danger cells.
- **Idle**: no plan available (e.g. flood in progress at shift start, or the
  registry is empty); stands still, looks around via pointer drift.

Cross-cutting:

- **Stuck watchdog**: expected progress toward the current step is tracked;
  no progress for 0.6 s → taint the current edge, abort plan, replan. Three
  watchdog trips within 5 s → hard reset (clear plan, re-flood).
- **Humanization pacing** (single config object): ~200 ms reaction delay
  before acting on a new plan, ~150 ms dwell after breaking a valuable tile,
  eased pointer movement toward aim points, small jitter in retarget timing.
  All tunable without touching logic.

### Controller output contract

Unchanged from the current interface so `playerActionSystem`,
`playerMiningSystem`, and `main.js` keep working: action set
(`left`/`right`/`jump`/`mine`/`dropPlatform`/`placePlatform`/`placeBomb`)
with pressed/released edge derivation, movement vector, `pointerWorld`,
`miningAimWorld`, `placementAimWorld`.

## Input routing fix

`platformPlacementSystem` and `bombSystem` currently read the global hardware
`input`, so an NPC controller can never place tools. Both systems receive an
input resolver instead:

```js
const resolveInput = () => (player?.controller?.kind === "npc" ? player.controller : input);
```

They call `resolveInput()` at the top of each update. The human path is
byte-for-byte behavior-identical (resolver returns `input`). The AI controller
implements the methods those systems use: `wasPressed`, `wasReleased`,
`isDown`, `getPlacementAimWorld(context)`.

## Debug facilities

### Live overlay (rewrite in `rendererEntitySubsystem.js`)

Toggled by the existing `toggleAiDebug` binding; reads
`attractAiController.getDebugSnapshot()`:

- Planned path drawn cell-to-cell, color-coded by edge kind
  (walk/fall/jump/dig/platform), current step highlighted.
- Goal tile marker with €/s label; top-5 alternative goals as dimmer markers
  with their rates.
- Dig reticle on the currently mined tile with remaining-hp bar.
- Executor status block: micro-state, watchdog meter, pacing timers, last
  replan reason, flood progress.
- Input readout strip (which actions are down, movement vector, aim points).
- Danger field tint over forbidden cells (subtle red wash).

### Decision trace (`attractAiTrace.js`)

Ring buffer (default 10,000 entries) of `{t, tick, type, payload}`:

- `shift-start`: template name, world seed, player stats, initial grid as a
  compact RLE string (tile type per cell) — this is what lets the viewer
  reconstruct the map offline.
- `tick` (throttled to 10 Hz): position, velocity, grounded, micro-state,
  actions down, aim points.
- `plan`: chosen goal, rate, cost breakdown, step count, top-5 alternatives
  with their rates and reach costs.
- `replan`: reason (completed / invalidated / stuck / better-goal / hard-reset).
- `event`: edge taint, watchdog trip, bomb placed/detonated, platform placed,
  tile broken (with value), pickup collected, magma proximity warning,
  shift-end summary (earnings, tiles mined, distance traveled).

Export: when the overlay is visible, a "download trace" button appears on the
attract banner; also `window.__aiTrace.download()` and
`window.__aiTrace.get()` from the console. Export is a single JSON file named
`ai-trace-<template>-<seed>-<timestamp>.json`.

### Trace viewer (`tools/ai-trace-viewer.html`)

Single self-contained HTML file (inline CSS/JS, no external requests). Open
from disk, drop or pick a trace JSON:

- Minimap reconstructed from the RLE grid with tile-change events replayed up
  to the scrubber time; player trail overlaid.
- Timeline scrubber with event density strips (plans, replans, stuck trips,
  collections).
- At the scrubbed time: active plan path on the minimap, decision log entry
  highlighted, input state strip, executor state.
- Decision list panel: click any plan/replan to jump the scrubber.

## Verification

### Headless sim harness (`tools/ai-sim.js`)

The world, kinematics, player, and AI modules are DOM-free; the harness
instantiates them directly in Node (stubbing the few renderer/audio touch
points the controller reads, e.g. `rendererContext`), steps the sim at fixed
60 Hz faster than realtime, and runs N seeded shifts per template. Asserts:

- Player never touches magma.
- Watchdog hard-reset count per shift ≤ 2; no single stuck episode > 5 s.
- Earnings per shift ≥ a per-template floor (calibrated once the AI runs,
  then locked in as a regression gate).
- Sim always terminates (shift timer reaches zero).

Emits a trace JSON per shift — the same format the in-game trace uses — so
any failing seed can be inspected in the viewer immediately.

### Unit tests

`node --test` (built-in runner, zero new dependencies) under `tests/`:

- World model: passability/dig-cost/danger classification on hand-built grids.
- Planner: edge generation cases (jump clearance, platform edges, taints),
  Dijkstra costs on synthetic maps with known answers, goal scoring and
  hysteresis, shift-clock discounting.
- Executor: step-completion detection, watchdog trip timing, blackboard
  output for each micro-state (pure given a scripted world model).

### Manual verification

Serve the repo, idle into attract mode, watch a few shifts with the overlay
on (Playwright-driven with screenshots), export a trace and open it in the
viewer, and confirm the return-to-title-on-input path still works.

## Risks and mitigations

- **Physics/plan mismatch** (planned jump fails in practice): the watchdog +
  edge taints turn any systematic mismatch into a visible, traceable event
  rather than a stall; jump edge parameters are derived from the same
  constants the physics uses (`JUMP_SPEED`, `GRAVITY`, move speed).
- **Flood cost spikes**: time-slicing with a fixed per-frame budget; the
  executor always has last plan available; the sim harness doubles as a
  performance canary (wall-time per simulated second).
- **Bomb self-endangerment**: blast pattern check requires the retreat cell
  and path to be outside the blast radius before the executor may place;
  otherwise the segment is dug normally.
- **Old/new debug shape drift**: the overlay, trace, and viewer all consume
  the same plan object and snapshot shape — one source of truth.
