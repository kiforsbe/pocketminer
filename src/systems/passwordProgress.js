import {
  BOMB_CAPACITY_ROOT_ID,
  BOMB_TYPE_ROOT_ID,
  BOMB_UNLOCK_ROOT_ID,
  DEFAULT_BAG_ROOT_ID,
  DEFAULT_CAPACITY_ROOT_ID,
  DEFAULT_PLATFORM_ROOT_ID,
  DEFAULT_TIME_ROOT_ID,
  DEFAULT_TOOL_ID,
} from "../core/tools.js";
import { PASSWORD_BONUS_KEYS } from "./passwordSystem.js";

const PICKAXE_PASSWORD_TIERS = Object.freeze([
  DEFAULT_TOOL_ID,
  "wood-pick",
  "copper-pick",
  "tin-pick",
  "iron-pick",
  "silver-pick",
  "gold-pick",
  "ruby-pick",
  "sapphire-pick",
]);
const BAG_PASSWORD_TIERS = Object.freeze([DEFAULT_BAG_ROOT_ID, "bag-1", "bag-2"]);
const CAPACITY_PASSWORD_TIERS = Object.freeze([DEFAULT_CAPACITY_ROOT_ID, "capacity-1", "capacity-2", "capacity-3", "capacity-4"]);
const TIME_PASSWORD_TIERS = Object.freeze([DEFAULT_TIME_ROOT_ID, "time-1", "time-2", "time-3"]);
const PLATFORM_PASSWORD_TIERS = Object.freeze([DEFAULT_PLATFORM_ROOT_ID, "platform-1", "platform-2"]);
const BOMB_CAPACITY_PASSWORD_TIERS = Object.freeze([BOMB_CAPACITY_ROOT_ID, "bomb-capacity-2", "bomb-capacity-3", "bomb-capacity-5"]);
const BOMB_TYPE_PASSWORD_TIERS = Object.freeze([BOMB_TYPE_ROOT_ID, "bomb-type-2", "bomb-type-3", "bomb-type-4", "bomb-type-5"]);

function getTierIndex(tiers, currentId, fallbackIndex = 0) {
  const tierIndex = tiers.indexOf(currentId);
  return tierIndex >= 0 ? tierIndex : fallbackIndex;
}

function getTierId(tiers, tierIndex, fallbackIndex = 0) {
  return tiers[Math.max(0, Math.min(tiers.length - 1, tierIndex))] ?? tiers[fallbackIndex];
}

export function createPasswordProgressSnapshot(gameState) {
  const bonuses = {};
  for (const bonusKey of PASSWORD_BONUS_KEYS) {
    bonuses[bonusKey] = gameState.playerBonuses[bonusKey] ?? 0;
  }

  return {
    pickaxeTier: getTierIndex(PICKAXE_PASSWORD_TIERS, gameState.equippedToolId),
    bagTier: getTierIndex(BAG_PASSWORD_TIERS, gameState.bagUpgradeId, 0),
    capacityTier: getTierIndex(CAPACITY_PASSWORD_TIERS, gameState.capacityUpgradeId, 0),
    timeTier: getTierIndex(TIME_PASSWORD_TIERS, gameState.timeUpgradeId, 0),
    platformTier: getTierIndex(PLATFORM_PASSWORD_TIERS, gameState.platformUpgradeId, 0),
    bombUnlocked: Boolean(gameState.bombUnlockId),
    bombCapacityTier: getTierIndex(BOMB_CAPACITY_PASSWORD_TIERS, gameState.bombCapacityUpgradeId ?? BOMB_CAPACITY_ROOT_ID, 0),
    bombTypeTier: getTierIndex(BOMB_TYPE_PASSWORD_TIERS, gameState.bombTypeUpgradeId ?? BOMB_TYPE_ROOT_ID, 0),
    round: gameState.round,
    bank: gameState.bank,
    debt: gameState.debt.current,
    debtFailureStreak: gameState.debt.consecutiveFailures,
    amortizationPaymentsMade: gameState.debt.amortizationPaymentsMade,
    bonuses,
  };
}

// Maps a decoded password's tier indices back to actual upgrade IDs. Bomb tiers only
// apply if the bomb branch was unlocked - otherwise the bomb-capacity/type indices are
// meaningless (they weren't encoded from a real loadout).
export function resolveLoadoutFromDecodedPassword(decodedPassword) {
  const bombUnlocked = Boolean(decodedPassword.bombUnlocked);

  return {
    equippedToolId: getTierId(PICKAXE_PASSWORD_TIERS, decodedPassword.pickaxeTier),
    bagUpgradeId: getTierId(BAG_PASSWORD_TIERS, decodedPassword.bagTier),
    capacityUpgradeId: getTierId(CAPACITY_PASSWORD_TIERS, decodedPassword.capacityTier),
    timeUpgradeId: getTierId(TIME_PASSWORD_TIERS, decodedPassword.timeTier),
    platformUpgradeId: getTierId(PLATFORM_PASSWORD_TIERS, decodedPassword.platformTier),
    bombUnlockId: bombUnlocked ? BOMB_UNLOCK_ROOT_ID : null,
    bombCapacityUpgradeId: bombUnlocked ? getTierId(BOMB_CAPACITY_PASSWORD_TIERS, decodedPassword.bombCapacityTier) : null,
    bombTypeUpgradeId: bombUnlocked ? getTierId(BOMB_TYPE_PASSWORD_TIERS, decodedPassword.bombTypeTier) : null,
  };
}
