"use strict";

// Where every menu button is. A menu is a list of {id, label, x, y, width,
// height}; gamepad, keyboard and mouse all choose from that same list, and
// src/render/ui/screens.js draws the screen around it. Extra fields tell the
// drawing more: `on` for a switch, `disabled` for something that cannot be
// bought now, `important` for the button that moves the game on.
(() => {
  const { SKILLS, UPGRADES, canBuySkill, isMaxed, nextPayment, priceOf } = PocketMiner;

  // Buttons below each other in the middle of the picture. `lower` moves them
  // down to make room for the heading and text the screen puts above them.
  function column(buttons, width, height, { buttonWidth = 230, buttonHeight = 22, gap = 5, lower = 0 } = {}) {
    const total = buttons.length * (buttonHeight + gap) - gap;
    const top = Math.round((height - total) / 2) + lower;
    return buttons.map((button, index) => ({
      ...button, x: Math.round((width - buttonWidth) / 2), y: top + index * (buttonHeight + gap), width: buttonWidth, height: buttonHeight,
    }));
  }

  const TITLE_BUTTON = { width: 156, height: 30, gap: 6 };
  const TITLE_FOOTER = 34; // the line with the controls, and some air above it

  // The title's buttons stand in the lower left corner, because the name of the
  // game is above them and the miner's face is in the middle.
  function titleItems({ hasSave }, width, height) {
    const buttons = [
      { id: "play", label: hasSave ? "Continue" : "Play", important: true },
      hasSave && { id: "askNewGame", label: "New game" },
      { id: "options", label: "Options" },
    ].filter(Boolean);
    const top = height - TITLE_FOOTER - buttons.length * (TITLE_BUTTON.height + TITLE_BUTTON.gap);
    return buttons.map((button, index) => ({
      ...button, x: Math.round(width * 0.035), y: top + index * (TITLE_BUTTON.height + TITLE_BUTTON.gap), width: TITLE_BUTTON.width, height: TITLE_BUTTON.height,
    }));
  }

  const settingItems = ({ settings }) => [
    { id: "fullScreen", label: "Full screen" },
    { id: "toggle:music", label: "Music", on: settings.music },
    { id: "toggle:sound", label: "Sound", on: settings.sound },
    { id: "toggle:vibration", label: "Vibration", on: settings.vibration },
    { id: "toggle:shake", label: "Screen shake", on: settings.shake },
  ];

  const SHOP_HEADER = 26; // the beam, the sign and the money
  const COUNTER_ROOM = 150; // the shopkeeper, the way to the skills, the counter and the mortgage
  const SHOP_SIDE = 16; // the posts at both sides
  const WIDEST_SHOP = 900; // on very wide screens the goods stay together
  const CARD_GAP = 6;
  const TALLEST_CARD = 84; // higher shelves show more wall and lantern light instead
  const LOWEST_SHELF = 81; // from one shelf to the next: a name, a picture and a price
  const TALLEST_SHELF = 180;
  const PAY_GAP = 6;
  const LEAVE_WIDTH = 92; // the button back to the title, smaller than the one that goes on

  // The shop is two shelves of five goods with the counter below them. A
  // picture taller than it is wide gets four shorter shelves instead.
  function shopLayout(width, height) {
    const shelves = height > width ? 4 : 2;
    const columns = Math.ceil(Object.keys(UPGRADES).length / shelves);
    const inside = Math.min(width, WIDEST_SHOP) - SHOP_SIDE * 2;
    const left = Math.round((width - inside) / 2);
    // Room to spare is shared: a little more for the shelves than for the counter.
    const spare = Math.max(0, height - SHOP_HEADER - COUNTER_ROOM - LOWEST_SHELF * shelves);
    const shelfPitch = Math.min(TALLEST_SHELF, LOWEST_SHELF + Math.floor((spare * 0.6) / shelves));
    const ledgerWidth = 250;
    return {
      columns, shelves, left, inside, shelfPitch, header: SHOP_HEADER, gap: CARD_GAP,
      cardWidth: Math.floor((inside - CARD_GAP * (columns - 1)) / columns),
      cardHeight: Math.min(TALLEST_CARD, shelfPitch - 2),
      // The mortgage lies at the bottom right, with the way out below it.
      ledger: { x: left + inside - ledgerWidth, y: height - 109, width: ledgerWidth, height: 72 },
    };
  }

  function shopCards(economy, layout) {
    const ids = Object.keys(UPGRADES);
    return ids.map((id, index) => {
      const shelf = Math.floor(index / layout.columns);
      const onShelf = Math.min(layout.columns, ids.length - shelf * layout.columns);
      const emptyWidth = (layout.columns - onShelf) * (layout.cardWidth + CARD_GAP);
      return {
        id: `buy:${id}`, upgrade: id,
        x: layout.left + Math.floor(emptyWidth / 2) + (index % layout.columns) * (layout.cardWidth + CARD_GAP),
        y: layout.header + (shelf + 1) * layout.shelfPitch - layout.cardHeight,
        width: layout.cardWidth, height: layout.cardHeight,
        disabled: isMaxed(economy, id) || economy.money < priceOf(id, economy.levels[id]),
      };
    });
  }

  function shopItems({ economy }, width, height) {
    // Read late, because the font file is loaded after this one.
    const { formatMoney } = PocketMiner;
    const layout = shopLayout(width, height);
    const { ledger } = layout;
    const bill = nextPayment(economy); // 0 when he has already paid ahead
    const payments = [
      economy.mortgage > 0 && bill > 0 && { id: "payNext", label: `Pay ${formatMoney(Math.min(bill, economy.money || bill))}` },
      economy.mortgage > 0 && { id: "payAll", label: "Pay all I have" },
    ].filter(Boolean);
    const payWidth = Math.floor((ledger.width - 24 - PAY_GAP * (payments.length - 1)) / payments.length);
    const bottom = { y: ledger.y + ledger.height + 5, height: 28 };
    return [
      ...shopCards(economy, layout),
      ...payments.map((payment, index) => ({
        ...payment, x: ledger.x + 12 + index * (payWidth + PAY_GAP), y: ledger.y + ledger.height - 29, width: payWidth, height: 20, disabled: economy.money < 1,
      })),
      { id: "toSkills", label: "Special skills", important: economy.teeth > 0, x: ledger.x, y: ledger.y - 34, width: ledger.width, height: 28 },
      { id: "toTitle", label: "Call it a day", x: ledger.x, width: LEAVE_WIDTH, ...bottom },
      { id: "nextShift", label: "Go dig!", important: true, x: ledger.x + LEAVE_WIDTH + 8, width: ledger.width - LEAVE_WIDTH - 8, ...bottom },
    ];
  }

  const MENUS = {
    title(session, width, height) {
      if (session.confirmingNewGame) {
        return column([{ id: "cancelNewGame", label: "Keep my mine" }, { id: "newGame", label: "Start over, lose everything" }], width, height, { lower: 34 });
      }
      return titleItems(session, width, height);
    },
    options: (session, width, height) => column([...settingItems(session), { id: "closeOptions", label: "Back" }], width, height, { lower: 8 }),
    // Giving up costs the same as missing the lift, so the button says so.
    pause: (session, width, height) => column([
      { id: "resume", label: "Back to work", important: true }, ...settingItems(session), { id: "giveUp", label: "Give up, lose half the bag" },
    ], width, height, { lower: 8 }),
    result: (session, width, height) => [{ id: "toShop", label: "To the shop", important: true, x: Math.round(width / 2) - 95, y: height - 38, width: 190, height: 30 }],
    shop: shopItems,
    chest: chestItems,
    skills: skillItems,
  };

  const SKILL_CARD = Object.freeze({ width: 174, height: 270, gap: 10 });

  // One card for every big skill, and the ways out below them.
  function skillItems({ economy }, width, height) {
    const ids = Object.keys(SKILLS);
    const total = ids.length * (SKILL_CARD.width + SKILL_CARD.gap) - SKILL_CARD.gap;
    const left = Math.round((width - total) / 2);
    const top = Math.round((height - SKILL_CARD.height) / 2) + 16;
    const bottom = { y: top + SKILL_CARD.height + 44, height: 30 };
    return [
      ...ids.map((id, index) => ({
        id: `skill:${id}`, skill: id, disabled: !canBuySkill(economy, id),
        x: left + index * (SKILL_CARD.width + SKILL_CARD.gap), y: top, width: SKILL_CARD.width, height: SKILL_CARD.height,
      })),
      { id: "toShop", label: "Back to the shop", x: left, width: 200, ...bottom },
      { id: "nextShift", label: "Go dig!", important: true, x: left + total - 200, width: 200, ...bottom },
    ];
  }

  const PRIZE_CARD = Object.freeze({ width: 150, height: 148, gap: 14 });

  // The three cards of a golden chest, side by side.
  function chestItems({ shift }, width, height) {
    const { options } = shift.choice;
    const total = options.length * (PRIZE_CARD.width + PRIZE_CARD.gap) - PRIZE_CARD.gap;
    return options.map((option, index) => ({
      id: `pick:${index}`, prize: option,
      x: Math.round((width - total) / 2) + index * (PRIZE_CARD.width + PRIZE_CARD.gap),
      y: Math.round((height - PRIZE_CARD.height) / 2) + 22,
      width: PRIZE_CARD.width, height: PRIZE_CARD.height,
    }));
  }

  const menuItems = (session, width, height) => MENUS[session.screen]?.(session, width, height) ?? [];

  Object.assign(PocketMiner, { menuItems, shopLayout });
})();
