"use strict";

// Finds the quickest way through the mine for the AI, by air, rock or ladder. It
// works on whole blocks and with rough times; the autopilot corrects mistakes as
// it goes.
(() => {
  const { effectOf } = PocketMiner;

  const WINDOW = 26; // blocks searched in each direction
  // Seconds to move one block. Buying a ladder on credit costs money rather than time,
  // so it is made to look slow.
  const SECONDS = Object.freeze({ walk: 0.38, fall: 0.15, ladder: 0.37, buildLadder: 0.6, creditLadder: 1.2 });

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

  // Seconds to dig away what is left of a block with the current pick.
  function digSeconds({ mine, economy }, { column, row }) {
    const perSecond = effectOf("power", economy.levels.power) * effectOf("speed", economy.levels.speed);
    let quarters = 0;
    for (let mask = mine.quarters[mine.indexOf(column, row)]; mask; mask >>= 1) {
      quarters += mask & 1;
    }
    return (quarters * mine.toughnessAt(column * 2, row * 2)) / perSecond;
  }

  // Seconds for the move itself. Walking over a gap counts as walking: the fall that
  // follows is close enough.
  function moveSeconds({ mine, ladders }, from, dx, dy) {
    if (dx !== 0) {
      return SECONDS.walk;
    }
    const inShaft = from.column >= mine.shaft.left && from.column < mine.shaft.left + mine.shaft.width;
    if ((inShaft && from.row < mine.shaftBottomRow()) || mine.hasLadder(from.column, from.row + dy)) {
      return SECONDS.ladder;
    }
    if (dy > 0) {
      return SECONDS.fall;
    }
    return ladders > 0 ? SECONDS.buildLadder : SECONDS.creditLadder;
  }

  // Seconds to reach every block nearby, through air or rock (Dijkstra). Returns
  // { cost: Map of key -> seconds, from: Map of key -> previous key, start: key }.
  function exploreFrom(shift, start) {
    const { mine } = shift;
    const liftRow = Math.max(0, Math.round(shift.lift.floor / 32) - 1);
    const cost = new Map([[cellKey(mine, start), 0]]);
    const from = new Map();
    const done = new Set();
    const queue = createQueue();
    queue.push({ cost: 0, ...start });
    while (queue.size) {
      const current = queue.pop();
      const key = cellKey(mine, current);
      if (done.has(key)) {
        continue;
      }
      done.add(key);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
        const next = { column: current.column + dx, row: current.row + dy };
        const outside = next.column < 1 || next.column >= mine.columns - 1 || next.row < 0 || next.row >= mine.rows - 1
          || Math.abs(next.column - start.column) > WINDOW || Math.abs(next.row - start.row) > WINDOW;
        // The lift's floor is in the way when going down inside the shaft.
        const throughLift = dy > 0 && current.row === liftRow && next.column >= mine.shaft.left && next.column < mine.shaft.left + mine.shaft.width;
        if (outside || throughLift) {
          continue;
        }
        const total = current.cost + moveSeconds(shift, current, dx, dy) + digSeconds(shift, next);
        const nextKey = cellKey(mine, next);
        if (total < (cost.get(nextKey) ?? Infinity)) {
          cost.set(nextKey, total);
          from.set(nextKey, key);
          queue.push({ cost: total, ...next });
        }
      }
    }
    return { cost, from, start: cellKey(mine, start) };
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
