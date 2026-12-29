"use strict";

// Where every menu button is. A menu is a list of {id, label, x, y, width,
// height}; gamepad, keyboard and mouse all choose from that same list, and
// src/render/ui/screens.js draws the screen around it. Extra fields tell the
// drawing more: `on` for a switch, `disabled` for something that cannot be
// bought now, `important` for the button that moves the game on.
(() => {
  const { BOMBS, PERKS, FUSIONS, SKILLS, UPGRADES, canBuyBomb, canBuySkill, canSell, perkPriceOf, isPerkMaxed, isMaxed, nextPayment, upgradePrice } = PocketMiner;

  // Buttons below each other in the middle of the picture. `lower` moves them
  // down to make room for the heading and text the screen puts above them.
  function column(buttons, width, height, { buttonWidth = 320, buttonHeight = 32, gap = 7, lower = 0 } = {}) {
    const total = buttons.length * (buttonHeight + gap) - gap;
    const top = Math.round((height - total) / 2) + lower;
    return buttons.map((button, index) => ({
      ...button, x: Math.round((width - buttonWidth) / 2), y: top + index * (buttonHeight + gap), width: buttonWidth, height: buttonHeight,
    }));
  }

  const TITLE_BUTTON = { width: 190, height: 36, gap: 8 };
  const TITLE_FOOTER = 44; // the line with the controls, and some air above it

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

  const SHOP_HEADER = 32; // the beam, the sign and the money
  const KEEPER_ROOM = 230; // the left side belongs to the shopkeeper and what he says
  const COLUMNS = 5;
  const SHELVES = 2;
  const CARD = Object.freeze({ width: 104, height: 137, gap: 2 }); // a name, a picture of 96 and a price tag
  const LEDGER = Object.freeze({ height: 64, side: 14 }); // side: its frame and some air
  const PAY = Object.freeze({ next: 108, all: 136, height: 28, gap: 8 });
  const EXIT = Object.freeze({ skills: 74, bombs: 74, perks: 66, leave: 108, height: 38, gap: 6 }); // the way on gets the rest
  const SHOP_FOOT = 12; // the counter's edge below the lowest buttons

  // The shopkeeper stands on the left. On the right are two shelves of five goods, with
  // the mortgage and the ways out below them. A higher picture moves the shelves apart.
  function shopLayout(width, height) {
    const left = KEEPER_ROOM + CARD.gap;
    const inside = COLUMNS * (CARD.width + CARD.gap) - CARD.gap;
    const exits = height - SHOP_FOOT - EXIT.height;
    const ledger = { x: left, y: exits - EXIT.gap - LEDGER.height, width: inside, height: LEDGER.height };
    return {
      columns: COLUMNS, shelves: SHELVES, left, inside, header: SHOP_HEADER, gap: CARD.gap,
      shelfPitch: Math.floor((ledger.y - EXIT.gap - SHOP_HEADER) / SHELVES),
      cardWidth: CARD.width, cardHeight: CARD.height, ledger, exits,
      keeper: { x: 0, width: KEEPER_ROOM },
      // What is left of the mortgage box for words, beside its buttons.
      ledgerText: inside - LEDGER.side * 2 - PAY.next - PAY.all - PAY.gap - 10,
    };
  }

  function shopCards(economy, layout) {
    return Object.keys(UPGRADES).map((id, index) => ({
      id: `buy:${id}`, upgrade: id,
      x: layout.left + (index % COLUMNS) * (CARD.width + CARD.gap),
      y: layout.header + (Math.floor(index / COLUMNS) + 1) * layout.shelfPitch - CARD.height,
      width: CARD.width, height: CARD.height,
      disabled: isMaxed(economy, id) || economy.money < upgradePrice(economy, id),
    }));
  }

  function shopItems({ economy }, width, height) {
    // Read late, because the font file is loaded after this one.
    const { formatMoney } = PocketMiner;
    const layout = shopLayout(width, height);
    const { ledger, left, inside } = layout;
    const bill = nextPayment(economy); // 0 when he has already paid ahead
    const pay = { y: ledger.y + (LEDGER.height - PAY.height) / 2, height: PAY.height, disabled: economy.money < 1 };
    const payAllX = left + inside - LEDGER.side - PAY.all;
    const exit = { y: layout.exits, height: EXIT.height };
    const bombsX = left + EXIT.skills + EXIT.gap;
    const perksX = bombsX + EXIT.bombs + EXIT.gap;
    const hasPerks = economy.minesSold > 0;
    const leaveX = perksX + (hasPerks ? EXIT.perks + EXIT.gap : 0);
    const digX = leaveX + EXIT.leave + EXIT.gap;
    return [
      ...shopCards(economy, layout),
      economy.mortgage > 0 && bill > 0 && { id: "payNext", label: `Pay ${formatMoney(Math.min(bill, economy.money || bill))}`, x: payAllX - PAY.gap - PAY.next, width: PAY.next, ...pay },
      economy.mortgage > 0 && { id: "payAll", label: "Pay all I have", x: payAllX, width: PAY.all, ...pay },
      canSell(economy) && { id: "toAgent", label: "Sell the mine", important: true, x: payAllX, width: PAY.all, ...pay, disabled: false },
      { id: "toSkills", label: "Skills", important: economy.teeth > 0, x: left, width: EXIT.skills, ...exit },
      { id: "toBombs", label: "Bombs", x: bombsX, width: EXIT.bombs, ...exit },
      hasPerks && { id: "toPerks", label: "Perks", x: perksX, width: EXIT.perks, ...exit },
      { id: "toTitle", label: "Call it a day", x: leaveX, width: EXIT.leave, ...exit },
      { id: "nextShift", label: "Go dig!", important: true, x: digX, width: left + inside - digX, ...exit },
    ].filter(Boolean);
  }

  // --- Selling the mine ---------------------------------------------------------------

  const OFFER_GAP = 6;
  const PRICE = Object.freeze({ y: 28, height: 42 }); // what the agent gives, above his offers

  // The Bailiff's and the agent's office have the same parts as the shop: whoever speaks on
  // the left, the rest on the right, the ways out below.
  function estateLayout(width, height) {
    const { left, inside, exits, keeper, header } = shopLayout(width, height);
    const top = PRICE.y + PRICE.height + 8;
    return { left, inside, exits, keeper, header, price: PRICE, cards: { y: top, height: exits - 8 - top, width: Math.floor((inside - OFFER_GAP * 2) / 3) } };
  }

  // Two buttons beside each other over the whole width of the right side.
  function pairOfExits([first, second], { left, inside, exits }) {
    const wide = Math.floor((inside - EXIT.gap) / 2);
    const place = { y: exits, height: EXIT.height };
    return [{ ...first, x: left, width: wide, ...place }, { ...second, x: left + wide + EXIT.gap, width: inside - wide - EXIT.gap, ...place }];
  }

  const clearedItems = (_, width, height) => pairOfExits([
    { id: "toAgent", label: "See the agent", important: true }, { id: "toShop", label: "Keep digging here" },
  ], estateLayout(width, height));

  const STAY_WIDTH = 260;

  // The three mines for sale, or the question whether he is sure. The way back comes
  // first there, so a button pressed twice does not sell the mine.
  function agentItems({ offers, chosenOffer }, width, height) {
    const layout = estateLayout(width, height);
    if (chosenOffer !== null) {
      return pairOfExits([{ id: "unsign", label: "Let me think" }, { id: "sign", label: "Sign here", important: true }], layout);
    }
    const { left, inside, exits, cards } = layout;
    return [
      ...(offers ?? []).map((offer, index) => ({ id: `offer:${index}`, label: offer.name, offer, x: left + index * (cards.width + OFFER_GAP), y: cards.y, width: cards.width, height: cards.height })),
      { id: "toShop", label: "No thanks, I like my hole", x: left + Math.round((inside - STAY_WIDTH) / 2), y: exits, width: STAY_WIDTH, height: EXIT.height },
    ];
  }

  const PERK_CARD = Object.freeze({ width: 121, height: 300, gap: 5 });

  // One card for every perk, like the big skills, with the ways out below them.
  function perkItems({ economy }, width, height) {
    const ids = Object.keys(PERKS);
    const total = ids.length * (PERK_CARD.width + PERK_CARD.gap) - PERK_CARD.gap;
    const left = Math.round((width - total) / 2);
    const top = Math.round((height - PERK_CARD.height) / 2) + 8;
    const bottom = { y: top + PERK_CARD.height + 9, height: 36 };
    return [
      ...ids.map((id, index) => ({
        id: `perk:${id}`, perk: id, disabled: isPerkMaxed(economy, id) || economy.teeth < perkPriceOf(id, economy.perkLevels[id]),
        x: left + index * (PERK_CARD.width + PERK_CARD.gap), y: top, width: PERK_CARD.width, height: PERK_CARD.height,
      })),
      { id: "toShop", label: "To the shop", x: left, width: 220, ...bottom },
      { id: "nextShift", label: "Go dig!", important: true, x: left + total - 220, width: 220, ...bottom },
    ];
  }

  const MENUS = {
    title(session, width, height) {
      if (session.confirmingNewGame) {
        return column([{ id: "cancelNewGame", label: "Keep my mine" }, { id: "newGame", label: "Start over, lose everything" }], width, height, { lower: 56 });
      }
      return titleItems(session, width, height);
    },
    options: (session, width, height) => column([...settingItems(session), { id: "closeOptions", label: "Back" }], width, height, { lower: 10 }),
    // Giving up costs the same as missing the lift, so the button says so.
    pause: (session, width, height) => column([
      { id: "resume", label: "Back to work", important: true }, { id: "toRelics", label: "Relics" }, ...settingItems(session), { id: "giveUp", label: "Give up, lose half the bag" },
    ], width, height, { lower: 10 }),
    result: (session, width, height) => [{ id: "toShop", label: "To the shop", important: true, x: Math.round(width / 2) - 125, y: height - 50, width: 250, height: 40 }],
    shop: shopItems,
    chest: chestItems,
    skills: skillItems,
    bombs: bombItems,
    relics: relicItems,
    cleared: clearedItems, agent: agentItems, perks: perkItems,
  };

  const SKILL_CARD = Object.freeze({ width: 146, height: 300, gap: 5 });

  function skillItems({ economy }, width, height) {
    return bigCards("skill", Object.keys(SKILLS), (id) => canBuySkill(economy, id), width, height);
  }

  function bombItems({ economy }, width, height) {
    return bigCards("bomb", Object.keys(BOMBS), (id) => canBuyBomb(economy, id), width, height);
  }

  // Five large cards side by side, for skills or bombs, and the ways out below them. An
  // item's id is "skill:<id>" or "bomb:<id>", and it carries the id under that name too.
  function bigCards(kind, ids, canBuy, width, height) {
    const total = ids.length * (SKILL_CARD.width + SKILL_CARD.gap) - SKILL_CARD.gap;
    const left = Math.round((width - total) / 2);
    const top = Math.round((height - SKILL_CARD.height) / 2) + 8; // the tabs, the heading and a line of text above
    const bottom = { y: top + SKILL_CARD.height + 9, height: 36 };
    return [
      ...ids.map((id, index) => ({
        id: `${kind}:${id}`, [kind]: id, disabled: !canBuy(id),
        x: left + index * (SKILL_CARD.width + SKILL_CARD.gap), y: top, width: SKILL_CARD.width, height: SKILL_CARD.height,
      })),
      { id: "toShop", label: "Back to the shop", x: left, width: 220, ...bottom },
      { id: "toRelics", label: "Relics", x: Math.round(width / 2) - 110, width: 220, ...bottom },
      { id: "nextShift", label: "Go dig!", important: true, x: left + total - 220, width: 220, ...bottom },
    ];
  }

  const RELIC_CELL = Object.freeze({ width: 98, height: 66, fusion: 84, gap: 8, apart: 4, joint: 8 });

  // Seven columns: a pair of relics above each other and their fusion below. The relics do
  // nothing when pressed; looking at them is enough.
  function relicItems(session, width, height) {
    const { width: wide, height: tall, fusion: big, gap, apart, joint } = RELIC_CELL;
    const ids = Object.keys(FUSIONS);
    const left = Math.round((width - ids.length * (wide + gap) + gap) / 2);
    const top = 73 + Math.round((height - 432) / 6);
    const at = (index) => left + index * (wide + gap);
    const relics = [0, 1].flatMap((row) => ids.map((id, index) => {
      const relic = FUSIONS[id].parts[row];
      return { id: `relic:${relic}`, relic, x: at(index), y: top + row * (tall + apart), width: wide, height: tall };
    }));
    const below = top + 2 * tall + apart + joint;
    return [
      ...relics,
      ...ids.map((id, index) => ({ id: `fusion:${id}`, fusion: id, x: at(index), y: below, width: wide, height: big })),
      { id: "leaveRelics", label: "Back", x: Math.round(width / 2) - 90, y: height - 36, width: 180, height: 30 },
    ];
  }

  const PRIZE_CARD = Object.freeze({ width: 214, height: 230, gap: 14 });

  // Where the three cards of a golden chest lie, side by side.
  function prizeCards(options, width, height) {
    const total = options.length * (PRIZE_CARD.width + PRIZE_CARD.gap) - PRIZE_CARD.gap;
    return options.map((option, index) => ({
      id: `pick:${index}`, prize: option,
      x: Math.round((width - total) / 2) + index * (PRIZE_CARD.width + PRIZE_CARD.gap),
      y: Math.round((height - PRIZE_CARD.height) / 2) + 16,
      width: PRIZE_CARD.width, height: PRIZE_CARD.height,
    }));
  }

  // On a lucky day there is nothing to choose, only one button to enjoy.
  function chestItems({ shift: { choice } }, width, height) {
    const cards = prizeCards(choice.options, width, height);
    const below = cards[0].y + PRIZE_CARD.height + 12;
    return choice.all ? [{ id: "pick:all", label: "Take them ALL", important: true, x: Math.round(width / 2) - 120, y: below, width: 240, height: 34 }] : cards;
  }

  const menuItems = (session, width, height) => MENUS[session.screen]?.(session, width, height) ?? [];

  Object.assign(PocketMiner, { estateLayout, menuItems, prizeCards, shopLayout });
})();
