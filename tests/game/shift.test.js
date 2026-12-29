// The rules of a shift: moving, digging, ladders, the lift, the siren and the
// end. Most tests build a small hole in solid ground and hold some buttons.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { Mine, QUARTER, NO_CONTROLS, SIREN_SECONDS, STEP, createEconomy, createShift, updateShift, addToBag, bagCount, bagSize, inLift } = loadGame();

// `open` lists [column, row] blocks to empty.
function newShift({ levels = {}, open = [] } = {}) {
  const mine = new Mine({ seed: 4 });
  // Plain solid topsoil everywhere except the shaft, so every test starts the same.
  for (let row = 0; row < 40; row += 1) {
    for (let column = 0; column < mine.columns; column += 1) {
      if (column < mine.shaft.left || column >= mine.shaft.left + 2) {
        mine.setBlock(column, row, { rock: 0 });
      }
    }
  }
  for (const [column, row] of open) {
    mine.quarters[mine.indexOf(column, row)] = 0;
  }
  const economy = createEconomy();
  Object.assign(economy.levels, levels);
  return createShift({ mine, economy, seed: 1 });
}

// Holds `controls` for some seconds and returns all events. A function gets
// (shift, step) and may change its mind every step.
function run(shift, seconds, controls = {}) {
  const events = [];
  for (let step = 0; step < seconds / STEP; step += 1) {
    events.push(...updateShift(shift, { ...NO_CONTROLS, ...(typeof controls === "function" ? controls(shift, step) : controls) }));
  }
  return events;
}

// Stands the miner on the floor of a block. 32 is a block, 28 the miner's height.
const place = (shift, column, row) => {
  shift.miner.position = { x: column * 32 + 10, y: row * 32 + 32 - shift.miner.size.height };
  shift.miner.velocity = { x: 0, y: 0 };
};

test("the shift starts in the lift, standing still", () => {
  const shift = newShift();
  run(shift, 0.5);
  assert.equal(inLift(shift, shift.miner), true);
  assert.equal(shift.miner.contact.grounded, true);
});

test("digging sideways opens a tunnel the miner can walk straight into", () => {
  const shift = newShift({ levels: { power: 5 } });
  const start = shift.miner.position.x;
  run(shift, 6, { moveX: 1, dig: true });
  assert.ok(shift.miner.position.x - start > 100, `moved ${shift.miner.position.x - start}px`);
});

test("digging down goes down, and with the second pair of gloves he can wall jump back out", () => {
  const { left } = newShift().mine.shaft;
  const column = left + 8;
  const shift = newShift({ levels: { power: 5, gloves: 2, jump: 10 }, open: [[column, 5]] });
  place(shift, column, 5);
  const top = shift.miner.position.y;
  run(shift, 5, { moveY: 1, dig: true });
  assert.ok(shift.miner.position.y > top + 90, `dug ${shift.miner.position.y - top}px down`);
  const deep = shift.miner.position.y;
  run(shift, 8, (_, step) => ({ moveX: 1, jump: step % 20 < 12 }));
  assert.ok(shift.miner.position.y < deep - 60, `climbed ${deep - shift.miner.position.y}px`);
});

test("a single leftover quarter is stepped over without jumping", () => {
  const { left } = newShift().mine.shaft;
  const open = [];
  for (let column = left + 5; column < left + 14; column += 1) {
    open.push([column, 9], [column, 10]);
  }
  const shift = newShift({ open });
  const { mine } = shift;
  place(shift, left + 6, 10);
  mine.quarters[mine.indexOf(left + 9, 10)] = 0b0100; // bottom left quarter only
  run(shift, 2, { moveX: 1 });
  assert.ok(shift.miner.position.x > (left + 10) * 32, "walked past it");
});

// Pixels a jump reaches at a level of the jump upgrade, holding the button this long.
function jumpHeight(level, hold = 0.6) {
  const { left } = newShift().mine.shaft;
  const open = [];
  for (let row = 6; row <= 10; row += 1) {
    open.push([left + 6, row], [left + 7, row]);
  }
  const shift = newShift({ open, levels: { jump: level } });
  place(shift, left + 6, 10);
  run(shift, 0.1);
  const start = shift.miner.position.y;
  let highest = start;
  run(shift, 1, (current, step) => {
    highest = Math.min(highest, current.miner.position.y);
    return { jump: step * STEP < hold };
  });
  return start - highest;
}

test("he starts heavy: his hop clears a quarter but not a whole block", () => {
  const height = jumpHeight(0);
  assert.ok(height > 16 && height < 28, `hop ${height}`);
});

