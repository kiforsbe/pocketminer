"use strict";

// Finds the quickest way through the mine for the AI, by air, rock or ladder. It
// works on whole blocks and with rough times; the autopilot corrects mistakes as
// it goes.
(() => {
  const { digPower, effectOf } = PocketMiner;

  const WINDOW = 26; // blocks searched in each direction
  // Seconds to move one block. Buying a ladder on credit costs money rather than time,
  // so it is made to look slow.
  const SECONDS = Object.freeze({ walk: 0.38, fall: 0.15, ladder: 0.37, buildLadder: 0.6, creditLadder: 1.2, deepDrop: 8 });
  const DEEP_DROP = 7; // blocks; from here on it is a trap, because every block up again costs a ladder

  // One number per block, the same as mine.indexOf.
  const cellKey = (mine, { column, row }) => row * mine.columns + column;

  // A heap: cheapest first, cheap to add to.
  function createQueue() {
    const items = [];
    const swap = (a, b) => { [items[a], items[b]] = [items[b], items[a]]; };
    return {
      get size() { return items.length; },
      push(item) {
        let index = items.push(item) - 1;
        while (index > 0) {
          const parent = (index - 1) >> 1;
          if (items[parent].cost <= items[index].cost) {
            return;
          }
          swap(parent, index);
          index = parent;
        }
      },
      pop() {
        swap(0, items.length - 1);
        const cheapest = items.pop();
        let index = 0;
        while (true) {
          const [left, right] = [index * 2 + 1, index * 2 + 2];
          let best = index;
          if (left < items.length && items[left].cost < items[best].cost) best = left;
          if (right < items.length && items[right].cost < items[best].cost) best = right;
          if (best === index) {
            return cheapest;
          }
          swap(best, index);
          index = best;
        }
      },
    };
  }

  // Digging power per second with the current pick.
  const powerPerSecond = ({ economy }) => digPower(economy) * effectOf("speed", economy.levels.speed);

  // Seconds to dig away what is left of a block. Quarters are bits, see mine.js.
  function digSeconds(mine, perSecond, column, row) {
    const mask = mine.quarters[mine.indexOf(column, row)];
    if (mask === 0) {
      return 0;
    }
    const quarters = (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + (mask >> 3);
    return (quarters * mine.toughnessAt(column * 2, row * 2)) / perSecond;
  }

  // Whether walking onto this block means falling a long way.
  function overDeepDrop(mine, column, row) {
    for (let depth = 1; depth <= DEEP_DROP; depth += 1) {
      if (row + depth >= mine.rows || mine.quarters[mine.indexOf(column, row + depth)] || mine.hasLadder(column, row + depth)) {
        return false;
      }
    }
    return true;
  }

  // Seconds for the move itself. Walking over a small gap counts as walking: the fall that
  // follows is close enough.
  function moveSeconds({ mine, ladders }, column, row, dx, dy) {
    if (dx !== 0) {
      return SECONDS.walk + (overDeepDrop(mine, column + dx, row) ? SECONDS.deepDrop : 0);
    }
    const inShaft = column >= mine.shaft.left && column < mine.shaft.left + mine.shaft.width;
    if ((inShaft && row < mine.shaftBottomRow()) || mine.hasLadder(column, row + dy)) {
      return SECONDS.ladder;
    }
    if (dy > 0) {
      return SECONDS.fall;
    }
    return ladders > 0 ? SECONDS.buildLadder : SECONDS.creditLadder;
  }

  const DIRECTIONS = Object.freeze([[-1, 0], [1, 0], [0, 1], [0, -1]]);

  // Seconds to reach every block nearby, through air or rock (Dijkstra). Returns
  // { cost: Map of key -> seconds, from: Map of key -> previous key, start: key }.
  // This is most of the work of the AI, so it handles plain numbers and no cells.
  function exploreFrom(shift, start) {
    const { mine } = shift;
    const { left, width } = mine.shaft;
    const perSecond = powerPerSecond(shift);
    const liftRow = Math.max(0, Math.round(shift.lift.floor / 32) - 1);
    const lowestColumn = Math.max(1, start.column - WINDOW);
    const highestColumn = Math.min(mine.columns - 2, start.column + WINDOW);
    const lowestRow = Math.max(0, start.row - WINDOW);
    const highestRow = Math.min(mine.rows - 2, start.row + WINDOW);
    const startKey = cellKey(mine, start);
    const cost = new Map([[startKey, 0]]);
    const from = new Map();
    const done = new Set();
    const queue = createQueue();
    queue.push({ cost: 0, key: startKey });
    while (queue.size) {
      const { key, cost: soFar } = queue.pop();
      if (done.has(key)) {
        continue;
      }
      done.add(key);
      const column = key % mine.columns;
      const row = (key - column) / mine.columns;
      for (const [dx, dy] of DIRECTIONS) {
        const nextColumn = column + dx;
        const nextRow = row + dy;
        const outside = nextColumn < lowestColumn || nextColumn > highestColumn || nextRow < lowestRow || nextRow > highestRow;
        // The lift's floor is in the way when going down inside the shaft.
        const throughLift = dy > 0 && row === liftRow && nextColumn >= left && nextColumn < left + width;
        const nextKey = key + dx + dy * mine.columns;
        if (outside || throughLift || done.has(nextKey)) {
          continue;
        }
        const total = soFar + moveSeconds(shift, column, row, dx, dy) + digSeconds(mine, perSecond, nextColumn, nextRow);
        if (total < (cost.get(nextKey) ?? Infinity)) {
          cost.set(nextKey, total);
          from.set(nextKey, key);
          queue.push({ cost: total, key: nextKey });
        }
      }
    }
    return { cost, from, start: startKey };
  }

  // The blocks from start to goal, without the start, or null if it was not reached.
  function pathTo(mine, { from, start }, goal) {
    const path = [];
    for (let key = cellKey(mine, goal); key !== start; key = from.get(key)) {
      if (key === undefined) {
        return null;
      }
      path.push({ column: key % mine.columns, row: Math.floor(key / mine.columns) });
    }
    return path.reverse();
  }

  Object.assign(PocketMiner, { exploreFrom, pathTo, cellKey });
})();
