// Checks the parts of the display that can be checked without a picture: the
// letters, the words, the map's colours and where the buttons are.
import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const {
  MINE_NAMES, NARROW_PRICE, PERKS, REGIONS, isNarrow, priceOf, priceTagWidth, TWISTS, agentWords, bailiffWords, contractTerms, isWelcome, mineOffers, newGameLoses, rockOnMap, speechPlan,
  BOMBS, BUTTON_MARKS, SKILLS, aboutWare, billWords, buttonScale, createEconomy, bubbleRoom, keeperPose, measureTalkBubble,
  LAYERS, MAP_COLOURS, Mine, ORES, UPGRADES, chooseInMenu, countedMoney, createSession, formatClock, formatFullMoney, formatMoney, fullMapLayout, hasLetter, haulValue, hintLines, hudHints,
  LANGUAGES, offerPicture, pageTabs, say, setLanguage, keeperWords, liftPointer, mapMark, menuItems, miniMapView, nextMilestone, paymentLines, placeBubble, saidLines, shopLayout, smoothInk, textHeight, textWidth, wareFacts, speechTopic, pricePlateWidth, wrapText,
} = loadGame();

// The three shapes from src/engine/screen.js.
const PICTURES = [[768, 432], [768, 480], [768, 576]];
let spoken = "en"; // the language the test at hand is about
const newSession = () => createSession({ storage: { getItem: () => null, setItem() {} }, seed: 5, locales: [spoken] });

// A test of whether words fit, once for each language.
function inEveryLanguage(name, check) {
  for (const code of Object.keys(LANGUAGES)) {
    test(`${name} [${code}]`, () => {
      spoken = code;
      setLanguage(code);
      try {
        check();
      } finally {
        spoken = "en";
        setLanguage("en");
      }
    });
  }
}

test("the font has every letter the game may write", () => {
  const ascii = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index));
  const missing = [...ascii, ..."€×→←↑↓•…ÅÄÖåäö"].filter((letter) => !hasLetter(letter));
  assert.deepEqual(missing, []);
});

test("text is measured with its size and weight, without a gap at the end", () => {
  assert.equal(textWidth(""), 0);
  assert.equal(textWidth("A"), 8);
  assert.equal(textWidth("AB"), 17);
  assert.equal(textWidth("AB", { scale: 3 }), 34, "the same letters, twice as large");
  assert.ok(textWidth("AB", { bold: true }) > textWidth("AB"));
  assert.deepEqual([1, 2, 3, 4].map(textHeight), [10, 14, 20, 30]);
});

test("wrapped lines fit and keep every word in order", () => {
  const text = "The Bailiff found nothing left to take, which hurt his feelings.";
  const lines = wrapText(text, 140);
  assert.ok(lines.length > 1);
  assert.ok(lines.every((line) => textWidth(line) <= 140));
  assert.equal(lines.join(" "), text);
  assert.deepEqual(wrapText("one\ntwo", 500), ["one", "two"]);
  assert.deepEqual(wrapText("unbelievable", 5), ["unbelievable"]);
});

test("money is short and never rounded up", () => {
  const cases = { 0: "0€", 950: "950€", 9999: "9999€", 12300: "12.3k€", 12399: "12.3k€", 999999: "999k€", 1150000: "1.15M€", 4560000: "4.56M€", 7e9: "7B€" };
  for (const [euros, text] of Object.entries(cases)) {
    assert.equal(formatMoney(Number(euros)), text);
  }
  assert.equal(formatFullMoney(14992), "14 992€");
});

test("the clock counts the second that has begun", () => {
  assert.equal(formatClock(60), "1:00");
  assert.equal(formatClock(59.2), "1:00");
  assert.equal(formatClock(0.1), "0:01");
  assert.equal(formatClock(-1), "0:00");
});

test("big letters have detail in single pixels and keep their size", () => {
  const plain = smoothInk("O/", { scale: 1, bold: false });
  for (const [scale, times] of [[3, 2], [4, 3]]) { // these two enlarge the body letters
    const big = smoothInk("O/", { scale, bold: false });
    assert.deepEqual([big.length, big[0].length], [plain.length * times, plain[0].length * times]);
    const blocky = plain.flatMap((row) => Array(times).fill(row.flatMap((ink) => Array(times).fill(ink))));
    assert.notDeepEqual(big, blocky, "only enlarged");
  }
});