test("jump upgrades get him over a whole block, and later much higher", () => {
  assert.ok(jumpHeight(5) > 34, `level 5: ${jumpHeight(5)}`);
  assert.ok(jumpHeight(10) > 54, `level 10: ${jumpHeight(10)}`);
  assert.ok(jumpHeight(10, 0.05) < jumpHeight(10) * 0.7, "a short press is a smaller jump");
});

// A one-block-wide hole of this depth with a short tunnel at its top.
function pit(depth) {
  const { left } = newShift().mine.shaft;
  const open = [];
  for (let row = 12 - depth; row <= 12; row += 1) {
    open.push([left + 8, row]);
  }
  open.push([left + 9, 12 - depth], [left + 10, 12 - depth]);
  return { open, column: left + 8, top: 12 - depth };
}

// A pit whose right wall is rock from the bottom to a tunnel at the top.
function climbOut(gloves, controls, jump = 0) {
  const { open, column, top } = pit(6);
  const shift = newShift({ open, levels: { gloves, jump } });
  place(shift, column, 12);
  run(shift, 5, controls);
  return { shift, column, top, row: Math.floor((shift.miner.position.y + shift.miner.size.height - 1) / 32) };
}

test("with gloves he climbs straight up a rock wall and over its edge", () => {
  const { shift, column, top, row } = climbOut(1, { moveX: 1, moveY: -1 });
  assert.equal(row, top);
  assert.ok(shift.miner.position.x >= (column + 1) * 32, "stands in the tunnel at the top");
  assert.ok(climbOut(0, { moveX: 1, moveY: -1 }).row > 11, "not without them");
});

test("on the wall he hangs still until he turns away", () => {
  const { shift } = climbOut(1, (_, step) => (step < 90 ? { moveX: 1, moveY: -1 } : {}));
  const hanging = shift.miner.position.y;
  assert.ok(hanging < 12 * 32 - 20, "off the ground");
  run(shift, 1);
  assert.equal(shift.miner.position.y, hanging);
  run(shift, 1, { moveX: -1 });
  assert.ok(shift.miner.position.y > hanging + 20, "let go");
});

test("jumping off walls takes the second pair of gloves", () => {
  const highest = (gloves) => {
    let best = Infinity;
    climbOut(gloves, (shift, step) => {
      best = Math.min(best, shift.miner.position.y);
      return { moveX: 1, jump: step % 20 < 12 };
    }, 10);
    return best / 32;
  };
  const [bare, one, two] = [0, 1, 2].map(highest);
  assert.ok(Math.abs(one - bare) < 0.2, `one pair only climbs: ${one} and ${bare}`);
  assert.ok(two < bare - 1.5, `two pairs jump on: ${two} and ${bare}`);
});

test("without gloves he cannot jump off walls", () => {
  const { left } = newShift().mine.shaft;
  const open = [];
  for (let row = 4; row <= 12; row += 1) {
    open.push([left + 8, row]);
  }
  const shift = newShift({ open });
  place(shift, left + 8, 12);
  run(shift, 4, (_, step) => ({ moveX: 1, jump: step % 20 < 12 }));
  assert.ok(shift.miner.position.y > 11 * 32, "still at the bottom");
});

test("holding the ladder button and up builds a ladder and climbs it", () => {
  const { open, column, top } = pit(4);
  const shift = newShift({ open });
  place(shift, column, 12);
  const before = shift.ladders;
  run(shift, 4, { ladder: true, moveY: -1 });
  assert.ok(shift.miner.position.y + shift.miner.size.height <= (top + 1) * 32, "climbed to the top");
  assert.ok(shift.ladders < before && shift.ladders >= before - 6, `used ${before - shift.ladders}`);
  assert.equal(shift.mine.hasLadder(column, 12), true);
});

test("a ladder can be climbed down, stood on, and used again next shift", () => {
  const { open, column } = pit(4);
  const shift = newShift({ open });
  for (let row = 9; row <= 12; row += 1) {
    shift.mine.addLadder(column, row);
  }
  place(shift, column, 8);
  run(shift, 0.6);
  assert.equal(shift.miner.position.y + shift.miner.size.height, 9 * 32, "stands on the top of the ladder");
  run(shift, 2, { moveY: 1 });
  assert.equal(shift.miner.position.y + shift.miner.size.height, 13 * 32, "climbed down");
  const saved = Mine.fromSave(JSON.parse(JSON.stringify(shift.mine.toSave())));
  assert.equal(saved.hasLadder(column, 10), true);
});

