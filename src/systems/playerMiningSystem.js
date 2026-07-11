import { TILE_SIZE } from "../core/tile.js";

const MINING_RANGE_TILES = 3;
const MINING_SWING_INTERVAL = 0.6;
// Also the calibration window tools.js uses to derive miningPower from tile hp
// (oneSwingPowerFor) - keep these in sync, they encode the same "one calibrated
// swing clears the block" invariant from opposite directions.
export const MINING_SWING_DAMAGE_WINDOW = 0.18;
const MINING_CRIT_CHANCE_BASE = 0.05;
const MINING_CRIT_CHANCE_PER_MASTERY = 0.35;
const MINING_CRIT_DAMAGE_MULTIPLIER = 1.75;

export function computeMiningSwingInterval(bonuses) {
  return MINING_SWING_INTERVAL / (1 + (bonuses?.swingRate ?? 0));
}

export function computeMiningDamagePerSwing(miningPower, bonuses) {
  return miningPower * (1 + (bonuses?.toolDamage ?? 0)) * MINING_SWING_DAMAGE_WINDOW;
}

export class PlayerMiningSystem {
  getMiningTarget(player, world, pointerWorld) {
    if (!pointerWorld) {
      return null;
    }

    const column = Math.floor(pointerWorld.x / TILE_SIZE);
    const row = Math.floor(pointerWorld.y / TILE_SIZE);
    return this.#getMiningTargetAt(player, world, column, row);
  }

  getDirectionalMiningTarget(player, world, direction) {
    if (!direction || (direction.x === 0 && direction.y === 0)) {
      return null;
    }

    const playerCenter = player.getCenter();
    const originColumn = Math.floor(playerCenter.x / TILE_SIZE);
    const originRow = Math.floor(playerCenter.y / TILE_SIZE);

    for (let step = 1; step <= MINING_RANGE_TILES; step += 1) {
      const target = this.#getMiningTargetAt(
        player,
        world,
        originColumn + direction.x * step,
        originRow + direction.y * step,
      );
      if (target) {
        return target;
      }
    }

    return null;
  }

  mine(player, dt, world) {
    const { actions, progress } = player;
    const target = actions.currentMiningTarget;

    if (!target) {
      return { active: false, hit: false, broken: false, resource: null, target: null };
    }

    actions.currentMiningTarget = target;
    if (actions.mineCooldown > 0) {
      return { active: true, hit: false, broken: false, resource: null, target };
    }

    actions.mineCooldown = this.getMiningSwingInterval(player);
    const critical = this.#rollCriticalHit(player, world);
    const damage = this.getMiningDamage(player) * (critical ? MINING_CRIT_DAMAGE_MULTIPLIER : 1);
    const result = world.damageTile(target.column, target.row, damage, { luck: progress.bonuses.luck });
    return { active: true, target, critical, ...result };
  }

  setMiningPower(player, miningPower) {
    player.progress.baseMiningPower = miningPower;
  }

  setPermanentBonuses(player, bonuses) {
    player.progress.setPermanentBonuses(bonuses);
  }

  getMiningSwingInterval(player) {
    return computeMiningSwingInterval(player.progress.bonuses);
  }

  getMiningDamage(player) {
    return computeMiningDamagePerSwing(player.progress.baseMiningPower, player.progress.bonuses);
  }

  #getMiningCriticalChance(player) {
    return Math.min(0.9, MINING_CRIT_CHANCE_BASE + player.progress.bonuses.mastery * MINING_CRIT_CHANCE_PER_MASTERY);
  }

  #rollCriticalHit(player, world) {
    const roll = typeof world?.random === "function" ? world.random() : Math.random();
    return roll < this.#getMiningCriticalChance(player);
  }

  #getMiningTargetAt(player, world, column, row) {
    const tile = world.getTile(column, row);
    if (!tile?.solid || !tile.mineable) {
      return null;
    }

    const playerCenter = player.getCenter();
    const tileCenterX = column * TILE_SIZE + TILE_SIZE * 0.5;
    const tileCenterY = row * TILE_SIZE + TILE_SIZE * 0.5;
    const reach = MINING_RANGE_TILES * TILE_SIZE;
    const distance = Math.hypot(tileCenterX - playerCenter.x, tileCenterY - playerCenter.y);
    if (distance > reach) {
      return null;
    }

    return { column, row, tile, distance };
  }
}
