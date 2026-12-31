"use strict";

// Selling the mine and buying the next one: regions, twists, perks, the agent's
// offers and the deal itself. Plain data and plain functions on the economy object
// of economy.js. Nothing here knows about screens, shifts or drawing. The numbers were
// found with tools/economy-sim.mjs and are explained in docs/game-design.md.
(() => {
  const { LAYERS, LIFT_STOPS, STARTING_MORTGAGE, UPGRADES, createEconomy, createRandom, fairArrears, gradeScale } = PocketMiner;

  // The music of each layer from top to bottom, as names in assets/music. A layer may have
  // any number of them; playlist.js decides when it is time for another one.
  const TUNES = Object.freeze({
    grassland: [["Topsoil_Vein", "Topsoil_Vein_II"], ["Shale_Shelf", "Shale_Shelf_II"], ["Basalt_Forge", "Basalt_Forge_II"], ["Abyssal_Crown", "Abyssal_Crown_II"]],
    desert: [["Sand_Mostly", "Sand_Mostly_II", "Sand_Mostly_III"], ["Sandwich_Stone", "Sandwich_Stone_II"], ["Mummys_Cellar", "Mummys_Cellar_II"], ["The_Hot_Bit", "The_Hot_Bit_II"]],
    frozen: [["Yellow_Snow", "Yellow_Snow_II"], ["Permafrown", "Permafrown_II"], ["Mammoth_Freezer", "Mammoth_Freezer_II"], ["Absolute_Zero", "Absolute_Zero_II"]],
    jungle: [["Mushroom_Mulch", "Mushroom_Mulch_II"], ["Damp_Cellar", "Damp_Cellar_II"], ["Spore_Loser", "Spore_Loser_II"], ["The_Big_Fungus", "The_Big_Fungus_II"]],
  });

  // Where a mine can be. Regions differ in looks, names and music only: `layers` are the names
  // of LAYERS there, from top to bottom, and `tunes` their music. The keys are stored in saves and are part of
  // the names of pictures: never rename one.
  const REGIONS = Object.freeze({
    grassland: { label: "Grasslands", layers: LAYERS.map((layer) => layer.name), tunes: TUNES.grassland },
    desert: { label: "Desert", layers: ["Sand, Mostly", "Sandwich Stone", "Mummy's Cellar", "The Hot Bit"], tunes: TUNES.desert },
    frozen: { label: "Frozen peaks", layers: ["Yellow Snow", "Permafrown", "Mammoth Freezer", "Absolute Zero"], tunes: TUNES.frozen },
    jungle: { label: "Fungal jungle", layers: ["Mushroom Mulch", "Damp Cellar", "Spore Loser", "The Big Fungus"], tunes: TUNES.jungle },
  });

  // What is odd about a mine. `pitch` is what the agent says, `truth` what it means.
  // Effects, all neutral when left out:
  //   value       factor on what every ore pays
  //   toughness   factor on the digging power rock takes
  //   grubs       factor on their number
  //   seconds     added to every shift
  //   bailiff     factor on his speed
  //   mortgage    factor on the loan, and so on its bills
  //   caves       factor on their number
  //   ores        { ore: factor on the number of its veins }
  // Each one is a trade: for the simulated player all take about equally long. The
  // keys are stored in saves: never rename one.
  const TWISTS = Object.freeze({
    ordinary: { label: "Nothing special", pitch: "A timeless classic.", truth: "No surprises. We checked twice." },
    grubs: { label: "Pets included", pitch: "Comes with friendly pets.", truth: "3 times the grubs. They eat ore, but pay it back with interest.", grubs: 3 },
    solid: { label: "Very solid walls", pitch: "They built to last back then.", truth: "Rock is 60% tougher. Ore pays 30% more.", toughness: 1.6, value: 1.3 },
    airy: { label: "Open-plan living", pitch: "Bright, airy and flowing.", truth: "Twice the caves. Less to dig, but less ore too.", caves: 2 },
    hurried: { label: "A short commute", pitch: "Be home before you know it.", truth: "Shifts are 10 seconds shorter. Ore pays 20% more.", seconds: -10, value: 1.2 },
    bank: { label: "Close to the bank", pitch: "Handy for all your banking.", truth: "The Bailiff is 40% faster. The mortgage is 25% smaller.", bailiff: 1.4, mortgage: 0.75 },
    fixer: { label: "Has potential", pitch: "Bring your imagination.", truth: "Half the coal. 50% more silver, gold and gems.", ores: { coal: 0.5, silver: 1.5, gold: 1.5, ruby: 1.5, sapphire: 1.5 } },
  });

  // Permanent upgrades, the same shape as UPGRADES but priced in gold teeth. The keys are
  // stored in saves, and the icons picture uses the same order.
  // Units of effect: biceps and charm = factors, luggage = levels, lift = stops,
  // tube = nuggets per second, lawyer = bills forgiven per mine.
  // keepsake = relics, geology = diamonds, fingers = more prizes from a golden chest.
  // A sale costs him everything else, so a perk has to be worth it. Biceps and charm double:
  // the sale of a large mine brings eight or nine times the teeth of the last one, as much
  // dearer as the next level is, so it pays for one more doubling of both. The others end, because a
  // head start that keeps growing would leave nothing to do in a new mine.
  const PERKS = Object.freeze({
    biceps: { label: "Family biceps", joke: "Handed down. Hardly used.", basePrice: 3, growth: 8.5, effect: (level) => 2 ** level, show: (value) => `${times(value)} digging power` },
    charm: { label: "Natural charm", joke: "He practised on the mirror.", basePrice: 3, growth: 8.5, effect: (level) => 2 ** level, show: (value) => `${times(value)} ore price` },
    luggage: { label: "Packed luggage", joke: "Mostly socks. And a pickaxe.", basePrice: 2, growth: 3, maxLevel: 4, effect: (level) => level * 5, show: (value) => (value ? `${value} free levels per mine` : "nothing packed") },
    lift: { label: "Lift heirloom", joke: "Grandpa's rope. Still smells.", basePrice: 3, growth: 20, maxLevel: 3, effect: (level) => level, show: (value) => `lift starts at stop ${value + 1}` },
    tube: { label: "Pneumatic tube", joke: "Do not send the lunch.", basePrice: 4, growth: 3, maxLevel: 6, effect: (level) => level * 0.5, show: (value) => (value ? `${value} nugget${value === 1 ? "" : "s"} a second` : "no tube") },
    lawyer: { label: "Family lawyer", joke: "He objects to everything.", basePrice: 3, maxLevel: 1, effect: (level) => level, show: (value) => (value ? "first missed bill is free" : "no lawyer") },
    keepsake: { label: "Sentimental value", joke: "He gets attached to things. And birds.", basePrice: 5, growth: 6, maxLevel: 3, effect: (level) => level, show: (value) => (value ? `keep ${value} relic${value === 1 ? "" : "s"} when selling` : "keep no relics") },
    geology: { label: "Geology degree", joke: "He went for the free samples.", basePrice: 2, growth: 3, maxLevel: 5, effect: (level) => level * 3, show: (value) => (value ? `${value} diamonds in every new mine` : "no diamonds to begin with") },
    fingers: { label: "Sticky fingers", joke: "It is only jam. Mostly.", basePrice: 25, maxLevel: 1, effect: (level) => level, show: (value) => `${value ? "two prizes" : "one prize"} per golden chest` },
  });

  const times = (factor) => `×${PocketMiner.formatCount(factor)}`; // read late: the font comes after this file

  const LUGGAGE = ["power", "speed", "bag"]; // what the luggage perk fills
  const DEEPER_IS_DEARER = 100; // rows of depth record that add the full earnings once more
  const PRICE_PER_TOOTH = 25000; // euros for the first tooth; four times that for two

  // Where a mine is and what is odd about it, for an economy or a mine.
  const twistOf = ({ twist }) => TWISTS[twist] ?? TWISTS.ordinary;
  const regionOf = ({ region }) => REGIONS[region] ?? REGIONS.grassland;

  // --- Perks --------------------------------------------------------------------

  // What a perk does now, in the units listed above.
  const perkEffect = (economy, id) => PERKS[id].effect(economy.perkLevels[id]);
  // Gold teeth to go from `level` to the next.
  const perkPriceOf = (id, level) => Math.ceil(PERKS[id].basePrice * (PERKS[id].growth ?? 1) ** level);
  const isPerkMaxed = (economy, id) => economy.perkLevels[id] >= (PERKS[id].maxLevel ?? Infinity);

  // A head start bought right after the sale still counts for the new mine: he has not carried
  // his things in yet. Nothing he already has gets lost. (A password opens the shop in the
  // middle of a mine; he has unpacked there long ago, and gets no diamonds twice.)
  function unpack(economy) {
    if (economy.prestigeOpen && economy.shiftsHere === 0) {
      economy.diamonds = Math.max(economy.diamonds, perkEffect(economy, "geology"));
      for (const [id, level] of Object.entries(startingLevels(economy))) {
        economy.levels[id] = Math.max(economy.levels[id], level);
      }
    }
  }

  const canBuyPerk = (economy, id) => economy.prestigeOpen && !isPerkMaxed(economy, id) && economy.teeth >= perkPriceOf(id, economy.perkLevels[id]);

  // Buys one level. Returns false, and changes nothing, if it is sold out or too dear, or the
  // prestige shop is closed.
  function buyPerk(economy, id) {
    if (!Object.hasOwn(PERKS, id) || !canBuyPerk(economy, id)) {
      return false;
    }
    const price = perkPriceOf(id, economy.perkLevels[id]);
    economy.teeth -= price;
    economy.perkLevels[id] += 1;
    unpack(economy);
    return true;
  }

  // How many more relics of the mine he sold he may still choose. While the prestige shop is
  // open he has no other relics of that mine.
  function keepsakesLeft(economy) {
    const chosen = Object.keys(economy.leftRelics).filter((id) => economy.relics[id]).length;
    return economy.prestigeOpen ? Math.min(perkEffect(economy, "keepsake"), Object.keys(economy.leftRelics).length) - chosen : 0;
  }

  // Packs a relic of the mine he sold, or puts it back. It keeps its level. Returns false, and
  // changes nothing, if it is not there or he may keep no more.
  function toggleKeepsake(economy, id) {
    if (!economy.prestigeOpen || !Object.hasOwn(economy.leftRelics, id)) {
      return false;
    }
    if (economy.relics[id]) {
      delete economy.relics[id];
      return true;
    }
    if (keepsakesLeft(economy) <= 0) {
      return false;
    }
    economy.relics[id] = economy.leftRelics[id];
    return true;
  }

  // Goes to the new mine. The prestige shop stays closed until the next sale, and what he did
  // not pack stays behind.
  function closePrestige(economy) {
    economy.prestigeOpen = false;
    economy.leftRelics = {};
  }

  // --- The sale -----------------------------------------------------------------

  // Once. A mine he sold before and only visits is not his to sell.
  const canSell = (economy) => economy.mortgage <= 0 && !economy.sold;

  // Euros the agent gives for the mine: all it has paid so far, and more for every row
  // of depth. It never falls, so staying a little longer is always tempting.
  const salePrice = (economy) => Math.round(economy.earnedHere * (1 + economy.depthRecord / DEEPER_IS_DEARER));

  // The agent pays in gold teeth; nobody asks where he gets them. The square root means
  // four times the price for twice the teeth:
  // staying pays, but less and less.
  const teethFor = (price) => Math.max(1, Math.floor(Math.sqrt(price / PRICE_PER_TOOTH)));

  // How much better the next mine is, in grades. Everything about it follows from that: the loan,
  // ore, prices, rock and what it sells for. The first few times there is a small, a middling and
  // a large one, so that not every mine costs 50 times the last; a small one is a quick win
  // with fewer teeth. Later he wants them large.
  // Whole thirds, because passwords know only those, see password.js.
  const SIZES = Object.freeze({ small: 1 / 3, middling: 2 / 3, large: 1 });
  const SALES_WITH_SMALL_MINES = 3;

  // The sum of two grades. Three thirds make exactly one, whatever the computer thinks.
  const addGrades = (grade, more) => Math.round((grade + more) * 3) / 3;

  // From the third mine on, charm doubles what ore pays with every grade. The loan has to follow,
  // or late mines are paid after two shifts. It follows a little slower: with 2 one simulated
  // player in four got stuck. The second mine stays affordable.
  const CHARM_IN_LOAN = 1.6;
  const loanScale = (grade) => gradeScale(grade) * CHARM_IN_LOAN ** Math.max(0, grade - 1);

  // What a mine of this grade costs, in whole euros and with few digits.
  const mortgageFor = (grade, twist) => Number((STARTING_MORTGAGE * loanScale(grade) * (twistOf({ twist }).mortgage ?? 1)).toPrecision(2 + Number(Number.isInteger(grade))));

  const MINE_NAMES = Object.freeze([
    "Mole End", "Shaft Happens", "The Money Pit", "Dunroamin' Deep", "Rock Bottom", "Pit Happens", "Ore Else", "Hole Foods", "The Big Nope", "Chez Debris", "Gravel Gables",
    "Vein Hope", "Cave Inn", "Bedrock & Breakfast", "Little Digging", "The Dentist's Dream", "Fool's Folly", "Seams Legit", "Boulder Dash It", "Coal Comfort", "Tunnel Vision",
  ]);

  // Takes `count` different items out of a list, in random order.
  function pickSome(random, items, count) {
    const left = [...items];
    return Array.from({ length: count }, () => left.splice(random.whole(0, left.length - 1), 1)[0]);
  }

  // Three regions: one he has never owned if any is left, one that is not where he is
  // now, and anything. Shuffled, so the best news is not always on the left.
  function offeredRegions(random, { region, regionsOwned }) {
    const all = Object.keys(REGIONS);
    const unknown = all.filter((id) => !regionsOwned.includes(id));
    const first = random.pick(unknown.length ? unknown : all.filter((id) => id !== region));
    const second = random.pick(all.filter((id) => id !== first));
    return pickSome(random, [first, second, random.pick(all)], 3);
  }

  // The three mines for sale, as { region, twist, seed, size, grade, mortgage, name }. The same
  // economy and seed (use the seed of the mine being sold) always give the same three, so
  // leaving, or closing the game, is no way to get better ones.
  function mineOffers(economy, seed) {
    const random = createRandom(seed + (economy.minesSold + 1) * 104729); // any large prime; it only has to differ per sale
    const regions = offeredRegions(random, economy);
    const twists = pickSome(random, Object.keys(TWISTS), 3);
    const names = pickSome(random, MINE_NAMES, 3);
    const seeds = regions.map(() => random.whole(1, 1e9));
    const sizes = economy.minesSold < SALES_WITH_SMALL_MINES ? pickSome(random, Object.keys(SIZES), 3) : ["large", "large", "large"];
    return regions.map((region, index) => {
      const grade = addGrades(economy.grade, SIZES[sizes[index]]);
      return { region, twist: twists[index], seed: seeds[index], size: sizes[index], grade, mortgage: mortgageFor(grade, twists[index]), name: names[index] };
    });
  }

  // Levels in a new mine: nothing but what the perks bring along.
  function startingLevels(economy) {
    const { levels } = createEconomy();
    for (const id of LUGGAGE) {
      levels[id] = Math.min(perkEffect(economy, "luggage"), UPGRADES[id].maxLevel ?? Infinity);
    }
    levels.lift = Math.min(perkEffect(economy, "lift"), LIFT_STOPS.length - 1);
    return levels;
  }

  // Teeth found in a mine count for more in better mines, or they would soon be
  // nothing beside what a sale brings.
  const TEETH_PER_GRADE = 5;
  const teethFound = ({ grade }, count) => Math.round(count * TEETH_PER_GRADE ** grade);

  // What stays when a mine is sold. Everything else in the economy starts over, so a new
  // field is lost unless it is named here.
  const KEPT = ["totalEarned", "shiftsWorked", "bestDepth", "bossKills", "perkLevels", "skillUsed", "knobKnown", "signKnown"];

  // What belongs to the player and goes with him from mine to mine. Everything else in the
  // economy, such as money, upgrades, diamonds, skills, bombs and relics, belongs to the mine and waits there.
  const HIS_OWN = [...KEPT, "teeth", "minesSold", "regionsOwned", "twoGloves"];

  // What stays in the mine when he leaves it, for moveInto.
  const leaveBehind = (economy) => structuredClone(Object.fromEntries(Object.entries(economy).filter(([field]) => !HIS_OWN.includes(field))));

  // Makes `economy` that of another of his mines, as he left it.
  function moveInto(economy, here) {
    const own = Object.fromEntries(HIS_OWN.map((field) => [field, economy[field]]));
    const fresh = createEconomy();
    const left = structuredClone(here);
    // He may have left it before some upgrade existed, so its level starts at 0.
    Object.assign(economy, fresh, left, own, { levels: { ...fresh.levels, ...left.levels } });
    economy.arrears = fairArrears(economy);
    if (!economy.skills[economy.chosenSkill]) {
      PocketMiner.nextSkill(economy);
    }
  }

  // Sells this mine, buys the offered one and opens the prestige shop, in one step. Returns { price, teeth }, or
  // null, with nothing changed, while there is still a mortgage.
  function signDeal(economy, offer) {
    if (!canSell(economy) || !offer) {
      return null;
    }
    const price = salePrice(economy);
    const teeth = teethFor(price);
    const kept = Object.fromEntries(KEPT.map((field) => [field, economy[field]]));
    Object.assign(economy, createEconomy(), kept, {
      levels: startingLevels(economy),
      teeth: economy.teeth + teeth,
      diamonds: perkEffect(economy, "geology"),
      prestigeOpen: true, leftRelics: { ...economy.relics },
      minesSold: economy.minesSold + 1, number: economy.minesSold + 1,
      grade: offer.grade, region: offer.region, twist: offer.twist,
      regionsOwned: [...new Set([...economy.regionsOwned, offer.region])],
      loan: offer.mortgage, mortgage: offer.mortgage, mineName: offer.name,
    });
    return { price, teeth };
  }

  Object.assign(PocketMiner, {
    PERKS, MINE_NAMES, REGIONS, TWISTS, buyPerk, canBuyPerk, canSell, closePrestige, keepsakesLeft, leaveBehind, moveInto, perkEffect, perkPriceOf, teethFor, teethFound, isPerkMaxed, mineOffers, mortgageFor, regionOf, salePrice, signDeal, toggleKeepsake, twistOf,
  });
})();
