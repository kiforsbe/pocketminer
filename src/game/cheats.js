"use strict";

// The cheat codes: which there are, what they do, and how they are recognised in what is
// typed. session.js listens on every screen but the demo, and saves and announces the result;
// nothing here draws or plays sound.
(() => {
  const { BOMBS, SKILLS, UPGRADES } = PocketMiner;

  const MOST_BETWEEN = 0.75; // seconds between two keys of a code
  const letters = (word) => Object.freeze([...word]);
  // The oldest one there is. It can be entered with a gamepad as well.
  const DANCE = Object.freeze(["UP", "UP", "DOWN", "DOWN", "LEFT", "RIGHT", "LEFT", "RIGHT"]);

  // Adds levels to every upgrade, but never more than the shop would sell.
  function raiseUpgrades({ levels }, more) {
    for (const [id, { maxLevel = Infinity }] of Object.entries(UPGRADES)) {
      levels[id] = Math.max(levels[id], Math.min(maxLevel, levels[id] + more));
    }
  }

  // Gives him one level of every bomb and big skill he does not have yet, and puts
  // something on the buttons if they were empty.
  function unlockEverything(economy) {
    for (const id of Object.keys(BOMBS)) {
      economy.bombs[id] ||= 1;
    }
    for (const id of Object.keys(SKILLS)) {
      economy.skills[id] ||= 1;
    }
    economy.chosenBomb ??= Object.keys(BOMBS)[0];
    economy.chosenSkill ??= PocketMiner.usableSkills(economy)[0];
  }

  // `keys` is the code, `apply(session)` does it and returns the line to show.
  const CHEATS = Object.freeze([
    { keys: letters("ROSEBUD"), apply({ economy }) {
      economy.money += 10000;
      return "ROSEBUD: 10,000€ found under the bed.";
    } },
    { keys: letters("MOTHERLODE"), apply({ economy }) {
      economy.money += 50000;
      return "MOTHERLODE: 50,000€. It fell off a lift.";
    } },
    { keys: letters("IDFA"), apply({ economy }) {
      economy.money += 25000;
      raiseUpgrades(economy, 5);
      return "IDFA: 25,000€ and 5 levels of everything. The Mole is counting his shelves.";
    } },
    { keys: letters("IDKFA"), apply({ economy }) {
      economy.money += 25000;
      raiseUpgrades(economy, 10);
      unlockEverything(economy);
      return "IDKFA: 25,000€, 10 levels of everything, all bombs and all big skills. No receipt.";
    } },
    // The hearts themselves are the business of the shift; this is only the switch.
    { keys: letters("IDDQD"), apply(session) {
      session.unhurt = !session.unhurt;
      if (session.shift) {
        session.shift.unhurt = session.unhurt; // at once, not from the next shift on
      }
      return session.unhurt ? "IDDQD: nothing can hurt you now. Except the bank." : "IDDQD: you can be hurt again. Welcome back.";
    } },
    { keys: Object.freeze([...DANCE, "B", "A"]), apply({ economy }) {
      economy.teeth += 30;
      economy.diamonds += 15;
      return "30 gold teeth and 15 diamonds. Somebody is going to have soup tonight.";
    } },
    { keys: Object.freeze([...DANCE, "A", "B"]), apply: () => "Nothing happens. The Bailiff says he has written that down." },
  ]);

  const LONGEST = Math.max(...CHEATS.map(({ keys }) => keys.length));

  const endsWith = (keys, code) => code.length <= keys.length && code.every((key, index) => keys[keys.length - code.length + index] === key);

  // Whether the last keys are clearly the beginning of a word. The E of ROSEBUD would take
  // him home from the lift, or throw a bomb.
  const MEANT = 3; // letters
  const beginsWord = (typed) => CHEATS.some(({ keys }) => keys[0].length === 1 && keys.some((_, index) => index + 1 >= MEANT && endsWith(typed, keys.slice(0, index + 1))));

  // What was typed lately: { keys, at }, `at` being the time of the last key.
  const createCodeListener = () => ({ keys: [], at: 0 });

  // Adds the keys typed in this step (see `typed` in input.js) and looks for a code. `time` is
  // in seconds. Returns { cheat, swallow }: the finished entry of CHEATS or null, and whether
  // this press was meant for a code and must do nothing else. That goes for the words from
  // their third letter on, for the last key of every code, and for A and B after the dance: at the title A would press a button.
  function hearKeys(listener, typed, time) {
    let cheat = null;
    let swallow = false;
    for (const key of typed) {
      if (time - listener.at > MOST_BETWEEN) {
        listener.keys = [];
      }
      listener.keys = [...listener.keys, key].slice(-LONGEST);
      listener.at = time;
      const finished = CHEATS.find(({ keys }) => endsWith(listener.keys, keys));
      swallow ||= Boolean(finished) || beginsWord(listener.keys) || endsWith(listener.keys, [...DANCE, "A"]) || endsWith(listener.keys, [...DANCE, "B"]);
      if (finished) {
        cheat = finished;
        listener.keys = [];
      }
    }
    return { cheat, swallow };
  }

  // The same input without its button presses. Walking and digging go on.
  const withoutPresses = (input) => ({
    ...input, map: false, pause: false,
    controls: { ...input.controls, use: false, skill: false, switchSkill: false, switchBomb: false },
    menu: { ...input.menu, x: 0, y: 0, confirm: false, confirmHeld: false, back: false, poke: false, page: 0 },
  });

  Object.assign(PocketMiner, { CHEATS, createCodeListener, hearKeys, withoutPresses });
})();
