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

// What the AI can use. It never jumps on purpose, so knees and gloves are left out.
const USEFUL = ["power", "speed", "bag", "value", "time", "boots", "ladders"];
const LIFT_IS_WORTH = 6; // a stop of the lift is as good as something this many times cheaper
const DIG_SECONDS = 4; // he goes deeper only if a block there takes no longer than this
const DEAR = 0.05; // an upgrade that costs more than this part of the mortgage is dear
const DEEDS_BY_TASTE = ["biceps", "charm", "luggage", "tube", "lift", "lawyer"]; // decides between equal prices

function playShift(mine, economy, seed) {
  const shift = P.createShift({ mine, economy, seed });
  const pilot = P.createAutopilot();
  while (!shift.over) {
    P.updateShift(shift, P.autopilotControls(pilot, shift));
  }
  return { ...shift.result, depth: shift.deepestRow };
}

// Whether his pick is good enough for the rock at the next stop of the lift.
function canDigDeeper({ mine, economy }) {
  const row = P.LIFT_STOPS[economy.levels.lift + 1];
  const toughness = P.LAYERS[P.layerIndexAtRow(row)].toughness * mine.hardness;
  return (toughness * 4) / (P.digPower(economy) * P.effectOf("speed", economy.levels.speed)) <= DIG_SECONDS;
}

// What he wants next: the cheapest useful upgrade, where the lift counts for more. After a
// shift without any ore he stops saving and takes what he can pay.
function nextWish(game) {
  const { economy, desperate } = game;
  const wishes = USEFUL.map((id) => ({ id, weight: P.upgradePrice(economy, id) }));
  if (!P.isMaxed(economy, "lift") && canDigDeeper(game)) {
    wishes.push({ id: "lift", weight: P.upgradePrice(economy, "lift") / LIFT_IS_WORTH });
  }
  const possible = wishes.filter(({ id }) => !P.isMaxed(economy, id)).sort((a, b) => a.weight - b.weight);
  const affordable = possible.find(({ id }) => P.upgradePrice(economy, id) <= economy.money);
  return ((desperate && affordable) || possible[0]).id;
}

// Buys what he wants and saves for it when he has to. Once that is dear, everything goes
// to the bank.
function shop(game) {
  const { economy } = game;
  for (;;) {
    const id = nextWish(game);
    const dear = P.upgradePrice(economy, id) > economy.mortgage * DEAR;
    if (dear || economy.money >= economy.mortgage) {
      P.payMortgage(economy, economy.money);
      return;
    }
    if (!P.buyUpgrade(economy, id)) {
      return;
    }
  }
}

// Always the cheapest deed he can pay.
function spendDeeds(economy) {
  const price = (id) => P.deedPriceOf(id, economy.deedLevels[id]);
  for (;;) {
    const [id] = DEEDS_BY_TASTE.filter((each) => !P.isDeedMaxed(economy, each)).sort((a, b) => price(a) - price(b));
    if (!P.buyDeed(economy, id)) {
      return;
    }
  }
}

// Plays one mine until the mortgage is paid. Returns what the table shows.
function playMine(economy, mine, seed) {
  const incomes = [];
  let late = 0;
  while (economy.mortgage > 0 && incomes.length < MOST_SHIFTS) {
    mine.liftStop = economy.levels.lift;
    mine.applyLiftStop();
    const { haul, reason, depth } = playShift(mine, economy, seed + economy.shiftsWorked);
    incomes.push(P.bankHaul(economy, haul).total);
    late += reason === "missed" ? 1 : 0;
    economy.shiftsWorked += 1;
    economy.depthRecord = Math.max(economy.depthRecord, depth);
    economy.bestDepth = Math.max(economy.bestDepth, depth);
    P.settlePayment(economy);
    shop({ economy, mine, desperate: incomes.at(-1) === 0 });
  }
  const { twist, grade, depthRecord, levels } = economy;
  return { mine: grade + 1, twist, shifts: incomes.length, late, depth: depthRecord, power: levels.power, lift: levels.lift };
}

// Plays `mines` mines in a row. Returns one row per mine.
export function playMines({ mines, seed, twist = null }) {
  const economy = P.createEconomy();
  let mine = new P.Mine({ seed });
  const rows = [];
  for (let count = 0; count < mines; count += 1) {
    const row = playMine(economy, mine, seed);
    rows.push(row);
    if (!P.canSell(economy)) {
      break;
    }
    const [first] = P.mineOffers(economy, mine.seed);
    const offer = twist ? { ...first, twist, mortgage: P.mortgageFor(first.grade, twist) } : first;
    Object.assign(row, P.signDeal(economy, offer));
    spendDeeds(economy);
    row.bought = Object.entries(economy.deedLevels).map(([, level]) => level).join("/");
    mine = new P.Mine({ ...offer, liftStop: economy.levels.lift });
  }
  return rows;
}

const pad = (text, width) => String(text).padStart(width);

function printSeed(seed, rows) {
  console.log(`\nSeed ${seed}\nmine  twist      shifts  of first  late  depth  power  lift       price    deeds  deed levels*`);
  for (const row of rows) {
    const price = row.price === undefined ? "not paid" : P.formatMoney(row.price);
    console.log(`${pad(row.mine, 4)}  ${row.twist.padEnd(9)}${pad(row.shifts, 8)}${pad(`${Math.round((row.shifts / rows[0].shifts) * 100)}%`, 10)}${pad(row.late, 6)}${pad(row.depth, 7)}${pad(row.power, 7)}${pad(row.lift, 6)}${pad(price, 12)}${pad(row.deeds ?? "-", 9)}  ${row.bought ?? ""}`);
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

async function main([mines = "3", seeds = "1", twist = null]) {
  if (twist && !P.TWISTS[twist]) {
    console.error(`No such twist. Choose from: ${Object.keys(P.TWISTS).join(", ")}`);
    process.exitCode = 1;
    return;
  }
  const [from, to = from] = seeds.split("-").map(Number);
  const jobs = Array.from({ length: to - from + 1 }, (_, index) => ({ mines: Number(mines), seed: from + index, twist }));
  const results = await playSeeds(jobs);
  results.forEach((rows, index) => printSeed(jobs[index].seed, rows));
  console.log("\n* biceps/charm/luggage/lift/tube/lawyer, after spending the deeds of this sale");
  printAverages(results);
}

if (!isMainThread && workerData?.job) {
  parentPort.postMessage(playMines(workerData.job));
} else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