// A tunnel over a pit of one block, with a ladder in the pit that sticks out above the floor.
function bridge(levels = {}) {
  const [column, floor] = [24, 9]; // the row of the tunnel
  const shift = newShift({ levels, open: [...[-3, -2, -1, 0, 1, 2, 3].flatMap((across) => [[column + across, floor], [column + across, floor - 1]]), [column, floor + 1], [column, floor + 2], [column, floor + 3]] });
  for (let row = floor - 1; row <= floor + 3; row += 1) {
    shift.mine.addLadder(column, row);
  }
  return { shift, column, floor, feet: () => shift.miner.position.y + shift.miner.size.height };
}

test("he walks on over a ladder that sticks out of a pit, both ways and at any speed", () => {
  for (const boots of [0, 20]) {
    for (const way of [1, -1]) {
      const { shift, column, floor, feet } = bridge({ boots });
      place(shift, column - way * 3, floor);
      run(shift, 4, (now) => {
        assert.ok(feet() <= (floor + 1) * 32 + 0.01, `fell to ${feet()} with boots ${boots}, way ${way}`);
        return { moveX: (now.miner.position.x - column * 32) * way < 60 ? way : 0 };
      });
      assert.ok((shift.miner.position.x - column * 32) * way > 40, "got across");
    }
  }
});

test("standing on a ladder in a pit he can stop, climb down, climb up and jump", () => {
  const onIt = () => {
    const all = bridge();
    place(all.shift, all.column - 1, all.floor);
    run(all.shift, 2, (now) => ({ moveX: now.miner.position.x < all.column * 32 + 8 ? 1 : 0 }));
    assert.equal(all.feet(), (all.floor + 1) * 32, "stands still on it");
    assert.equal(all.shift.miner.contact.grounded, true);
    return all;
  };
  const down = onIt();
  run(down.shift, 3, { moveY: 1 });
  assert.equal(down.feet(), (down.floor + 4) * 32);
  const up = onIt();
  run(up.shift, 0.3, { moveY: -1 });
  assert.ok(up.feet() < (up.floor + 1) * 32 - 5);
  const jump = onIt();
  assert.ok(run(jump.shift, 0.1, { jump: true }).some(({ type }) => type === "jump"));
});

test("who falls down a pit with a ladder still falls past its pieces", () => {
  const { shift, column, floor, feet } = bridge();
  place(shift, column, floor + 1);
  shift.miner.velocity.y = 200;
  shift.miner.contact.grounded = false;
  run(shift, 1);
  assert.equal(feet(), (floor + 4) * 32);
});

test("when his ladders run out the bank supplies more, on the mortgage", () => {
  const { open, column, top } = pit(5);
  const shift = newShift({ open });
  shift.ladders = 2;
  place(shift, column, 12);
  const owed = shift.economy.mortgage;
  const events = run(shift, 5, { ladder: true, moveY: -1 });
  assert.equal(shift.ladders, 0);
  assert.ok(shift.miner.position.y + shift.miner.size.height <= (top + 1) * 32, "he is never stuck in a hole");
  const onCredit = events.filter((event) => event.type === "creditLadder");
  assert.ok(onCredit.length >= 3);
  assert.equal(shift.economy.mortgage, owed + onCredit.reduce((sum, event) => sum + event.price, 0));
});

test("the mine remembers what he has seen", () => {
  const shift = newShift();
  const { mine, miner } = shift;
  run(shift, 0.2);
  const row = Math.floor(miner.position.y / 32);
  assert.equal(mine.hasSeen(mine.shaft.left, row), true);
  assert.equal(mine.hasSeen(mine.shaft.left + 30, row), false);
  const saved = Mine.fromSave(JSON.parse(JSON.stringify(mine.toSave())));
  assert.equal(saved.hasSeen(mine.shaft.left, row), true);
});

test("ore goes into the bag, stops when it is full, and is unloaded in the lift", () => {
  const shift = newShift();
  addToBag(shift, shift.miner.bag, "coal", 100);
  assert.equal(bagCount(shift.miner.bag), bagSize(shift));
  run(shift, 3);
  assert.equal(bagCount(shift.miner.bag), 0);
  assert.equal(shift.delivered.coal, bagSize(shift));
});

