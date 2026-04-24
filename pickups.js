import { ITEM_DEFINITIONS } from "./inventory.js";
import { TILE_SIZE } from "./tile.js";
import { Entity, PickupCollectableComponent, PickupPhysicsComponent, PickupVisualComponent, TransformComponent } from "./ecsComponents.js";

const PICKUP_GRAVITY = 980;
const PICKUP_BOB_SPEED = 6;
const PICKUP_RADIUS = 10;
const PICKUP_MAGNET_RANGE = 86;
const PICKUP_COLLECT_RANGE = 20;
const PICKUP_TREASURE_ATTRACTION_BASE = 340;
const PICKUP_RESOURCE_ATTRACTION_BASE = 280;
const PICKUP_MAGNET_FORCE_PER_BONUS = 520;
const PICKUP_MAGNET_DISTANCE_FALLOFF = 1.1;
const PICKUP_STRONG_MAGNET_THRESHOLD = 2;
const PICKUP_STRONG_MAGNET_RANGE = TILE_SIZE * 6;
const PICKUP_MASS_DRAG_PER_VALUE = 1 / 220;

function createPickupEntity({
  kind = "resource",
  itemId = null,
  chest = null,
  massValue = 1,
  x,
  y,
  vx = 0,
  vy = 0,
  grounded = false,
  rotation = 0,
  angularVelocity = 0,
  bobTime = 0,
  radius,
  color,
  glow,
  accent = null,
}) {
  const entity = new Entity();
  const transform = entity.addComponent("transform", new TransformComponent({
    x,
    y,
    width: radius * 2,
    height: radius * 2,
    spriteWidth: radius * 2,
    spriteHeight: radius * 2,
  }));
  const physics = entity.addComponent("physics", new PickupPhysicsComponent({
    vx,
    vy,
    grounded,
    massValue,
  }));
  const visual = entity.addComponent("visual", new PickupVisualComponent({
    kind,
    radius,
    color,
    glow,
    accent,
    rotation,
    angularVelocity,
    bobTime,
  }));
  const collectable = entity.addComponent("collectable", new PickupCollectableComponent({
    itemId,
    chest,
  }));

  return {
    entity,
    transform,
    physics,
    visual,
    collectable,
  };
}

function getPickupMagnetBonus(player) {
  return Math.max(0, player?.progress?.bonuses?.pickupMagnetism ?? 0);
}

function getPickupMassValue(pickup) {
  if (typeof pickup?.physics?.massValue === "number") {
    return Math.max(1, pickup.physics.massValue);
  }

  if (pickup?.collectable?.itemId) {
    return Math.max(1, ITEM_DEFINITIONS[pickup.collectable.itemId]?.value ?? 1);
  }

  return 1;
}

function getPickupMassDrag(pickup) {
  return 1 + (getPickupMassValue(pickup) - 1) * PICKUP_MASS_DRAG_PER_VALUE;
}

function getPickupMagnetRange(magnetBonus) {
  const scaledRange = PICKUP_MAGNET_RANGE * (1 + magnetBonus);
  if (magnetBonus >= PICKUP_STRONG_MAGNET_THRESHOLD) {
    return Math.max(scaledRange, PICKUP_STRONG_MAGNET_RANGE);
  }

  return scaledRange;
}

function getPickupAttractionStrength({ pickup, isTreasure, magnetBonus, distance }) {
  const baseAttraction = isTreasure ? PICKUP_TREASURE_ATTRACTION_BASE : PICKUP_RESOURCE_ATTRACTION_BASE;
  const minimumAttraction = isTreasure ? 140 : 90;
  const rawAttraction = Math.max(
    minimumAttraction,
    baseAttraction + PICKUP_MAGNET_FORCE_PER_BONUS * magnetBonus - distance * PICKUP_MAGNET_DISTANCE_FALLOFF,
  );
  return rawAttraction / getPickupMassDrag(pickup);
}

function getChestRewardPowerScale(chest) {
  return chest?.chest?.powerScale ?? chest?.powerScale ?? 0.1;
}

function isTreasurePickup(pickup) {
  return pickup.visual.kind === "treasure";
}

function stepPickup(pickup, dt) {
  pickup.visual.bobTime += dt * PICKUP_BOB_SPEED;
}

function applyPickupMagnet(pickup, { dx, dy, attraction, dt }) {
  const distance = Math.max(Math.hypot(dx, dy), 1);
  pickup.physics.vx += (dx / distance) * attraction * dt;
  pickup.physics.vy += (dy / distance) * attraction * dt;
}

function applyPickupGravity(pickup, dt) {
  pickup.physics.vy += PICKUP_GRAVITY * dt;
}

