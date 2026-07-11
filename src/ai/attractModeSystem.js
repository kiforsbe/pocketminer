import { createPlayerBonuses } from "../systems/chestRewards.js";
import { debtSystem, STARTING_DEBT } from "../systems/debtSystem.js";
import {
  BOMB_CAPACITY_ROOT_ID,
  BOMB_TYPE_ROOT_ID,
  BOMB_UNLOCK_ROOT_ID,
  DEFAULT_BAG_ROOT_ID,
  DEFAULT_CAPACITY_ROOT_ID,
  DEFAULT_GAME_MODE,
  DEFAULT_PLATFORM_ROOT_ID,
  DEFAULT_TIME_ROOT_ID,
  DEFAULT_TOOL_ID,
} from "../core/tools.js";
import { ATTRACT_TEMPLATES } from "./attractTemplates.js";

const ATTRACT_MODE_IDLE_TIMEOUT_SECONDS = 30;

const USER_ACTIVITY_ACTIONS = Object.freeze([
  "left",
  "right",
  "jump",
  "dropPlatform",
  "mine",
  "placePlatform",
  "placeBomb",
  "usePrimaryTool",
  "togglePrimaryTool",
  "pause",
  "togglePerformance",
  "toggleAiDebug",
  "toggleSurveyPanel",
  "menuAdvance",
  "leftTool",
  "rightTool",
  "rewardPrev",
  "rewardNext",
  "rewardConfirm",
  "rewardChoice1",
  "rewardChoice2",
  "rewardChoice3",
]);

function getRandomEntry(entries) {
  return entries[Math.floor(Math.random() * entries.length)] ?? entries[0] ?? null;
}

export class AttractModeSystem {
  constructor({
    audio,
    gameState,
    input,
    musicSystem,
    introScreenController,
    pauseScreenController,
    gameoverScreenController,
    chestRewardController,
    cheatCodeController,
    storeController,
    endOfRoundSystem,
    renderer,
    setWorld,
    setPlayer,
    setShiftCountdownVisibility,
    beginShiftCountdown,
    updatePasswordDisplays,
    showRoundNotification,
    getPlatformCapacity,
    getBombCapacity,
    getRoundDuration,
    getShiftCountdownTotalDurationMs,
    syncDebtForCurrentShift,
    createInventoryForLoadout,
    clearRuntimeEntityGroups,
    createRoundStats,
    createWorld,
    createPlayer,
    attractModeController,
  }) {
    this.audio = audio;
    this.gameState = gameState;
    this.input = input;
    this.musicSystem = musicSystem;
    this.introScreenController = introScreenController;
    this.pauseScreenController = pauseScreenController;
    this.gameoverScreenController = gameoverScreenController;
    this.chestRewardController = chestRewardController;
    this.cheatCodeController = cheatCodeController;
    this.storeController = storeController;
    this.endOfRoundSystem = endOfRoundSystem;
    this.renderer = renderer;
    this.setWorld = setWorld;
    this.setPlayer = setPlayer;
    this.setShiftCountdownVisibility = setShiftCountdownVisibility;
    this.beginShiftCountdown = beginShiftCountdown;
    this.updatePasswordDisplays = updatePasswordDisplays;
    this.showRoundNotification = showRoundNotification;
    this.getPlatformCapacity = getPlatformCapacity;
    this.getBombCapacity = getBombCapacity;
    this.getRoundDuration = getRoundDuration;
    this.getShiftCountdownTotalDurationMs = getShiftCountdownTotalDurationMs;
    this.syncDebtForCurrentShift = syncDebtForCurrentShift;
    this.createInventoryForLoadout = createInventoryForLoadout;
    this.clearRuntimeEntityGroups = clearRuntimeEntityGroups;
    this.createRoundStats = createRoundStats;
    this.createWorld = createWorld;
    this.createPlayer = createPlayer;
    this.attractModeController = attractModeController;
    this.bannerEl = document.getElementById("attract-banner");
  }