test("the siren sounds with 15 seconds left and wakes the Bailiff", () => {
  const shift = newShift();
  run(shift, 60 - SIREN_SECONDS - 0.5);
  assert.equal(shift.entities.first("bailiff"), null);
  const events = run(shift, 1);
  assert.ok(events.some((event) => event.type === "siren"));
  assert.ok(shift.entities.first("bailiff"));
});

test("the Bailiff walks through rock and takes half the bag, but not in the lift", () => {
  const { left } = newShift().mine.shaft;
  const shift = newShift({ open: [[left + 8, 6]] });
  place(shift, left + 8, 6);
  addToBag(shift, shift.miner.bag, "coal", 20);
  shift.timeLeft = SIREN_SECONDS + 0.05;
  const events = run(shift, 13);
  const caught = events.find((event) => event.type === "caught");
  assert.ok(caught, "he reached the miner");
  assert.equal(caught.lost, 10);

  const safe = newShift();
  safe.timeLeft = SIREN_SECONDS + 0.05;
  assert.ok(!run(safe, 14).some((event) => event.type === "caught"));
});

test("the lift leaving without you costs half of what you carry", () => {
  const { left } = newShift().mine.shaft;
  const shift = newShift({ open: [[left + 8, 6]] });
  place(shift, left + 8, 6);
  shift.delivered = { coal: 7 };
  shift.miner.bag = { copper: 9 };
  shift.timeLeft = 0.01;
  run(shift, 0.1);
  assert.equal(shift.over, true);
  assert.deepEqual(shift.result, { reason: "missed", lost: 5, haul: { coal: 7, copper: 4 }, found: 0 });
});

test("you can go home early from the lift with everything", () => {
  const shift = newShift();
  shift.miner.bag = { coal: 5 };
  run(shift, 0.05, { use: true });
  assert.equal(shift.over, true);
  assert.deepEqual(shift.result, { reason: "home", lost: 0, haul: { coal: 5 }, found: 0 });
});

test("the lift carries the miner up and down the shaft", () => {
  const shift = newShift();
  run(shift, 0.3);
  const start = shift.miner.position.y;
  run(shift, 1, { moveY: -1 });
  assert.ok(shift.miner.position.y < start - 80);
  assert.equal(inLift(shift, shift.miner), true);
});

test("he gets onto the lift instead of climbing past it, even if it is not level", () => {
  const row = 9; // the floor of the first stop
  const { left } = new Mine({ seed: 4 }).shaft;
  for (const side of [-1, 1]) {
    for (const offset of [0, -16, -36, 20]) {
      for (const moveY of [-1, 0, 1]) {
        const where = `from ${side}, lift off by ${offset}, stick ${moveY}`;
        const columns = side < 0 ? [left - 1, left - 2] : [left + 2, left + 3];
        const shift = newShift({ open: columns.flatMap((column) => [[column, row], [column, row - 1]]) });
        shift.mine.liftStop = 1; // the shaft goes on below this tunnel
        shift.mine.applyLiftStop();
        shift.miner.position = { x: columns[0] * 32 + 10, y: (row + 1) * 32 - shift.miner.size.height };
        shift.lift.floor = (row + 1) * 32 + offset;
        let climbed = 0;
        const watch = (controls) => ({ miner }) => { climbed += miner.walker.climbing ? 1 : 0; return controls; };
        run(shift, 0.35, watch({ moveX: -side, moveY: moveY * 0.9 })); // the stick is rarely pushed straight
        run(shift, 0.8, watch({ moveY }));
        assert.equal(climbed, 0, where);
        run(shift, 0.6);
        assert.equal(inLift(shift, shift.miner), true, where);
        assert.equal(shift.lift.floor % 32, 0, `${where}: the lift comes to rest level with a floor`);
      }
    }
  }
});

test("without the lift nearby he can still climb the shaft", () => {
  const shift = newShift();
  shift.lift.floor = 0;
  shift.miner.position.y = 320 - shift.miner.size.height;
  run(shift, 0.5, { moveY: -1 });
  assert.equal(shift.miner.walker.climbing, true);
});

