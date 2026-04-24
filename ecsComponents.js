import { PLATFORM_SURFACE_OFFSET, TILE_SIZE } from "./tile.js";

let nextEntityId = 1;

export const DEFAULT_MOTION_GRAVITY = 1400;
export const DEFAULT_MOTION_MAX_FALL_SPEED = 920;

export class Entity {
  constructor() {
    this.id = nextEntityId;
    nextEntityId += 1;
    this.components = new Map();
  }

  addComponent(name, component) {
    this.components.set(name, component);
    this[name] = component;
    return component;
  }

  getComponent(name) {
    return this.components.get(name) ?? null;
  }

  hasComponent(name) {
    return this.components.has(name);
  }
}

export class EntityRegistry {
  constructor(initialGroups = {}) {
    this.groups = new Map();

    for (const [groupName, entries] of Object.entries(initialGroups)) {
      this.replaceGroup(groupName, entries);
    }
  }

  ensureGroup(groupName) {
    if (!this.groups.has(groupName)) {
      this.groups.set(groupName, []);
    }

    return this.groups.get(groupName);
  }

  getGroup(groupName) {
    return this.ensureGroup(groupName);
  }

  replaceGroup(groupName, entries = []) {
    const nextEntries = Array.isArray(entries) ? [...entries] : [];
    this.groups.set(groupName, nextEntries);
    return nextEntries;
  }

  add(groupName, entry) {
    this.ensureGroup(groupName).push(entry);
    return entry;
  }

  remove(groupName, matcher) {
    const group = this.ensureGroup(groupName);
    const predicate = typeof matcher === "function"
      ? matcher
      : (entry) => entry === matcher || entry?.id === matcher || entry?.entity?.id === matcher;
    const remainingEntries = group.filter((entry) => !predicate(entry));
    this.groups.set(groupName, remainingEntries);
    return remainingEntries;
  }

  clearGroup(groupName) {
    this.groups.set(groupName, []);
    return this.groups.get(groupName);
  }

  clearAll() {
    for (const groupName of this.groups.keys()) {
      this.groups.set(groupName, []);
    }
  }

  getEntries(groupNames = null) {
    if (!Array.isArray(groupNames) || groupNames.length === 0) {
      return Array.from(this.groups.values()).flat();
    }

    return groupNames.flatMap((groupName) => this.ensureGroup(groupName));
  }
}

export class TransformComponent {
  constructor({ x, y, width, height, spriteWidth = width, spriteHeight = height }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.spriteWidth = spriteWidth;
    this.spriteHeight = spriteHeight;
    this.column = Math.floor(x / TILE_SIZE);
    this.row = Math.floor(y / TILE_SIZE);
  }

  getCenter() {
    return {
      x: this.x + this.width * 0.5,
      y: this.y + this.height * 0.5,
    };
  }

  getDrawPosition(camera) {
    return {
      x: Math.round(this.x - camera.x - (this.spriteWidth - this.width) * 0.5),
      y: Math.round(this.y - camera.y - (this.spriteHeight - this.height)),
    };
  }

  getBlastOrigin() {
    return this.getCenter();
  }

  syncGridPosition() {
    this.column = Math.floor((this.x + this.width * 0.5) / TILE_SIZE);
    this.row = Math.floor((this.y + this.height * 0.5) / TILE_SIZE);
    return this;
  }
}

export class MotionComponent {
  constructor(initialState = {}) {
    this.vx = 0;
    this.vy = 0;
    this.impulseVx = 0;
    this.gravity = DEFAULT_MOTION_GRAVITY;
    this.maxFallSpeed = DEFAULT_MOTION_MAX_FALL_SPEED;
    this.jumpSpeed = 460;
    this.facing = 1;
    this.grounded = false;
    this.moveDirection = 0;
    this.behavior = "idle";
    this.behaviorTimeRemaining = 0;
    this.animationState = "idle";
    this.animationTime = 0;
    this.horizontalCollision = false;
    this.jumpedThisFrame = false;
    this.mineCooldown = 0;
    this.currentMiningTarget = null;
    this.footstepDistance = 0;
    this.jumpLockout = 0;
    this.dropThroughHoldTime = 0;
    this.dropThroughPlatformRow = null;
    Object.assign(this, initialState);
  }
  getCenter(transform) {
    return transform.getCenter();
  }

  getDrawPosition(transform, camera) {
    return transform.getDrawPosition(camera);
  }

  getBlastOrigin(transform) {
    return transform.getBlastOrigin();
  }

  syncGridPosition(transform) {
    transform.syncGridPosition();
    return transform;
  }

