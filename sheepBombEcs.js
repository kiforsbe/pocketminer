import { Entity, MotionComponent, TransformComponent } from "./ecsComponents.js";

export const SHEEP_BOMB_KIND = "dolly";
export const SHEEP_BOMB_HITBOX_WIDTH = 24;
export const SHEEP_BOMB_HITBOX_HEIGHT = 24;
export const SHEEP_BOMB_SPRITE_WIDTH = 32;
export const SHEEP_BOMB_SPRITE_HEIGHT = 32;
export const SHEEP_BOMB_INITIAL_COUNTDOWN_SECONDS = 2;
export const SHEEP_BOMB_WARNING_SECONDS = 0.8;
export const SHEEP_BOMB_EXPLOSION_SECONDS = 0.42;

export class SheepBombCountdownComponent {
  constructor({ damage, blastRadius }) {
    this.damage = damage;
    this.blastRadius = blastRadius;
    this.phase = "active";
    this.initialCountdownRemaining = SHEEP_BOMB_INITIAL_COUNTDOWN_SECONDS;
    this.warningTimeRemaining = SHEEP_BOMB_WARNING_SECONDS;
    this.explosionTimeRemaining = SHEEP_BOMB_EXPLOSION_SECONDS;
    this.pendingDetonation = false;
    this.finished = false;
  }

  consumeDetonation() {
    if (!this.pendingDetonation) {
      return false;
    }

    this.pendingDetonation = false;
    return true;
  }

  isFinished() {
    return this.finished;
  }

  getCountdownText() {
    if (this.phase !== "active") {
      return null;
    }

    return this.initialCountdownRemaining.toFixed(1);
  }
}

export class SheepBombEntity {
  constructor({ x, y, damage, blastRadius }) {
    this.kind = SHEEP_BOMB_KIND;
    this.entity = new Entity();
    this.transform = new TransformComponent({
      x,
      y,
      width: SHEEP_BOMB_HITBOX_WIDTH,
      height: SHEEP_BOMB_HITBOX_HEIGHT,
      spriteWidth: SHEEP_BOMB_SPRITE_WIDTH,
      spriteHeight: SHEEP_BOMB_SPRITE_HEIGHT,
    });
    this.countdown = new SheepBombCountdownComponent({
      damage,
      blastRadius,
    });
    this.motion = new MotionComponent({
      facing: 1,
      animationState: "idle",
      animationTime: 0,
      vx: 0,
      vy: 0,
      grounded: false,
    });
    this.entity.addComponent("transform", this.transform);
    this.entity.addComponent("countdown", this.countdown);
    this.entity.addComponent("motion", this.motion);
    this.ecs = this.entity;
  }

  get x() {
    return this.transform.x;
  }

  set x(value) {
    this.transform.x = value;
  }

  get y() {
    return this.transform.y;
  }

  set y(value) {
    this.transform.y = value;
  }

  get width() {
    return this.transform.width;
  }

  set width(value) {
    this.transform.width = value;
  }

  get height() {
    return this.transform.height;
  }

  set height(value) {
    this.transform.height = value;
  }

  get spriteWidth() {
    return this.transform.spriteWidth;
  }

  set spriteWidth(value) {
    this.transform.spriteWidth = value;
  }

  get spriteHeight() {
    return this.transform.spriteHeight;
  }

  set spriteHeight(value) {
    this.transform.spriteHeight = value;
  }

  get damage() {
    return this.countdown.damage;
  }

  set damage(value) {
    this.countdown.damage = value;
  }

  get blastRadius() {
    return this.countdown.blastRadius;
  }

  set blastRadius(value) {
    this.countdown.blastRadius = value;
  }

  get phase() {
    return this.countdown.phase;
  }

  set phase(value) {
    this.countdown.phase = value;
  }

  get initialCountdownRemaining() {
    return this.countdown.initialCountdownRemaining;
  }

  set initialCountdownRemaining(value) {
    this.countdown.initialCountdownRemaining = value;
  }

  get warningTimeRemaining() {
    return this.countdown.warningTimeRemaining;
  }

