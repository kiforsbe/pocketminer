// Plays whole mines with the AI miner and a sensible shopper, and prints how long each
// one took. Use it before and after changing any number of the economy.
//
//   node tools/economy-sim.mjs [mines] [seed] [twist]
//   node tools/economy-sim.mjs 3 1          three mines, seed 1
//   node tools/economy-sim.mjs 5 1-8        the same for eight seeds at once, and their average
//   node tools/economy-sim.mjs 2 1-8 solid  every mine after the first has this twist
//
// It runs the real rules, offers and sales. The AI is weaker than a person, so compare
// mines with each other and do not read the shifts as playing time.

import { fileURLToPath } from "node:url";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { loadGame } from "../tests/helpers/loadGame.js";

const P = loadGame();
// Per mine. Longer means he is stuck: either the numbers are wrong, or the AI has dug away
// everything it can find near the lift, which happens in about one first mine in thirty.
const MOST_SHIFTS = 150;

// What he buys, and how good each is for its price. The AI never jumps on purpose and
// takes ladders where a person would climb, so legs and both levels of the gloves help it
// little; it buys them all the same, only later, because every person will.
const USEFUL = { power: 1, speed: 1, bag: 1, value: 1, time: 1, boots: 1, ladders: 1, jump: 0.5, gloves: 0.5, hearts: 0.5 };
const LIFT_IS_WORTH = 6; // a stop of the lift is as good as something this many times cheaper
const DIG_SECONDS = 4; // he goes deeper only if a block there takes no longer than this
const DEAR = 0.08; // an upgrade that costs more than this part of the mortgage is dear
const EXTRA_IS_WORTH = 0.5; // a bomb or a level of a big skill is as good as an upgrade at this part of its price
// The relics the AI gets something out of, best first. It never jumps on purpose or
// turns a doorknob, already knows where chests are, and is home before the Bailiff comes.
const RELICS_BY_TASTE = ["kevin", "matches", "echo", "lunchbox", "cat", "sneeze", "espresso", "magnet", "clock", "canary", "slippers", "springs", "moustache", "doorknob"];
const PERKS_BY_TASTE = ["biceps", "charm", "luggage", "tube", "lift", "keepsake", "geology", "fingers", "lawyer"]; // decides between equal prices

function playShift(mine, economy, seed) {
  const shift = P.createShift({ mine, economy, seed });
  const pilot = P.createAutopilot();
  while (!shift.over) {
    P.updateShift(shift, P.autopilotControls(pilot, shift));
    if (shift.choice) {
      P.takeChestPrize(shift, shift.choice.all ? "all" : bestPrize(shift));
    }
  }
  return { ...shift.result, depth: shift.deepestRow };
}

// Which of the three things in a golden chest he takes: a fusion before anything, then a
// relic whose partner he has, then what he likes best.
function bestPrize({ choice, economy }) {
  const worth = ({ fusion, relic }) => {
    if (fusion) {
      return 100;
    }
    return relic ? RELICS_BY_TASTE.length - RELICS_BY_TASTE.indexOf(relic) + (P.relicLevel(economy, P.partnerOf(relic)) || P.relicLevel(economy, relic) ? 4 : 0) : 6;
  };
  const worths = choice.options.map(worth);
  return worths.indexOf(Math.max(...worths));
}

// Whether his pick is good enough for the rock at the next stop of the lift.
function canDigDeeper({ mine, economy }) {
  const row = P.LIFT_STOPS[economy.levels.lift + 1];
  const toughness = P.LAYERS[P.layerIndexAtRow(row)].toughness * mine.hardness;
  return (toughness * 4) / (P.digPower(economy) * P.effectOf("speed", economy.levels.speed)) <= DIG_SECONDS;
}

