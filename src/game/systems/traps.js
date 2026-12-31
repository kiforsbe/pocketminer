"use strict";

// What happens to somebody who does not look where he is going: rotten boards over an old
// shaft, a loose stone that brings down the roof, a mushroom full of spores and a bear trap.
// Each can be seen by whoever looks, and jumped over. Only the falling rocks cost a heart;
// the others cost time. Where traps are is decided in ../hazards.js.
//
// Also here: picking up what others have lost.
//
// shift.traps holds { kind, column, row, mood: "set", "creaking", "sprung" or "flat", left:
// seconds of that mood }. shift.woozy and shift.held are the seconds he walks the wrong way
// round and is stuck in a trap.
(() => {
  const { BLOCK, LAYER_ORES, QUARTER, STEP, centreOf, decorHolds, dropRockAt, earn, findOf, heal, isFainting, oreValue, trapHolds, tryLuck } = PocketMiner;

  const CREAK_SECONDS = 0.42; // whoever runs fast enough gets across
  const ROCKS = Object.freeze([-22, 0, 22, 8]); // pixels beside the stone; they come one after the other
  const WOOZY_SECONDS = 4;
  const REGROWS_AFTER = 20; // seconds until the mushroom has filled up again
  const HELD_SECONDS = 2.4;
  const WRIGGLE = 0.5; // seconds less for every press of the jump button

  const spawnTraps = (mine) => mine.traps.filter((trap) => trapHolds(mine, trap)).map((trap) => ({ ...trap, mood: "set", left: 0 }));

  // Changes what the player wants into what he gets: nothing while he is out cold, no steps
  // with a foot in a trap, and the wrong way round with his head full of spores.
  function mishapSystem(shift) {
    const { miner } = shift;
    shift.woozy = Math.max(0, shift.woozy - STEP);
    if (isFainting(shift)) {
      miner.controls = PocketMiner.NO_CONTROLS;
      return;
    }
    if (shift.held > 0) {
      const pressed = miner.controls.jump && !shift.heldJump;
      shift.heldJump = miner.controls.jump;
      shift.held = Math.max(0, shift.held - STEP - (pressed ? WRIGGLE : 0));
      miner.velocity.x = 0;
      miner.controls = { ...miner.controls, moveX: 0, jump: false };
      if (shift.held === 0) {
        shift.emit("trapOpens", centreOf(miner));
      }
    } else if (shift.woozy > 0) {
      miner.controls = { ...miner.controls, moveX: -miner.controls.moveX };
    }
  }

  // The top of whole boards under this body, in pixels, or null.
  // Boards that nothing holds any more, or with a ladder through them, carry nobody.
  function boardsUnder({ mine, traps }, { position, size }) {
    const feet = position.y + size.height;
    const under = traps.find(({ kind, mood, column, row }) => kind === "boards" && mood !== "sprung" && trapHolds(mine, { kind, column, row })
      && position.x + size.width > column * BLOCK && position.x < (column + 1) * BLOCK && Math.abs(feet - (row + 1) * BLOCK) < QUARTER / 2);
    return under ? (under.row + 1) * BLOCK : null;
  }

  function spring({ mine }, trap) {
    trap.mood = "sprung";
    mine.taken.add(mine.indexOf(trap.column, trap.row));
  }

  const STEPS_ON = {
    boards(shift, trap, at) {
      Object.assign(trap, { mood: "creaking", left: CREAK_SECONDS });
      shift.emit("creak", at);
    },
    stone(shift, trap, at) {
      spring(shift, trap);
      shift.emit("click", at);
      ROCKS.forEach((aside, index) => dropRockAt(shift, at.x + aside, 0.4 + index * 0.16));
    },
    puffball(shift, trap, at) {
      Object.assign(trap, { mood: "flat", left: REGROWS_AFTER });
      shift.woozy = WOOZY_SECONDS;
      shift.emit("spores", at);
    },
    bearTrap(shift, trap, at) {
      spring(shift, trap);
      Object.assign(shift, { held: HELD_SECONDS, heldJump: true });
      shift.miner.position.x = at.x - shift.miner.size.width / 2;
      shift.emit("snap", at);
    },
  };
  const REACH = Object.freeze({ boards: 20, stone: 12, puffball: 13, bearTrap: 9 }); // pixels from its middle to his

  function trapSystem(shift) {
    const { mine, miner } = shift;
    const him = centreOf(miner);
    const feet = miner.position.y + miner.size.height;
    for (const trap of shift.traps) {
      const at = { x: trap.column * BLOCK + BLOCK / 2, y: (trap.row + 1) * BLOCK };
      if (trap.mood !== "set") {
        trap.left -= STEP;
        if (trap.mood === "creaking" && trap.left <= 0) {
          spring(shift, trap);
          shift.emit("boardsBreak", at);
        } else if (trap.mood === "flat" && trap.left <= 0) {
          trap.mood = "set";
        }
        continue;
      }
      const isOnIt = Math.abs(him.x - at.x) < REACH[trap.kind] && Math.abs(feet - at.y) < 3 && miner.contact.grounded;
      if (isOnIt && !miner.stunt && !isFainting(shift) && trapHolds(mine, trap)) {
        STEPS_ON[trap.kind](shift, trap, at);
      }
    }
  }

  // Money lies on the floor: whatever he touches is his. It is paid at once, because nobody
  // carries a rubber duck to the lift. Emits find.
  function findSystem(shift) {
    const { economy, mine, miner } = shift;
    if (isFainting(shift)) {
      return;
    }
    const row = Math.floor((miner.position.y + miner.size.height - 2) / BLOCK);
    const [left, right] = [Math.floor(miner.position.x / BLOCK), Math.floor((miner.position.x + miner.size.width - 1) / BLOCK)];
    for (const thing of mine.decor[row] ?? []) {
      const found = thing.column >= left && thing.column <= right ? findOf(thing) : null;
      if (!found || !decorHolds(mine, thing)) {
        continue;
      }
      if (found.heals && !heal(shift)) {
        continue; // he is not hungry; it will still be there
      }
      mine.taken.add(mine.indexOf(thing.column, thing.row));
      const money = Math.round(found.worth * oreValue(economy, LAYER_ORES[thing.layer].medium));
      earn(economy, money);
      shift.found += money;
      shift.emit("find", { x: thing.column * BLOCK + BLOCK / 2, y: (row + 1) * BLOCK - 10, what: thing.what, label: found.label, money, heals: Boolean(found.heals) });
      tryLuck(shift, "find", centreOf(miner));
    }
  }

  Object.assign(PocketMiner, { boardsUnder, findSystem, mishapSystem, spawnTraps, trapSystem });
})();
