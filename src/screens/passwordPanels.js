import { encodePassword, formatPassword } from "../systems/passwordSystem.js";
import { createPasswordProgressSnapshot } from "../systems/passwordProgress.js";

export function createPasswordPanelController({ panels, gameState, helpText }) {
  function setStatus(panel, message, state = "info") {
    if (!panel.statusEl) {
      return;
    }

    panel.statusEl.textContent = message;
    panel.statusEl.dataset.state = state;
  }

  function updateDisplays() {
    const formattedPassword = formatPassword(encodePassword(createPasswordProgressSnapshot(gameState)));
    for (const panel of panels) {
      if (panel.displayEl) {
        panel.displayEl.textContent = formattedPassword;
      }

      setStatus(panel, helpText);
    }
  }

  function setEntryOpen(panel, open) {
    panel.controller?.setAdvanceBlocked(open);

    if (panel.panelEl) {
      panel.panelEl.hidden = panel.hidePanelWhenClosed ? !open : false;
    }

    if (panel.entryEl) {
      panel.entryEl.hidden = !open;
      panel.entryEl.dataset.visible = open ? "true" : "false";
    }

    if (panel.toggleEl) {
      const label = open ? panel.openLabel : panel.closedLabel;
      const labelEl = panel.toggleEl.querySelector(".intro-password-action-label");
      if (labelEl) {
        labelEl.textContent = label;
      } else {
        panel.toggleEl.setAttribute("aria-label", label);
        panel.toggleEl.setAttribute("title", label);
      }
    }

    if (panel.inputEl) {
      if (open) {
        panel.inputEl.value = "";
        window.setTimeout(() => {
          panel.inputEl?.focus();
          panel.inputEl?.select();
        }, 0);
      } else {
        panel.inputEl.value = "";
        panel.inputEl.blur();
      }
    }

    setStatus(panel, helpText);
  }

  function toggleEntry(panel) {
    const nextOpen = panel.entryEl?.hidden ?? true;
    for (const currentPanel of panels) {
      if (currentPanel !== panel) {
        setEntryOpen(currentPanel, false);
      }
    }

    setEntryOpen(panel, nextOpen);
  }

  return {
    setStatus,
    updateDisplays,
    setEntryOpen,
    toggleEntry,
  };
}
