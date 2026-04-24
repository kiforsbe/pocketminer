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

class PickupEntity {
  constructor({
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
    this.entity = new Entity();
    this.transform = this.entity.addComponent("transform", new TransformComponent({
      x,
      y,
      width: radius * 2,
      height: radius * 2,
      spriteWidth: radius * 2,
      spriteHeight: radius * 2,
    }));
    this.physics = this.entity.addComponent("physics", new PickupPhysicsComponent({
      vx,
      vy,
      grounded,
      massValue,
    }));
    this.visual = this.entity.addComponent("visual", new PickupVisualComponent({
      kind,
      radius,
      color,
      glow,
      accent,
      rotation,
      angularVelocity,
      bobTime,
    }));
    this.collectable = this.entity.addComponent("collectable", new PickupCollectableComponent({
      itemId,
      chest,
    }));
    this.ecs = this.entity;
  }

  get kind() { return this.visual.kind; }
  set kind(value) { this.visual.kind = value; }
  get itemId() { return this.collectable.itemId; }
  set itemId(value) { this.collectable.itemId = value; }
  get chest() { return this.collectable.chest; }
  set chest(value) { this.collectable.chest = value; }
  get massValue() { return this.physics.massValue; }
  set massValue(value) { this.physics.massValue = value; }
  get x() { return this.transform.x; }
  set x(value) { this.transform.x = value; }
  get y() { return this.transform.y; }
  set y(value) { this.transform.y = value; }
  get vx() { return this.physics.vx; }
  set vx(value) { this.physics.vx = value; }
  get vy() { return this.physics.vy; }
  set vy(value) { this.physics.vy = value; }
  get grounded() { return this.physics.grounded; }
  set grounded(value) { this.physics.grounded = value; }
  get rotation() { return this.visual.rotation; }
  set rotation(value) { this.visual.rotation = value; }
  get angularVelocity() { return this.visual.angularVelocity; }
  set angularVelocity(value) { this.visual.angularVelocity = value; }
  get bobTime() { return this.visual.bobTime; }
  set bobTime(value) { this.visual.bobTime = value; }
  get radius() { return this.visual.radius; }
  set radius(value) { this.visual.radius = value; }
  get color() { return this.visual.color; }
  set color(value) { this.visual.color = value; }
  get glow() { return this.visual.glow; }
  set glow(value) { this.visual.glow = value; }
  get accent() { return this.visual.accent; }
  set accent(value) { this.visual.accent = value; }

  isTreasure() {
    return this.kind === "treasure";
  }

  step(dt) {
    this.bobTime += dt * PICKUP_BOB_SPEED;
  }

  applyMagnet({ dx, dy, attraction, dt }) {
    const distance = Math.max(Math.hypot(dx, dy), 1);
    this.vx += (dx / distance) * attraction * dt;
    this.vy += (dy / distance) * attraction * dt;
  }

  applyGravity(dt) {
    this.vy += PICKUP_GRAVITY * dt;
  }

  integrate(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.rotation += this.angularVelocity * dt;
    this.grounded = false;
  }

  resolveCollisions(world) {
    const floorTile = world.getTileAtPixel(this.x, this.y + this.radius + 1);
    if (floorTile?.solid) {
      const row = Math.floor((this.y + this.radius + 1) / 32);
      this.y = row * 32 - this.radius - 0.01;
      if (Math.abs(this.vy) > 80) {
        this.vy *= -0.28;
      } else {
        this.vy = 0;
        this.grounded = true;
      }
      this.vx *= 0.88;
    }

    const leftTile = world.getTileAtPixel(this.x - this.radius, this.y);
    if (leftTile?.solid) {
      const column = Math.floor((this.x - this.radius) / 32);
      this.x = (column + 1) * 32 + this.radius;
      this.vx = Math.abs(this.vx) * 0.35;
    }

    const rightTile = world.getTileAtPixel(this.x + this.radius, this.y);
    if (rightTile?.solid) {
      const column = Math.floor((this.x + this.radius) / 32);
      this.x = column * 32 - this.radius;
      this.vx = -Math.abs(this.vx) * 0.35;
    }
  }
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
    getPickups().push(new PickupEntity(pickup));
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