function updatePickupPhysics(pickup, world, dt, kinematicsSystem) {
  const previousVx = pickup.physics.vx;
  const previousVy = pickup.physics.vy;

  kinematicsSystem.update({
    transform: pickup.transform,
    motion: pickup.physics,
    world,
    dt,
  });

  if (pickup.physics.horizontalCollision) {
    pickup.physics.vx = -Math.sign(previousVx || 0) * Math.abs(previousVx) * 0.35;
  }

  if (pickup.physics.grounded) {
    if (Math.abs(previousVy) > 80) {
      pickup.physics.vy = -Math.abs(previousVy) * 0.28;
      pickup.physics.grounded = false;
    } else {
      pickup.physics.vx *= 0.88;
    }
  }
}

export function createPickupSystem({
  getPickups,
  getPlayer,
  getWorld,
  getInventory,
  kinematicsSystem,
  floatingTextSystem,
  audio,
  onItemCollected,
  onTreasureCollected,
}) {
  function spawnPickup(pickup) {
    getPickups().push(createPickupEntity(pickup));
  }

  return {
    spawnResources(miningResult, quantity) {
      const definition = ITEM_DEFINITIONS[miningResult.resource];
      if (!definition) {
        return;
      }

      const player = getPlayer();
      const originX = miningResult.column * 32 + 16;
      const originY = miningResult.row * 32 + 18;
      const direction = player.getCenter().x <= originX ? 1 : -1;

      for (let index = 0; index < quantity; index += 1) {
        spawnPickup({
          itemId: miningResult.resource,
          massValue: definition.value,
          x: originX + (Math.random() - 0.5) * 8,
          y: originY + (Math.random() - 0.5) * 6,
          vx: direction * (70 + Math.random() * 90) + (Math.random() - 0.5) * 45,
          vy: -(140 + Math.random() * 95),
          grounded: false,
          rotation: Math.random() * Math.PI * 2,
          angularVelocity: (Math.random() - 0.5) * 6,
          bobTime: Math.random() * Math.PI * 2,
          radius: PICKUP_RADIUS,
          color: definition.color,
          glow: definition.glow,
        });
      }
    },

    spawnTreasure(chest, column, row) {
      const player = getPlayer();
      const originX = column * 32 + 16;
      const originY = row * 32 + 18;
      const direction = player.getCenter().x <= originX ? 1 : -1;

      spawnPickup({
        kind: "treasure",
        chest,
        massValue: Math.max(10, Math.round(getChestRewardPowerScale(chest) * 100)),
        x: originX,
        y: originY,
        vx: direction * (84 + Math.random() * 40),
        vy: -(150 + Math.random() * 70),
        grounded: false,
        rotation: Math.random() * Math.PI * 2,
        angularVelocity: (Math.random() - 0.5) * 4,
        bobTime: Math.random() * Math.PI * 2,
        radius: PICKUP_RADIUS + 4,
        color: "#f4c65c",
        glow: "rgba(244, 198, 92, 0.45)",
        accent: "#fff2c4",
      });
    },

    update(dt) {
      const player = getPlayer();
      const inventory = getInventory();
      const playerCenter = player.getCenter();
      const pickups = getPickups();
      const remainingPickups = [];

      for (const pickup of pickups) {
        stepPickup(pickup, dt);
        const dx = playerCenter.x - pickup.transform.x;
        const dy = playerCenter.y - pickup.transform.y;
        const distance = Math.hypot(dx, dy);
        const isTreasure = isTreasurePickup(pickup);
        const canCollect = isTreasure || inventory.hasSpaceFor(pickup.collectable.itemId, 1);
        const magnetBonus = getPickupMagnetBonus(player);
        const magnetRange = getPickupMagnetRange(magnetBonus);

        if (canCollect && distance < magnetRange) {
          const attraction = getPickupAttractionStrength({
            pickup,
            isTreasure,
            magnetBonus,
            distance,
          });
          applyPickupMagnet(pickup, { dx, dy, attraction, dt });
        }

        applyPickupGravity(pickup, dt);
        pickup.visual.rotation += pickup.visual.angularVelocity * dt;
        updatePickupPhysics(pickup, getWorld(), dt, kinematicsSystem);

        if (canCollect && distance < (isTreasure ? PICKUP_COLLECT_RANGE + 8 : PICKUP_COLLECT_RANGE)) {
          if (isTreasure) {
            audio.playSound("treasureChest", { volume: 0.24 });
            onTreasureCollected(pickup.collectable.chest);
            continue;
          }

          const result = inventory.addItem(pickup.collectable.itemId, 1);
          if (result.added > 0) {
            onItemCollected(pickup.collectable.itemId);
            const nextPlayerCenter = player.getCenter();
            floatingTextSystem.spawnPickupText({
              itemId: pickup.collectable.itemId,
              originX: nextPlayerCenter.x,
              originY: player.transform.y - 12,
            });
            audio.playSound("orePop", { playbackRate: 1.16 + Math.random() * 0.08, volume: 0.18 });
            continue;
          }
        }

        remainingPickups.push(pickup);
      }

      pickups.splice(0, pickups.length, ...remainingPickups);
    },
  };
}