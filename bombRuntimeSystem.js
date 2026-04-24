import { TILE_SIZE } from "./tile.js";

export class BombRuntimeSystem {
  constructor({ getWorld, getBombRestingY, detonateBomb, fallGravity, sheepBombSystem }) {
    this.getWorld = getWorld;
    this.getBombRestingY = getBombRestingY;
    this.detonateBomb = detonateBomb;
    this.fallGravity = fallGravity;
    this.sheepBombSystem = sheepBombSystem;
  }

  update(bombs, dt) {
    const detonations = [];
    const nextBombs = [];

    for (const bomb of bombs) {
      if (this.#isSheepBomb(bomb)) {
        this.sheepBombSystem.update(bomb, dt, this.getWorld());
        if (bomb.countdown.consumeDetonation()) {
          detonations.push(bomb);
        }

        if (!bomb.countdown.isFinished()) {
          nextBombs.push(bomb);
        }
        continue;
      }

      const bombEntity = bomb.ecs ?? bomb;
      const currentRow = Math.floor(bombEntity.transform.y / TILE_SIZE);
      const restingY = this.getBombRestingY(bombEntity.transform.column, currentRow);
      const nextVy = bombEntity.transform.y < restingY ? bombEntity.state.vy + this.fallGravity * dt : 0;
      const nextY = Math.min(restingY, bombEntity.transform.y + nextVy * dt);
      const settled = nextY >= restingY;
      bombEntity.transform.row = Math.floor(nextY / TILE_SIZE);
      bombEntity.transform.y = nextY;
      bombEntity.state.vy = settled ? 0 : nextVy;
      bombEntity.state.fuseRemaining -= dt;
      bombEntity.state.animationElapsed += dt;

      if (bombEntity.state.fuseRemaining <= 0) {
        detonations.push(bomb);
        continue;
      }

      nextBombs.push(bomb);
    }

    for (const bomb of detonations) {
      this.detonateBomb(bomb);
    }

    return nextBombs;
  }

  #isSheepBomb(bomb) {
    return Boolean(bomb?.countdown && bomb?.transform && bomb?.motion);
  }
}
