"use strict";

// What turns up in a mine besides ore, and how likely each source is to give it: chips of
// diamond, and now and then a gold tooth. Diamonds pay for the big skills of this mine and
// teeth for perks. A sale is the real source of teeth, so a find has to stay a rare piece of
// luck. What a sale brings is in estate.js; golden chests and bosses give whole diamonds.
(() => {
  // The chance of one tooth. Every chest, creature or lost thing asks once, when it gives way.
  const TOOTH_CHANCES = Object.freeze({ goldenChest: 0.02, woodenChest: 0.005, find: 0.005, monster: 0.002, grub: 0.002 });
  const LEAST_FROM_BOSS = 0.05;

  // Chips from the same things: { chance, count }. Small, so that five of them are worth a cheer.
  const CHIPS = Object.freeze({ woodenChest: { chance: 1, count: 1 }, find: { chance: 0.15, count: 1 }, monster: { chance: 0.15, count: 1 }, grub: { chance: 0.05, count: 1 } });
  const CHIPS_PER_DIAMOND = 5;

  // The first time he beats one of the four bosses it surely loses a tooth, then half as often
  // every time. `kills` counts this boss in all of his mines, because it never returns in one.
  const bossToothChance = (kills) => (kills === 0 ? 1 : Math.max(LEAST_FROM_BOSS, 0.5 ** kills));

  // Rolls the dice for a tooth at { x, y } in pixels. `random` are other dice than those of the
  // rules, for monsters. Emits tooth and returns how many he got:
  // more in better mines, see teethFound, or 0.
  function maybeTooth(shift, chance, { x, y }, random = shift.random) {
    if (random.next() >= chance) {
      return 0;
    }
    const teeth = PocketMiner.teethFound(shift.economy, 1);
    shift.economy.teeth += teeth;
    shift.emit("tooth", { x, y, teeth });
    return teeth;
  }

  // Adds chips; every five of them become a diamond at once. Returns how many diamonds that made.
  function addChips(economy, count) {
    const chips = economy.chips + count;
    const made = Math.floor(chips / CHIPS_PER_DIAMOND);
    economy.chips = chips % CHIPS_PER_DIAMOND;
    economy.diamonds += made;
    return made;
  }

  // What `source`, a key of TOOTH_CHANCES, gives at { x, y } in pixels when it gives way: chips,
  // a tooth, both or, mostly, nothing. Emits chips, with `made` for the diamonds they completed.
  // Returns the number of teeth.
  function tryLuck(shift, source, { x, y }, random = shift.random) {
    const { chance = 0, count = 0 } = CHIPS[source] ?? {};
    if (count > 0 && random.next() < chance) {
      const made = addChips(shift.economy, count);
      shift.emit("chips", { x, y, count, made, have: shift.economy.chips });
    }
    return maybeTooth(shift, TOOTH_CHANCES[source], { x, y }, random);
  }

  Object.assign(PocketMiner, { CHIPS, CHIPS_PER_DIAMOND, TOOTH_CHANCES, addChips, bossToothChance, maybeTooth, tryLuck });
})();
