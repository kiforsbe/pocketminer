"use strict";

// Building ladders. Pieces belong to the mine and stay there between shifts. Each
// shift brings a number of free ones; after that the bank sells them on credit.
(() => {
  const { BLOCK, STEP, chargeLadder, inShaft } = PocketMiner;

  const PLACE_EVERY = 0.14; // seconds; fast enough to keep ahead of climbing

  // Places a piece where the miner stands, or continues the ladder he is on in
  // the direction he holds. Holding the button while climbing keeps building.
  // Emits ladder or creditLadder.
  function ladderSystem(shift) {
    shift.untilLadder = Math.max(0, shift.untilLadder - STEP);
    const { mine, miner } = shift;
    const { ladder, moveY } = miner.controls;
    if (!ladder || shift.untilLadder > 0 || miner.walker.stun > 0 || inShaft(shift, miner)) { // the shaft has its own ladder
      return;
    }
    const column = Math.floor((miner.position.x + miner.size.width / 2) / BLOCK);
    const row = Math.floor((miner.position.y + miner.size.height - 1) / BLOCK);
    const next = moveY > 0.5 ? row + 1 : row - 1;
    const spot = [row, next].find((candidate) => !mine.hasLadder(column, candidate));
    if (spot === undefined) {
      return;
    }
    if (!mine.addLadder(column, spot)) {
      return;
    }
    shift.untilLadder = PLACE_EVERY;
    const at = { x: column * BLOCK + BLOCK / 2, y: spot * BLOCK + BLOCK / 2 };
    if (shift.ladders > 0) {
      shift.ladders -= 1;
      shift.emit("ladder", at);
    } else {
      shift.emit("creditLadder", { ...at, price: chargeLadder(shift.economy) });
    }
  }

  Object.assign(PocketMiner, { ladderSystem });
})();
