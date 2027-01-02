"use strict";

// Where every menu button is. A menu is a list of {id, label, x, y, width,
// height}; gamepad, keyboard and mouse all choose from that same list, and
// src/render/ui/screens.js draws the screen around it. Extra fields tell the
// drawing more: `on` for a switch, `level` for a slider from 0 to MOST_VOLUME, `choice` for the
// word chosen from a few, `disabled` for something that cannot be
// bought now, `important` for the button that moves the game on.
(() => {
  const { LANGUAGE_NAMES, say, worded } = PocketMiner;
  const { BOMBS, PERKS, FUSIONS, REGIONS, SKILLS, UPGRADES, canBuyBomb, canBuySkill, canBuyPerk, canSell, isMaxed, keepsakesLeft, nextPayment, upgradePrice, PASSWORD_LETTERS } = PocketMiner;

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
      { id: "play", label: say(hasSave ? "menu.continue" : "menu.play"), important: true },
      hasSave && { id: "askNewGame", label: say("menu.newGame") },
      { id: "toMines", label: say("menu.mines") },
      { id: "options", label: say("menu.options") },
      { id: "toCredits", label: say("menu.credits") },
    ].filter(Boolean);
    const top = height - TITLE_FOOTER - buttons.length * (TITLE_BUTTON.height + TITLE_BUTTON.gap);
    return buttons.map((button, index) => ({
      ...button, x: Math.round(width * 0.035), y: top + index * (TITLE_BUTTON.height + TITLE_BUTTON.gap), width: TITLE_BUTTON.width, height: TITLE_BUTTON.height,
    }));
  }

  const MOST_VOLUME = 10;
  const USUAL_VOLUME = 8; // as loud as the sounds were made; above it is for noisy rooms
  const SLIDER = Object.freeze({ width: 140, right: 16 }); // its track inside the button

  // The volume a point on a slider stands for. A little beside the track still counts as its end.
  const volumeAt = (item, x) => Math.max(0, Math.min(MOST_VOLUME, Math.round(((x - (item.x + item.width - SLIDER.right - SLIDER.width)) / SLIDER.width) * MOST_VOLUME)));

  // Settings with a few words to choose from. The setting itself is the number of the word.
  const CHOICES = Object.freeze(worded("choice", ["monitor", "tube", "edges"], {}));
  // How wide the widest of the words is with its arrows. The button keeps that room, so the
  // arrows do not move under the mouse while the words change.
  const spanOf = (words) => Math.max(...words.map((word) => PocketMiner.textWidth(`← ${word} →`, { bold: true }))); // read late: the font comes after this file
  const choiceItem = (name, label, settings) => ({ id: `turn:${name}`, label, choice: CHOICES[name][settings[name]], span: spanOf([...CHOICES[name], say("menu.notHere")]) });
  const CHOICE_RIGHT = 16; // from the button's right edge to the right arrow's

  // Which way a click at `x` turns a choice: back on the left half of its arrows, on anywhere else.
  const choiceStep = (item, x) => {
    const left = item.x + item.width - CHOICE_RIGHT - item.span;
    return x >= left - 10 && x < left + item.span / 2 ? -1 : 1;
  };

  // How the picture looks. A page of its own, because the break has no room for more buttons.
  // `picture.isPlain`: this computer cannot do what needs the graphics card (engine/glass.js).
  const pictureItems = ({ settings, picture: { isPlain } }) => [
    { id: "fullScreen", label: say("menu.fullScreen") },
    { ...choiceItem("monitor", say("menu.oldScreen"), settings), ...(isPlain && { choice: say("menu.notHere"), disabled: true }) },
    { ...choiceItem("tube", say("menu.screenKind"), settings), disabled: Boolean(isPlain) || settings.monitor === 0 }, // only an old one has a kind
    choiceItem("edges", say("menu.pixelEdges"), settings),
    { id: "toggle:effects", label: say("menu.effects"), on: settings.effects && !isPlain, disabled: Boolean(isPlain) },
    { id: "toggle:shake", label: say("menu.shake"), on: settings.shake },
    { id: "leavePicture", label: say("menu.back") },
  ];

  const settingItems = ({ settings }) => [
    { id: "toPicture", label: say("menu.graphics") },
    { id: "volume:music", label: say("menu.music"), level: settings.music },
    { id: "volume:sound", label: say("menu.sounds"), level: settings.sound },
    { id: "toggle:vibration", label: say("menu.vibration"), on: settings.vibration },
  ];

  // Every language is shown by its own name, so it can be found from any other.
  const languageItem = ({ settings: { language: chosen } }) => {
    const nameOf = (code) => (code === "auto" ? say("choice.auto") : LANGUAGE_NAMES[code]);
    return { id: "turn:language", label: say("menu.language"), choice: nameOf(chosen), span: spanOf(PocketMiner.languageChoices().map(nameOf)) };
  };

  const SHOP_HEADER = 32; // the beam, the sign and the money
  const KEEPER_ROOM = 230; // the left side belongs to the shopkeeper and what he says
  const COLUMNS = 5;
  const SHELVES = 2;
  const CARD = Object.freeze({ width: 104, height: 137, gap: 2 }); // a name, a picture of 96 and a price tag
  const LEDGER = Object.freeze({ height: 64, side: 14 }); // side: its frame and some air
  const PAY = Object.freeze({ next: 108, all: 136, height: 28, gap: 8 });
  const EXIT = Object.freeze({ leave: 150, height: 38, gap: 6 }); // the way on gets the rest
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

  // The goods on the two shelves. The gloves are kept with the big skills, because they are
  // bought once or twice for something he could not do before.
  const SHELF = Object.freeze(["power", "speed", "bag", "value", "boots", "ladders", "jump", "hearts", "time", "lift"]);

  function shopCards(economy, layout) {
    return SHELF.map((id, index) => ({
      id: `buy:${id}`, upgrade: id,
      x: layout.left + (index % COLUMNS) * (CARD.width + CARD.gap),
      y: layout.header + (Math.floor(index / COLUMNS) + 1) * layout.shelfPitch - CARD.height,
      width: CARD.width, height: CARD.height,
      disabled: isMaxed(economy, id) || economy.money < upgradePrice(economy, id),
    }));
  }

  // The tabs at the top lead to the other pages. The page that is open needs no button. They
  // have no label here, because drawPageTurns draws them and not drawButton.
  const TAB_ACTIONS = Object.freeze({ shop: "toShop", skills: "toSkills", bombs: "toBombs", relics: "toRelics" });

  // Read late, because the tabs are as wide as their words, and the font is loaded after this file.
  const tabItems = (session) => PocketMiner.pageTabs(session)
    .filter(({ page }) => page !== session.screen)
    .map(({ page, x, y, width, height }) => ({ id: TAB_ACTIONS[page], tab: page, x, y, width, height }));

  // Below every page of the shop: the way to bed and the way into the mine.
  function waysOut(width, height) {
    const { left, inside, exits } = shopLayout(width, height);
    const digX = left + EXIT.leave + EXIT.gap;
    const place = { y: exits, height: EXIT.height };
    return [
      { id: "toTitle", label: say("menu.callItADay"), x: left, width: EXIT.leave, ...place },
      { id: "nextShift", label: say("menu.goDig"), important: true, x: digX, width: left + inside - digX, ...place },
    ];
  }

  function shopItems(session, width, height) {
    const { economy } = session;
    // Read late, because the font file is loaded after this one.
    const { formatMoney } = PocketMiner;
    const layout = shopLayout(width, height);
    const { ledger, left, inside } = layout;
    const bill = nextPayment(economy); // 0 when he has already paid ahead
    const pay = { y: ledger.y + (LEDGER.height - PAY.height) / 2, height: PAY.height, disabled: economy.money < 1 };
    const payAllX = left + inside - LEDGER.side - PAY.all;
    return [
      ...shopCards(economy, layout),
      economy.mortgage > 0 && bill > 0 && { id: "payNext", label: say("menu.pay", formatMoney(Math.min(bill, economy.money || bill))), x: payAllX - PAY.gap - PAY.next, width: PAY.next, ...pay },
      economy.mortgage > 0 && { id: "payAll", label: say("menu.payAll"), x: payAllX, width: PAY.all, ...pay },
      economy.sold && { id: "toHome", label: say("menu.backToMyMine"), important: true, x: payAllX, width: PAY.all, ...pay, disabled: false },
      canSell(economy) && { id: "toAgent", label: say("menu.sellMine"), important: true, x: payAllX, width: PAY.all, ...pay, disabled: false },
      ...waysOut(width, height), ...tabItems(session),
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
    { id: "toAgent", label: say("menu.seeAgent"), important: true }, { id: "toShop", label: say("menu.keepDigging") },
  ], estateLayout(width, height));

  const STAY_WIDTH = 260;

  // The three mines for sale, or the question whether he is sure. The way back comes
  // first there, so a button pressed twice does not sell the mine.
  function agentItems({ offers, chosenOffer, agentFrom }, width, height) {
    const layout = estateLayout(width, height);
    if (chosenOffer !== null) {
      return pairOfExits([{ id: "unsign", label: say("menu.letMeThink") }, { id: "sign", label: say("menu.signHere"), important: true }], layout);
    }
    const { left, inside, exits, cards } = layout;
    return [
      ...(offers ?? []).map((offer, index) => ({ id: `offer:${index}`, label: offer.name, offer, x: left + index * (cards.width + OFFER_GAP), y: cards.y, width: cards.width, height: cards.height })),
      { ...(agentFrom === "mines" ? { id: "leaveAgent", label: say("menu.backToMines") } : { id: "toShop", label: say("menu.noThanks") }), x: left + Math.round((inside - STAY_WIDTH) / 2), y: exits, width: STAY_WIDTH, height: EXIT.height },
    ];
  }

  // --- All the mines -------------------------------------------------------------------

  const MINES = Object.freeze({ heading: 26, between: 26, across: 4, gap: 6, turn: 26 });

  // Where the two rows of cards and their headings are: all regions, and below them his mines.
  function minesLayout(width, height) {
    const { left, inside, exits, header, keeper } = shopLayout(width, height);
    const { heading, between, across, gap } = MINES;
    const top = header - 8 + heading;
    const tall = Math.floor((exits - 8 - top - between) / 2);
    return { left, inside, exits, header, keeper, regions: top, mines: top + tall + between, card: { width: Math.floor((inside - gap * (across - 1)) / across), height: tall } };
  }

  // The regions are there to be looked at. A mine takes him there. More than four mines
  // are turned over with two small buttons, the newest first.
  function minesItems(session, width, height) {
    const { left, inside, exits, regions, mines: second, card } = minesLayout(width, height);
    const { across, gap, turn } = MINES;
    const place = (index, y) => ({ x: left + index * (card.width + gap), y, ...card });
    const owned = PocketMiner.minesOf(session); // read late: session.js comes after this file
    const pages = Math.ceil(owned.length / across);
    const page = Math.max(0, Math.min(session.minesPage, pages - 1));
    const small = { y: second - 22, width: turn, height: 18 };
    const foot = { y: exits, height: EXIT.height };
    const goX = left + EXIT.leave + EXIT.gap;
    const go = { x: goX, width: left + inside - goX, important: true, ...foot };
    return [
      ...Object.keys(REGIONS).map((region, index) => ({ id: `region:${region}`, region, ...place(index, regions) })),
      ...owned.slice(page * across, (page + 1) * across).map((mine, index) => ({ id: `mine:${mine.number}`, mine, ...place(index, second) })),
      page > 0 && { id: "newerMines", label: "<", x: left + inside - turn * 2 - 4, ...small },
      page < pages - 1 && { id: "olderMines", label: ">", x: left + inside - turn, ...small },
      { id: "leaveMines", label: say("menu.back"), x: left, width: EXIT.leave, ...foot },
      owned.length ? { id: "lookAtOffers", label: say(canSell(session.economy) ? "menu.sellMyMine" : "menu.whatForSale"), ...go } : { id: "play", label: say("menu.goDig"), ...go },
    ].filter(Boolean);
  }

  // --- The other pages of the shop -------------------------------------------------------

  const HEADING = 28; // the heading of a page, below the tabs
  const EMBLEMS = Object.freeze({ columns: 3, rows: 2, gap: 4 });

  // The part of the shop's right side between the heading and the ways out.
  function shelfPlace(width, height) {
    const { left, inside, header, exits } = shopLayout(width, height);
    const top = header + HEADING;
    return { left, inside, top, tall: exits - 8 - top, exits };
  }

  // Two rows of cards, three beside each other unless `columns` says otherwise; a last row that is not full stands in the middle. An item's id
  // is "<kind>:<id>", and it carries the id under the name of its kind too.
  function emblemCards(kind, ids, canBuy, width, height, columns = EMBLEMS.columns) {
    const { left, inside, top, tall } = shelfPlace(width, height);
    const { rows, gap } = EMBLEMS;
    const wide = Math.floor((inside - gap * (columns - 1)) / columns);
    const high = Math.floor((tall - gap * (rows - 1)) / rows);
    return ids.map((id, index) => {
      const row = Math.floor(index / columns);
      const missing = columns - Math.min(columns, ids.length - row * columns);
      return {
        id: `${kind}:${id}`, [kind]: id, disabled: !canBuy(id),
        x: left + Math.floor((missing * (wide + gap)) / 2) + (index % columns) * (wide + gap), y: top + row * (high + gap), width: wide, height: high,
      };
    });
  }

  const skillItems = (session, width, height) => [
    // The gloves cost money and not diamonds, so their button buys an upgrade.
    ...emblemCards("skill", [...Object.keys(SKILLS), "gloves"], (id) => (id === "gloves" ? !isMaxed(session.economy, id) && session.economy.money >= upgradePrice(session.economy, id) : canBuySkill(session.economy, id)), width, height)
      .map((card) => (card.skill === "gloves" ? { ...card, id: "buy:gloves" } : card)),
    ...waysOut(width, height), ...tabItems(session),
  ];

  const bombItems = (session, width, height) => [
    ...emblemCards("bomb", Object.keys(BOMBS), (id) => canBuyBomb(session.economy, id), width, height), ...waysOut(width, height), ...tabItems(session),
  ];

  // --- The prestige shop ----------------------------------------------------------------

  // The ways out of the prestige shop. It has no tabs: he came from a sale and goes on to his
  // new mine. While he is asked whether he is sure, staying lies where the way on was, so a
  // second click on the same spot loses nothing.
  function waysOutOfPrestige({ leaving }, width, height, [first, second]) {
    const [back, on] = waysOut(width, height);
    return leaving
      ? [{ ...back, id: "leavePrestige", label: say("menu.leaveAnyway") }, { ...on, id: "stayInPrestige", label: say("menu.waitNotYet") }]
      : [{ ...back, ...first }, { ...on, ...second }];
  }

  const PERK_COLUMNS = 5;

  function perkItems(session, width, height) {
    const { economy } = session;
    const toRelics = economy.perkLevels.keepsake > 0 && Object.keys(economy.leftRelics).length > 0;
    return [
      ...emblemCards("perk", Object.keys(PERKS), (id) => canBuyPerk(economy, id), width, height, PERK_COLUMNS),
      ...waysOutOfPrestige(session, width, height, [{}, { id: "leavePrestige", label: toRelics ? say("menu.chooseRelics") : say("menu.toNewMine") }]),
    ];
  }

  const KEEPSAKE_COLUMNS = 7; // all 14 relics fit in two rows

  // The relics of the mine he sold. A chosen one can always be put back.
  function keepsakeItems(session, width, height) {
    const { economy } = session;
    const full = keepsakesLeft(economy) <= 0;
    return [
      ...emblemCards("keep", Object.keys(economy.leftRelics), (id) => Boolean(economy.relics[id]) || !full, width, height, KEEPSAKE_COLUMNS),
      ...waysOutOfPrestige(session, width, height, [{ id: "backToPerks", label: say("menu.backToPerks") }, { id: "leavePrestige", label: say("menu.toNewMine") }]),
    ];
  }

  const RECIPE = Object.freeze({ relic: 70, sign: 16, fusion: 88, columns: 2, rows: 4, gap: 4 });

  // Every line is a recipe: two relics and what they melt into; two of them beside each
  // other. The relics do nothing when pressed; looking at them is enough. During a break in
  // the mine the only way out is back.
  function relicItems(session, width, height) {
    const { relic: small, sign, fusion: big, columns, rows, gap } = RECIPE;
    const { left, inside, top, tall, exits } = shelfPlace(width, height);
    const pitch = Math.floor(tall / rows);
    const cell = { height: pitch - gap };
    const things = Object.keys(FUSIONS).flatMap((id, index) => {
      const x = left + (index % columns) * Math.floor(inside / columns);
      const y = top + Math.floor(index / columns) * pitch;
      const [first, second] = FUSIONS[id].parts;
      return [
        { id: `relic:${first}`, relic: first, x, y, width: small, ...cell },
        { id: `relic:${second}`, relic: second, x: x + small + sign, y, width: small, ...cell },
        { id: `fusion:${id}`, fusion: id, x: x + (small + sign) * 2, y, width: big, ...cell },
      ];
    });
    return session.relicsFrom === "pause"
      ? [...things, { id: "leaveRelics", label: say("menu.back"), x: left, y: exits, width: EXIT.leave, height: EXIT.height }]
      : [...things, ...waysOut(width, height), ...tabItems(session)];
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
    return choice.all ? [{ id: "pick:all", label: say("menu.takeAll"), important: true, x: Math.round(width / 2) - 120, y: below, width: 240, height: 34 }] : cards;
  }

  const MENUS = {
    title(session, width, height) {
      if (session.confirmingNewGame) {
        return column([{ id: "cancelNewGame", label: say("menu.keepMine") }, { id: "newGame", label: say("menu.startOver") }], width, height, { lower: 56 });
      }
      return titleItems(session, width, height);
    },
    options: (session, width, height) => column([...settingItems(session), languageItem(session), { id: "toPassword", label: say("menu.password") }, { id: "closeOptions", label: say("menu.back") }], width, height, { lower: 10 }),
    picture: (session, width, height) => column(pictureItems(session), width, height, { lower: 10 }),
    password: (session, width, height) => column([
      session.password.own && { id: "copyPassword", label: say("menu.copy") }, { id: "enterPassword", label: say("menu.enterPassword") }, { id: "leavePassword", label: say("menu.back") },
    ].filter(Boolean), width, height, { lower: 104 }),
    enterPassword: letterItems,
    replaceGame: (session, width, height) => column([{ id: "keepGame", label: say("menu.keepMine") }, { id: "usePassword", label: say("menu.usePassword") }], width, height, { lower: 76 }),
    // Giving up costs the same as missing the lift, so the button says so.
    pause: (session, width, height) => column([
      { id: "resume", label: say("menu.backToWork"), important: true }, { id: "toRelics", label: say("menu.relics") }, ...settingItems(session), { id: "giveUp", label: say("menu.giveUp") },
    ], width, height, { lower: 10 }),
    result: (session, width, height) => [{ id: "toShop", label: say("menu.toShop"), important: true, x: Math.round(width / 2) - 125, y: height - 50, width: 250, height: 40 }],
    shop: shopItems,
    chest: chestItems,
    skills: skillItems,
    bombs: bombItems,
    relics: relicItems,
    credits: (session, width, height) => [{ id: "leaveCredits", label: say("menu.back"), x: width - 104, y: height - 32, width: 92, height: 28 }], // only the mouse needs it
    cleared: clearedItems, agent: agentItems, mines: minesItems, perks: perkItems, keepsakes: keepsakeItems,
  };

  // The letters of a password in a block, as on old consoles, and what to do with them below.
  const LETTER = Object.freeze({ columns: 8, width: 44, height: 30, gap: 4, top: 172 });

  function letterItems({ password }, width) {
    const across = LETTER.columns * (LETTER.width + LETTER.gap) - LETTER.gap;
    const left = Math.round((width - across) / 2);
    const letters = [...PASSWORD_LETTERS].map((letter, index) => ({
      id: `letter:${letter}`, label: letter, width: LETTER.width, height: LETTER.height,
      x: left + (index % LETTER.columns) * (LETTER.width + LETTER.gap), y: LETTER.top + Math.floor(index / LETTER.columns) * (LETTER.height + LETTER.gap),
    }));
    const y = letters.at(-1).y + LETTER.height + 10;
    const wide = Math.round((across - LETTER.gap * 2) / 3);
    return [...letters, ...[
      { id: "eraseLetter", label: say("menu.erase"), disabled: !password.text }, { id: "loadPassword", label: say("menu.load"), important: true, disabled: !password.text }, { id: "leaveLetters", label: say("menu.back") },
    ].map((button, index) => ({ ...button, x: left + index * (wide + LETTER.gap), y, width: wide, height: 34 }))];
  }

  // The piece of paper with his own password, above the buttons. A click on it copies.
  function passwordPaper([first], width) {
    return { x: Math.round(width / 2) - 270, y: 76, width: 540, height: first.y - 76 - 26 };
  }

  const menuItems = (session, width, height) => MENUS[session.screen]?.(session, width, height) ?? [];

  Object.assign(PocketMiner, { CHOICE_RIGHT, choiceStep, CHOICES, MOST_VOLUME, SLIDER, USUAL_VOLUME, volumeAt, estateLayout, menuItems, minesLayout, passwordPaper, prizeCards, shopLayout });
})();
