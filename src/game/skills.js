"use strict";

// The big skills: what they are called, what they cost and how strong each level is.
// How they work in the mine is in systems/stunts.js.
//
// A skill is unlocked once with gold teeth, the rare currency that only bosses and
// golden chests give, or an estate agent. After that money raises its level, like any upgrade in the shop.
(() => {
  const PRICE_GROWTH = 2.2; // steeper than ordinary upgrades: each level is felt

  // teeth: price to unlock in the first mine. basePrice: euros from level 1 to 2 in the first mine. recharge: seconds until it
  // can be used again. effect(level) starts at level 1; show turns it into words.
  // `always` marks a skill that works by itself and is never put on the button.
  const SKILLS = Object.freeze({
    flop: { label: "Belly Flop", joke: "Gravity does the work. He supplies the belly.", teeth: 1, basePrice: 40, maxLevel: 12, recharge: 9, effect: (level) => 3 + level, show: (value) => `${value} blocks straight down` },
    punch: { label: "Meteor Punch", joke: "No tools. Just feelings.", teeth: 2, basePrice: 60, maxLevel: 12, recharge: 10, effect: (level) => 4 + level, show: (value) => `${value} blocks, any way you aim` },
    pick: { label: "The Big Pick", joke: "Hits what you meant, and its neighbours.", teeth: 2, basePrice: 80, maxLevel: 8, always: true, effect: (level) => 0.3 + level * 0.1, show: (value) => `${Math.round(value * 100)}% to the rock around` },
    shout: { label: "The Big Shout", joke: "He read the bill out loud.", teeth: 4, basePrice: 150, maxLevel: 10, recharge: 15, effect: (level) => 2.6 + level * 0.4, show: (value) => `${value.toFixed(1)} blocks all around` },
    drill: { label: "The Drill", joke: "Borrowed. The dentist has not noticed.", teeth: 6, basePrice: 250, maxLevel: 12, recharge: 22, effect: (level) => 3 + level * 0.5, show: (value) => `${value.toFixed(1)} seconds of brrrrr` },
  });

  const skillLevel = (economy, id) => economy.skills[id] ?? 0;
  const hasSkill = (economy, id) => skillLevel(economy, id) > 0;
  const skillEffect = (economy, id) => SKILLS[id].effect(skillLevel(economy, id));
  const isSkillMaxed = (economy, id) => skillLevel(economy, id) >= SKILLS[id].maxLevel;

  // Unlocking costs more with every mine he has sold, at the pace at which chests and bosses
  // give more teeth. Otherwise one sale would pay for all skills at once. It goes by the
  // mines sold and not by the one he is in, or he would go back to the first one to buy.
  const teethToUnlock = ({ minesSold }, id) => PocketMiner.teethFound({ grade: minesSold }, SKILLS[id].teeth); // read late: estate.js comes after this file

  // What the next step costs: { teeth } to unlock, { money } for a level, or null when
  // there is nothing left to buy.
  function skillPrice(economy, id) {
    const level = skillLevel(economy, id);
    if (level === 0) {
      return { teeth: teethToUnlock(economy, id) };
    }
    return isSkillMaxed(economy, id) ? null : { money: Math.ceil(SKILLS[id].basePrice * PRICE_GROWTH ** (level - 1) * PocketMiner.priceScale(economy.grade)) };
  }

  function canBuySkill(economy, id) {
    const price = skillPrice(economy, id);
    return price !== null && economy.teeth >= (price.teeth ?? 0) && economy.money >= (price.money ?? 0);
  }

  // Unlocks a skill or raises its level. A new one goes on the button at once, because
  // everybody wants to try it. Returns false, and changes nothing, if it cannot be bought.
  function buySkill(economy, id) {
    if (!canBuySkill(economy, id)) {
      return false;
    }
    const { teeth = 0, money = 0 } = skillPrice(economy, id);
    economy.teeth -= teeth;
    economy.money -= money;
    economy.skills[id] = skillLevel(economy, id) + 1;
    if (teeth && !SKILLS[id].always) {
      economy.chosenSkill = id;
    }
    return true;
  }

  // The skills that can be put on the button, in the order of the list above.
  const usableSkills = (economy) => Object.keys(SKILLS).filter((id) => hasSkill(economy, id) && !SKILLS[id].always);

  // Puts the next skill on the button. Returns its id, or null if there is none.
  function nextSkill(economy) {
    const usable = usableSkills(economy);
    economy.chosenSkill = usable[(usable.indexOf(economy.chosenSkill) + 1) % usable.length] ?? null;
    return economy.chosenSkill;
  }

  // What the miner's `stunt` (see systems/stunts.js) means for walking and digging: busy
  // means he can do nothing else, while the drill leaves his legs free.
  const isBusy = ({ stunt }) => Boolean(stunt) && stunt.id !== "drill";
  const isDrilling = ({ stunt }) => stunt?.id === "drill" && stunt.winding <= 0;

  Object.assign(PocketMiner, { isBusy, isDrilling, SKILLS, buySkill, canBuySkill, hasSkill, isSkillMaxed, nextSkill, skillEffect, skillLevel, skillPrice, usableSkills });
})();
