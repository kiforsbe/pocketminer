import { ITEM_DEFINITIONS } from "../core/inventory.js";
import { RendererSubsystem } from "./rendererSubsystem.js";
import { TILE_SIZE } from "../core/tile.js";
import { SHEEP_BOMB_KIND } from "../systems/sheepBombEcs.js";

const PLAYER_FRAME_WIDTH = 32;
const PLAYER_FRAME_HEIGHT = 32;
export const SHEEP_FRAME_COLUMNS = 7;
export const SHEEP_FRAME_ROWS = 5;

class EntityTypeRenderer extends RendererSubsystem {
  isVisible(x, y, width, height, padding = 0) {
    return !(
      x + width < -padding
      || y + height < -padding
      || x > this.viewport.width + padding
      || y > this.viewport.height + padding
    );
  }

  drawSpriteFrame({
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    destX,
    destY,
    destWidth = sourceWidth,
    destHeight = sourceHeight,
    flipX = false,
  }) {
    if (!image) {
      return false;
    }

    this.ctx.save();
    if (flipX) {
      this.ctx.translate(destX + destWidth, destY);
      this.ctx.scale(-1, 1);
      this.ctx.drawImage(
        image,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        destWidth,
        destHeight,
      );
    } else {
      this.ctx.drawImage(
        image,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        destX,
        destY,
        destWidth,
        destHeight,
      );
    }
    this.ctx.restore();
    return true;
  }

  drawSpriteSheetFrame({
    image,
    frame,
    row = 0,
    frameWidth,
    frameHeight,
    destX,
    destY,
    destWidth = frameWidth,
    destHeight = frameHeight,
    flipX = false,
  }) {
    return this.drawSpriteFrame({
      image,
      sourceX: frame * frameWidth,
      sourceY: row * frameHeight,
      sourceWidth: frameWidth,
      sourceHeight: frameHeight,
      destX,
      destY,
      destWidth,
      destHeight,
      flipX,
    });
  }
}

class PlayerRenderer extends EntityTypeRenderer {
  getPlayerAnimationFrame(player) {
    const { actions, progress } = player;
    const animation = actions.animation;
    const animationTime = actions.animationTime;
    const miningSwingInterval = 0.6 / (1 + progress.bonuses.swingRate);
    const animationSet = {
      idle: { start: 0, frames: 4, fps: 5 },
      walk: { start: 4, frames: 6, fps: 10 },
      mining: { start: 10, frames: 4 },
    }[animation] ?? { start: 0, frames: 4, fps: 5 };
    const fps = animation === "mining"
      ? animationSet.frames / miningSwingInterval
      : animationSet.fps;
    const frame = Math.floor(animationTime * fps) % animationSet.frames;
    return animationSet.start + frame;
  }

  draw(player) {
    const { transform, motion } = player;
    const drawX = Math.round(transform.x - this.camera.x - (PLAYER_FRAME_WIDTH - transform.width) * 0.5);
    const drawY = Math.round(transform.y - this.camera.y - (PLAYER_FRAME_HEIGHT - transform.height));
    const frame = this.getPlayerAnimationFrame(player);

    const didDraw = this.drawSpriteSheetFrame({
      image: this.assets?.spritesheet,
      frame,
      frameWidth: PLAYER_FRAME_WIDTH,
      frameHeight: PLAYER_FRAME_HEIGHT,
      destX: drawX,
      destY: drawY,
      flipX: motion.facing < 0,
    });

    if (didDraw) {
      return;
    }

    this.ctx.fillStyle = "#e2a94b";
    this.ctx.fillRect(drawX + 8, drawY + 8, 16, 24);
  }
}

const AI_EDGE_COLORS = Object.freeze({
  walk: "#7fd77f",
  fall: "#7fbfff",
  jump: "#ffd77f",
  dig: "#ff9f5f",
  platform: "#df8fff",
});

class AiDebugRenderer extends EntityTypeRenderer {
  draw(aiDebug, player) {
    if (!aiDebug?.active || !player) {
      return;
    }

    this.#drawDanger(aiDebug);
    this.#drawPlan(aiDebug);
    this.#drawCandidates(aiDebug);
    this.#drawAim(aiDebug);
    this.#drawStatus(aiDebug, player);
  }

