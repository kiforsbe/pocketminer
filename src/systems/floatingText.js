import { Entity, FloatingTextVisualComponent, LifetimeComponent, MotionComponent, TransformComponent } from "../core/ecsComponents.js";
import { TILE_SIZE } from "../core/tile.js";

const FLOATING_TEXT_LIFETIME = 0.65;
const FLOATING_TEXT_SPAWN_RADIUS = TILE_SIZE * 0.12;
const FLOATING_TEXT_GRAVITY = 18;
const SHOW_ORE_YIELD_FLOATING_TEXT = false;
const SHOW_ORE_PICKUP_FLOATING_TEXT = true;
const DEFAULT_OUTLINE_COLOR = "rgba(13, 21, 34, 0.96)";

export function createFloatingTextSystem({ getFloatingTexts }) {
  function spawnFloatingText(floatingText) {
    const entity = new Entity();
    const transform = entity.addComponent("transform", new TransformComponent({
      x: floatingText.x,
      y: floatingText.y,
      width: 0,
      height: 0,
      spriteWidth: 0,
      spriteHeight: 0,
    }));
    const motion = entity.addComponent("motion", new MotionComponent({
      vx: floatingText.vx,
      vy: floatingText.vy,
      gravity: -FLOATING_TEXT_GRAVITY,
      maxFallSpeed: Number.POSITIVE_INFINITY,
    }));
    const visual = entity.addComponent("visual", new FloatingTextVisualComponent({
      text: floatingText.text,
      color: floatingText.color,
      outlineColor: floatingText.outlineColor,
      iconItemId: floatingText.iconItemId ?? null,
    }));
    const lifetime = entity.addComponent("lifetime", new LifetimeComponent({
      life: floatingText.life,
      maxLife: floatingText.maxLife,
    }));

    getFloatingTexts().push({ entity, transform, motion, visual, lifetime });
  }

  function spawnOreCountText({
    count,
    itemId,
    normalCount,
    originX,
    originY,
    color,
    vx,
    vy,
    life = FLOATING_TEXT_LIFETIME,
  }) {
    if (!itemId || count <= 0) {
      return;
    }

    const resolvedNormalCount = normalCount ?? count;
    const resolvedColor = color ?? (count < resolvedNormalCount
      ? "#f1bb81"
      : count > resolvedNormalCount
      ? "#9be38d"
      : "#f2ede3");

    spawnFloatingText({
      text: String(count),
      x: originX,
      y: originY,
      vx,
      vy,
      life,
      maxLife: life,
      color: resolvedColor,
      outlineColor: DEFAULT_OUTLINE_COLOR,
      iconItemId: itemId,
    });
  }

  return {
    update(dt) {
      const floatingTexts = getFloatingTexts();
      const remainingFloatingTexts = floatingTexts
        .map((floatingText) => {
          floatingText.lifetime.life -= dt;
          floatingText.transform.x += floatingText.motion.vx * dt;
          floatingText.transform.y += floatingText.motion.vy * dt;
          floatingText.motion.vy -= FLOATING_TEXT_GRAVITY * dt;
          return floatingText;
        })
        .filter((floatingText) => floatingText.lifetime.life > 0);
      floatingTexts.splice(0, floatingTexts.length, ...remainingFloatingTexts);
    },

    spawnCombatText(miningResult) {
      if (!miningResult.hit || (miningResult.damageDealt ?? 0) <= 0) {
        return;
      }

      spawnFloatingText({
        text: String(Math.ceil(miningResult.damageDealt)),
        x: miningResult.target.column * TILE_SIZE - FLOATING_TEXT_SPAWN_RADIUS,
        y: miningResult.target.row * TILE_SIZE - FLOATING_TEXT_SPAWN_RADIUS,
        vx: -(10 + Math.random() * 18),
        vy: -(42 + Math.random() * 18),
        life: FLOATING_TEXT_LIFETIME,
        maxLife: FLOATING_TEXT_LIFETIME,
        color: miningResult.critical ? "#f2d15f" : "#f2ede3",
        outlineColor: DEFAULT_OUTLINE_COLOR,
      });
    },

    spawnOreCountText,

    spawnOreYieldText(miningResult) {
      if (!miningResult.resource || (miningResult.dropCount ?? 0) <= 0) {
        return;
      }

      const isLuckCriticalYield = (miningResult.bonusDropCount ?? 0) > 0;
      if (!SHOW_ORE_YIELD_FLOATING_TEXT && !isLuckCriticalYield) {
        return;
      }

      spawnOreCountText({
        count: miningResult.dropCount,
        itemId: miningResult.resource,
        normalCount: miningResult.normalDropCount ?? miningResult.dropCount ?? 1,
        originX: (miningResult.column + 1) * TILE_SIZE + FLOATING_TEXT_SPAWN_RADIUS,
        originY: miningResult.row * TILE_SIZE - FLOATING_TEXT_SPAWN_RADIUS,
        vx: 10 + Math.random() * 18,
        vy: -(40 + Math.random() * 16),
      });
    },

    spawnLuckBonusText(miningResult) {
      if ((miningResult.bonusDropCount ?? 0) <= 0) {
        return;
      }

      spawnFloatingText({
        text: `+${miningResult.bonusDropCount}`,
        x: (miningResult.column + 1) * TILE_SIZE + FLOATING_TEXT_SPAWN_RADIUS,
        y: miningResult.row * TILE_SIZE - FLOATING_TEXT_SPAWN_RADIUS,
        vx: 8 + Math.random() * 14,
        vy: -(54 + Math.random() * 14),
        life: FLOATING_TEXT_LIFETIME * 0.95,
        maxLife: FLOATING_TEXT_LIFETIME * 0.95,
        color: "#72d66a",
        outlineColor: DEFAULT_OUTLINE_COLOR,
      });
    },

    spawnPickupText({ itemId, originX, originY }) {
      if (!SHOW_ORE_PICKUP_FLOATING_TEXT) {
        return;
      }

      spawnOreCountText({
        count: 1,
        itemId,
        normalCount: 1,
        originX,
        originY,
        color: "#9be38d",
        vx: 8 + Math.random() * 12,
        vy: -(34 + Math.random() * 14),
        life: FLOATING_TEXT_LIFETIME * 0.85,
      });
    },
  };
}