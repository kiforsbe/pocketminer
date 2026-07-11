import { ITEM_DEFINITIONS } from "../core/inventory.js";
import { Entity, LifetimeComponent, MotionComponent, ParticleVisualComponent, TransformComponent } from "../core/ecsComponents.js";
import { TILE_SIZE } from "../core/tile.js";

const PARTICLE_GRAVITY = 820;

export class ParticleEntity extends Entity {
  constructor({
    x,
    y,
    vx,
    vy,
    size,
    color,
    glow,
    rotation,
    angularVelocity,
    life,
    maxLife = life,
  }) {
    super();
    this.transform = this.addComponent("transform", new TransformComponent({
      x,
      y,
      width: 0,
      height: 0,
      spriteWidth: 0,
      spriteHeight: 0,
    }));
    this.motion = this.addComponent("motion", new MotionComponent({
      vx,
      vy,
      gravity: PARTICLE_GRAVITY,
      maxFallSpeed: Number.POSITIVE_INFINITY,
    }));
    this.visual = this.addComponent("visual", new ParticleVisualComponent({
      size,
      color,
      glow,
      rotation,
      angularVelocity,
    }));
    this.lifetime = this.addComponent("lifetime", new LifetimeComponent({
      life,
      maxLife,
    }));
  }
}

export class ParticleSystem {
  constructor({ getParticles, getPlayer }) {
    this.getParticles = getParticles;
    this.getPlayer = getPlayer;
  }

  #spawnParticle(particle) {
    this.getParticles().push(new ParticleEntity(particle));
  }

  spawnOreChunks(miningResult) {
    const palette = ITEM_DEFINITIONS[miningResult.resource];
    if (!palette) {
      return;
    }

    const player = this.getPlayer();
    const originX = miningResult.column * TILE_SIZE + 16;
    const originY = miningResult.row * TILE_SIZE + 16;
    const direction = player.getCenter().x <= originX ? 1 : -1;
    const count = 7 + Math.floor(Math.random() * 3);

    for (let index = 0; index < count; index += 1) {
      const life = 0.55 + Math.random() * 0.3;
      this.#spawnParticle({
        x: originX + (Math.random() - 0.5) * 10,
        y: originY + (Math.random() - 0.5) * 8,
        vx: direction * (120 + Math.random() * 90) + (Math.random() - 0.5) * 45,
        vy: -(110 + Math.random() * 120),
        size: 6 + Math.random() * 5,
        color: palette.color,
        glow: palette.glow,
        rotation: Math.random() * Math.PI * 2,
        angularVelocity: (Math.random() - 0.5) * 9,
        life,
        maxLife: life,
      });
    }
  }

  spawnExplosionBurst({ x, y }) {
    const count = 18;
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count + (Math.random() - 0.5) * 0.2;
      const speed = 100 + Math.random() * 180;
      const life = 0.34 + Math.random() * 0.26;
      this.#spawnParticle({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 7 + Math.random() * 7,
        color: index % 3 === 0 ? "#ffdf8b" : index % 2 === 0 ? "#ff8a52" : "#4a444c",
        glow: index % 3 === 0 ? "rgba(255, 223, 139, 0.44)" : "rgba(255, 133, 82, 0.34)",
        rotation: Math.random() * Math.PI * 2,
        angularVelocity: (Math.random() - 0.5) * 12,
        life,
        maxLife: life,
      });
    }
  }

  update(dt) {
    const particles = this.getParticles();
    const remainingParticles = particles
      .map((particle) => {
        particle.lifetime.life -= dt;
        particle.motion.vy += PARTICLE_GRAVITY * dt;
        particle.transform.x += particle.motion.vx * dt;
        particle.transform.y += particle.motion.vy * dt;
        particle.visual.rotation += particle.visual.angularVelocity * dt;
        return particle;
      })
      .filter((particle) => particle.lifetime.life > 0);
    particles.splice(0, particles.length, ...remainingParticles);
  }
}

export function createParticleSystem(options) {
  return new ParticleSystem(options);
}