// What he wants next, as { price, weight, buy }: the cheapest useful upgrade, bomb or level
// of a skill, where the lift counts for more. After a shift without any ore he stops saving and
// takes what he can pay.
function nextWish(game) {
  const { economy, desperate } = game;
  const upgrade = (id, worth = 1) => ({ price: P.upgradePrice(economy, id), weight: P.upgradePrice(economy, id) / worth, buy: () => P.buyUpgrade(economy, id) });
  const wishes = Object.keys(USEFUL).filter((id) => !P.isMaxed(economy, id)).map((id) => upgrade(id, USEFUL[id]));
  if (!P.isMaxed(economy, "lift") && canDigDeeper(game)) {
    wishes.push(upgrade("lift", LIFT_IS_WORTH));
  }
  for (const id of Object.keys(economy.skills)) {
    const price = P.skillPrice(economy, id)?.money;
    if (price) {
      wishes.push({ price, weight: price / EXTRA_IS_WORTH, buy: () => P.buySkill(economy, id) });
    }
  }
  for (const id of Object.keys(P.BOMBS)) {
    const price = P.bombPrice(economy, id);
    if (price) {
      wishes.push({ price, weight: price / EXTRA_IS_WORTH, buy: () => P.buyBomb(economy, id) });
    }
  }
  wishes.sort((a, b) => a.weight - b.weight);
  return (desperate && wishes.find(({ price }) => price <= economy.money)) || wishes[0];
}

// Every skill he does not have yet, the cheapest first.
function unlockSkills(economy) {
  for (const id of Object.keys(P.SKILLS).filter((each) => !P.hasSkill(economy, each)).sort((a, b) => P.SKILLS[a].diamonds - P.SKILLS[b].diamonds)) {
    if (!P.buySkill(economy, id)) {
      return;
    }
  }
}

// Buys what he wants and saves for it when he has to. Once that is dear, everything goes
// to the bank. Returns how many things he bought.
function shop(game) {
  const { economy } = game;
  unlockSkills(economy);
  economy.chosenBomb = Object.keys(economy.bombs).at(-1) ?? null; // he likes the newest best
  let bought = 0;
  for (;;) {
    const { price, buy } = nextWish(game);
    const dear = price > economy.mortgage * DEAR;
    if (dear || economy.money >= economy.mortgage) {
      P.payMortgage(economy, economy.money);
      return bought;
    }
    if (!buy()) {
      return bought;
    }
    bought += 1;
  }
}

// What he does in the prestige shop: always the cheapest perk he can pay, then the relics he
// likes best, and on to the new mine.
function spendTeeth(economy) {
  const price = (id) => P.perkPriceOf(id, economy.perkLevels[id]);
  for (;;) {
    const [id] = PERKS_BY_TASTE.filter((each) => !P.isPerkMaxed(economy, each)).sort((a, b) => price(a) - price(b));
    if (!P.buyPerk(economy, id)) {
      break;
    }
  }
  RELICS_BY_TASTE.forEach((id) => P.toggleKeepsake(economy, id)); // refused once he may keep no more
  P.closePrestige(economy);
  unlockSkills(economy); // diamonds he brought along
}

// Plays one mine until the mortgage is paid. Returns what the table shows.
function playMine(economy, mine, seed) {
  const incomes = [];
  const purchases = [];
  const layerAt = []; // the shift in which he first reached each layer
  let [late, missed] = [0, 0];
  while (economy.mortgage > 0 && incomes.length < MOST_SHIFTS) {
    mine.liftStop = economy.levels.lift;
    mine.applyLiftStop();
    const { haul, reason, depth } = playShift(mine, economy, seed + economy.shiftsWorked);
    incomes.push(P.bankHaul(economy, haul).total);
    late += reason === "missed" ? 1 : 0;
    economy.shiftsWorked += 1;
    economy.shiftsHere += 1;
    economy.depthRecord = Math.max(economy.depthRecord, depth);
    economy.bestDepth = Math.max(economy.bestDepth, depth);
    for (let layer = P.layerIndexAtRow(depth); layer >= 0 && !layerAt[layer]; layer -= 1) {
      layerAt[layer] = incomes.length;
    }
    missed += P.settlePayment(economy).missed ? 1 : 0;
    purchases.push(shop({ economy, mine, desperate: incomes.at(-1) === 0 }));
  }
  const { twist, grade, depthRecord, levels, relics, fusions, skills } = economy;
  return {
    mine: economy.minesSold + 1, twist, shifts: incomes.length, late, missed, depth: depthRecord, power: levels.power, lift: levels.lift, incomes, purchases, layerAt,
    relics: Object.keys(relics).length, fusions: Object.keys(fusions).length, skills: Object.values(skills).join("/"),
  };
}