  #cellScreen(column, row) {
    return {
      x: column * TILE_SIZE - this.camera.x,
      y: row * TILE_SIZE - this.camera.y,
    };
  }

  #drawDanger(aiDebug) {
    if (typeof aiDebug.isDangerCell !== "function") {
      return;
    }

    const startColumn = Math.floor(this.camera.x / TILE_SIZE);
    const endColumn = Math.ceil((this.camera.x + this.viewport.width) / TILE_SIZE);
    const startRow = Math.floor(this.camera.y / TILE_SIZE);
    const endRow = Math.ceil((this.camera.y + this.viewport.height) / TILE_SIZE);
    this.ctx.save();
    this.ctx.fillStyle = "rgba(255, 40, 40, 0.14)";
    for (let row = startRow; row < endRow; row += 1) {
      for (let column = startColumn; column < endColumn; column += 1) {
        if (aiDebug.isDangerCell(column, row)) {
          const point = this.#cellScreen(column, row);
          this.ctx.fillRect(point.x, point.y, TILE_SIZE, TILE_SIZE);
        }
      }
    }
    this.ctx.restore();
  }

  #drawPlan(aiDebug) {
    const plan = aiDebug.plan;
    if (!plan?.steps?.length) {
      return;
    }

    this.ctx.save();
    this.ctx.lineWidth = 2;
    let previous = null;
    for (let index = 0; index < plan.steps.length; index += 1) {
      const step = plan.steps[index];
      const point = this.#cellScreen(step.column, step.row);
      const centerX = point.x + TILE_SIZE * 0.5;
      const centerY = point.y + TILE_SIZE * 0.5;
      const color = AI_EDGE_COLORS[step.kind] ?? "#ffffff";
      const isCurrent = index === plan.stepIndex;

      if (previous) {
        this.ctx.strokeStyle = color;
        this.ctx.globalAlpha = index < plan.stepIndex ? 0.25 : 0.9;
        this.ctx.beginPath();
        this.ctx.moveTo(previous.x, previous.y);
        this.ctx.lineTo(centerX, centerY);
        this.ctx.stroke();
      }

      this.ctx.globalAlpha = index < plan.stepIndex ? 0.25 : 1;
      this.ctx.fillStyle = color;
      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, isCurrent ? 5 : 3, 0, Math.PI * 2);
      this.ctx.fill();
      previous = { x: centerX, y: centerY };
    }

    const goal = this.#cellScreen(plan.goal.column, plan.goal.row);
    this.ctx.globalAlpha = 1;
    this.ctx.strokeStyle = "#ffe14d";
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(goal.x + 2, goal.y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    this.ctx.fillStyle = "#ffe14d";
    this.ctx.font = "10px monospace";
    this.ctx.fillText(`${plan.rate.toFixed(1)} €/s`, goal.x, goal.y - 4);
    this.ctx.restore();
  }

  #drawCandidates(aiDebug) {
    const candidates = aiDebug.candidates ?? [];
    this.ctx.save();
    this.ctx.font = "9px monospace";
    for (let index = 1; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      const point = this.#cellScreen(candidate.column, candidate.row);
      this.ctx.globalAlpha = 0.55;
      this.ctx.strokeStyle = "#9ad1ff";
      this.ctx.strokeRect(point.x + 6, point.y + 6, TILE_SIZE - 12, TILE_SIZE - 12);
      this.ctx.fillStyle = "#9ad1ff";
      this.ctx.fillText(candidate.rate.toFixed(1), point.x + 2, point.y - 2);
    }
    this.ctx.restore();
  }

  #drawAim(aiDebug) {
    this.ctx.save();
    if (aiDebug.pointerWorld) {
      const x = aiDebug.pointerWorld.x - this.camera.x;
      const y = aiDebug.pointerWorld.y - this.camera.y;
      this.ctx.strokeStyle = "#ff6a5f";
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.arc(x, y, 7, 0, Math.PI * 2);
      this.ctx.stroke();
    }

    if (aiDebug.placementAimWorld) {
      const x = aiDebug.placementAimWorld.x - this.camera.x;
      const y = aiDebug.placementAimWorld.y - this.camera.y;
      this.ctx.strokeStyle = "#df8fff";
      this.ctx.lineWidth = 2;
      this.ctx.strokeRect(x - 8, y - 8, 16, 16);
    }
    this.ctx.restore();
  }

  #drawStatus(aiDebug, player) {
    const lines = [
      `AI ${String(aiDebug.state ?? "?").toUpperCase()}  step ${aiDebug.plan ? `${aiDebug.plan.stepIndex + 1}/${aiDebug.plan.steps.length}` : "-"}`,
      `rate ${aiDebug.plan ? aiDebug.plan.rate.toFixed(2) : "-"} €/s  cost ${aiDebug.plan ? aiDebug.plan.costSeconds.toFixed(1) : "-"}s`,
      `replan: ${aiDebug.lastReplanReason ?? "-"}  flood: ${aiDebug.floodDone ? "done" : "..."}`,
      `stuck ${aiDebug.watchdog ? aiDebug.watchdog.stuckSeconds.toFixed(2) : "0"}s  trips ${aiDebug.watchdog?.trips ?? 0}`,
      `in: [${(aiDebug.actionsDown ?? []).join(" ")}] mov ${aiDebug.movementX ?? 0}`,
    ];

    this.ctx.save();
    this.ctx.font = "11px monospace";
    const width = 250;
    const x = 8;
    let y = 64;
    this.ctx.fillStyle = "rgba(10, 12, 20, 0.72)";
    this.ctx.fillRect(x - 4, y - 12, width, lines.length * 14 + 8);
    this.ctx.fillStyle = "#d8f0ff";
    for (const line of lines) {
      this.ctx.fillText(line, x, y);
      y += 14;
    }
    this.ctx.restore();
  }
}