// Random buttons for whole shifts. The strange numbers only shuffle them, in a way
// that can be repeated.
test("nothing ever ends up inside solid rock", () => {
  for (let seed = 1; seed <= 6; seed += 1) {
    const mine = new Mine({ seed });
    const economy = createEconomy();
    economy.levels.power = seed * 4;
    const shift = createShift({ mine, economy, seed });
    let controls = NO_CONTROLS;
    for (let step = 0; step < 50 / STEP && !shift.over; step += 1) {
      if (step % 25 === 0) {
        const roll = (step * 7919 + seed * 104729) % 97;
        controls = { ...NO_CONTROLS, moveX: (roll % 3) - 1, moveY: (roll % 5) - 2 > 0 ? 1 : (roll % 5) - 2 < 0 ? -1 : 0, dig: roll % 4 !== 0, jump: roll % 2 === 0 };
      }
      updateShift(shift, controls);
      const { position: { x, y }, size: { width, height } } = shift.miner;
      for (const px of [x + 0.01, x + width - 0.01]) {
        for (const py of [y + 0.01, y + height / 2, y + height - 0.01]) {
          assert.equal(mine.isSolid(Math.floor(px / QUARTER), Math.floor(py / QUARTER)), false, `seed ${seed}, step ${step}`);
        }
      }
    }
  }
});

test("the miner pulls himself onto a ledge that is only a quarter too high", () => {
  const { left } = newShift().mine.shaft;
  // A pit under a one-block tunnel: jumping towards the tunnel must be enough.
  const shift = newShift({ open: [[left + 8, 7], [left + 8, 8], [left + 9, 7], [left + 10, 7]] });
  place(shift, left + 8, 8);
  run(shift, 1.2, (_, step) => ({ moveX: 1, jump: step < 25 }));
  assert.ok(shift.miner.position.x > (left + 9) * 32, "reached the tunnel");
});

test("gloves let him cling to the wall while digging into it, so side tunnels can start anywhere", () => {
  const { left } = newShift().mine.shaft;
  const open = [];
  for (let row = 4; row < 16; row += 1) {
    open.push([left + 8, row]);
  }
  const shift = newShift({ open, levels: { gloves: 1 } });
  place(shift, left + 8, 6);
  shift.miner.position.x = (left + 9) * 32 - shift.miner.size.width; // already against the wall
  const start = shift.miner.position.y;
  run(shift, 1.2, { moveX: 1, dig: true });
  assert.ok(shift.miner.position.y - start < 32, `slid ${shift.miner.position.y - start}px`);
});

test("without ladders he can always cut steps upwards by digging diagonally", () => {
  const { left } = newShift().mine.shaft;
  const shift = newShift({ open: [[left + 8, 20]], levels: { power: 3 } });
  shift.ladders = 0;
  place(shift, left + 8, 20);
  const start = shift.miner.position.y;
  run(shift, 10, { moveX: 1, moveY: -1, dig: true });
  assert.ok(start - shift.miner.position.y > 96, `climbed ${start - shift.miner.position.y}px`);
});

test("the shaft's ladder ends at the bottom of the shaft", () => {
  const { left } = newShift().mine.shaft;
  const bottom = newShift().mine.shaftBottomRow();
  const shift = newShift({ open: [[left, bottom + 2], [left, bottom + 3], [left, bottom + 4]] });
  shift.ladders = 0;
  place(shift, left, bottom + 4);
  run(shift, 2, { moveY: -1 });
  assert.equal(shift.miner.position.y + shift.miner.size.height, (bottom + 5) * 32, "nothing to climb down there");
});

test("only his body collides: he fits through a gap of half a block", () => {
  const shift = newShift();
  const column = shift.mine.shaft.left + 8;
  shift.mine.quarters[shift.mine.indexOf(column, 5)] = 0;
  shift.mine.quarters[shift.mine.indexOf(column, 6)] = 0b1010; // the right half is still rock
  shift.mine.quarters[shift.mine.indexOf(column, 7)] = 0b1010;
  shift.miner.position = { x: column * 32 + 2, y: 6 * 32 - shift.miner.size.height };
  run(shift, 1);
  assert.ok(shift.miner.position.y > 7 * 32, `stuck at ${shift.miner.position.y / 32}`);
});

test("digging down clears whole blocks, so a ladder always fits", () => {
  const { left } = newShift().mine.shaft;
  const column = left + 8;
  const shift = newShift({ levels: { power: 10 }, open: [[column, 5]] });
  // He starts far to one side, hanging over the block next door.
  shift.mine.quarters[shift.mine.indexOf(column + 1, 5)] = 0;
  shift.miner.position = { x: column * 32 + 24 - 6, y: 6 * 32 - shift.miner.size.height };
  run(shift, 5, { moveY: 1, dig: true });
  assert.ok(shift.miner.position.y > 7 * 32);
  assert.equal(shift.mine.quarters[shift.mine.indexOf(column, 6)], 0);
  assert.equal(shift.mine.quarters[shift.mine.indexOf(column + 1, 6)], 15, "the block next door is untouched");
});
