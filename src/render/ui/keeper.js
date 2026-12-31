"use strict";

// What the shopkeeper knows and says: about everything on his shelves, about the buttons,
// and about nothing in particular when nobody buys anything. Only words; how he looks is in
// talking.js and the shop around him in shop.js.
(() => {
  const {
    BOMBS, FUSIONS, PERKS, RELICS, SKILLS, UPGRADES, bombFacts, bombPrice, canFuse, effectOf, formatCount, formatMoney, fusionOf, hasFusion, isMaxed, isPerkMaxed, keepsakesLeft, partnerOf, perkPriceOf, relicLevel, skillLevel, skillPrice, talkerOn, tickleWords, tickled, upgradePrice,
  } = PocketMiner;

  // The next level that suddenly doubles an upgrade, or null. The rule itself is
  // private to economy.js, so this looks for the jump in the numbers. Low levels
  // are skipped: going from 1 to 2 also doubles, but is not a special reward.
  function nextMilestone(id, level) {
    const last = Math.min(UPGRADES[id].maxLevel ?? Infinity, level + 60);
    for (let next = Math.max(5, level + 1); next <= last; next += 1) {
      if (effectOf(id, next) / effectOf(id, next - 1) > 1.8) {
        return next;
      }
    }
    return null;
  }

  // What he says about a thing: { name, level: a line under the name, facts: what it does now
  // and after buying, joke, price: { money }, { teeth } or { diamonds }, or null when there is nothing to buy }.
  const WARES = Object.freeze({
    buy(economy, id) {
      const { label, joke, show } = UPGRADES[id];
      const level = economy.levels[id];
      const maxed = isMaxed(economy, id);
      const milestone = nextMilestone(id, level);
      return {
        name: label, level: `Level ${level}${milestone ? `, ×2 at ${milestone}` : ""}`, joke: maxed ? "You bought them all. I can retire." : joke,
        facts: [show(effectOf(id, level)), ...(maxed ? [] : [`→ ${show(effectOf(id, level + 1))}`])], price: maxed ? null : { money: upgradePrice(economy, id) },
      };
    },
    skill(economy, id) {
      const { label, joke, always, effect, maxLevel, show } = SKILLS[id];
      const level = skillLevel(economy, id);
      const facts = [...(level ? [show(effect(level))] : []), ...(level < maxLevel ? [`→ ${show(effect(level + 1))}`] : [])];
      return { name: label, level: level ? `Level ${level}` : always ? "Always on" : "Goes on the skill button", facts, joke, price: skillPrice(economy, id) };
    },
    bomb(economy, id) {
      const { label, joke, level, now, next } = bombFacts(economy, id);
      const money = bombPrice(economy, id);
      return { name: label, level: level ? `Level ${level}` : "Free refill every shift", facts: [now, next && `→ ${next}`].filter(Boolean), joke, price: money === null ? null : { money } };
    },
    perk(economy, id) {
      const { label, joke, effect, show } = PERKS[id];
      const level = economy.perkLevels[id];
      const maxed = isPerkMaxed(economy, id);
      return {
        name: label, level: level ? `Level ${level}, for ever` : "Yours in every mine", joke,
        facts: [show(effect(level)), ...(maxed ? [] : [`→ ${show(effect(level + 1))}`])], price: maxed ? null : { teeth: perkPriceOf(id, level) },
      };
    },
    relic(economy, id) {
      const level = relicLevel(economy, id);
      if (!level) {
        return { name: "???", level: "Not found yet", facts: [], joke: UNKNOWN[Object.keys(RELICS).indexOf(id) % UNKNOWN.length], price: null };
      }
      const { label, joke, levels, tell } = RELICS[id];
      const partner = partnerOf(id);
      const melts = hasFusion(economy, fusionOf(id)) ? null : `Melts with ${relicLevel(economy, partner) ? RELICS[partner].label : "something"}.`;
      return { name: label, level: `Level ${level} of ${levels.length}`, facts: [tell(levels[level - 1])], joke: melts ? `${joke}\n${melts}` : joke, price: null };
    },
    keep(economy, id) {
      const level = economy.leftRelics[id];
      const { label, joke, levels, tell } = RELICS[id];
      return { name: label, level: `Level ${level} of ${levels.length}`, facts: [tell(levels[level - 1])], joke: relicLevel(economy, id) ? "Packed. Press again to leave it here." : keepsakesLeft(economy) > 0 ? joke : "Your pockets are full. Put something back first.", price: null };
    },
    fusion(economy, id) {
      const { label, joke, parts, tell } = FUSIONS[id];
      if (hasFusion(economy, id)) {
        return { name: label, level: "Fusion", facts: [tell], joke, price: null };
      }
      const known = parts.map((part) => (relicLevel(economy, part) ? RELICS[part].label : "???")).join(" + ");
      return canFuse(economy, id)
        ? { name: label, level: "Ready to melt!", facts: [known], joke: "The next golden chest will do it. Stand back.", price: null }
        : { name: "???", level: "A fusion", facts: [known], joke: "One at level 3, the other at any level. Then find a golden chest.", price: null };
    },
  });

  // About relics that nobody has found yet.
  const UNKNOWN = Object.freeze([
    "It lies in some golden chest, feeling lonely.",
    "I would sell it, but I cannot find it either.",
    "My uncle went looking for that one. Nice man.",
    "If you find it, I saw it first.",
  ]);

  const OTHER_WORDS = Object.freeze({
    nextShift: "Mind the step. It is rather a long one.",
    toAgent: "Selling? To the weasel? Count your fingers afterwards.",
    backToPerks: "Have another look. Teeth do not go bad.",
    stayInPrestige: "Sensible. This shelf closes when you leave, until you sell again.",
    toSkills: "Ah, the special shelf. Diamonds, mostly. The gloves cost money.",
    toBombs: "The loud shelf. Please do not smoke. Or sneeze.",
    toRelics: "Things nobody sells. It breaks my heart.",
    toShop: "Back to the sensible things? Pity.",
    leaveRelics: "Done looking? Looking is free. I hate that.",
    payNext: "Paying the bank? On purpose?",
    toTitle: "Leaving? The hole will wait. Holes are patient.",
    payAll: "All of it? I sell nice things too, you know.",
  });

  // What he says about the way out of a page depends on the page.
  const LEAVING_WORDS = Object.freeze({
    skills: "Diamonds buy the trick. Money makes it bigger. Five chips make a whole diamond.",
    bombs: "Pay once, and get a fresh handful for every shift. I am too soft.",
    relics: "All from golden chests. Two of a pair melt into something ridiculous. Your teeth are up there, for the next sale.",
    perks: "Paid in teeth. Yours in every mine, for ever.",
    keepsakes: "Everything else stays in the old hole. It will miss you.",
  });

  // What each of them says when nobody has moved for a while. One remark after the other; then he gives up.
  const IDLE_WORDS = Object.freeze({
    mole: [
      "I am not rushing you. The bank is.",
      "My son wants to be a dentist. We are all very worried.",
      "I used to dig. Then I found out about shovels, and who buys them.",
      "That lamp burns money. So do I.",
      "Blink if you can hear me.",
      "Fine. I shall count the ladders again.",
    ],
    agent: [
      "Every second you think, the price thinks too.",
      "I once sold a hole to a man who already had one.",
      "Another buyer is on his way. Tall fellow. Very real.",
      "Ask me about the smell. No, do not.",
      "My watch is gold. My patience is plated.",
      "I shall just stand here and shine, then.",
    ],
    bailiff: [
      "I am still here. That is my job. Being still here.",
      "I had a dream once. I seized it.",
      "Do you know how much ink a stamp needs? I do. 4 grams.",
      "My mother says I should smile more. I have billed her.",
      "The building closes at five. It is always nearly five.",
      "Tick. Tock. I am not allowed a real clock.",
    ],
  });
  const IDLE_AFTER = 15; // seconds from one remark to the next

  // Which remark it is time for, or -1. `selectedAt` is when he last chose something else.
  function idleRemark({ screen, time, selectedAt }) {
    const turn = Math.floor(((time ?? 0) - (selectedAt ?? time ?? 0)) / IDLE_AFTER) - 1;
    return turn < (IDLE_WORDS[talkerOn(screen)]?.length ?? 0) ? turn : -1;
  }

  // The remark itself, or null when it is not time for one.
  function idleWords(session) {
    const turn = idleRemark(session);
    return turn < 0 ? null : IDLE_WORDS[talkerOn(session.screen)][turn];
  }

  // Changes whenever somebody behind a counter begins to say something new, for his voice
  // and the letters.
  const speechTopic = (session) => `${session.screen} ${session.selected} ${idleRemark(session)} ${tickled(session)?.count ?? 0}`;

  // What the thing being looked at is and does, or null for a button.
  function wareOf({ selected, economy }) {
    const [kind, id] = (selected ?? "").split(":");
    return id && WARES[kind] ? WARES[kind](economy, id) : null;
  }

  function saleWords({ price, teeth }) {
    return `Sold for ${formatMoney(price)}! He paid ${formatCount(teeth)} gold ${teeth === 1 ? "tooth. It is" : "teeth. Some are"} still warm.`;
  }

  // What the shopkeeper says about the thing being looked at.
  function keeperWords(session) {
    const { selected, economy, screen, sale } = session;
    const aside = tickleWords(session) ?? idleWords(session);
    if (aside) {
      return aside;
    }
    const ware = wareOf(session);
    if (!ware) {
      if (session.leaving && selected === "leavePrestige") {
        return keepsakesLeft(economy) === 0 ? `You still have ${formatCount(economy.teeth)} ${economy.teeth === 1 ? "tooth" : "teeth"} to spend. They will keep until the next sale.` : "You could still pack something. Afterwards it is gone.";
      }
      const leaving = screen === "perks" && sale ? saleWords(sale) : LEAVING_WORDS[screen];
      return (["nextShift", "leavePrestige"].includes(selected) && leaving) || (OTHER_WORDS[selected] ?? OTHER_WORDS.nextShift);
    }
    const { joke, price } = ware;
    const [missing, words] = price?.teeth ? [price.teeth - economy.teeth, (count) => `${formatCount(count)} ${count === 1 ? "tooth" : "teeth"}`]
      : price?.diamonds ? [price.diamonds - economy.diamonds, (count) => `${count} diamond${count === 1 ? "" : "s"}`]
      : [Math.ceil((price?.money ?? 0) - economy.money), formatMoney];
    return missing > 0 ? `${joke}\nYou are ${words(missing)} short.` : joke;
  }

  // What the chosen thing does now and after buying, as lines for the bubble. Empty for
  // buttons.
  const wareFacts = (session) => wareOf(session)?.facts ?? [];

  // The heading of the bubble: { name, level }, or null for buttons.
  const aboutWare = (session) => wareOf(session);

  Object.assign(PocketMiner, { IDLE_AFTER, aboutWare, idleWords, keeperWords, nextMilestone, speechTopic, wareFacts });
})();