  setBannerVisible(visible, templateName = "") {
    if (!this.bannerEl) {
      return;
    }

    if (!visible) {
      this.bannerEl.setAttribute("hidden", "true");
      this.bannerEl.dataset.visible = "false";
      this.bannerEl.dataset.template = "";
      return;
    }

    this.bannerEl.removeAttribute("hidden");
    this.bannerEl.dataset.visible = "true";
    this.bannerEl.dataset.template = templateName;
    const bannerTitle = this.bannerEl.querySelector("[data-role='attract-title']");
    const bannerCopy = this.bannerEl.querySelector("[data-role='attract-copy']");
    if (bannerTitle) {
      bannerTitle.textContent = "ATTRACT MODE";
    }
    if (bannerCopy) {
      bannerCopy.textContent = templateName
        ? `${templateName} - PRESS ANY BUTTON TO RETURN TO TITLE`
        : "PRESS ANY BUTTON TO RETURN TO TITLE";
    }
  }

  reset() {
    this.gameState.introIdleSeconds = 0;
    this.gameState.attractMode.active = false;
    this.gameState.attractMode.templateName = "";
    this.gameState.attractMode.sessionSeed = 0;
    this.attractModeController.reset();
    this.setBannerVisible(false);
  }

  hasAnyUserActivity() {
    const movement = this.input.getMovementVector?.();
    if (movement?.x || movement?.y) {
      return true;
    }

    return USER_ACTIVITY_ACTIONS.some((action) => this.input.isDown(action) || this.input.wasPressed(action));
  }

  updateIntroIdleTimer(dt) {
    if (this.gameState.phase !== "intro" || this.gameState.introExiting) {
      this.gameState.introIdleSeconds = 0;
      return;
    }

    if (this.hasAnyUserActivity()) {
      this.gameState.introIdleSeconds = 0;
      return;
    }

    this.gameState.introIdleSeconds += dt;
    if (this.gameState.introIdleSeconds >= ATTRACT_MODE_IDLE_TIMEOUT_SECONDS) {
      this.gameState.introIdleSeconds = 0;
      this.startAttractMode();
    }
  }

  getAttractTemplateForRound(round) {
    const matchingTemplates = ATTRACT_TEMPLATES.filter((template) => round >= template.minRound && round <= template.maxRound);
    return getRandomEntry(matchingTemplates) ?? getRandomEntry(ATTRACT_TEMPLATES);
  }

  applyAttractProgress(template, round = template.round ?? this.gameState.round) {
    const bombUnlocked = Boolean(template.bombUnlockId);

    this.gameState.gameMode = DEFAULT_GAME_MODE;
    this.gameState.primaryTool = bombUnlocked ? (template.primaryTool ?? "platform") : "platform";
    this.gameState.equippedToolId = template.equippedToolId ?? DEFAULT_TOOL_ID;
    this.gameState.bagUpgradeId = template.bagUpgradeId ?? DEFAULT_BAG_ROOT_ID;
    this.gameState.capacityUpgradeId = template.capacityUpgradeId ?? DEFAULT_CAPACITY_ROOT_ID;
    this.gameState.timeUpgradeId = template.timeUpgradeId ?? DEFAULT_TIME_ROOT_ID;
    this.gameState.platformUpgradeId = template.platformUpgradeId ?? DEFAULT_PLATFORM_ROOT_ID;
    this.gameState.bombUnlockId = bombUnlocked ? (template.bombUnlockId ?? BOMB_UNLOCK_ROOT_ID) : null;
    this.gameState.bombCapacityUpgradeId = bombUnlocked ? (template.bombCapacityUpgradeId ?? BOMB_CAPACITY_ROOT_ID) : null;
    this.gameState.bombTypeUpgradeId = bombUnlocked ? (template.bombTypeUpgradeId ?? BOMB_TYPE_ROOT_ID) : null;
    this.gameState.inventory = this.createInventoryForLoadout();
    for (const entry of template.inventory ?? []) {
      if (entry?.itemId && entry.count > 0) {
        this.gameState.inventory.addItem(entry.itemId, entry.count);
      }
    }
    this.gameState.miningResult = null;
    this.gameState.hoverTarget = null;
    this.gameState.lastMiningSoundAt = 0;
    // Every world is new but the entity registry is not: without this,
    // uncollected drops (and live bombs) from the previous attract shift
    // persist into the fresh world at stale coordinates — often inside
    // solid rock. The human shift paths already clear these groups.
    this.clearRuntimeEntityGroups?.();
    this.gameState.platformCooldown = 0;
    this.gameState.platformCharges = this.getPlatformCapacity();
    this.gameState.bombCooldown = 0;
    this.gameState.bombCharges = bombUnlocked ? this.getBombCapacity() : 0;
    this.gameState.round = round;
    this.gameState.timeLeft = this.getRoundDuration();
    this.gameState.bank = template.bank ?? 0;
    this.gameState.debt = debtSystem.createDebtState({
      current: template.debt ?? STARTING_DEBT,
      consecutiveFailures: 0,
      amortizationPaymentsMade: 0,
    });
    this.syncDebtForCurrentShift();
    this.gameState.roundStats = this.createRoundStats();
    this.gameState.summary = null;
    this.gameState.chestReward = null;
    this.gameState.notification = null;
    this.gameState.introExiting = false;
    this.gameState.pauseExiting = false;
    this.gameState.gameOver = null;
    this.gameState.playerBonuses = createPlayerBonuses();
    for (const bonusKey of Object.keys(this.gameState.playerBonuses)) {
      this.gameState.playerBonuses[bonusKey] = template.bonuses?.[bonusKey] ?? 0;
    }
    this.gameState.alertFlags = { halfway: false, thirtySeconds: false };
    this.gameState.countdownTickCooldown = 0;
    this.gameState.introIdleSeconds = 0;
    this.gameState.shiftCountdown = { active: false, stepIndex: -1, remainingMs: 0 };
    this.gameState.attractMode.active = true;
    this.gameState.attractMode.templateName = template.name ?? "Attract Demo";
    this.gameState.attractMode.sessionSeed = template.seed ?? 0;
    this.showRoundNotification("ATTRACT MODE - PRESS ANY BUTTON TO RETURN TO TITLE", { urgent: true });
  }

