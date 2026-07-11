import { getGridPlacementTarget } from "./gridTargeting.js";

const PLATFORM_PLACE_RANGE_TILES = 6;

export function createPlatformPlacementSystem({
  gameState,
  input,
  renderer,
  audio,
  getPlayer,
  getWorld,
  getPlatformCapacity,
  getPlatformCooldownDuration,
}) {
  function getPlatformPlacementTarget() {
    return getGridPlacementTarget({
      getWorld,
      getPlayer,
      input,
      renderer,
      rangeTiles: PLATFORM_PLACE_RANGE_TILES,
    });
  }

  return {
    update() {
      const platformIsPrimary = gameState.primaryTool === "platform";
      const usingPrimaryTool = gameState.primaryTool === "platform" && input.wasPressed("usePrimaryTool");
      const usingPlatformKey = platformIsPrimary ? input.wasPressed("placePlatform") : input.wasPressed("placeBomb");
      const usingGamepadTool = (platformIsPrimary && input.wasReleased("leftTool"))
        || (!platformIsPrimary && input.wasReleased("rightTool"));
      const previewingGamepadTool = (platformIsPrimary && input.isDown("leftTool"))
        || (!platformIsPrimary && input.isDown("rightTool"));
      if (previewingGamepadTool) {
        gameState.hoverTarget = getPlatformPlacementTarget();
      }

      if (
        gameState.phase !== "playing"
        || getPlatformCapacity() <= 0
        || gameState.platformCharges <= 0
        || !(usingPlatformKey || usingPrimaryTool || usingGamepadTool)
      ) {
        return;
      }

      const world = getWorld();
      const target = getPlatformPlacementTarget();
      if (!target) {
        return;
      }

      if (!world.placePlatform(target.column, target.row)) {
        return;
      }

      gameState.platformCharges = Math.max(0, gameState.platformCharges - 1);
      if (gameState.platformCharges < getPlatformCapacity() && gameState.platformCooldown <= 0) {
        gameState.platformCooldown = getPlatformCooldownDuration();
      }
      audio.playSound("blockBreak", { playbackRate: 1.24, volume: 0.16 });
    },
  };
}