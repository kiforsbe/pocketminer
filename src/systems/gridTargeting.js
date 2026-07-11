import { TILE_SIZE } from "../core/tile.js";

// Shared by bombSystem.js and platformPlacement.js: both aim a placement cursor at a
// grid cell within range and require line-of-sight from the player to that cell.

export function hasLineOfSightToCell(getWorld, origin, target, targetColumn, targetRow) {
  const world = getWorld();
  const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
  const steps = Math.max(1, Math.ceil(distance / 8));
  for (let step = 1; step <= steps; step += 1) {
    const progress = step / steps;
    const sampleX = origin.x + (target.x - origin.x) * progress;
    const sampleY = origin.y + (target.y - origin.y) * progress;
    const column = Math.floor(sampleX / TILE_SIZE);
    const row = Math.floor(sampleY / TILE_SIZE);
    if (column === targetColumn && row === targetRow) {
      return true;
    }
    if (world.isSolid(column, row)) {
      return false;
    }
  }

  return true;
}

export function playerOccupiesCell(getPlayer, column, row) {
  const player = getPlayer();
  const { transform } = player;
  const left = column * TILE_SIZE;
  const top = row * TILE_SIZE;
  const right = left + TILE_SIZE;
  const bottom = top + TILE_SIZE;
  return !(
    transform.x + transform.width <= left
    || transform.x >= right
    || transform.y + transform.height <= top
    || transform.y >= bottom
  );
}

// isBlocked(column, row): optional extra rejection check beyond the shared
// "can't place here and player isn't standing here" rule (e.g. bombs also reject
// cells that already have a bomb).
export function getGridPlacementTarget({ getWorld, getPlayer, input, renderer, rangeTiles, isBlocked = () => false }) {
  const world = getWorld();
  const player = getPlayer();
  const aimWorld = input.getPlacementAimWorld?.({
    player,
    renderer,
    maxRangeTiles: rangeTiles,
  });
  if (!aimWorld) {
    return null;
  }

  const column = Math.floor(aimWorld.x / TILE_SIZE);
  const row = Math.floor(aimWorld.y / TILE_SIZE);

  if ((!world.canPlacePlatform(column, row) && !playerOccupiesCell(getPlayer, column, row)) || isBlocked(column, row)) {
    return null;
  }

  const playerCenter = player.getCenter();
  const targetCenterX = column * TILE_SIZE + TILE_SIZE * 0.5;
  const targetCenterY = row * TILE_SIZE + TILE_SIZE * 0.5;
  if (Math.hypot(targetCenterX - playerCenter.x, targetCenterY - playerCenter.y) > rangeTiles * TILE_SIZE) {
    return null;
  }

  if (!hasLineOfSightToCell(getWorld, playerCenter, { x: targetCenterX, y: targetCenterY }, column, row)) {
    return null;
  }

  return { column, row, x: column * TILE_SIZE, y: row * TILE_SIZE };
}