  setAnimationState(nextAnimationState) {
    if (this.animationState === nextAnimationState) {
      return;
    }

    this.animationState = nextAnimationState;
    this.animationTime = 0;
  }

  applyImpulse({ x = 0, y = 0 } = {}) {
    this.impulseVx = Math.max(-520, Math.min(520, this.impulseVx + x));
    this.vy = Math.max(-760, Math.min(760, this.vy + y));
    this.grounded = false;
  }

  jump() {
    if (!this.grounded) {
      return false;
    }

    this.vy = -this.jumpSpeed;
    this.grounded = false;
    this.jumpedThisFrame = true;
    return true;
  }

  decayHorizontalImpulse(dt, decayRate = 1680) {
    if (this.impulseVx === 0) {
      return;
    }

    const nextMagnitude = Math.max(0, Math.abs(this.impulseVx) - decayRate * dt);
    this.impulseVx = nextMagnitude * Math.sign(this.impulseVx);
  }

  resolveHorizontal(transform, world) {
    if (this.vx === 0) {
      return;
    }

    const movingRight = this.vx > 0;
    const checkX = movingRight ? transform.x + transform.width : transform.x;
    const startRow = Math.floor((transform.y + 2) / TILE_SIZE);
    const endRow = Math.floor((transform.y + transform.height - 2) / TILE_SIZE);
    const column = Math.floor(checkX / TILE_SIZE);

    for (let row = startRow; row <= endRow; row += 1) {
      if (!world.isSolid(column, row)) {
        continue;
      }

      if (movingRight) {
        transform.x = column * TILE_SIZE - transform.width - 0.01;
      } else {
        transform.x = (column + 1) * TILE_SIZE + 0.01;
      }

      this.vx = 0;
      this.horizontalCollision = true;
      break;
    }
  }

  resolveVertical(transform, world, previousY, { ignorePlatformCollision = () => false } = {}) {
    if (this.vy === 0) {
      return;
    }

    const movingDown = this.vy > 0;
    const checkY = movingDown ? transform.y + transform.height : transform.y;
    const startColumn = Math.floor((transform.x + 2) / TILE_SIZE);
    const endColumn = Math.floor((transform.x + transform.width - 2) / TILE_SIZE);
    const row = Math.floor(checkY / TILE_SIZE);
    const previousBottom = previousY + transform.height;

    for (let column = startColumn; column <= endColumn; column += 1) {
      if (movingDown && !ignorePlatformCollision(row) && world.isPlatform(column, row)) {
        const platformY = row * TILE_SIZE + PLATFORM_SURFACE_OFFSET;
        const currentBottom = transform.y + transform.height;
        if (previousBottom <= platformY && currentBottom >= platformY) {
          transform.y = platformY - transform.height - 0.01;
          this.grounded = true;
          this.vy = 0;
          return;
        }
      }

      if (!world.isSolid(column, row)) {
        continue;
      }

      if (movingDown) {
        transform.y = row * TILE_SIZE - transform.height - 0.01;
        this.grounded = true;
      } else {
        transform.y = (row + 1) * TILE_SIZE + 0.01;
      }

      this.vy = 0;
      return;
    }
  }

  clampHorizontal(transform, world) {
    const maxX = Math.max(0, world.pixelWidth - transform.width);
    transform.x = Math.max(0, Math.min(transform.x, maxX));
  }
}

export class PickupPhysicsComponent {
  constructor({ vx = 0, vy = 0, grounded = false, massValue = 1, gravity = 980, maxFallSpeed = 980 }) {
    this.vx = vx;
    this.vy = vy;
    this.grounded = grounded;
    this.massValue = massValue;
    this.gravity = gravity;
    this.maxFallSpeed = maxFallSpeed;
    this.horizontalCollision = false;
  }

  resolveHorizontal(transform, world) {
    if (this.vx === 0) {
      return;
    }

    const movingRight = this.vx > 0;
    const checkX = movingRight ? transform.x + transform.width : transform.x;
    const startRow = Math.floor((transform.y + 2) / TILE_SIZE);
    const endRow = Math.floor((transform.y + transform.height - 2) / TILE_SIZE);
    const column = Math.floor(checkX / TILE_SIZE);

    for (let row = startRow; row <= endRow; row += 1) {
      if (!world.isSolid(column, row)) {
        continue;
      }

      if (movingRight) {
        transform.x = column * TILE_SIZE - transform.width - 0.01;
      } else {
        transform.x = (column + 1) * TILE_SIZE + 0.01;
      }

      this.vx = 0;
      this.horizontalCollision = true;
      break;
    }
  }

