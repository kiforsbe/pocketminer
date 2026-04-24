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
    ecs: entity,
    transform,
    physics,
    visual,
    collectable,
    get kind() { return visual.kind; },
    set kind(value) { visual.kind = value; },
    get itemId() { return collectable.itemId; },
    set itemId(value) { collectable.itemId = value; },
    get chest() { return collectable.chest; },
    set chest(value) { collectable.chest = value; },
    get massValue() { return physics.massValue; },
    set massValue(value) { physics.massValue = value; },
    get x() { return transform.x; },
    set x(value) { transform.x = value; },
    get y() { return transform.y; },
    set y(value) { transform.y = value; },
    get vx() { return physics.vx; },
    set vx(value) { physics.vx = value; },
    get vy() { return physics.vy; },
    set vy(value) { physics.vy = value; },
    get grounded() { return physics.grounded; },
    set grounded(value) { physics.grounded = value; },
    get rotation() { return visual.rotation; },
    set rotation(value) { visual.rotation = value; },
    get angularVelocity() { return visual.angularVelocity; },
    set angularVelocity(value) { visual.angularVelocity = value; },
    get bobTime() { return visual.bobTime; },
    set bobTime(value) { visual.bobTime = value; },
    get radius() { return visual.radius; },
    set radius(value) { visual.radius = value; },
    get color() { return visual.color; },
    set color(value) { visual.color = value; },
    get glow() { return visual.glow; },
    set glow(value) { visual.glow = value; },
    get accent() { return visual.accent; },
    set accent(value) { visual.accent = value; },
    isTreasure() {
      return visual.kind === "treasure";
    },
    step(dt) {
      visual.bobTime += dt * PICKUP_BOB_SPEED;
    },
    applyMagnet({ dx, dy, attraction, dt }) {
      const distance = Math.max(Math.hypot(dx, dy), 1);
      physics.vx += (dx / distance) * attraction * dt;
      physics.vy += (dy / distance) * attraction * dt;
    },
    applyGravity(dt) {
      physics.vy += PICKUP_GRAVITY * dt;
    },
    integrate(dt) {
      transform.x += physics.vx * dt;
      transform.y += physics.vy * dt;
      visual.rotation += visual.angularVelocity * dt;
      physics.grounded = false;
    },
    resolveCollisions(world) {
      const floorTile = world.getTileAtPixel(transform.x, transform.y + visual.radius + 1);
      if (floorTile?.solid) {
        const row = Math.floor((transform.y + visual.radius + 1) / 32);
        transform.y = row * 32 - visual.radius - 0.01;
        if (Math.abs(physics.vy) > 80) {
          physics.vy *= -0.28;
        } else {
          physics.vy = 0;
          physics.grounded = true;
        }
        physics.vx *= 0.88;
      }

      const leftTile = world.getTileAtPixel(transform.x - visual.radius, transform.y);
      if (leftTile?.solid) {
        const column = Math.floor((transform.x - visual.radius) / 32);
        transform.x = (column + 1) * 32 + visual.radius;
        physics.vx = Math.abs(physics.vx) * 0.35;
      }

      const rightTile = world.getTileAtPixel(transform.x + visual.radius, transform.y);
      if (rightTile?.solid) {
        const column = Math.floor((transform.x + visual.radius) / 32);
        transform.x = column * 32 - visual.radius;
        physics.vx = -Math.abs(physics.vx) * 0.35;
      }
    },
  };
}

function getPickupMagnetBonus(player) {
  return Math.max(0, player?.bonuses?.pickupMagnetism ?? 0);
}

function getPickupMassValue(pickup) {
  if (typeof pickup?.massValue === "number") {
    return Math.max(1, pickup.massValue);
  }

  if (pickup?.itemId) {
    return Math.max(1, ITEM_DEFINITIONS[pickup.itemId]?.value ?? 1);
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

export function createPickupSystem({
  getPickups,
  setPickups,
  getPlayer,
  getWorld,
  getInventory,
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
        massValue: Math.max(10, Math.round((chest?.powerScale ?? 0.1) * 100)),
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
      const remainingPickups = [];

      for (const pickup of getPickups()) {
        pickup.step(dt);
        const dx = playerCenter.x - pickup.x;
        const dy = playerCenter.y - pickup.y;
        const distance = Math.hypot(dx, dy);
        const isTreasure = pickup.isTreasure();
        const canCollect = isTreasure || inventory.hasSpaceFor(pickup.itemId, 1);
        const magnetBonus = getPickupMagnetBonus(player);
        const magnetRange = getPickupMagnetRange(magnetBonus);

        if (canCollect && distance < magnetRange) {
          const attraction = getPickupAttractionStrength({
            pickup,
            isTreasure,
            magnetBonus,
            distance,
          });
          pickup.applyMagnet({ dx, dy, attraction, dt });
        }

        pickup.applyGravity(dt);
        pickup.integrate(dt);

        pickup.resolveCollisions(getWorld());

        if (canCollect && distance < (isTreasure ? PICKUP_COLLECT_RANGE + 8 : PICKUP_COLLECT_RANGE)) {
          if (isTreasure) {
            audio.playSound("treasureChest", { volume: 0.24 });
            onTreasureCollected(pickup.chest);
            continue;
          }

          const result = inventory.addItem(pickup.itemId, 1);
          if (result.added > 0) {
            onItemCollected(pickup.itemId);
            const nextPlayerCenter = player.getCenter();
            floatingTextSystem.spawnPickupText({
              itemId: pickup.itemId,
              originX: nextPlayerCenter.x,
              originY: player.y - 12,
            });
            audio.playSound("orePop", { playbackRate: 1.16 + Math.random() * 0.08, volume: 0.18 });
            continue;
          }
        }

        remainingPickups.push(pickup);
      }

      setPickups(remainingPickups);
    },
  };
}