// Plays `mines` mines in a row. Returns one row per mine.
// `size` is one of SIZES in estate.js: he then always takes a mine of that size, if there is one.
export function playMines({ mines, seed, twist = null, size = null }) {
  const economy = P.createEconomy();
  let mine = new P.Mine({ seed });
  const rows = [];
  for (let count = 0; count < mines; count += 1) {
    const row = playMine(economy, mine, seed);
    rows.push(row);
    if (!P.canSell(economy)) {
      break;
    }
    const offers = P.mineOffers(economy, mine.seed);
    const first = offers.find((offer) => offer.size === size) ?? offers[0];
    const offer = twist ? { ...first, twist, mortgage: P.mortgageFor(first.grade, twist) } : first;
    Object.assign(row, P.signDeal(economy, offer));
    spendTeeth(economy);
    row.bought = Object.entries(economy.perkLevels).map(([, level]) => level).join("/");
    mine = new P.Mine({ ...offer, liftStop: economy.levels.lift });
  }
  return rows;
}

const pad = (text, width) => String(text).padStart(width);

function printSeed(seed, rows) {
  console.log(`\nSeed ${seed}\nmine  twist      shifts  of first  late  depth  power  lift       price    teeth  perk levels*`);
  for (const row of rows) {
    const price = row.price === undefined ? "not paid" : P.formatMoney(row.price);
    console.log(`${pad(row.mine, 4)}  ${row.twist.padEnd(9)}${pad(row.shifts, 8)}${pad(`${Math.round((row.shifts / rows[0].shifts) * 100)}%`, 10)}${pad(row.late, 6)}${pad(row.depth, 7)}${pad(row.power, 7)}${pad(row.lift, 6)}${pad(price, 12)}${pad(row.teeth ?? "-", 9)}  ${row.bought ?? ""}`);
  }
}

function printAverages(results) {
  const paid = (rows) => rows.filter((row) => row.price !== undefined);
  const first = average(results.flatMap((rows) => paid(rows).slice(0, 1)).map((row) => row.shifts));
  const stuck = results.filter((rows) => paid(rows).length < rows.length).length;
  console.log(`\nAverage of ${results.length} seeds${stuck ? `, without ${stuck} mines that were never paid` : ""}`);
  for (let index = 0; index < Math.max(...results.map((rows) => rows.length)); index += 1) {
    const shifts = results.filter((rows) => paid(rows)[index]).map((rows) => rows[index].shifts);
    if (shifts.length === 0) {
      continue;
    }
    console.log(`mine ${index + 1}: ${average(shifts).toFixed(1)} shifts (${Math.min(...shifts)}-${Math.max(...shifts)}), ${Math.round((average(shifts) / first) * 100)}% of the first`);
  }
}

const average = (numbers) => numbers.reduce((sum, number) => sum + number, 0) / numbers.length;

// Runs every seed in its own worker, as many at a time as the computer has room for.
async function playSeeds(jobs) {
  const waiting = jobs.map((job, index) => ({ job, index }));
  const results = [];
  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const { job, index } = next;
      results[index] = await new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { job } });
        worker.once("message", resolve);
        worker.once("error", reject);
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, work));
  return results;
}

async function main([mines = "3", seeds = "1", twistName = "any", size = null]) {
  const twist = twistName === "any" ? null : twistName;
  if (twist && !P.TWISTS[twist]) {
    console.error(`No such twist. Choose from: ${Object.keys(P.TWISTS).join(", ")}`);
    process.exitCode = 1;
    return;
  }
  const [from, to = from] = seeds.split("-").map(Number);
  const jobs = Array.from({ length: to - from + 1 }, (_, index) => ({ mines: Number(mines), seed: from + index, twist, size }));
  const results = await playSeeds(jobs);
  results.forEach((rows, index) => printSeed(jobs[index].seed, rows));
  console.log("\n* biceps/charm/luggage/lift/tube/lawyer/keepsake/geology/fingers, after spending the teeth of this sale");
  printAverages(results);
}

if (!isMainThread && workerData?.job) {
  parentPort.postMessage(playMines(workerData.job));
} else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
