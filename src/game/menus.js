"use strict";

// Where every menu button is. A menu is a list of {id, label, x, y, width,
// height}; gamepad, keyboard and mouse all choose from that same list, and
// src/render/ui/screens.js draws the screen around it. Extra fields tell the
// drawing more: `on` for a switch, `disabled` for something that cannot be
// bought now, `important` for the button that moves the game on.
(() => {
  const { DEEDS, UPGRADES, canSell, deedPriceOf, isDeedMaxed, isMaxed, nextPayment, upgradePrice } = PocketMiner;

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
  const COUNTER_ROOM = 112; // the shopkeeper, the counter and the mortgage
  const SHOP_SIDE = 16; // the posts at both sides
  const WIDEST_SHOP = 900; // on very wide screens the goods stay together
  const CARD_GAP = 6;
  const TALLEST_CARD = 84; // higher shelves show more wall and lantern light instead
  const LOWEST_SHELF = 81; // from one shelf to the next: a name, a picture and a price
  const TALLEST_SHELF = 180;
  const PAY_GAP = 6;
  const LEAVE_WIDTH = 92; // the button back to the title, smaller than the one that goes on
  const DEEDS_WIDTH = 84; // the button to the deeds, on the counter left of the mortgage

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
        disabled: isMaxed(economy, id) || economy.money < upgradePrice(economy, id),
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
      canSell(economy) && { id: "toAgent", label: "Sell the mine", important: true },
    ].filter(Boolean);
    const payWidth = Math.floor((ledger.width - 24 - PAY_GAP * (payments.length - 1)) / payments.length);
    const bottom = { y: ledger.y + ledger.height + 5, height: 28 };
    return [
      ...shopCards(economy, layout),
      ...payments.map((payment, index) => ({
        ...payment, x: ledger.x + 12 + index * (payWidth + PAY_GAP), y: ledger.y + ledger.height - 29, width: payWidth, height: 20, disabled: payment.id !== "toAgent" && economy.money < 1,
      })),
      ...(economy.minesSold > 0 ? [{ id: "toDeeds", label: "Deeds", x: ledger.x - 8 - DEEDS_WIDTH, width: DEEDS_WIDTH, ...bottom }] : []),
      { id: "toTitle", label: "Call it a day", x: ledger.x, width: LEAVE_WIDTH, ...bottom },
      { id: "nextShift", label: "Go dig!", important: true, x: ledger.x + LEAVE_WIDTH + 8, width: ledger.width - LEAVE_WIDTH - 8, ...bottom },
    ];
  }

  // --- Selling the mine: plain positions, the screens may move them -----------------

  const ROW_GAP = 8;

  // Buttons next to each other in the middle of the picture, with their top at y.
  function row(buttons, width, y, { buttonWidth, buttonHeight = 30 }) {
    const left = Math.round((width - buttons.length * (buttonWidth + ROW_GAP) + ROW_GAP) / 2);
    return buttons.map((button, index) => ({ ...button, x: left + index * (buttonWidth + ROW_GAP), y, width: buttonWidth, height: buttonHeight }));
  }

  const BOTTOM_ROW = 38; // from the lower edge to the top of the last buttons

  const clearedItems = (_, width, height) => row([
    { id: "toAgent", label: "See the agent", important: true }, { id: "toShop", label: "Keep digging" },
  ], width, height - BOTTOM_ROW, { buttonWidth: 190 });

  const OFFER_CARD = { buttonWidth: 194, buttonHeight: 170 };

  // The three mines for sale, or the question whether he is sure. The way back comes
  // first there, so a button pressed twice does not sell the mine.
  function agentItems({ offers, chosenOffer }, width, height) {
    if (chosenOffer !== null) {
      return row([{ id: "unsign", label: "Let me think" }, { id: "sign", label: "Sign here", important: true }], width, height - BOTTOM_ROW, { buttonWidth: 190 });
    }
    const top = height - BOTTOM_ROW - 14 - OFFER_CARD.buttonHeight;
    return [
      ...row((offers ?? []).map((offer, index) => ({ id: `offer:${index}`, label: offer.name, offer })), width, top, OFFER_CARD),
      ...row([{ id: "toShop", label: "Keep my mine" }], width, height - BOTTOM_ROW, { buttonWidth: 190 }),
    ];
  }

  const DEED_CARD = { buttonWidth: 194, buttonHeight: 92 };

  // Two rows of three deeds, with the ways out below them.
  function deedItems({ economy }, width, height) {
    const cards = Object.keys(DEEDS).map((id) => ({
      id: `deed:${id}`, deed: id, label: DEEDS[id].label, disabled: isDeedMaxed(economy, id) || economy.deeds < deedPriceOf(id, economy.deedLevels[id]),
    }));
    const lower = height - BOTTOM_ROW - 14 - DEED_CARD.buttonHeight;
    return [
      ...row(cards.slice(0, 3), width, lower - ROW_GAP - DEED_CARD.buttonHeight, DEED_CARD),
      ...row(cards.slice(3), width, lower, DEED_CARD),
      ...row([{ id: "toShop", label: "To the shop" }, { id: "nextShift", label: "Go dig!", important: true }], width, height - BOTTOM_ROW, { buttonWidth: 190 }),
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
    cleared: clearedItems, agent: agentItems, deeds: deedItems,
  };

  const menuItems = (session, width, height) => MENUS[session.screen]?.(session, width, height) ?? [];

  Object.assign(PocketMiner, { menuItems, shopLayout });
})();
