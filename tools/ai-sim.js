import fs from "node:fs";
import { World } from "../src/core/world.js";
import { Player } from "../src/core/player.js";
import { KinematicsSystem } from "../src/systems/kinematicsSystem.js";
import { TILE_TYPES } from "../src/core/tile.js";
import { ITEM_DEFINITIONS } from "../src/core/inventory.js";
import { getToolDefinition } from "../src/core/tools.js";
import { createPlatformPlacementSystem } from "../src/systems/platformPlacement.js";
import { createBombSystem } from "../src/systems/bombSystem.js";
import { createAttractAiController } from "../src/ai/attractAiController.js";
import { ATTRACT_TEMPLATES } from "../src/ai/attractTemplates.js";

const PLATFORM_COOLDOWN_SECONDS = 3;
const DT = 1 / 60;
const STUCK_WINDOW_SECONDS = 5;
const STUCK_MOVEMENT_MIN_PX = 8;
const MAX_HARD_RESETS = 2;
const SIM_PICKUP_COLLECT_RANGE_PX = 40;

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
  let pickupsCollected = 0;
  let brokeTileThisFrame = false;
  const onBrokenTileResult = (result) => {
    brokeTileThisFrame = true;
    if (result?.resource && Number.isFinite(result.column) && Number.isFinite(result.row)) {
      // Breaking a tile is worth nothing by itself: the value rides on the
      // drop, and earnings are only credited when the player collects it.
      // Static stand-in for the game's tossed drops — exercises the AI's
      // collect detours and dig-to-pickup goals headlessly.
      gameState.pickups.push({
        transform: { x: result.column * 32 + 6, y: result.row * 32 + 6, width: 20, height: 20 },
        massValue: (ITEM_DEFINITIONS[result.resource]?.value ?? 1) * (result.dropCount ?? 1),
      });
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

    if (gameState.pickups.length > 0) {
      const playerCenter = player.getCenter();
      const remaining = gameState.pickups.filter((pickup) => {
        const pickupX = pickup.transform.x + pickup.transform.width * 0.5;
        const pickupY = pickup.transform.y + pickup.transform.height * 0.5;
        if (Math.hypot(pickupX - playerCenter.x, pickupY - playerCenter.y) > SIM_PICKUP_COLLECT_RANGE_PX) {
          return true;
        }

        earnings += pickup.massValue ?? 0;
        pickupsCollected += 1;
        return false;
      });
      gameState.pickups = remaining;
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

  return { earnings, pickupsCollected, violations, hardResets };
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
  console.log(`[${status}] shift ${shift} template="${template.name}" seed=${seed} earnings=${result.earnings}€ pickups=${result.pickupsCollected} hardResets=${result.hardResets} wall=${wallMs}ms`);
  for (const violation of result.violations) {
    console.log(`       - ${violation}`);
    anyViolation = true;
  }
}

process.exit(anyViolation ? 1 : 0);
