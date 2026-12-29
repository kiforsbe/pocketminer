"use strict";

(() => {
  const { UPGRADES, isMaxed, nextPayment, priceOf } = PocketMiner;

  // Every menu is a list of buttons with a place on the screen. Gamepad,
  // keyboard and mouse all choose from this same list.
  const centred = (labels, width, top, buttonWidth = 200, buttonHeight = 24, gap = 5) => labels
    .filter(Boolean)
    .map(([id, label], index) => ({ id, label, x: Math.round((width - buttonWidth) / 2), y: top + index * (buttonHeight + gap), width: buttonWidth, height: buttonHeight }));

  const onOff = (value) => (value ? "on" : "off");

  function settingItems({ settings }) {
    return [
      ["fullScreen", "Full screen"],
      ["toggle:music", `Music: ${onOff(settings.music)}`],
      ["toggle:sound", `Sound: ${onOff(settings.sound)}`],
      ["toggle:vibration", `Vibration: ${onOff(settings.vibration)}`],
      ["toggle:shake", `Screen shake: ${onOff(settings.shake)}`],
    ];
  }

  const MENUS = {
    title(session, width, height) {
      if (session.confirmingNewGame) {
        return centred([["cancelNewGame", "Keep my mine"], ["newGame", "Start over, lose everything"]], width, height - 110, 240);
      }
      return centred([
        ["play", session.hasSave ? "Continue" : "Play"],
        session.hasSave && ["askNewGame", "New game"],
        ["options", "Options"],
      ], width, height - 118);
    },
    options: (session, width, height) => centred([...settingItems(session), ["closeOptions", "Back"]], width, Math.round(height / 2) - 80),
    pause: (session, width, height) => centred([["resume", "Back to work"], ...settingItems(session), ["giveUp", "Leave the shift"]], width, Math.round(height / 2) - 84),
    result: (session, width, height) => centred([["toShop", "To the shop"]], width, height - 70),
    shop(session, width, height) {
      const { economy } = session;
      const ids = Object.keys(UPGRADES);
      const columns = 2;
      const side = 218;
      const gap = 6;
      const left = Math.round((width - Math.min(width - 24, 860)) / 2);
      const cardWidth = Math.floor((Math.min(width - 24, 860) - side - gap * columns) / columns);
      const cardHeight = Math.min(62, Math.floor((height - 150) / Math.ceil(ids.length / columns)) - gap);
      const cards = ids.map((id, index) => ({
        id: `buy:${id}`, upgrade: id,
        x: left + (index % columns) * (cardWidth + gap),
        y: 58 + Math.floor(index / columns) * (cardHeight + gap),
        width: cardWidth, height: cardHeight,
        disabled: isMaxed(economy, id) || economy.money < priceOf(id, economy.levels[id]),
      }));
      const x = left + columns * (cardWidth + gap);
      const due = nextPayment(economy);
      const buttons = [
        economy.mortgage > 0 && { id: "payNext", label: `Pay ${due}\u20ac now`, disabled: economy.money < 1 },
        economy.mortgage > 0 && { id: "payAll", label: "Pay all I have", disabled: economy.money < 1 },
        { id: "nextShift", label: "Down we go!" },
      ].filter(Boolean);
      const height3 = 28;
      const top = height - 78 - buttons.length * (height3 + gap);
      return [...cards, ...buttons.map((button, index) => ({ ...button, x, y: top + index * (height3 + gap), width: side, height: height3 }))];
    },
  };

  const menuItems = (session, width, height) => MENUS[session.screen]?.(session, width, height) ?? [];

  Object.assign(PocketMiner, { menuItems });
})();
