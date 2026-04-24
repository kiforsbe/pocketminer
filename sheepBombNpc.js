import { NpcBase } from "./npcBase.js";
import {
  SheepBombEntity,
} from "./sheepBombEcs.js";

const SHEEP_HITBOX_WIDTH = 24;
const SHEEP_HITBOX_HEIGHT = 24;
const SHEEP_SPRITE_WIDTH = 32;
const SHEEP_SPRITE_HEIGHT = 32;
const SHEEP_MOVE_SPEED = 84;
const SHEEP_JUMP_HEIGHT_BLOCKS = 4;
const SHEEP_INITIAL_COUNTDOWN_SECONDS = 2;
const SHEEP_WARNING_SECONDS = 0.8;
const SHEEP_EXPLOSION_SECONDS = 0.42;

export class SheepBombNpc extends NpcBase {
  constructor({ x, y, damage, blastRadius, kinematicsSystem }) {
    super({
      x,
      y,
      width: SHEEP_HITBOX_WIDTH,
      height: SHEEP_HITBOX_HEIGHT,
      moveSpeed: SHEEP_MOVE_SPEED,
      jumpHeightBlocks: SHEEP_JUMP_HEIGHT_BLOCKS,
      idleDurationRange: [0.35, 0.9],
      wanderDurationRange: [0.8, 1.6],
      kinematicsSystem,
    });

    this.kind = "dolly";
    this.damage = damage;
    this.blastRadius = blastRadius;
    this.ecs = new SheepBombEntity({
      x,
      y,
      damage,
      blastRadius,
    });
    this.spriteWidth = SHEEP_SPRITE_WIDTH;
    this.spriteHeight = SHEEP_SPRITE_HEIGHT;
    this.phase = "active";
    this.initialCountdownRemaining = SHEEP_INITIAL_COUNTDOWN_SECONDS;
    this.warningTimeRemaining = SHEEP_WARNING_SECONDS;
    this.explosionTimeRemaining = SHEEP_EXPLOSION_SECONDS;
    this.pendingDetonation = false;
    this.finished = false;
  }

  update(dt, world) {
    if (this.finished) {
      return;
    }

    if (this.phase === "active") {
      super.update(dt, world, { behaviorEnabled: true });
      this.initialCountdownRemaining = Math.max(0, this.initialCountdownRemaining - dt);
      if (this.initialCountdownRemaining <= 0) {
        this.phase = "warning";
      }
      this.ecs.syncFromLegacyNpc(this);
      return;
    }

    if (this.phase === "warning") {
      super.update(dt, world, { behaviorEnabled: false, forcedAnimationState: "warning" });
      this.warningTimeRemaining = Math.max(0, this.warningTimeRemaining - dt);
      if (this.warningTimeRemaining <= 0) {
        this.phase = "explode";
        this.pendingDetonation = true;
      }
      this.ecs.syncFromLegacyNpc(this);
      return;
    }

    if (this.phase === "explode") {
      super.update(dt, world, { behaviorEnabled: false, forcedAnimationState: "explode" });
      this.explosionTimeRemaining = Math.max(0, this.explosionTimeRemaining - dt);
      if (this.explosionTimeRemaining <= 0) {
        this.finished = true;
      }
      this.ecs.syncFromLegacyNpc(this);
    }
  }

  consumeDetonation() {
    this.ecs.syncFromLegacyNpc(this);
    return this.ecs.consumeDetonation();
  }

  isFinished() {
    return this.ecs.isFinished();
  }

  getCountdownText() {
    return this.ecs.getCountdownText();
  }

  getDrawPosition(camera) {
    return this.ecs.getDrawPosition(camera);
  }

  getBlastOrigin() {
    return this.ecs.getBlastOrigin();
  }

  getRenderState() {
    return this.ecs.getRenderState();
  }
}