  set warningTimeRemaining(value) {
    this.countdown.warningTimeRemaining = value;
  }

  get explosionTimeRemaining() {
    return this.countdown.explosionTimeRemaining;
  }

  set explosionTimeRemaining(value) {
    this.countdown.explosionTimeRemaining = value;
  }

  get pendingDetonation() {
    return this.countdown.pendingDetonation;
  }

  set pendingDetonation(value) {
    this.countdown.pendingDetonation = value;
  }

  get finished() {
    return this.countdown.finished;
  }

  set finished(value) {
    this.countdown.finished = value;
  }

  get facing() {
    return this.motion.facing;
  }

  set facing(value) {
    this.motion.facing = value;
  }

  get animationState() {
    return this.motion.animationState;
  }

  set animationState(value) {
    this.motion.animationState = value;
  }

  get animationTime() {
    return this.motion.animationTime;
  }

  set animationTime(value) {
    this.motion.animationTime = value;
  }

  get vx() {
    return this.motion.vx;
  }

  set vx(value) {
    this.motion.vx = value;
  }

  get vy() {
    return this.motion.vy;
  }

  set vy(value) {
    this.motion.vy = value;
  }

  get grounded() {
    return this.motion.grounded;
  }

  set grounded(value) {
    this.motion.grounded = value;
  }

  get column() {
    return this.transform.column;
  }

  set column(value) {
    this.transform.column = value;
  }

  get row() {
    return this.transform.row;
  }

  set row(value) {
    this.transform.row = value;
  }

  getDrawPosition(camera) {
    return this.transform.getDrawPosition(camera);
  }

  getBlastOrigin() {
    return this.transform.getBlastOrigin();
  }

  getCountdownText() {
    return this.countdown.getCountdownText();
  }

  getRenderState() {
    if (this.countdown.phase === "warning") {
      return {
        row: 3,
        frame: Math.min(4, Math.floor((1 - this.countdown.warningTimeRemaining / SHEEP_BOMB_WARNING_SECONDS) * 5)),
      };
    }

    if (this.countdown.phase === "explode") {
      return {
        row: 4,
        frame: Math.min(2, Math.floor((1 - this.countdown.explosionTimeRemaining / SHEEP_BOMB_EXPLOSION_SECONDS) * 3)),
      };
    }

    if (this.motion.animationState === "walk") {
      return {
        row: 1,
        frame: Math.floor((this.motion.animationTime * 8) % 5),
      };
    }

    if (this.motion.animationState === "jump") {
      let frame = 1;
      if (this.motion.vy < -80) {
        frame = 0;
      } else if (this.motion.vy > 80) {
        frame = 2;
      }

      return {
        row: 2,
        frame,
      };
    }

    return {
      row: 0,
      frame: Math.floor((this.motion.animationTime * 4) % 3),
    };
  }

  consumeDetonation() {
    return this.countdown.consumeDetonation();
  }

  isFinished() {
    return this.countdown.isFinished();
  }

  syncFromLegacyNpc(source) {
    if (!source) {
      return this;
    }

    this.transform.x = source.x;
    this.transform.y = source.y;
    this.transform.width = source.width;
    this.transform.height = source.height;
    this.transform.spriteWidth = source.spriteWidth;
    this.transform.spriteHeight = source.spriteHeight;
    this.transform.column = source.column;
    this.transform.row = source.row;

    this.countdown.damage = source.damage;
    this.countdown.blastRadius = source.blastRadius;
    this.countdown.phase = source.phase;
    this.countdown.initialCountdownRemaining = source.initialCountdownRemaining;
    this.countdown.warningTimeRemaining = source.warningTimeRemaining;
    this.countdown.explosionTimeRemaining = source.explosionTimeRemaining;
    this.countdown.pendingDetonation = source.pendingDetonation;
    this.countdown.finished = source.finished;

    this.animation.facing = source.facing;
    this.motion.facing = source.facing;
    this.motion.animationState = source.animationState;
    this.motion.animationTime = source.animationTime;
    this.motion.vx = source.vx;
    this.motion.vy = source.vy;
    this.motion.grounded = source.grounded;

    return this;
  }
}