class ParticleRenderer extends EntityTypeRenderer {
  draw(particles = []) {
    for (const particle of particles) {
      const { transform, visual, lifetime } = particle;
      const x = transform.x - this.camera.x;
      const y = transform.y - this.camera.y;
      if (!this.isVisible(x, y, 0, 0, 24)) {
        continue;
      }

      this.ctx.save();
      this.ctx.translate(x, y);
      this.ctx.rotate(visual.rotation);
      this.ctx.globalAlpha = Math.max(0, lifetime.life / lifetime.maxLife);
      this.ctx.fillStyle = visual.glow;
      this.ctx.beginPath();
      this.ctx.arc(0, 0, visual.size * 0.75, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.fillStyle = visual.color;
      this.ctx.fillRect(-visual.size * 0.5, -visual.size * 0.5, visual.size, visual.size);
      this.ctx.restore();
    }
  }
}

class PickupRenderer extends EntityTypeRenderer {
  draw(pickups = []) {
    for (const pickup of pickups) {
      const { transform, visual } = pickup;
      const x = transform.x - this.camera.x;
      const y = transform.y - this.camera.y + Math.sin(visual.bobTime) * 2.5;
      if (!this.isVisible(x, y, 0, 0, 32)) {
        continue;
      }

      this.ctx.save();
      this.ctx.translate(x, y);
      this.ctx.rotate(visual.rotation);
      if (visual.kind === "treasure") {
        const pulse = 1 + Math.sin(visual.bobTime * 2.4) * 0.12;
        this.ctx.fillStyle = visual.glow;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, visual.radius * 1.75 * pulse, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.strokeStyle = "rgba(255, 240, 190, 0.92)";
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, visual.radius * 1.28 * pulse, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.fillStyle = visual.color;
        this.ctx.beginPath();
        this.ctx.moveTo(0, -visual.radius);
        this.ctx.lineTo(visual.radius * 0.78, 0);
        this.ctx.lineTo(0, visual.radius);
        this.ctx.lineTo(-visual.radius * 0.78, 0);
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.fillStyle = visual.accent ?? "#fff2c4";
        this.ctx.fillRect(-2, -visual.radius * 0.62, 4, visual.radius * 1.24);
        this.ctx.fillRect(-visual.radius * 0.62, -2, visual.radius * 1.24, 4);
        this.ctx.restore();
        continue;
      }

      this.ctx.fillStyle = visual.glow;
      this.ctx.beginPath();
      this.ctx.arc(0, 0, visual.radius * 1.15, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.fillStyle = visual.color;
      this.ctx.fillRect(-visual.radius * 0.55, -visual.radius * 0.55, visual.radius * 1.1, visual.radius * 1.1);
      this.ctx.strokeStyle = "rgba(255, 240, 211, 0.5)";
      this.ctx.lineWidth = 1.5;
      this.ctx.strokeRect(-visual.radius * 0.55, -visual.radius * 0.55, visual.radius * 1.1, visual.radius * 1.1);
      this.ctx.restore();
    }
  }
}

class CombatTextRenderer extends EntityTypeRenderer {
  constructor(renderer, worldRenderer) {
    super(renderer);
    this.worldRenderer = worldRenderer;
  }