test("the map shows unseen rock, rock, ore, tunnels, ladders and the shaft", () => {
  const mine = new Mine({ seed: 3 });
  const [column, row] = [mine.shaft.left - 3, 5];
  assert.equal(mapMark(mine, mine.shaft.left, 2), "shaft");
  mine.setBlock(column, row, { rock: 0 });
  assert.equal(mapMark(mine, column, row), "unseen");
  mine.look(column, row);
  assert.equal(mapMark(mine, column, row), "rock0");
  mine.setBlock(column, row, { rock: 0, ore: "copper" });
  assert.equal(mapMark(mine, column, row), "copper");
  mine.quarters[mine.indexOf(column, row)] = 0b1100;
  assert.equal(mapMark(mine, column, row), "open");
  mine.addLadder(column, row);
  assert.equal(mapMark(mine, column, row), "ladder");
});

test("every ore and every layer has its own colour on the map", () => {
  const names = ["unseen", "open", "ladder", "shaft", "chest", "boss", ...LAYERS.map((_, index) => `rock${index}`), ...Object.keys(ORES)];
  assert.equal(new Set(names.map((name) => MAP_COLOURS[name])).size, names.length);
  assert.ok(names.every((name) => /^#[0-9a-f]{6}$/.test(MAP_COLOURS[name])));
});

test("the small map stays inside the mine", () => {
  const mine = new Mine({ seed: 3 });
  for (const [x, y] of [[0, 0], [mine.width - 20, mine.height - 40], [mine.width / 2, 900]]) {
    const view = miniMapView({ mine, miner: { position: { x, y } } });
    assert.ok(view.column >= 0 && view.column + view.columns <= mine.columns);
    assert.ok(view.row + view.rows <= mine.rows);
  }
});

test("the full map fits every picture, twice as large or more", () => {
  const mine = new Mine({ seed: 3 });
  for (const [width, height] of PICTURES) {
    const map = fullMapLayout(mine, width, height, 90);
    assert.ok(map.row <= 90 && map.row + map.rows > 90, "the miner is in view");
    assert.ok(map.zoom >= 2, `${width}x${height}`);
    assert.ok(map.x > 0 && map.y > 0 && map.x + map.width < width && map.y + map.height < height);
  }
});

// Each menu in the states that change its buttons.
const MENU_STATES = {
  password: (session) => { session.password = { own: "ABCDEFGHJKLMNPQR", visiting: false, text: "", problem: null, found: null }; },
  enterPassword: (session) => { session.password = { own: null, visiting: false, text: "ABC", problem: null, found: null }; },
  replaceGame() {},
  title() {}, options() {}, picture() {}, credits() {}, pause() {}, result() {}, shop() {}, skills() {}, bombs() {}, relics() {}, perks() {}, cleared() {},
  "title with a save": (session) => { session.screen = "title"; session.hasSave = true; },
  "new game question": (session) => { session.screen = "title"; session.confirmingNewGame = true; },
  "shop without a mortgage": (session) => { session.screen = "shop"; session.economy.mortgage = 0; },
  "shop with the bill paid": (session) => { session.screen = "shop"; session.economy.paidAhead = 1000; },
  "shop of a paid mine with perks": (session) => { session.screen = "shop"; Object.assign(session.economy, { mortgage: 0, minesSold: 1 }); },
  "the agent": (session) => { session.screen = "agent"; session.offers = mineOffers(session.economy, 5); },
  "the mines": (session) => { session.screen = "mines"; session.mine = {}; session.economy.number = 9; session.album = Array.from({ length: 9 }, (_, number) => ({ here: { ...createEconomy(), number, sold: true } })); session.minesPage = 1; },
  "the contract": (session) => { session.screen = "agent"; session.offers = mineOffers(session.economy, 5); session.chosenOffer = 0; },
  "rich shop": (session) => { session.screen = "shop"; session.economy.money = 1e9; },
};

inEveryLanguage("buttons stay inside the picture and never overlap", () => {
  for (const [state, prepare] of Object.entries(MENU_STATES)) {
    for (const [width, height] of PICTURES) {
      const session = newSession();
      session.screen = state;
      prepare(session);
      const items = menuItems(session, width, height);
      const where = `${state} at ${width}x${height}`;
      assert.ok(items.length > 0, where);
      items.forEach((item, index) => {
        assert.ok([item.x, item.y, item.width, item.height].every(Number.isInteger), `${where}: ${item.id}`);
        assert.ok(item.x >= 0 && item.y >= 0 && item.x + item.width <= width && item.y + item.height <= height, `${where}: ${item.id} sticks out`);
        for (const other of items.slice(index + 1)) {
          const apart = item.x + item.width <= other.x || other.x + other.width <= item.x || item.y + item.height <= other.y || other.y + other.height <= item.y;
          assert.ok(apart, `${where}: ${item.id} lies on ${other.id}`);
        }
      });
    }
  }
});

inEveryLanguage("labels and upgrade texts fit on their buttons and cards", () => {
  for (const [width, height] of PICTURES) {
    const session = newSession();
    session.screen = "shop";
    for (const item of menuItems(session, width, height).filter((each) => each.label)) {
      assert.ok(textWidth(item.label, { bold: true, scale: buttonScale(item) }) <= item.width - 8, item.label);
    }
    const layout = shopLayout(width, height);
    const { top, bottom } = bubbleRoom(layout.header, height);
    const bubbleWidth = layout.keeper.width - 16;
    for (const [id, { label, maxLevel = 60 }] of Object.entries(UPGRADES)) {
      assert.ok(textWidth(label) <= layout.cardWidth, label);
      assert.ok(textWidth(label, { bold: true, scale: 2 }) <= bubbleWidth - 8, label);
      for (let level = 0; level <= maxLevel; level += 1) {
        const looking = { screen: "shop", selected: `buy:${id}`, economy: { levels: { [id]: level }, money: 0 } };
        const facts = wareFacts(looking);
        assert.equal(facts.length, level === UPGRADES[id].maxLevel ? 1 : 2);
        const about = aboutWare(looking);
        assert.ok(textWidth(about.level) <= bubbleWidth - 8, about.level);
        const bubble = measureTalkBubble({ words: keeperWords(looking), facts, about }, bubbleWidth);
        assert.ok(top + bubble.height <= bottom, `the bubble about ${label} ${level} covers his hat at ${height}`);
      }
    }
  }
});

inEveryLanguage("money can be read however rich he gets", () => {
  for (let power = 0; power < 100; power += 1) {
    assert.ok(textWidth(formatMoney(3.21 * 10 ** power), { bold: true }) <= 66, formatMoney(3.21 * 10 ** power));
  }
  assert.equal(formatMoney(4.779e39), `4${LANGUAGES[spoken].decimal}7e39€`);
});

inEveryLanguage("the mortgage box has room for its words beside the buttons", () => {
  const { ledgerText } = shopLayout(...PICTURES[0]);
  for (let paymentsAsked = 0; paymentsAsked < 40; paymentsAsked += 1) {
    for (const shiftsUntilPayment of [1, 5]) {
      const words = billWords({ ...createEconomy(), paymentsAsked, shiftsUntilPayment });
      assert.ok(textWidth(words) <= ledgerText, words);
    }
  }
  assert.ok(textWidth(say("shop.seized", ["lamp", "trousers"])) <= ledgerText, say("shop.seized", ["lamp", "trousers"]));
});

// Every thing on the special shelves, at every level it can have, with an empty purse.
function* wares() {
  const { FUSIONS, RELICS } = globalThis.PocketMiner;
  const empty = () => ({ ...createEconomy(), money: 0, teeth: 0, minesSold: 1 });
  const lists = [["skills", "skill", SKILLS, "skills"], ["bombs", "bomb", BOMBS, "bombs"], ["perks", "perk", PERKS, "perkLevels"], ["relics", "relic", RELICS, "relics"]];
  for (const [screen, kind, table, levels] of lists) {
    for (const [id, { maxLevel = 30, levels: steps }] of Object.entries(table)) {
      for (let level = 0; level <= (steps?.length ?? maxLevel); level += 1) {
        const economy = empty();
        economy[levels] = { ...economy[levels], [id]: level };
        if (kind === "relic") { // the longest words: his partner is known too
          Object.keys(RELICS).filter((other) => other !== id).forEach((other) => { economy.relics[other] = 1; });
        }
        yield { screen, selected: `${kind}:${id}`, economy };
      }
    }
  }
  for (const id of Object.keys(FUSIONS)) {
    for (const [has, level] of [[false, 0], [false, 1], [false, 3], [true, 3]]) {
      const economy = empty();
      Object.keys(RELICS).forEach((relic) => { economy.relics[relic] = level; });
      economy.fusions = has ? { [id]: true } : {};
      yield { screen: "relics", selected: `fusion:${id}`, economy };
    }
  }
}

inEveryLanguage("what the shopkeeper says about skills, bombs, perks and relics fits above his hat", () => {
  const [width, height] = PICTURES[0];
  const { keeper, header } = shopLayout(width, height);
  const { top, bottom } = bubbleRoom(header, height);
  const room = keeper.width - 16;
  for (const looking of wares()) {
    const about = aboutWare(looking);
    const where = `${looking.selected} (${about.level})`;
    assert.ok(textWidth(about.name, { bold: true }) <= room - 8, where);
    assert.ok(textWidth(about.level) <= room - 8, where);
    const { height: tall } = measureTalkBubble({ words: keeperWords(looking), facts: wareFacts(looking), about }, room);
    assert.ok(top + tall <= bottom, `${where}: ${tall} of ${bottom - top}`);
  }
});

inEveryLanguage("names, levels and prices fit on the cards with emblems", () => {
  const session = newSession();
  session.economy.minesSold = 1;
  for (const [screen, kind, table] of [["skills", "skill", SKILLS], ["bombs", "bomb", BOMBS], ["perks", "perk", PERKS]]) {
    session.screen = screen;
    for (const card of menuItems(session, ...PICTURES[0]).filter((item) => item[kind])) {
      const narrow = isNarrow(card); // a name on two lines, and the level above the price
      const names = wrapText((table[card[kind]] ?? UPGRADES[card[kind]]).label, card.width - 8, { bold: true });
      assert.ok(names.length <= (narrow ? 2 : 1), card.id);
      for (const { selected, economy } of [...wares()].filter((ware) => ware.selected === card.id)) {
        for (const grade of [0, 6]) {
          const { level, price } = aboutWare({ selected, economy: { ...economy, grade } });
          const badge = textWidth("Lv 30", { bold: true });
          assert.ok(!price || (narrow ? pricePlateWidth(price, NARROW_PRICE) + 8 : pricePlateWidth(price) + badge + 22) <= card.width, `${card.id} ${level} in mine ${grade + 1}`);
        }
      }
    }
  }
});

test("somebody who only looks gets talked to, and is left alone in the end", () => {
  const looking = { screen: "shop", selected: "buy:power", economy: createEconomy(), selectedAt: 100, time: 100 };
  const first = keeperWords(looking);
  const topics = new Set();
  const said = new Set();
  for (let time = 100; time < 400; time += 1) {
    topics.add(speechTopic({ ...looking, time }));
    said.add(keeperWords({ ...looking, time }));
  }
  assert.ok(said.size > 4 && said.has(first));
  assert.equal(topics.size, said.size, "each remark is a new topic for his voice");
  assert.equal(keeperWords({ ...looking, time: 399 }), first);
});

inEveryLanguage("the shop's buttons have room for their words once there are perks", () => {
  const session = newSession();
  session.screen = "shop";
  Object.assign(session.economy, { mortgage: 0, minesSold: 1 });
  for (const item of menuItems(session, ...PICTURES[0]).filter((each) => each.label)) {
    const hint = item.id === "nextShift" ? 2 * 46 : 0; // the picture of the back button stands on its left
    assert.ok(textWidth(item.label, { bold: true, scale: buttonScale(item) }) + hint <= item.width - 4, item.label);
  }
});

inEveryLanguage("price tags stay as wide as their card, even in the twelfth mine", () => {
  for (let grade = 0; grade < 12; grade += 1) {
    for (const [id, { maxLevel = 26 }] of Object.entries(UPGRADES)) {
      for (const level of [0, 9, 24].map((wanted) => Math.min(wanted, maxLevel - 1))) {
        const text = formatMoney(priceOf(id, level, grade));
        assert.ok(priceTagWidth(text, 1, 20) <= shopLayout(...PICTURES[0]).cardWidth, text);
      }
    }
  }
});

inEveryLanguage("every twist and name fits on an offer card and in the contract", () => {
  const session = newSession();
  session.screen = "agent";
  session.offers = mineOffers(session.economy, 5);
  const [card] = menuItems(session, ...PICTURES[0]);
  const rows = (text, options) => wrapText(text, card.width - 14, options).length;
  for (const name of MINE_NAMES) {
    const lines = wrapText(name, card.width - 10, { bold: true, scale: 2 });
    assert.ok(lines.length <= 2 && lines.every((line) => textWidth(line, { bold: true, scale: 2 }) <= card.width - 6), name);
  }
  // Every twist in every size and region: the picture must be able to give up the room the
  // words need. 72 is what else is on the card, see offerPicture in ui/estate.js.
  for (const twist of Object.keys(TWISTS)) {
    for (const region of Object.keys(REGIONS)) {
      for (const size of ["small", "middling", "large"]) {
        const { pitch, label, truth } = TWISTS[twist];
        const lines = rows(say("offer.title", size, region), { bold: true }) + rows(`"${pitch}"`) + rows(label, { bold: true }) + rows(truth);
        const tall = offerPicture([{ size, region, twist }], card.width, card.height);
        assert.ok(tall + 72 + lines * 15 <= card.height, `${label}: ${lines} lines, ${truth}`);
      }
    }
  }
  for (const line of Object.values(contractTerms({ ...createEconomy(), money: 4.56e20, teeth: 1.23e8, earnedHere: 1e21 })).flat()) {
    assert.ok(textWidth(line) <= 226, line);
  }
});

inEveryLanguage("the names of all layers fit beside the map", () => {
  const map = fullMapLayout(new Mine({ seed: 3 }), ...PICTURES[0]);
  for (const name of Object.values(REGIONS).flatMap(({ layers }) => layers)) {
    assert.ok(textWidth(name, { bold: true }) <= map.x - 26, name);
  }
});

test("on the map the rock of every region differs from every ore", () => {
  const parts = (color) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  for (const region of ["desert", "frozen", "jungle"]) {
    LAYERS.forEach((_, index) => {
      const rock = parts(rockOnMap(region, index));
      for (const ore of Object.keys(ORES)) {
        assert.ok(Math.hypot(...parts(MAP_COLOURS[ore]).map((value, at) => value - rock[at])) > 80, `${ore} in the ${region}, layer ${index}`);
      }
    });
  }
});

inEveryLanguage("everybody who speaks has a voice of his own, and a line for every button", () => {
  const session = newSession();
  const text = say("demo.bailiff")[1];
  const [mole, agent, bailiff] = ["mole", "agent", "bailiff"].map((voice) => speechPlan(text, voice));
  assert.ok(agent.grunts[0].pitch > mole.grunts[0].pitch && mole.grunts[0].pitch > bailiff.grunts[0].pitch);
  assert.ok(agent.seconds < mole.seconds && agent.snuffles.length === 0);
  session.offers = mineOffers(session.economy, 5);
  const speakers = [[agentWords, ["offer:0", "offer:1", "offer:2", "toShop", "sign", "unsign"]], [bailiffWords, ["toAgent", "toShop"]], [keeperWords, ["toAgent", "stayInPrestige", "backToPerks"]]];
  for (const [words, selections] of speakers) {
    for (const selected of selections) {
      session.selected = selected;
      assert.ok(wrapText(words(session), 194).length <= 4, selected);
    }
  }
});

test("a new game says what is lost, and the news of a sale is told once", () => {
  assert.equal(newGameLoses({ minesSold: 0, money: 300, teeth: 0 }), "every upgrade and all 300€.");
  assert.match(newGameLoses({ minesSold: 2, money: 300, teeth: 5 }), /all teeth and all perks/);
  const news = (sale) => keeperWords({ screen: "perks", selected: "nextShift", economy: createEconomy(), sale });
  assert.match(news({ price: 2e6, teeth: 9 }), /2M€.*9 gold teeth/);
  assert.match(news({ price: 2e4, teeth: 1 }), /1 gold tooth\./);
  assert.doesNotMatch(news(null), /Sold/);
});

test("a new mine introduces itself in its first seconds only", () => {
  const shift = { economy: { minesSold: 1, shiftsHere: 0 }, duration: 60, timeLeft: 58 };
  assert.equal(isWelcome(shift), true);
  assert.equal(isWelcome({ ...shift, timeLeft: 40 }), false);
  assert.equal(isWelcome({ ...shift, economy: { minesSold: 1, shiftsHere: 1 } }), false);
  assert.equal(isWelcome({ ...shift, economy: { minesSold: 0, shiftsHere: 0 } }), false);
});

inEveryLanguage("every character the game writes is in the font", () => {
  const { UPGRADES: upgrades } = globalThis.PocketMiner;
  const texts = [
    ...Object.values(upgrades).flatMap(({ label, joke, show, effect }) => [label, joke, show(effect(3))]),
    ...Object.values(SKILLS).flatMap(({ label, joke, show, effect }) => [label, joke, show(effect(3))]),
    ...Object.values(PERKS).flatMap(({ label, joke, show, effect }) => [label, joke, show(effect(3))]),
    ...Object.values(TWISTS).flatMap(({ label, pitch, truth }) => [label, pitch, truth]), ...MINE_NAMES, ...Object.values(REGIONS).flatMap(({ label, layers }) => [label, ...layers]),
    ...Object.values(BOMBS).flatMap(({ label, joke }) => [label, joke]),
    ...LAYERS.map(({ name }) => name), ...Object.values(ORES).map(({ label }) => label),
    ...Object.values(BUTTON_MARKS).flatMap((marks) => Object.values(marks).flat()).map(({ key, round }) => key ?? round ?? ""),
    formatFullMoney(14992), formatMoney(-1.5e6),
  ];
  assert.deepEqual([...new Set(texts.join(""))].filter((character) => !hasLetter(character)), []);
});

test("letters that look alike stay different", () => {
  for (const pair of ["O0", "Il", "S5", "B8", "Z2", ",.", ";:"]) {
    const [a, b] = [...pair].map((letter) => JSON.stringify(smoothInk(letter, { scale: 1, bold: false })));
    assert.notEqual(a, b, pair);
  }
});

test("milestones are found in the numbers, and only real ones", () => {
  assert.equal(nextMilestone("power", 0), 10);
  assert.equal(nextMilestone("power", 10), 25);
  assert.equal(nextMilestone("bag", 26), 50);
  assert.equal(nextMilestone("power", 50), null);
  for (const id of ["speed", "boots", "ladders", "jump", "gloves", "time", "lift"]) {
    assert.equal(nextMilestone(id, 0), null, id);
  }
});

test("the shopkeeper says how much is missing", () => {
  const session = newSession();
  session.selected = "buy:power";
  session.economy.money = UPGRADES.power.basePrice - 5;
  assert.match(keeperWords(session), /You are 5€ short/);
  session.economy.money = 300;
  assert.equal(keeperWords(session), UPGRADES.power.joke);
  session.economy.levels.gloves = 2;
  session.selected = "buy:gloves";
  assert.match(keeperWords(session), /all/);
});

test("the shopkeeper's words appear letter by letter over his lines", () => {
  const words = "Deeper pockets, literally.\nYou are 1€ short.";
  const lines = wrapText(words, 90);
  assert.ok(lines.length > 2);
  assert.deepEqual(saidLines(lines, 0), lines.map(() => ""));
  assert.equal(saidLines(lines, 3).join(""), "Dee");
  for (let letters = 0; letters <= words.length; letters += 1) {
    const said = saidLines(lines, letters).join("");
    assert.ok(words.replace(/\s/g, "").startsWith(said.replace(/\s/g, "")));
  }
  assert.deepEqual(saidLines(lines, words.length), lines);
});

test("the pay slip counts up line by line to the exact total", () => {
  const lines = [{ money: 41 }, { money: 44 }];
  assert.equal(countedMoney(lines, 0), 0);
  assert.equal(countedMoney(lines, 0.35), 41);
  assert.equal(countedMoney(lines, 60), 85);
});

test("the pay slip tells what the Bailiff took and brought back", () => {
  const { economy } = newSession();
  const words = (payment) => paymentLines(payment, economy).map((line) => line.text).join(" ");
  assert.match(words({ due: true, missed: true, amount: 40, taken: "lamp" }), /40€.*took your lamp/);
  assert.match(words({ due: true, missed: true, amount: 40, taken: null }), /nothing left/);
  assert.match(words({ due: true, missed: true, amount: 40, taken: null, forgiven: true }), /lawyer/);
  assert.match(words({ due: true, missed: false, paid: 40, returned: ["lamp", "trousers"] }), /-40€.*lamp and trousers back/);
  assert.match(words({ due: false }), /in 5 shifts/);
});

test("hints teach digging, then ladders, then how to end the shift", () => {
  const session = newSession();
  chooseInMenu(session, "play");
  const { shift } = session;
  const actions = () => hudHints(shift).map((hint) => hint.action);
  assert.ok(actions().includes("dig") && actions().includes("ride"));
  shift.delivered = { coal: 3 };
  assert.deepEqual(actions(), ["use"]);
  shift.miner.position.x -= 200;
  shift.miner.bag = { coal: 2 };
  const [chest] = shift.entities.with("treasure");
  chest.position = { ...shift.miner.position };
  assert.deepEqual(hudHints(shift), [{ action: "dig", text: "break it open" }]);
  shift.entities.with("treasure").forEach((other) => shift.entities.remove(other));
  assert.deepEqual(actions(), ["ladder"]);
  assert.equal(haulValue(shift), 5);
  shift.economy.shiftsWorked = 3;
  assert.deepEqual(actions(), []);
});

inEveryLanguage("hints are divided over lines that fit", () => {
  const hints = ["move", "jump", "dig", "ladder", "use"].map((action) => ({ action, text: say(`hint.${action}`) }));
  for (const device of ["gamepad", "keyboard"]) {
    const lines = hintLines(hints, device, 260);
    assert.ok(lines.length > 1 && lines.every((line) => line.width <= 260));
    assert.equal(lines.flatMap((line) => line.hints).length, hints.length);
  }
});

test("the arrow to the lift shows only when the lift is out of sight, and points at it", () => {
  const camera = { x: 1000, y: 1000 }; // the view is 768x432
  assert.equal(liftPointer({ x: 1400, y: 1200 }, camera, 768, 432), null);
  const pointer = liftPointer({ x: 100, y: 1216 }, camera, 768, 432);
  assert.ok(pointer.dx < -0.99 && pointer.x > 0 && pointer.x < 100);
  for (const [x, y] of [[1384, 0], [9000, 9000], [0, 0], [1384, 9000]]) {
    const spot = liftPointer({ x, y }, camera, 768, 432);
    assert.ok(spot.x > 0 && spot.x < 768 && spot.y > 80 && spot.y < 395, `${x},${y}`);
  }
});

inEveryLanguage("speech bubbles stay inside the picture", () => {
  const picture = { width: 600, height: 300 };
  for (const [x, y] of [[0, 0], [599, 5], [300, 150], [599, 299]]) {
    const bubble = placeBubble(say("demo.bailiff").join(" "), x, y, picture);
    assert.ok(bubble.lines.length > 1);
    assert.ok(bubble.x >= 0 && bubble.y >= 0 && bubble.x + bubble.width <= 600 && bubble.y + bubble.height <= 300);
  }
});

test("the shopkeeper breathes, looks up, twitches and cheers after a sale", () => {
  const rows = new Set();
  const breaths = new Set();
  for (let time = 0; time < 60; time += 1 / 60) {
    const { row, breath } = keeperPose(time, Infinity);
    rows.add(row);
    breaths.add(breath);
  }
  assert.deepEqual([...rows].sort(), [0, 1, 2]);
  assert.equal(breaths.size, 2);
  assert.equal(keeperPose(3, 0.1).row, 3);
});


inEveryLanguage("skill, bomb and doorknob show their buttons, and everything fits in their slots", () => {
  const { BUTTON_MARKS: marks, createShift, RELICS: relics, relicLevel, slotTextRoom, slotsOf } = globalThis.PocketMiner;
  const session = newSession();
  chooseInMenu(session, "play");
  const { economy } = session;
  assert.equal(slotsOf(session.shift).length, 0, "a new player sees none of it");
  assert.ok("doorknob" in relics && relicLevel(economy, "doorknob") === 0);
  Object.assign(economy, { skills: { flop: 1, punch: 1, shout: 1, drill: 1 }, bombs: { dynamite: 1, dolly: 1, gum: 1, melon: 1, big: 1 } });
  economy.relics.doorknob = 2;
  for (const chosenSkill of Object.keys(economy.skills)) {
    for (const chosenBomb of Object.keys(BOMBS)) {
      Object.assign(economy, { chosenSkill, chosenBomb });
      const shift = createShift({ mine: session.mine, economy, seed: 1 });
      for (const count of [0, 12]) {
        shift.bombs[chosenBomb] = count;
        const slots = slotsOf(shift);
        assert.deepEqual(slots.map(({ action }) => action), ["skill", "use", "knob"]);
        for (const device of ["gamepad", "keyboard"]) {
          for (const { action, switchAction, name, state } of slots) {
            assert.ok(marks[device][action] && (!switchAction || marks[device][switchAction]));
            const room = slotTextRoom(device, switchAction);
            assert.ok(textWidth(name, { bold: true }) <= room, `${name}: ${textWidth(name, { bold: true })} of ${room}`);
            assert.ok(textWidth(state) <= room, `${state}: ${textWidth(state)} of ${room}`);
          }
        }
      }
    }
  }
});

inEveryLanguage("every page of the shop has the same buttons below, and its tabs lead to all the others", () => {
  for (const minesSold of [0, 1]) {
    const session = newSession();
    session.economy.minesSold = minesSold;
    const pages = globalThis.PocketMiner.PAGES;
    assert.ok(!pages.includes("perks"), "that is a place of its own");
    for (const page of pages) {
      session.screen = page;
      const items = menuItems(session, ...PICTURES[0]);
      const foot = items.filter(({ y }) => y === shopLayout(...PICTURES[0]).exits);
      assert.deepEqual(foot.map(({ id }) => id), ["toTitle", "nextShift"], page);
      const tabs = items.filter(({ tab }) => tab);
      assert.deepEqual(tabs.map(({ tab }) => tab), pages.filter((each) => each !== page));
      for (const { id, tab } of tabs) {
        session.screen = page;
        globalThis.PocketMiner.chooseInMenu(session, id);
        assert.equal(session.screen, tab, `${id} on ${page}`);
      }
    }
  }
});

test("relics looked at during a break have no tabs, only the way back", () => {
  const session = newSession();
  session.screen = "relics";
  session.relicsFrom = "pause";
  assert.deepEqual(menuItems(session, ...PICTURES[0]).filter(({ tab, label }) => tab || label).map(({ id }) => id), ["leaveRelics"]);
});

inEveryLanguage("the words of every button fit on it", () => {
  for (const [state, prepare] of Object.entries(MENU_STATES)) {
    const session = newSession();
    session.screen = state;
    prepare(session);
    for (const item of menuItems(session, ...PICTURES[0]).filter((each) => each.label && !each.offer && !each.tab)) {
      const label = textWidth(item.label, { bold: true, scale: buttonScale(item) });
      // A switch, a choice and a slider share the button with what they are set to.
      const beside = item.choice !== undefined ? textWidth(`← ${item.choice} →`, { bold: true }) + 44
        : item.level !== undefined ? 172 : item.on !== undefined ? 80 : item.id === "nextShift" ? 2 * 46 : 0;
      assert.ok(label + beside <= item.width, `${state}: ${item.label} (${label} + ${beside} > ${item.width})`);
    }
  }
});

inEveryLanguage("the words in the shop's ledger fit beside its buttons", () => {
  const { ledgerText, inside } = shopLayout(...PICTURES[0]);
  for (const line of say("shop.visiting")) {
    assert.ok(textWidth(line) <= inside - 28, line);
  }
  const bold = [say("shop.notYours"), say("shop.paidYours"), say("shop.offer", "999M€")];
  for (const line of bold) {
    assert.ok(textWidth(line, { bold: true }) <= ledgerText, line);
  }
  const offer = say("shop.offerTeeth", 99, "99.9k");
  assert.ok(textWidth(offer) <= inside - 178, offer); // up to "Sell the mine", the only button then

});

inEveryLanguage("the signs over the counters fit between the edge and the post", () => {
  const { keeper } = shopLayout(...PICTURES[0]);
  for (const key of ["shop.sign", "agent.sign", "bank.sign"]) {
    assert.ok(textWidth(say(key), { scale: 3 }) <= keeper.width - 22, `${say(key)}: ${textWidth(say(key), { scale: 3 })}`);
  }
});

// Lines that are drawn as they are, without wrapping, and how wide each place for them is.
const ONE_LINERS = [
  [700, {}, () => [say("newGame.fills"), say("newGame.loses", "999M€", true, true), say("newGame.noUndo")]], // the warning's panel grows with them
  [432, {}, () => [ // the pay slip, 480 with its margins
    say("pay.alreadyPaid"), say("pay.payment", "999M€"), say("pay.love"), say("pay.paidOff"), say("pay.could", "999M€"), say("pay.lawyer"), say("pay.taken", "trousers"), say("pay.nothingLeft"),
    say("pay.ahead"), say("pay.wants", "999M€", 1), say("pay.wants", "999M€", 5), say("pay.none"), say("pay.back", ["lamp", "trousers"]), say("slip.record", 9999), say("slip.noOre"), say("slip.nothing"),
    say("slip.lost", say("slip.bailiffHalf"), 99), say("slip.lost", say("slip.lostFainted"), 99), say("slip.lost", say("slip.lostWalled"), 99),
  ]],
  [740, { scale: 4, bold: true }, () => ["home", "missed", "fainted", "walled"].flatMap((how) => say(`slip.${how}`))],
  [480, {}, () => [say("password.sixteen"), say("password.copyHint"), say("password.remembers"), say("password.holes"), say("password.sold"), say("password.noGame"), say("password.goBack"), say("password.digFirst"), say("password.wrong"), say("password.more", 16), say("password.type"), say("password.fours")]],
  [488, {}, () => [say("password.inIt"), say("password.takesPlace"), say("password.allMines"), say("password.found", "frozen", 99, "999M€")]],
  [480, {}, () => [say("receipt.yours"), say("receipt.agent", "999M€")]],
  [470, {}, () => [say("contract.small")]],
  [420, { bold: true }, () => [say("price.forHole"), say("price.next")]],
  [420, {}, () => [say("price.payFirst", "99 000 000€"), say("price.goBack"), say("price.dug", "999M€", 9999)]],
  [500, {}, () => [say("chest.goodMood"), say("chest.inLove"), say("chest.takeTwo"), say("chest.oneMore"), say("chest.takeOne")]],
  [740, { scale: 4 }, () => [say("chest.allThree"), say("chest.fusion"), say("chest.finders"), say("chest.whatIsIn")]],
  [520, { scale: 2, bold: true }, () => [say("shop.skills"), say("shop.bombs"), say("shop.perks"), say("shop.relics"), say("shop.packed"), say("mines.whereDig"), say("mines.yours")]],
  [720, {}, () => [say("notice.noSound"), say("notice.asFile"), say("notice.copied"), say("notice.noCopy"), say("notice.soundOff")]],
];

inEveryLanguage("lines that do not wrap fit their places", () => {
  for (const [room, style, lines] of ONE_LINERS) {
    for (const line of lines()) {
      assert.ok(textWidth(line, style) <= room, `${line}: ${textWidth(line, style)} > ${room}`);
    }
  }
});

inEveryLanguage("the names on the region cards, the tabs and the bill on the purse fit", () => {
  const session = newSession();
  session.screen = "mines";
  for (const card of menuItems(session, ...PICTURES[0]).filter((item) => item.region)) {
    const name = REGIONS[card.region].label;
    assert.ok(textWidth(name, { bold: true }) <= card.width - 10, name);
  }
  session.screen = "shop";
  const tabs = pageTabs(session);
  assert.ok(tabs[0].x >= 240 && tabs.at(-1).x + tabs.at(-1).width <= 568, `tabs from ${tabs[0].x} to ${tabs.at(-1).x + tabs.at(-1).width}`);
  assert.ok(textWidth(say("hud.due", "999M€"), { bold: true }) <= 158, say("hud.due", "999M€"));
});
