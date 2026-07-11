import { ITEM_DEFINITIONS } from "../core/inventory.js";
import { TILE_SIZE } from "../core/tile.js";
import { Entity, PickupCollectableComponent, PickupPhysicsComponent, PickupVisualComponent, TransformComponent } from "../core/ecsComponents.js";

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

export class PickupEntity {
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
    // spawn origin kept for debugging drop physics (see window.__probePickups)
    this.spawnX = x;
    this.spawnY = y;
  }
  #getMassValue() {
    if (typeof this.physics.massValue === "number") {
      return Math.max(1, this.physics.massValue);
    }

    if (this.collectable.itemId) {
      return Math.max(1, ITEM_DEFINITIONS[this.collectable.itemId]?.value ?? 1);
    }

    return 1;
  }

  #getMassDrag() {
    return 1 + (this.#getMassValue() - 1) * PICKUP_MASS_DRAG_PER_VALUE;
  }

  isTreasure() {
    return this.visual.kind === "treasure";
  }

  getAttractionStrength({ magnetBonus, distance }) {
    const isTreasure = this.isTreasure();
    const baseAttraction = isTreasure ? PICKUP_TREASURE_ATTRACTION_BASE : PICKUP_RESOURCE_ATTRACTION_BASE;
    const minimumAttraction = isTreasure ? 140 : 90;
    const rawAttraction = Math.max(
      minimumAttraction,
      baseAttraction + PICKUP_MAGNET_FORCE_PER_BONUS * magnetBonus - distance * PICKUP_MAGNET_DISTANCE_FALLOFF,
    );
    return rawAttraction / this.#getMassDrag();
  }

  step(dt) {
    this.visual.bobTime += dt * PICKUP_BOB_SPEED;
    this.visual.rotation += this.visual.angularVelocity * dt;
  }

  applyMagnet({ dx, dy, attraction, dt }) {
    const distance = Math.max(Math.hypot(dx, dy), 1);
    this.physics.vx += (dx / distance) * attraction * dt;
    this.physics.vy += (dy / distance) * attraction * dt;
  }

  applyGravity(dt) {
    this.physics.vy += PICKUP_GRAVITY * dt;
  }

  updatePhysics(world, dt, kinematicsSystem) {
    const previousVx = this.physics.vx;
    const previousVy = this.physics.vy;

    kinematicsSystem.update({
      transform: this.transform,
      motion: this.physics,
      world,
      dt,
    });

    if (this.physics.horizontalCollision) {
      this.physics.vx = -Math.sign(previousVx || 0) * Math.abs(previousVx) * 0.35;
    }

    if (this.physics.grounded) {
      if (Math.abs(previousVy) > 80) {
        this.physics.vy = -Math.abs(previousVy) * 0.28;
        this.physics.grounded = false;
      } else {
        this.physics.vx *= 0.88;
      }
    }
  }
}

export class PickupSystem {
  constructor({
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
    this.getPickups = getPickups;
    this.getPlayer = getPlayer;
    this.getWorld = getWorld;
    this.getInventory = getInventory;
    this.kinematicsSystem = kinematicsSystem;
    this.floatingTextSystem = floatingTextSystem;
    this.audio = audio;
    this.onItemCollected = onItemCollected;
    this.onTreasureCollected = onTreasureCollected;
  }

  static #getMagnetBonus(player) {
    return Math.max(0, player?.progress?.bonuses?.pickupMagnetism ?? 0);
  }

  static #getMagnetRange(magnetBonus) {
    const scaledRange = PICKUP_MAGNET_RANGE * (1 + magnetBonus);
    if (magnetBonus >= PICKUP_STRONG_MAGNET_THRESHOLD) {
      return Math.max(scaledRange, PICKUP_STRONG_MAGNET_RANGE);
    }

    return scaledRange;
  }

  static #getChestRewardPowerScale(chest) {
    return chest?.chest?.powerScale ?? chest?.powerScale ?? 0.1;
  }

  #spawnPickup(pickup) {
    this.getPickups().push(new PickupEntity(pickup));
  }

  spawnResources(miningResult, quantity) {
    const definition = ITEM_DEFINITIONS[miningResult.resource];
    if (!definition) {
      return;
    }

    const player = this.getPlayer();
    const originX = miningResult.column * TILE_SIZE + 16;
    const originY = miningResult.row * TILE_SIZE + 18;
    const direction = player.getCenter().x <= originX ? 1 : -1;

    for (let index = 0; index < quantity; index += 1) {
      this.#spawnPickup({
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
  }

  spawnTreasure(chest, column, row) {
    const player = this.getPlayer();
    const originX = column * TILE_SIZE + 16;
    const originY = row * TILE_SIZE + 18;
    const direction = player.getCenter().x <= originX ? 1 : -1;

    this.#spawnPickup({
      kind: "treasure",
      chest,
      massValue: Math.max(10, Math.round(PickupSystem.#getChestRewardPowerScale(chest) * 100)),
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
  }

  update(dt) {
    const player = this.getPlayer();
    const inventory = this.getInventory();
    const playerCenter = player.getCenter();
    const pickups = this.getPickups();
    const remainingPickups = [];

    for (const pickup of pickups) {
      pickup.step(dt);
      const dx = playerCenter.x - pickup.transform.x;
      const dy = playerCenter.y - pickup.transform.y;
      const distance = Math.hypot(dx, dy);
      const isTreasure = pickup.isTreasure();
      const canCollect = isTreasure || inventory.hasSpaceFor(pickup.collectable.itemId, 1);
      const magnetBonus = PickupSystem.#getMagnetBonus(player);
      const magnetRange = PickupSystem.#getMagnetRange(magnetBonus);

      if (canCollect && distance < magnetRange) {
        const attraction = pickup.getAttractionStrength({ magnetBonus, distance });
        pickup.applyMagnet({ dx, dy, attraction, dt });
      }

      pickup.applyGravity(dt);
      pickup.updatePhysics(this.getWorld(), dt, this.kinematicsSystem);

      if (canCollect && distance < (isTreasure ? PICKUP_COLLECT_RANGE + 8 : PICKUP_COLLECT_RANGE)) {
        if (isTreasure) {
          this.audio.playSound("treasureChest", { volume: 0.24 });
          this.onTreasureCollected(pickup.collectable.chest);
          continue;
        }

        const result = inventory.addItem(pickup.collectable.itemId, 1);
        if (result.added > 0) {
          this.onItemCollected(pickup.collectable.itemId);
          const nextPlayerCenter = player.getCenter();
          this.floatingTextSystem.spawnPickupText({
            itemId: pickup.collectable.itemId,
            originX: nextPlayerCenter.x,
            originY: player.transform.y - 12,
          });
          this.audio.playSound("orePop", { playbackRate: 1.16 + Math.random() * 0.08, volume: 0.18 });
          continue;
        }
      }

      remainingPickups.push(pickup);
    }

    pickups.splice(0, pickups.length, ...remainingPickups);
  }
}

export function createPickupSystem(options) {
  return new PickupSystem(options);
}