  resolveVertical(transform, world, previousY) {
    if (this.vy === 0) {
      return;
    }

    const movingDown = this.vy > 0;
    const checkY = movingDown ? transform.y + transform.height : transform.y;
    const startColumn = Math.floor((transform.x + 2) / TILE_SIZE);
    const endColumn = Math.floor((transform.x + transform.width - 2) / TILE_SIZE);
    const row = Math.floor(checkY / TILE_SIZE);
    const previousBottom = previousY + transform.height;

    for (let column = startColumn; column <= endColumn; column += 1) {
      if (movingDown && world.isPlatform(column, row)) {
        const platformY = row * TILE_SIZE + PLATFORM_SURFACE_OFFSET;
        const currentBottom = transform.y + transform.height;
        if (previousBottom <= platformY && currentBottom >= platformY) {
          transform.y = platformY - transform.height - 0.01;
          this.grounded = true;
          this.vy = 0;
          return;
        }
      }

      if (!world.isSolid(column, row)) {
        continue;
      }

      if (movingDown) {
        transform.y = row * TILE_SIZE - transform.height - 0.01;
        this.grounded = true;
      } else {
        transform.y = (row + 1) * TILE_SIZE + 0.01;
      }

      this.vy = 0;
      return;
    }
  }

  clampHorizontal(transform, world) {
    const maxX = Math.max(0, world.pixelWidth - transform.width);
    transform.x = Math.max(0, Math.min(transform.x, maxX));
  }
}

export class PickupVisualComponent {
  constructor({ kind = "resource", radius, color, glow, accent = null, rotation = 0, angularVelocity = 0, bobTime = 0 }) {
    this.kind = kind;
    this.radius = radius;
    this.color = color;
    this.glow = glow;
    this.accent = accent;
    this.rotation = rotation;
    this.angularVelocity = angularVelocity;
    this.bobTime = bobTime;
  }
}

export class PickupCollectableComponent {
  constructor({ itemId = null, chest = null }) {
    this.itemId = itemId;
    this.chest = chest;
  }
}

export class PlayerActionComponent {
  constructor() {
    this.animation = "idle";
    this.animationTime = 0;
    this.jumpedThisFrame = false;
    this.footstepDistance = 0;
    this.mineCooldown = 0;
    this.currentMiningTarget = null;
    this.dropThroughHoldTime = 0;
    this.dropThroughPlatformRow = null;
  }
}

export class PlayerProgressComponent {
  constructor({ miningPower, bonuses, defaultBonuses }) {
    this.baseMiningPower = miningPower;
    this.defaultBonuses = defaultBonuses;
    this.bonuses = { ...defaultBonuses };
    this.setPermanentBonuses(bonuses);
  }

  setPermanentBonuses(bonuses = this.defaultBonuses) {
    this.bonuses = {
      ...this.defaultBonuses,
      ...bonuses,
    };
  }
}

export class BombStateComponent {
  constructor({
    vy = 0,
    fuseRemaining,
    animationElapsed = 0,
    damage,
    blastRadius,
    spriteRow = 0,
  }) {
    this.vy = vy;
    this.fuseRemaining = fuseRemaining;
    this.animationElapsed = animationElapsed;
    this.damage = damage;
    this.blastRadius = blastRadius;
    this.spriteRow = spriteRow;
  }
}

export class LifetimeComponent {
  constructor({ life, maxLife = life }) {
    this.life = life;
    this.maxLife = maxLife;
  }
}

export class ParticleVisualComponent {
  constructor({ size, color, glow, rotation = 0, angularVelocity = 0 }) {
    this.size = size;
    this.color = color;
    this.glow = glow;
    this.rotation = rotation;
    this.angularVelocity = angularVelocity;
  }
}

export class FloatingTextVisualComponent {
  constructor({ text, color, outlineColor = null, iconItemId = null }) {
    this.text = text;
    this.color = color;
    this.outlineColor = outlineColor;
    this.iconItemId = iconItemId;
  }
}

export class DebrisStateComponent {
  constructor({ type, variant = 0, targetRow = null, targetIsPlatform = false }) {
    this.type = type;
    this.variant = variant;
    this.targetRow = targetRow;
    this.targetIsPlatform = targetIsPlatform;
  }
}

export class ChestStateComponent {
  constructor({ id, stratumIndex, stratumName, powerScale }) {
    this.id = id;
    this.stratumIndex = stratumIndex;
    this.stratumName = stratumName;
    this.powerScale = powerScale;
  }
}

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
