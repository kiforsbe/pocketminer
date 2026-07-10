import { ITEM_DEFINITIONS } from "./inventory.js";
import {
  ATTRACT_PLAN_SCAN_RADIUS_X_TILES,
  ATTRACT_SCAN_RADIUS_X_TILES,
} from "./attractModePlayerController.js";
import { RendererSubsystem } from "./rendererSubsystem.js";
import { TILE_SIZE } from "./tile.js";

const PLAYER_FRAME_WIDTH = 32;
const PLAYER_FRAME_HEIGHT = 32;
const SHEEP_FRAME_COLUMNS = 7;
const SHEEP_FRAME_ROWS = 5;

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

class AiDebugRenderer extends EntityTypeRenderer {
  draw(aiDebug, player) {
    if (!aiDebug || !player || !aiDebug.active) {
      return;
    }

    this.ctx.save();
    this.ctx.lineJoin = "round";
    this.ctx.lineCap = "round";

    this.#drawSeekRange(player);
    this.#drawClusterScans(aiDebug);
    this.#drawPath(aiDebug, player);
    this.#drawCurrentTarget(aiDebug);
    this.#drawWaypoints(aiDebug);
    this.#drawStateLabel(aiDebug, player);

    this.ctx.restore();
  }

  #drawClusterScans(aiDebug) {
    const clusters = aiDebug.clusterScans ?? [];
    if (clusters.length === 0) {
      return;
    }

    this.ctx.save();
    this.ctx.font = "600 9px 'Segoe UI'";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";

    for (const cluster of clusters) {
      if (cluster.minedOut) {
        continue;
      }

      const clusterWorldX = Number.isFinite(cluster.x)
        ? cluster.x
        : cluster.column * TILE_SIZE + TILE_SIZE * 0.5;
      const clusterWorldY = Number.isFinite(cluster.y)
        ? cluster.y
        : cluster.row * TILE_SIZE + TILE_SIZE * 0.5;
      const centerX = clusterWorldX - this.camera.x;
      const centerY = clusterWorldY - this.camera.y;
      const radius = Math.max(1.5, cluster.radiusTiles ?? 1.5) * TILE_SIZE;
      const minedRatio = Math.max(0, Math.min(1, cluster.minedRatio ?? 0));
      const valueColor = this.#getClusterValueColor(minedRatio);
      const isSelected = cluster.key === aiDebug.activeClusterKey || cluster.status === "selected";
      const isBlocked = cluster.status === "blocked";
      const strokeColor = isSelected
        ? valueColor
        : isBlocked
        ? "rgba(255, 110, 110, 0.72)"
        : cluster.status === "rejected"
        ? "rgba(112, 202, 255, 0.38)"
        : valueColor;

      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      this.ctx.fillStyle = isSelected
        ? this.#getClusterValueFillColor(minedRatio, 0.08)
        : isBlocked
        ? "rgba(255, 110, 110, 0.05)"
        : this.#getClusterValueFillColor(minedRatio, 0.04);
      this.ctx.fill();
      this.ctx.lineWidth = isSelected ? 2.5 : 1.5;
      this.ctx.setLineDash(isSelected ? [6, 4] : [4, 4]);
      this.ctx.strokeStyle = strokeColor;
      this.ctx.stroke();
      this.ctx.setLineDash([]);

      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, isSelected ? 6 : 4, 0, Math.PI * 2);
      this.ctx.fillStyle = strokeColor;
      this.ctx.fill();

      if (Number.isFinite(cluster.goalColumn) && Number.isFinite(cluster.goalRow)) {
        const goalPoint = this.#tileCenterToScreen(cluster.goalColumn, cluster.goalRow);
        this.ctx.beginPath();
        this.ctx.moveTo(centerX, centerY);
        this.ctx.lineTo(goalPoint.x, goalPoint.y);
        this.ctx.lineWidth = 1.25;
        this.ctx.strokeStyle = isSelected ? strokeColor : "rgba(255, 255, 255, 0.22)";
        this.ctx.stroke();

        this.ctx.beginPath();
        this.ctx.arc(goalPoint.x, goalPoint.y, 3, 0, Math.PI * 2);
        this.ctx.fillStyle = isSelected ? "rgba(255, 210, 96, 0.95)" : "rgba(255, 255, 255, 0.55)";
        this.ctx.fill();
      }

