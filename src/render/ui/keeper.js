"use strict";

// What the shopkeeper knows and says: about everything on his shelves, about the buttons,
// and about nothing in particular when nobody buys anything. Only words; how he looks is in
// talking.js and the shop around him in shop.js.
(() => {
  const { say } = PocketMiner;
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
        name: label, level: milestone ? say("keeper.levelNext", level, milestone) : say("keeper.level", level), joke: maxed ? say("keeper.allBought") : joke,
        facts: [show(effectOf(id, level)), ...(maxed ? [] : [`→ ${show(effectOf(id, level + 1))}`])], price: maxed ? null : { money: upgradePrice(economy, id) },
      };
    },
    skill(economy, id) {
      const { label, joke, always, effect, maxLevel, show } = SKILLS[id];
      const level = skillLevel(economy, id);
      const facts = [...(level ? [show(effect(level))] : []), ...(level < maxLevel ? [`→ ${show(effect(level + 1))}`] : [])];
      return { name: label, level: level ? say("keeper.level", level) : say(always ? "keeper.alwaysOn" : "keeper.onButton"), facts, joke, price: skillPrice(economy, id) };
    },
    bomb(economy, id) {
      const { label, joke, level, now, next } = bombFacts(economy, id);
      const money = bombPrice(economy, id);
      return { name: label, level: level ? say("keeper.level", level) : say("keeper.freeRefill"), facts: [now, next && `→ ${next}`].filter(Boolean), joke, price: money === null ? null : { money } };
    },
    perk(economy, id) {
      const { label, joke, effect, show } = PERKS[id];
      const level = economy.perkLevels[id];
      const maxed = isPerkMaxed(economy, id);
      return {
        name: label, level: level ? say("keeper.levelEver", level) : say("keeper.everyMine"), joke,
        facts: [show(effect(level)), ...(maxed ? [] : [`→ ${show(effect(level + 1))}`])], price: maxed ? null : { teeth: perkPriceOf(id, level) },
      };
    },
    relic(economy, id) {
      const level = relicLevel(economy, id);
      if (!level) {
        return { name: "???", level: say("keeper.notFound"), facts: [], joke: say("keeper.unknown")[Object.keys(RELICS).indexOf(id) % say("keeper.unknown").length], price: null };
      }
      const { label, joke, levels, tell } = RELICS[id];
      const partner = partnerOf(id);
      const melts = hasFusion(economy, fusionOf(id)) ? null : relicLevel(economy, partner) ? say("keeper.meltsWith", RELICS[partner].label) : say("keeper.meltsSomething");
      return { name: label, level: say("keeper.levelOf", level, levels.length), facts: [tell(levels[level - 1])], joke: melts ? `${joke}\n${melts}` : joke, price: null };
    },
    keep(economy, id) {
      const level = economy.leftRelics[id];
      const { label, joke, levels, tell } = RELICS[id];
      return { name: label, level: say("keeper.levelOf", level, levels.length), facts: [tell(levels[level - 1])], joke: relicLevel(economy, id) ? say("keeper.packed") : keepsakesLeft(economy) > 0 ? joke : say("keeper.pocketsFull"), price: null };
    },
    fusion(economy, id) {
      const { label, joke, parts, tell } = FUSIONS[id];
      if (hasFusion(economy, id)) {
        return { name: label, level: say("keeper.fusion"), facts: [tell], joke, price: null };
      }
      const known = parts.map((part) => (relicLevel(economy, part) ? RELICS[part].label : "???")).join(" + ");
      return canFuse(economy, id)
        ? { name: label, level: say("keeper.readyToMelt"), facts: [known], joke: say("keeper.nextChest"), price: null }
        : { name: "???", level: say("keeper.aFusion"), facts: [known], joke: say("keeper.howToFuse"), price: null };
    },
  });

  // The buttons and pages he has a word of his own for, as "keeper.on.…" and "keeper.leaving.…".
  const REMARKED = Object.freeze(["nextShift", "toAgent", "backToPerks", "stayInPrestige", "toSkills", "toBombs", "toRelics", "toShop", "leaveRelics", "payNext", "toTitle", "payAll"]);
  const LEFT_FROM = Object.freeze(["skills", "bombs", "relics", "perks", "keepsakes"]);

  // What each of them says when nobody has moved for a while. One remark after the other; then he gives up.
  const IDLE_WORDS = Object.freeze({ mole: "keeper.idle", agent: "agent.idle", bailiff: "bailiff.idle" });
  const IDLE_AFTER = 15; // seconds from one remark to the next

  // Which remark it is time for, or -1. `selectedAt` is when he last chose something else.
  function idleRemark({ screen, time, selectedAt }) {
    const turn = Math.floor(((time ?? 0) - (selectedAt ?? time ?? 0)) / IDLE_AFTER) - 1;
    const talker = talkerOn(screen);
    return talker && turn < say(IDLE_WORDS[talker]).length ? turn : -1;
  }

  // The remark itself, or null when it is not time for one.
  function idleWords(session) {
    const turn = idleRemark(session);
    return turn < 0 ? null : say(IDLE_WORDS[talkerOn(session.screen)])[turn];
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
    return say("keeper.sold", formatMoney(price), teeth, formatCount(teeth));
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
        return keepsakesLeft(economy) === 0 ? say("keeper.teethLeft", economy.teeth, formatCount(economy.teeth)) : say("keeper.couldPack");
      }
      const leaving = screen === "perks" && sale ? saleWords(sale) : LEFT_FROM.includes(screen) && say(`keeper.leaving.${screen}`);
      return (["nextShift", "leavePrestige"].includes(selected) && leaving) || say(`keeper.on.${REMARKED.includes(selected) ? selected : "nextShift"}`);
    }
    const { joke, price } = ware;
    const [missing, short] = price?.teeth ? [price.teeth - economy.teeth, (count) => say("keeper.shortTeeth", count, formatCount(count))]
      : price?.diamonds ? [price.diamonds - economy.diamonds, (count) => say("keeper.shortDiamonds", count)]
      : [Math.ceil((price?.money ?? 0) - economy.money), (count) => say("keeper.shortMoney", formatMoney(count))];
    return missing > 0 ? `${joke}\n${short(missing)}` : joke;
  }

  // What the chosen thing does now and after buying, as lines for the bubble. Empty for
  // buttons.
  const wareFacts = (session) => wareOf(session)?.facts ?? [];

  // The heading of the bubble: { name, level }, or null for buttons.
  const aboutWare = (session) => wareOf(session);

  Object.assign(PocketMiner, { IDLE_AFTER, aboutWare, idleWords, keeperWords, nextMilestone, speechTopic, wareFacts });
})();