  startAttractSession(template = getRandomEntry(ATTRACT_TEMPLATES), round = template.round ?? this.gameState.round, { resetMusic = true, beginCountdown = true } = {}) {
    this.applyAttractProgress(template, round);
    const world = this.createWorld();
    const player = this.createPlayer(this.attractModeController, world);
    this.setWorld(world);
    this.setPlayer(player);
    this.renderer.setWorld(world);
    this.attractModeController.setSession({ world, template, player });
    this.setShiftCountdownVisibility(false);
    this.chestRewardController.hideOverlay();
    this.cheatCodeController.reset();
    this.pauseScreenController.hide();
    this.gameoverScreenController.hide();
    this.storeController.reset();
    this.endOfRoundSystem.reset();
    if (resetMusic) {
      this.musicSystem.resetForNextRound({ immediate: true });
    }
    this.updatePasswordDisplays();
    if (beginCountdown) {
      this.beginShiftCountdown();
    }
  }

  startAttractMode() {
    if (this.gameState.attractMode.active || this.gameState.phase !== "intro" || this.gameState.introExiting) {
      return;
    }

    const template = getRandomEntry(ATTRACT_TEMPLATES);
    this.gameState.introExiting = true;
    this.startAttractSession(template, template.round ?? this.gameState.round, {
      resetMusic: false,
      beginCountdown: false,
    });
    const fadeDurationMs = this.gameState.audioReady ? this.musicSystem.transitionFromIntroToGameplay() : 0;
    const introScreenFadeDurationMs = Math.min(3000, Math.max(1000, Math.round(fadeDurationMs - this.getShiftCountdownTotalDurationMs())));
    this.introScreenController.startExit({
      durationMs: introScreenFadeDurationMs,
      onComplete: () => {
        this.gameState.introExiting = false;
        this.beginShiftCountdown();
      },
    });
  }

  startAttractNextShift() {
    if (!this.gameState.attractMode.active) {
      return;
    }

    this.gameState.round += 1;
    const template = this.getAttractTemplateForRound(this.gameState.round);
    this.startAttractSession(template, this.gameState.round, { resetMusic: true, beginCountdown: true });
  }

  shouldReturnToTitleOnInput() {
    if (!this.gameState.attractMode.active) {
      return false;
    }

    if (this.input.isDown?.("toggleAiDebug") || this.input.wasPressed?.("toggleAiDebug")) {
      return false;
    }

    return this.hasAnyUserActivity();
  }

  syncBanner() {
    this.setBannerVisible(this.gameState.attractMode.active && this.gameState.phase !== "intro", this.gameState.attractMode.templateName);
  }
}