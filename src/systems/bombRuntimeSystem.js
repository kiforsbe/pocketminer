export class BombRuntimeSystem {
  constructor({ getWorld, detonateBomb, sheepBombSystem, kinematicsSystem }) {
    this.getWorld = getWorld;
    this.detonateBomb = detonateBomb;
    this.sheepBombSystem = sheepBombSystem;
    this.kinematicsSystem = kinematicsSystem;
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

        this.kinematicsSystem.update({
          transform: bomb.transform,
          motion: bomb.motion,
          world: this.getWorld(),
          dt,
        });
      bomb.state.fuseRemaining -= dt;
      bomb.state.animationElapsed += dt;

      if (bomb.state.fuseRemaining <= 0) {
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
