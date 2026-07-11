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
  GAME_MODE_DEFINITIONS,
  getToolBranchTools,
  getToolDefinition,
} from "../core/tools.js";
import { getToolActionLabel, getToolStatsHtml } from "./storeToolPresentation.js";
import { createCategoryContent } from "./storeTreeRenderer.js";

const STORE_CATEGORY_ORDER = Object.freeze([
  { id: "tools", label: "Tools", branchIds: ["pickaxe", "bomb-unlock", "bomb-capacity", "bomb-type"] },
  { id: "storage", label: "Storage", branchIds: ["bags", "capacity"] },
  { id: "misc", label: "Misc", branchIds: ["time", "platforms"] },
]);

export function createStoreController({
  gameState,
  getInventoryCapacity,
  getRoundDuration,
  getEquippedTool,
  createInventoryForLoadout,
  syncPlayerBonuses,
  onStartNextRound,
}) {
  const STORE_MIN_ZOOM = 0.8;
  const STORE_MAX_ZOOM = 1.6;
  const STORE_ZOOM_STEP = 0.1;

  const state = {
    overlayView: "summary",
    storeZoom: 1,
    storePanHintDismissed: false,
    drag: {
      active: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      startScrollLeft: 0,
      startScrollTop: 0,
    },
  };

  const summaryBankEl = document.getElementById("summary-bank");
  const openStoreButton = document.getElementById("open-store-button");
  const summaryView = document.getElementById("summary-view");
  const storeView = document.getElementById("store-view");
  const backToSummaryButton = document.getElementById("back-to-summary-button");
  const storeNextRoundButton = document.getElementById("store-next-round-button");
  const storeGridShell = document.getElementById("store-grid-shell");
  const storeGrid = document.getElementById("store-grid");
  const storeGridPanHint = document.getElementById("store-grid-pan-hint");
  const storeBank = document.getElementById("store-bank");
  const storeMode = document.getElementById("store-mode");
  const storeCurrentTool = document.getElementById("store-current-tool");
  const storeTooltip = document.getElementById("store-tooltip");
  const storeTooltipTitle = document.getElementById("store-tooltip-title");
  const storeTooltipState = document.getElementById("store-tooltip-state");
  const storeTooltipCopy = document.getElementById("store-tooltip-copy");
  const storeTooltipStats = document.getElementById("store-tooltip-stats");

  function attachControls() {
    storeNextRoundButton?.addEventListener("click", () => {
      if (gameState.phase !== "summary") {
        return;
      }
      onStartNextRound();
    });

    openStoreButton?.addEventListener("click", () => {
      if (gameState.phase !== "summary") {
        return;
      }
      setOverlayView("store");
    });

    backToSummaryButton?.addEventListener("click", () => {
      if (gameState.phase !== "summary") {
        return;
      }
      setOverlayView("summary");
    });

    storeGrid?.addEventListener("click", (event) => {
      const button = event.target instanceof HTMLElement ? event.target.closest("button[data-tool-id]") : null;
      if (!button || gameState.phase !== "summary") {
        return;
      }

      const { toolId } = button.dataset;
      if (!toolId) {
        return;
      }

      purchaseTool(toolId);
    });

    storeGrid?.addEventListener("pointerdown", (event) => {
      if (!(event.target instanceof HTMLElement) || event.target.closest("button[data-tool-id]")) {
        return;
      }

      state.storePanHintDismissed = true;
      syncStoreViewportState();
      state.drag.active = true;
      state.drag.pointerId = event.pointerId;
      state.drag.startX = event.clientX;
      state.drag.startY = event.clientY;
      state.drag.startScrollLeft = storeGrid.scrollLeft;
      state.drag.startScrollTop = storeGrid.scrollTop;
      storeGrid.dataset.dragging = "true";
      storeGrid.setPointerCapture?.(event.pointerId);
      hideTooltip();
    });

    storeGrid?.addEventListener("pointermove", (event) => {
      if (state.drag.active && state.drag.pointerId === event.pointerId) {
        storeGrid.scrollLeft = state.drag.startScrollLeft - (event.clientX - state.drag.startX);
        storeGrid.scrollTop = state.drag.startScrollTop - (event.clientY - state.drag.startY);
        return;
      }

      if (storeTooltip?.dataset.visible !== "true") {
        return;
      }
      positionTooltip(event);
    });

    const endStoreDrag = (event) => {
      if (!state.drag.active || state.drag.pointerId !== event.pointerId) {
        return;
      }

      state.drag.active = false;
      state.drag.pointerId = null;
      storeGrid.dataset.dragging = "false";
      storeGrid.releasePointerCapture?.(event.pointerId);
    };

    storeGrid?.addEventListener("pointerup", endStoreDrag);
    storeGrid?.addEventListener("pointercancel", endStoreDrag);

    storeGrid?.addEventListener("scroll", () => {
      syncStoreViewportState();
    });

    storeGrid?.addEventListener("wheel", (event) => {
      if (gameState.phase !== "summary" || state.overlayView !== "store") {
        return;
      }

      event.preventDefault();
      state.storePanHintDismissed = true;
      const zoomDelta = event.deltaY < 0 ? STORE_ZOOM_STEP : -STORE_ZOOM_STEP;
      zoomStore(zoomDelta, event.clientX, event.clientY);
    }, { passive: false });

    window.addEventListener("resize", () => {
      syncStoreViewportState();
    });

    storeGrid?.addEventListener("pointerover", (event) => {
      const button = event.target instanceof HTMLElement ? event.target.closest("button[data-tool-id]") : null;
      if (!button) {
        return;
      }

      showTooltip(button.dataset.toolId, button.dataset.state, event);
    });

    storeGrid?.addEventListener("pointerout", (event) => {
      const button = event.target instanceof HTMLElement ? event.target.closest("button[data-tool-id]") : null;
      if (!button) {
        return;
      }

      const nextTarget = event.relatedTarget instanceof HTMLElement ? event.relatedTarget.closest("button[data-tool-id]") : null;
      if (nextTarget === button) {
        return;
      }

      hideTooltip();
    });
  }

  function updateSummaryActionState(enabled) {
    openStoreButton?.toggleAttribute("disabled", !enabled);
    storeNextRoundButton?.toggleAttribute("disabled", !enabled);
  }

  function setOverlayView(view) {
    state.overlayView = view;
    summaryView?.toggleAttribute("hidden", view !== "summary");
    storeView?.toggleAttribute("hidden", view !== "store");
    if (view !== "store") {
      hideTooltip();
      return;
    }

    // Bank can change after the tree was last built (earnings settle
    // asynchronously via the summary count-up, or the player amortizes debt)
    // without anything re-populating the store, so every node's afford/lock
    // state would otherwise go stale. Rebuild fresh whenever the store is
    // actually shown rather than trying to catch every place bank can change.
    populateOverlay();
    requestAnimationFrame(() => {
      syncStoreViewportState();
    });
  }

  function reset() {
    state.overlayView = "summary";
    state.storeZoom = 1;
    state.storePanHintDismissed = false;
    state.drag.active = false;
    state.drag.pointerId = null;
    if (storeGrid) {
      storeGrid.dataset.dragging = "false";
    }
    setOverlayView("summary");
  }

  function syncBankDisplay() {
    if (storeBank) {
      storeBank.textContent = `${gameState.bank}€`;
    }
  }

  function populateOverlay() {
    if (!storeGrid || !storeBank || !storeMode || !storeCurrentTool) {
      return;
    }

    const mode = GAME_MODE_DEFINITIONS[gameState.gameMode] ?? GAME_MODE_DEFINITIONS[DEFAULT_GAME_MODE];
    const currentTool = getEquippedTool();
    const inventoryCapacity = getInventoryCapacity();
    const roundDuration = getRoundDuration();
    storeBank.textContent = `${gameState.bank}€`;
    storeMode.textContent = mode.label;
    storeCurrentTool.textContent = `${currentTool.label} (${currentTool.miningPower} power) | ${inventoryCapacity.slotCount} slots x ${inventoryCapacity.stackSize} | ${roundDuration}s shifts`;
    storeGrid.replaceChildren();

    const treeRoot = document.createElement("div");
    treeRoot.className = "store-tree-root";

    for (const category of getVisibleStoreCategories()) {
      const section = document.createElement("section");
      section.className = "store-category-section";

      const title = document.createElement("div");
      title.className = "store-category-title";
      title.textContent = category.label;
      section.append(title);

      section.append(createCategoryContent(category));
      treeRoot.append(section);
    }

    storeGrid.append(treeRoot);
    applyStoreZoom();
    requestAnimationFrame(() => {
      centerStoreViewOnCurrentNode();
      syncStoreViewportState();
    });
  }

  function getVisibleStoreCategories() {
    const categories = [];

    for (const config of STORE_CATEGORY_ORDER) {
      const branches = [];

      for (const branchId of config.branchIds) {
        const branchTools = branchId === "pickaxe"
          ? [getToolDefinition(DEFAULT_TOOL_ID), ...getToolBranchTools(gameState.gameMode, branchId)]
          : getToolBranchTools(gameState.gameMode, branchId);
        const visibleNodes = branchTools.map((tool) => ({ tool, state: getToolPurchaseState(tool.id, branchId) }));

        if (visibleNodes.length === 0) {
          continue;
        }

        branches.push({
          id: branchId,
          label: branchTools[0]?.branchLabel ?? branchId,
          nodes: visibleNodes,
        });
      }

      if (branches.length > 0) {
        categories.push({
          id: config.id,
          label: config.label,
          branches,
        });
      }
    }

    return categories;
  }

  function getToolPurchaseState(toolId, branchIdOverride = null) {
    const tool = getToolDefinition(toolId);
    const branchId = branchIdOverride ?? tool.branchId;
    const branchTools = branchId === "pickaxe"
      ? [getToolDefinition(DEFAULT_TOOL_ID), ...getToolBranchTools(gameState.gameMode, branchId)]
      : getToolBranchTools(gameState.gameMode, branchId);
    const currentUpgradeId = branchId === "pickaxe"
      ? gameState.equippedToolId
      : getCurrentBranchUpgradeId(branchId);
    const currentIndex = branchTools.findIndex((branchTool) => branchTool.id === currentUpgradeId);
    const targetIndex = branchTools.findIndex((branchTool) => branchTool.id === toolId);

    if (toolId === currentUpgradeId) {
      return "current";
    }

    if ((branchId === "bomb-capacity" || branchId === "bomb-type") && gameState.bombUnlockId !== BOMB_UNLOCK_ROOT_ID) {
      return "locked";
    }

    if (tool.isRoot) {
      return currentIndex >= targetIndex && currentIndex >= 0 ? "owned" : "locked";
    }

    if (targetIndex < currentIndex) {
      return "owned";
    }

    if (targetIndex > currentIndex + 1) {
      return "locked";
    }

    if (gameState.bank < tool.price) {
      return "poor";
    }

    return "available";
  }

  function showTooltip(toolId, state, event) {
    if (!toolId || !storeTooltip || !storeTooltipTitle || !storeTooltipState || !storeTooltipCopy || !storeTooltipStats) {
      return;
    }

    const tool = getToolDefinition(toolId);
    storeTooltip.hidden = false;
    storeTooltip.dataset.visible = "true";
    storeTooltipTitle.textContent = tool.label;
    storeTooltipState.textContent = getToolActionLabel(state, tool);
    storeTooltipCopy.textContent = tool.description;
    storeTooltipStats.innerHTML = getToolStatsHtml(tool);

    positionTooltip(event);
  }

  function positionTooltip(event) {
    if (!storeTooltip) {
      return;
    }

    const padding = 14;
    const offset = 18;
    const rect = storeTooltip.getBoundingClientRect();
    let left = event.clientX + offset;
    let top = event.clientY + offset;

    if (left + rect.width > window.innerWidth - padding) {
      left = event.clientX - rect.width - offset;
    }

    if (top + rect.height > window.innerHeight - padding) {
      top = event.clientY - rect.height - offset;
    }

    storeTooltip.style.left = `${Math.max(padding, left)}px`;
    storeTooltip.style.top = `${Math.max(padding, top)}px`;
  }

  function hideTooltip() {
    if (!storeTooltip) {
      return;
    }

    storeTooltip.dataset.visible = "false";
    storeTooltip.hidden = true;
  }

  function applyStoreZoom() {
    if (!storeGrid) {
      return;
    }

    const treeRoot = storeGrid.querySelector(".store-tree-root");
    if (!(treeRoot instanceof HTMLElement)) {
      return;
    }

    treeRoot.style.zoom = String(state.storeZoom);
    if (storeGridPanHint) {
      storeGridPanHint.textContent = `Drag to pan • Wheel to zoom (${Math.round(state.storeZoom * 100)}%)`;
    }
  }

  function syncStoreViewportState() {
    if (!storeGridShell || !storeGrid) {
      return;
    }

    const maxScrollLeft = Math.max(0, storeGrid.scrollWidth - storeGrid.clientWidth);
    const maxScrollTop = Math.max(0, storeGrid.scrollHeight - storeGrid.clientHeight);
    const canPanX = maxScrollLeft > 4;
    const canPanY = maxScrollTop > 4;
    const canPanLeft = canPanX && storeGrid.scrollLeft > 2;
    const canPanRight = canPanX && storeGrid.scrollLeft < maxScrollLeft - 2;
    const canPanUp = canPanY && storeGrid.scrollTop > 2;
    const canPanDown = canPanY && storeGrid.scrollTop < maxScrollTop - 2;

    storeGridShell.dataset.canPanX = String(canPanX);
    storeGridShell.dataset.canPanY = String(canPanY);
    storeGridShell.dataset.canPanLeft = String(canPanLeft);
    storeGridShell.dataset.canPanRight = String(canPanRight);
    storeGridShell.dataset.canPanUp = String(canPanUp);
    storeGridShell.dataset.canPanDown = String(canPanDown);
    storeGridShell.dataset.showPanHint = String((canPanX || canPanY) && !state.storePanHintDismissed);
  }

  function zoomStore(delta, clientX = null, clientY = null) {
    if (!storeGrid) {
      return;
    }

    const treeRoot = storeGrid.querySelector(".store-tree-root");
    if (!(treeRoot instanceof HTMLElement)) {
      return;
    }

    const previousZoom = state.storeZoom;
    const nextZoom = Math.max(STORE_MIN_ZOOM, Math.min(STORE_MAX_ZOOM, Math.round((previousZoom + delta) * 10) / 10));
    if (nextZoom === previousZoom) {
      syncStoreViewportState();
      return;
    }

    const gridRect = storeGrid.getBoundingClientRect();
    const localX = (clientX ?? (gridRect.left + gridRect.width * 0.5)) - gridRect.left;
    const localY = (clientY ?? (gridRect.top + gridRect.height * 0.5)) - gridRect.top;
    const contentX = storeGrid.scrollLeft + localX;
    const contentY = storeGrid.scrollTop + localY;
    const zoomRatio = nextZoom / previousZoom;

    state.storeZoom = nextZoom;
    applyStoreZoom();

    requestAnimationFrame(() => {
      storeGrid.scrollLeft = Math.max(0, contentX * zoomRatio - localX);
      storeGrid.scrollTop = Math.max(0, contentY * zoomRatio - localY);
      syncStoreViewportState();
    });
  }

  function centerStoreViewOnCurrentNode() {
    if (!storeGrid) {
      return;
    }

    const currentNode = storeGrid.querySelector('.store-node[data-state="current"]');
    if (!(currentNode instanceof HTMLElement)) {
      storeGrid.scrollLeft = 0;
      storeGrid.scrollTop = 0;
      return;
    }

    const left = currentNode.offsetLeft - (storeGrid.clientWidth - currentNode.offsetWidth) * 0.5;
    const top = currentNode.offsetTop - (storeGrid.clientHeight - currentNode.offsetHeight) * 0.5;
    storeGrid.scrollLeft = Math.max(0, left);
    storeGrid.scrollTop = Math.max(0, top);
    syncStoreViewportState();
  }

  function purchaseTool(toolId) {
    const purchaseState = getToolPurchaseState(toolId);
    if (purchaseState !== "available") {
      return;
    }

    const tool = getToolDefinition(toolId);
    gameState.bank -= tool.price;

    if (tool.branchId === "pickaxe") {
      gameState.equippedToolId = tool.id;
      syncPlayerBonuses();
    } else if (tool.branchId === "bags") {
      gameState.bagUpgradeId = tool.id;
      gameState.inventory = createInventoryForLoadout(gameState.inventory);
    } else if (tool.branchId === "capacity") {
      gameState.capacityUpgradeId = tool.id;
      gameState.inventory = createInventoryForLoadout(gameState.inventory);
    } else if (tool.branchId === "time") {
      gameState.timeUpgradeId = tool.id;
    } else if (tool.branchId === "platforms") {
      gameState.platformUpgradeId = tool.id;
      gameState.platformCharges = tool.platformCapacity ?? gameState.platformCharges;
      gameState.platformCooldown = 0;
    } else if (tool.branchId === "bomb-unlock") {
      gameState.bombUnlockId = tool.id;
      gameState.bombCapacityUpgradeId = null;
      gameState.bombTypeUpgradeId = null;
      gameState.bombCharges = getToolDefinition(BOMB_CAPACITY_ROOT_ID).bombCapacity ?? gameState.bombCharges;
      gameState.bombCooldown = 0;
    } else if (tool.branchId === "bomb-capacity") {
      gameState.bombCapacityUpgradeId = tool.id === BOMB_CAPACITY_ROOT_ID ? null : tool.id;
      gameState.bombCharges = tool.bombCapacity ?? gameState.bombCharges;
      gameState.bombCooldown = 0;
    } else if (tool.branchId === "bomb-type") {
      gameState.bombTypeUpgradeId = tool.id === BOMB_TYPE_ROOT_ID ? null : tool.id;
      gameState.bombCooldown = 0;
    }

    if (summaryBankEl) {
      summaryBankEl.textContent = `${gameState.bank}€`;
    }
    populateOverlay();
  }

  function getCurrentBranchUpgradeId(branchId) {
    if (branchId === "pickaxe") {
      return gameState.equippedToolId;
    }

    if (branchId === "bags") {
      return gameState.bagUpgradeId ?? DEFAULT_BAG_ROOT_ID;
    }

    if (branchId === "capacity") {
      return gameState.capacityUpgradeId ?? DEFAULT_CAPACITY_ROOT_ID;
    }

    if (branchId === "time") {
      return gameState.timeUpgradeId ?? DEFAULT_TIME_ROOT_ID;
    }

    if (branchId === "platforms") {
      return gameState.platformUpgradeId ?? DEFAULT_PLATFORM_ROOT_ID;
    }

    if (branchId === "bomb-unlock") {
      return gameState.bombUnlockId ?? null;
    }

    if (branchId === "bomb-capacity") {
      return gameState.bombUnlockId ? (gameState.bombCapacityUpgradeId ?? BOMB_CAPACITY_ROOT_ID) : null;
    }

    if (branchId === "bomb-type") {
      return gameState.bombUnlockId ? (gameState.bombTypeUpgradeId ?? BOMB_TYPE_ROOT_ID) : null;
    }

    return branchId === "hands" ? DEFAULT_TOOL_ID : null;
  }

  return {
    attachControls,
    hideTooltip,
    populateOverlay,
    reset,
    setOverlayView,
    syncBankDisplay,
    updateSummaryActionState,
  };
}