  draw(floatingTexts = []) {
    this.ctx.save();
    this.ctx.textBaseline = "middle";
    this.ctx.lineJoin = "round";
    this.ctx.font = "700 20.5px 'Segoe UI'";

    for (const floatingText of floatingTexts) {
      const { transform, visual, lifetime } = floatingText;
      const x = transform.x - this.camera.x;
      const y = transform.y - this.camera.y;
      if (!this.isVisible(x, y, 0, 0, 48)) {
        continue;
      }

      const lifeRatio = Math.max(0, lifetime.life / lifetime.maxLife);
      this.ctx.globalAlpha = 1 - (1 - lifeRatio) ** 4;
      const hasIcon = Boolean(visual.iconItemId && ITEM_DEFINITIONS[visual.iconItemId]);
      const iconSize = 11;
      const iconGap = hasIcon ? 7 : 0;
      const textWidth = this.ctx.measureText(visual.text).width;
      const totalWidth = textWidth + (hasIcon ? iconGap + iconSize : 0);
      const startX = x - totalWidth * 0.5;

      this.ctx.lineWidth = 4;
      this.ctx.strokeStyle = visual.outlineColor ?? "rgba(14, 21, 33, 0.95)";
      this.ctx.textAlign = "left";
      this.ctx.strokeText(visual.text, startX, y);
      this.ctx.fillStyle = visual.color;
      this.ctx.fillText(visual.text, startX, y);

      if (hasIcon) {
        const iconX = startX + textWidth + iconGap;
        this.worldRenderer.drawHotbarItemIcon(iconX, y - iconSize * 0.5, iconSize, visual.iconItemId);
      }
    }

    this.ctx.restore();
  }
}

class BombRenderer extends EntityTypeRenderer {
  draw(bombs = []) {
    if (!bombs.length) {
      return;
    }

    const frameWidth = 32;
    const frameHeight = 32;
    const sheet = this.assets?.bombSpritesheet;
    const frameCount = sheet ? Math.max(1, Math.floor(sheet.width / frameWidth)) : 1;
    const rowCount = sheet ? Math.max(1, Math.floor(sheet.height / frameHeight)) : 1;

    for (const bomb of bombs) {
      const x = bomb.transform.x - this.camera.x;
      const y = bomb.transform.y - this.camera.y;
      if (!this.isVisible(x, y, frameWidth, frameHeight)) {
        continue;
      }

      const frame = Math.floor((bomb.state.animationElapsed * 8) % frameCount);
      const spriteRow = Math.max(0, Math.min(rowCount - 1, bomb.state.spriteRow ?? 0));
      const didDraw = this.drawSpriteSheetFrame({
        image: sheet,
        frame,
        row: spriteRow,
        frameWidth,
        frameHeight,
        destX: x,
        destY: y,
      });
      if (didDraw) {
        continue;
      }

      this.ctx.save();
      this.ctx.translate(x + 16, y + 16);
      this.ctx.fillStyle = "#1f1a21";
      this.ctx.beginPath();
      this.ctx.arc(0, 2, 10, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.fillStyle = "#b78356";
      this.ctx.fillRect(4, -10, 3, 8);
      this.ctx.fillStyle = "#ffb45a";
      this.ctx.fillRect(5, -13, 2, 3);
      this.ctx.restore();
    }
  }
}

class NpcRenderer extends EntityTypeRenderer {
  draw(npcs = []) {
    if (!npcs.length) {
      return;
    }

    const sheet = this.assets?.sheepSpritesheet;
    const frameWidth = sheet ? Math.max(1, Math.floor(sheet.width / SHEEP_FRAME_COLUMNS)) : 32;
    const frameHeight = sheet ? Math.max(1, Math.floor(sheet.height / SHEEP_FRAME_ROWS)) : 32;

    for (const npc of npcs) {
      if (npc.kind === SHEEP_BOMB_KIND) {
        this.drawSheepBomb(npc, sheet, frameWidth, frameHeight);
      }
    }
  }