      const initialValue = Number(cluster.initialValue ?? cluster.totalWorth ?? 0);
      const remainingValue = Number(cluster.remainingValue ?? initialValue);
      const label = `${this.#formatClusterValue(remainingValue)} / ${this.#formatClusterValue(initialValue)} ${cluster.status}`;
      const details = `${Math.round(minedRatio * 100)}% mined | ${cluster.score?.toFixed?.(0) ?? "0"} | ${cluster.reason ?? ""}`;
      const boxWidth = Math.max(this.ctx.measureText(label).width, this.ctx.measureText(details).width) + 16;
      const boxHeight = 28;
      const boxX = centerX - boxWidth * 0.5;
      const boxY = centerY - radius - boxHeight - 8;

      this.ctx.fillStyle = "rgba(11, 15, 21, 0.72)";
      this.ctx.strokeStyle = strokeColor;
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 6);
      this.ctx.fill();
      this.ctx.stroke();

      this.ctx.fillStyle = strokeColor;
      this.ctx.fillText(label, centerX, boxY + 10);
      this.ctx.fillStyle = "rgba(235, 243, 255, 0.8)";
      this.ctx.fillText(details, centerX, boxY + 19);
    }

    this.ctx.restore();
  }

  #drawSeekRange(player) {
    if (!player?.transform) {
      return;
    }

    const playerCenter = player.getCenter();
    const radiusTiles = Math.max(ATTRACT_SCAN_RADIUS_X_TILES, 1);
    const radius = radiusTiles * TILE_SIZE;

    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.arc(playerCenter.x - this.camera.x, playerCenter.y - this.camera.y, radius, 0, Math.PI * 2);
    this.ctx.fillStyle = "rgba(112, 202, 255, 0.05)";
    this.ctx.fill();
    this.ctx.lineWidth = 2;
    this.ctx.setLineDash([8, 6]);
    this.ctx.strokeStyle = "rgba(112, 202, 255, 0.45)";
    this.ctx.stroke();
    this.ctx.setLineDash([]);
    this.ctx.restore();
  }

  #drawPath(aiDebug, player) {
    const route = aiDebug.route ?? [];
    const routeIndex = Math.max(0, aiDebug.routeIndex ?? 0);
    const activeRoute = route.slice(routeIndex);
    const routeCosts = (aiDebug.routeCosts ?? []).slice(routeIndex);
    if (activeRoute.length === 0) {
      return;
    }

    const playerCenter = player.getCenter();
    const finiteCosts = routeCosts.filter((cost) => Number.isFinite(cost));
    const minCost = finiteCosts.length > 0 ? Math.min(...finiteCosts) : 0;
    const maxCost = finiteCosts.length > 0 ? Math.max(...finiteCosts) : 1;
    this.ctx.save();
    this.ctx.globalAlpha = 0.8;
    this.ctx.lineWidth = 3;
    this.ctx.fillStyle = "rgba(25, 31, 44, 0.95)";

    let previousPoint = { x: playerCenter.x - this.camera.x, y: playerCenter.y - this.camera.y };
    for (let index = 0; index < activeRoute.length; index += 1) {
      const step = activeRoute[index];
      const point = this.#tileCenterToScreen(step.column, step.row);
      const cost = routeCosts[index] ?? 0;
      const segmentColor = this.#getRouteCostColor(cost, minCost, maxCost);

      this.ctx.beginPath();
      this.ctx.moveTo(previousPoint.x, previousPoint.y);
      this.ctx.lineTo(point.x, point.y);
      this.ctx.strokeStyle = segmentColor;
      this.ctx.stroke();

      previousPoint = point;
    }

    for (let index = 0; index < activeRoute.length; index += 1) {
      const step = activeRoute[index];
      const absoluteIndex = routeIndex + index;
      const point = this.#tileCenterToScreen(step.column, step.row);
      const isCurrent = absoluteIndex === aiDebug.routeIndex;
      const isGoal = absoluteIndex === route.length - 1;

      this.ctx.beginPath();
      this.ctx.arc(point.x, point.y, isCurrent ? 6 : 4, 0, Math.PI * 2);
      this.ctx.fillStyle = isGoal
        ? "rgba(255, 210, 96, 0.95)"
        : isCurrent
        ? "rgba(120, 255, 175, 0.95)"
        : "rgba(102, 223, 255, 0.9)";
      this.ctx.fill();
      this.ctx.strokeStyle = "rgba(12, 18, 26, 0.92)";
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    }

    this.ctx.restore();
  }

  #getRouteCostColor(cost, minCost, maxCost) {
    if (!Number.isFinite(cost)) {
      return "rgba(255, 92, 92, 0.95)";
    }

    const span = Math.max(0.0001, maxCost - minCost);
    const normalized = Math.max(0, Math.min(1, (cost - minCost) / span));
    const low = { r: 104, g: 227, b: 156 };
    const mid = { r: 102, g: 223, b: 255 };
    const high = { r: 255, g: 174, b: 92 };

    const lerp = (left, right, t) => Math.round(left + (right - left) * t);
    const blend = normalized < 0.5
      ? {
        r: lerp(low.r, mid.r, normalized * 2),
        g: lerp(low.g, mid.g, normalized * 2),
        b: lerp(low.b, mid.b, normalized * 2),
      }
      : {
        r: lerp(mid.r, high.r, (normalized - 0.5) * 2),
        g: lerp(mid.g, high.g, (normalized - 0.5) * 2),
        b: lerp(mid.b, high.b, (normalized - 0.5) * 2),
      };

    return `rgba(${blend.r}, ${blend.g}, ${blend.b}, 0.95)`;
  }

  #getClusterValueColor(minedRatio) {
    const ratio = Math.max(0, Math.min(1, minedRatio ?? 0));
    const start = { r: 118, g: 255, b: 186 };
    const end = { r: 255, g: 110, b: 110 };
    const lerp = (left, right, t) => Math.round(left + (right - left) * t);
    return `rgba(${lerp(start.r, end.r, ratio)}, ${lerp(start.g, end.g, ratio)}, ${lerp(start.b, end.b, ratio)}, 0.92)`;
  }

  #getClusterValueFillColor(minedRatio, alpha = 0.06) {
    const ratio = Math.max(0, Math.min(1, minedRatio ?? 0));
    const start = { r: 118, g: 255, b: 186 };
    const end = { r: 255, g: 110, b: 110 };
    const lerp = (left, right, t) => Math.round(left + (right - left) * t);
    const fillAlpha = Math.max(0.02, alpha * (1 - ratio * 0.25));
    return `rgba(${lerp(start.r, end.r, ratio)}, ${lerp(start.g, end.g, ratio)}, ${lerp(start.b, end.b, ratio)}, ${fillAlpha})`;
  }

  #formatClusterValue(value) {
    const numericValue = Math.max(0, Number(value) || 0);
    if (numericValue >= 1000) {
      const scaled = numericValue / 1000;
      return `${scaled.toFixed(scaled >= 10 ? 0 : 1).replace(/\.0$/, "")}k`;
    }

    return `${Math.round(numericValue)}`;
  }

  #drawWaypoints(aiDebug) {
    const waypoints = aiDebug.waypoints ?? [];
    if (waypoints.length === 0) {
      return;
    }

    this.ctx.save();
    this.ctx.font = "700 10px 'Segoe UI'";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";

    for (let index = 0; index < waypoints.length; index += 1) {
      const waypoint = waypoints[index];
      const point = this.#tileCenterToScreen(waypoint.column, waypoint.row);
      const isCurrent = waypoint.routeIndex === aiDebug.routeIndex;
      const isFinal = index === waypoints.length - 1;
      const radius = isFinal ? 8 : 6;

      this.ctx.beginPath();
      this.ctx.arc(point.x, point.y, radius + 2, 0, Math.PI * 2);
      this.ctx.fillStyle = "rgba(10, 14, 20, 0.65)";
      this.ctx.fill();

      this.ctx.beginPath();
      this.ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      this.ctx.fillStyle = isFinal
        ? "rgba(255, 205, 92, 0.96)"
        : isCurrent
        ? "rgba(118, 255, 186, 0.96)"
        : "rgba(112, 202, 255, 0.9)";
      this.ctx.fill();

      this.ctx.lineWidth = 2;
      this.ctx.strokeStyle = "rgba(10, 14, 20, 0.92)";
      this.ctx.stroke();

      this.#drawWaypointLabel(point, waypoint, index, isCurrent, isFinal, radius);
    }

    this.ctx.restore();
  }

  #drawCurrentTarget(aiDebug) {
    const target = aiDebug?.target;
    if (!target) {
      return;
    }

    const point = this.#tileCenterToScreen(target.column, target.row);
    const label = aiDebug.focusTile ? `${aiDebug.focusTile} target` : "Current target";

    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.arc(point.x, point.y, 12, 0, Math.PI * 2);
    this.ctx.strokeStyle = "rgba(255, 209, 102, 0.98)";
    this.ctx.lineWidth = 3;
    this.ctx.stroke();

    this.ctx.beginPath();
    this.ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
    this.ctx.fillStyle = "rgba(255, 209, 102, 0.96)";
    this.ctx.fill();

    this.ctx.font = "700 10px 'Segoe UI'";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";
    this.ctx.fillStyle = "rgba(255, 239, 199, 0.96)";
    this.ctx.strokeStyle = "rgba(10, 14, 20, 0.94)";
    this.ctx.lineWidth = 3;
    this.ctx.strokeText(label, point.x, point.y - 18);
    this.ctx.fillText(label, point.x, point.y - 18);
    this.ctx.restore();
  }

  #drawWaypointLabel(point, waypoint, index, isCurrent, isFinal, radius) {
    const title = waypoint.whatText ?? `Waypoint ${index + 1}`;
    const reason = waypoint.whyText ?? "Why: selected by planner";
    const titleFont = "700 10px 'Segoe UI'";
    const reasonFont = "600 9px 'Segoe UI'";
    const gap = 2;
    const paddingX = 8;
    const paddingY = 5;
    const titleHeight = 11;
    const reasonHeight = 10;

    this.ctx.save();
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";

    this.ctx.font = titleFont;
    const titleWidth = this.ctx.measureText(title).width;
    this.ctx.font = reasonFont;
    const reasonWidth = this.ctx.measureText(reason).width;

    const boxWidth = Math.max(titleWidth, reasonWidth) + paddingX * 2;
    const boxHeight = paddingY * 2 + titleHeight + gap + reasonHeight;
    const boxX = point.x - boxWidth * 0.5;
    const boxY = point.y - radius - boxHeight - 10;

    this.ctx.fillStyle = "rgba(11, 15, 21, 0.72)";
    this.ctx.strokeStyle = isFinal
      ? "rgba(255, 210, 96, 0.92)"
      : isCurrent
      ? "rgba(118, 255, 186, 0.92)"
      : "rgba(102, 223, 255, 0.72)";
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 8);
    this.ctx.fill();
    this.ctx.stroke();

    this.ctx.beginPath();
    this.ctx.moveTo(point.x, boxY + boxHeight);
    this.ctx.lineTo(point.x, point.y - radius - 2);
    this.ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    this.ctx.lineWidth = 1;
    this.ctx.stroke();

    this.ctx.font = titleFont;
    this.ctx.fillStyle = isFinal
      ? "#ffe39a"
      : isCurrent
      ? "#abffd0"
      : "#e7f4ff";
    this.ctx.fillText(title, point.x, boxY + paddingY + titleHeight * 0.5);

    this.ctx.font = reasonFont;
    this.ctx.fillStyle = "rgba(235, 243, 255, 0.92)";
    this.ctx.fillText(reason, point.x, boxY + paddingY + titleHeight + gap + reasonHeight * 0.5);

    this.ctx.restore();
  }

  #drawStateLabel(aiDebug, player) {
    const playerTransform = player.transform;
    const labelX = playerTransform.x - this.camera.x + playerTransform.width * 0.5;
    const labelY = playerTransform.y - this.camera.y + playerTransform.height + 12;
    const stateLabel = aiDebug.state ? aiDebug.state.toUpperCase() : "IDLE";
    const details = [
      `P:${aiDebug.planRefreshRemaining?.toFixed?.(2) ?? "0.00"}`,
      `W:${aiDebug.waypoints?.length ?? 0}`,
      `S:${aiDebug.score?.toFixed?.(0) ?? "0"}`,
      `M:${aiDebug.mineDown ? "1" : "0"}`,
      `H:${aiDebug.mineHoldRemaining?.toFixed?.(2) ?? "0.00"}`,
      `C:${aiDebug.mineCooldown?.toFixed?.(2) ?? "0.00"}`,
    ].join(" ");

    const targetLabel = aiDebug.target
      ? `POI:${aiDebug.target.column},${aiDebug.target.row}${aiDebug.focusTile ? ` ${aiDebug.focusTile}` : ""}`
      : aiDebug.currentMiningTarget
      ? `TARGET:${aiDebug.currentMiningTarget.column},${aiDebug.currentMiningTarget.row}`
      : aiDebug.miningTargetWorld
      ? `AIM:${Math.round(aiDebug.miningTargetWorld.x / 32)},${Math.round(aiDebug.miningTargetWorld.y / 32)}`
      : "TARGET:none";

    this.ctx.save();
    this.ctx.font = "700 12px 'Segoe UI'";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";
    this.ctx.lineWidth = 3;
    this.ctx.strokeStyle = "rgba(9, 13, 18, 0.9)";
    this.ctx.fillStyle = aiDebug.state === "mining" ? "#8ff0af" : "#ffce67";
    this.ctx.strokeText(stateLabel, labelX, labelY);
    this.ctx.fillText(stateLabel, labelX, labelY);

    this.ctx.font = "600 10px 'Segoe UI'";
    this.ctx.fillStyle = "rgba(235, 243, 255, 0.92)";
    this.ctx.strokeText(details, labelX, labelY + 12);
    this.ctx.fillText(details, labelX, labelY + 12);
    this.ctx.fillStyle = "rgba(235, 243, 255, 0.82)";
    this.ctx.strokeText(targetLabel, labelX, labelY + 24);
    this.ctx.fillText(targetLabel, labelX, labelY + 24);
    this.ctx.restore();
  }

  #tileCenterToScreen(column, row) {
    return {
      x: column * TILE_SIZE + TILE_SIZE * 0.5 - this.camera.x,
      y: row * TILE_SIZE + TILE_SIZE * 0.5 - this.camera.y,
    };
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
      if (npc.kind === "dolly") {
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
    const staticBombs = bombs.filter((bomb) => bomb.kind !== "dolly");
    const npcs = bombs.filter((bomb) => bomb.kind === "dolly");
    this.bombRenderer.draw(staticBombs);
    this.drawNpcs(npcs);
  }

  drawNpcs(npcs = []) {
    this.npcRenderer.draw(npcs);
  }
}
