// How long a tune of a layer plays, and which one comes next.

import test from "node:test";
import assert from "node:assert/strict";
import { loadGame } from "../helpers/loadGame.js";

const { REGIONS, LONGEST_TURN, TURN_AT_A_START, TURN_IN_BETWEEN, createPlaylist } = loadGame();

// Hears `seconds` of one shift, second by second, and returns the names in order.
function hear(playlist, tunes, seconds, options = {}) {
  const names = [];
  for (let time = 0; time < seconds; time += 1) {
    const { tune } = playlist.next("here", tunes, { seconds: 1, starts: time === 0, ...options });
    if (names.at(-1) !== tune) {
      names.push(tune);
    }
  }
  return names;
}

test("short shifts keep a tune until it has been heard for three minutes, and then take another", () => {
  const playlist = createPlaylist();
  const shifts = Array.from({ length: 12 }, () => hear(playlist, ["a", "b"], 60));
  assert.ok(shifts.every((names) => names.length === 1), "no change in the middle of a short shift");
  const [first] = shifts[0];
  const other = first === "a" ? "b" : "a";
  assert.deepEqual(shifts.flat(), [first, first, first, other, other, other, first, first, first, other, other, other]);
});

test("in a long shift a tune gives way after its turn, but not while the siren sounds", () => {
  assert.equal(hear(createPlaylist(), ["a", "b"], TURN_IN_BETWEEN.seconds).length, 1);
  assert.equal(hear(createPlaylist(), ["a", "b"], TURN_IN_BETWEEN.seconds + 2).length, 2);
  assert.equal(hear(createPlaylist(), ["a", "b"], TURN_IN_BETWEEN.seconds * 3, { mayChange: false }).length, 1);
});

test("a tune comes round at least three times, four in a long shift, but no turn is endless", () => {
  const heardUntilChange = (length, shift) => {
    const playlist = createPlaylist();
    let heard = 0;
    for (let names = []; names.length < 2 && heard < 2000;) {
      const { tune } = playlist.next("here", ["a", "b"], { seconds: 1, starts: heard % shift === 0, lengthOf: () => length });
      names = names.at(-1) === tune || !names.length ? [tune] : [...names, tune];
      heard += names.length < 2 ? 1 : 0;
    }
    return heard;
  };
  const long = { intro: 40, loop: 70 };
  assert.ok(heardUntilChange(long, 10) >= 40 + 3 * 70);
  assert.ok(heardUntilChange(long, 10) < 40 + 3 * 70 + 10);
  assert.equal(heardUntilChange(long, 1e6), 40 + 4 * 70);
  assert.equal(heardUntilChange({ intro: 1, loop: 200 }, 1e6), LONGEST_TURN);
  assert.equal(heardUntilChange({ intro: 5, loop: 20 }, 1e6), TURN_IN_BETWEEN.seconds);
});

test("one tune alone just goes on, and a changed list is followed at once", () => {
  const playlist = createPlaylist();
  assert.deepEqual(hear(playlist, ["a"], 1000), ["a"]);
  assert.deepEqual(hear(playlist, ["c"], 10), ["c"]);
});

test("with many tunes all are heard before one comes again, and none twice in a row", () => {
  const tunes = ["a", "b", "c", "d", "e"];
  const playlist = createPlaylist();
  const played = Array.from({ length: 30 }, () => hear(playlist, tunes, TURN_AT_A_START.seconds)).flat();
  assert.equal(new Set(played.slice(0, 5)).size, 5);
  played.forEach((tune, index) => assert.notEqual(tune, played[index - 1]));
});

test("a tune starts from the top only when its turn begins", () => {
  const playlist = createPlaylist();
  const step = (starts) => playlist.next("here", ["a", "b"], { seconds: 1, starts }).fresh;
  assert.deepEqual([step(true), step(false), step(true)], [true, false, false]);
});

test("every layer of every region has music", () => {
  for (const [region, { tunes }] of Object.entries(REGIONS)) {
    assert.equal(tunes.length, 4, region);
    assert.ok(tunes.every((choice) => choice.length > 0 && new Set(choice).size === choice.length), region);
  }
});
