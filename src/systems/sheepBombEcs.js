import { Entity, MotionComponent, SheepBombCountdownComponent, TransformComponent } from "../core/ecsComponents.js";

export const SHEEP_BOMB_KIND = "dolly";
export const SHEEP_BOMB_HITBOX_WIDTH = 24;
export const SHEEP_BOMB_HITBOX_HEIGHT = 24;
export const SHEEP_BOMB_SPRITE_WIDTH = 32;
export const SHEEP_BOMB_SPRITE_HEIGHT = 32;
export class SheepBombEntity extends Entity {
  constructor({ x, y, damage, blastRadius }) {
    super();
    this.kind = SHEEP_BOMB_KIND;
    this.transform = this.addComponent("transform", new TransformComponent({
      x,
      y,
      width: SHEEP_BOMB_HITBOX_WIDTH,
      height: SHEEP_BOMB_HITBOX_HEIGHT,
      spriteWidth: SHEEP_BOMB_SPRITE_WIDTH,
      spriteHeight: SHEEP_BOMB_SPRITE_HEIGHT,
    }));
    this.countdown = this.addComponent("countdown", new SheepBombCountdownComponent({
      damage,
      blastRadius,
    }));
    this.motion = this.addComponent("motion", new MotionComponent({
      facing: 1,
      animationState: "idle",
      animationTime: 0,
      vx: 0,
      vy: 0,
      grounded: false,
    }));
  }
}