  getSheepBombRenderState(countdown, motion) {
    if (countdown.phase === "warning") {
      return {
        row: 3,
        frame: Math.min(4, Math.floor((1 - countdown.warningTimeRemaining / 0.8) * 5)),
      };
    }

    if (countdown.phase === "explode") {
      return {
        row: 4,
        frame: Math.min(2, Math.floor((1 - countdown.explosionTimeRemaining / 0.42) * 3)),
      };
    }

    if (motion.animationState === "walk") {
      return {
        row: 1,
        frame: Math.floor((motion.animationTime * 8) % 5),
      };
    }

    if (motion.animationState === "jump") {
      let frame = 1;
      if (motion.vy < -80) {
        frame = 0;
      } else if (motion.vy > 80) {
        frame = 2;
      }

      return {
        row: 2,
        frame,
      };
    }

    return {
      row: 0,
      frame: Math.floor((motion.animationTime * 4) % 3),
    };
  }

  drawSheepBomb(bomb, sheet, frameWidth, frameHeight) {
    const drawPosition = bomb.transform.getDrawPosition(this.camera);
    const x = drawPosition.x;
    const y = drawPosition.y;
    if (!this.isVisible(x, y, 32, 32)) {
      return;
    }

    const renderState = this.getSheepBombRenderState(bomb.countdown, bomb.motion);
    const didDraw = this.drawSpriteSheetFrame({
      image: sheet,
      frame: renderState.frame,
      row: renderState.row,
      frameWidth,
      frameHeight,
      destX: x,
      destY: y,
      destWidth: 32,
      destHeight: 32,
      flipX: bomb.motion.facing < 0,
    });

    if (!didDraw) {
      this.ctx.fillStyle = "#f5f2e8";
      this.ctx.fillRect(x + 5, y + 8, 22, 16);
    }

    const countdownText = bomb.countdown.getCountdownText();
    if (!countdownText) {
      return;
    }

    this.ctx.save();
    this.ctx.font = "700 12px 'Segoe UI'";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";
    this.ctx.lineWidth = 3;
    this.ctx.strokeStyle = "rgba(16, 18, 22, 0.9)";
    this.ctx.fillStyle = "#fff4de";
    this.ctx.strokeText(countdownText, x + 16, y - 7);
    this.ctx.fillText(countdownText, x + 16, y - 7);
    this.ctx.restore();
  }
}

export class RendererEntitySubsystem extends RendererSubsystem {
  constructor(renderer, worldRenderer) {
    super(renderer);
    this.worldRenderer = worldRenderer;
    this.playerRenderer = new PlayerRenderer(renderer);
    this.particleRenderer = new ParticleRenderer(renderer);
    this.pickupRenderer = new PickupRenderer(renderer);
    this.combatTextRenderer = new CombatTextRenderer(renderer, worldRenderer);
    this.aiDebugRenderer = new AiDebugRenderer(renderer);
    this.bombRenderer = new BombRenderer(renderer);
    this.npcRenderer = new NpcRenderer(renderer);
  }

  drawPlayer(player) {
    this.playerRenderer.draw(player);
  }

  drawParticles(particles = []) {
    this.particleRenderer.draw(particles);
  }

  drawPickups(pickups = []) {
    this.pickupRenderer.draw(pickups);
  }

  drawFloatingTexts(floatingTexts = []) {
    this.combatTextRenderer.draw(floatingTexts);
  }

  drawAiDebug(aiDebug, player) {
    this.aiDebugRenderer.draw(aiDebug, player);
  }

  drawBombs(bombs = []) {
    const staticBombs = bombs.filter((bomb) => bomb.kind !== SHEEP_BOMB_KIND);
    const npcs = bombs.filter((bomb) => bomb.kind === SHEEP_BOMB_KIND);
    this.bombRenderer.draw(staticBombs);
    this.drawNpcs(npcs);
  }

  drawNpcs(npcs = []) {
    this.npcRenderer.draw(npcs);
  }
}
