import { Entity, MotionComponent, SheepBombCountdownComponent, TransformComponent } from "./ecsComponents.js";

export const SHEEP_BOMB_KIND = "dolly";
export const SHEEP_BOMB_HITBOX_WIDTH = 24;
export const SHEEP_BOMB_HITBOX_HEIGHT = 24;
export const SHEEP_BOMB_SPRITE_WIDTH = 32;
export const SHEEP_BOMB_SPRITE_HEIGHT = 32;
export function createSheepBombEntity({ x, y, damage, blastRadius }) {
  const entity = new Entity();
  const transform = entity.addComponent("transform", new TransformComponent({
    x,
    y,
    width: SHEEP_BOMB_HITBOX_WIDTH,
    height: SHEEP_BOMB_HITBOX_HEIGHT,
    spriteWidth: SHEEP_BOMB_SPRITE_WIDTH,
    spriteHeight: SHEEP_BOMB_SPRITE_HEIGHT,
  }));
  const countdown = entity.addComponent("countdown", new SheepBombCountdownComponent({
    damage,
    blastRadius,
  }));
  const motion = entity.addComponent("motion", new MotionComponent({
    facing: 1,
    animationState: "idle",
    animationTime: 0,
    vx: 0,
    vy: 0,
    grounded: false,
  }));
  return { kind: SHEEP_BOMB_KIND, entity, transform, countdown, motion };
}