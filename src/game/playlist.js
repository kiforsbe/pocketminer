"use strict";

// Decides which tune a layer of the mine plays, and when it is time for another one, and can
// say beforehand which one that will be. A layer
// may have any number of tunes, listed in REGIONS in estate.js; with one it just goes on.
// Nothing here makes sound: feedback.js asks every step and tells the player.
//
// What counts is how long a tune has been heard, over all shifts, because one shift is often
// shorter than one tune. It has to come round a few times: a tune one hears only once is no
// friend yet. The start of a shift and a new layer are the best moments to
// change, so there a tune gives way early. In the middle of a long shift it may stay longer,
// and then ends with its loop and its outro.
(() => {
  // When a tune may give way: after its intro and this many rounds of its loop, but not before
  // this many seconds. The first is for good moments, the second for when there is none; there
  // the rest of the last round comes on top.
  const TURN_AT_A_START = Object.freeze({ rounds: 3, seconds: 180 });
  const TURN_IN_BETWEEN = Object.freeze({ rounds: 4, seconds: 270 });
  const LONGEST_TURN = 360; // seconds; for tunes with a very long loop

  // Seconds a tune must have been heard. `length` is { intro, loop } in seconds, or null as
  // long as nobody knows.
  const turnOf = ({ rounds, seconds }, length) => Math.min(LONGEST_TURN, Math.max(seconds, length ? length.intro + length.loop * rounds : 0));

  // `random` returns a number from 0 to 1. Returns { next(place, tunes, options),
  // peek(place, tunes) }.
  function createPlaylist(random = Math.random) {
    const turns = new Map(); // place -> { tune, heard: seconds }
    const lastTurn = new Map(); // tune -> number of its last turn, so the longest unheard come first
    const planned = new Map(); // place -> the tune told by peek, until its turn begins
    let count = 0;

    // A tune for a new turn: one not heard there last, the longest unheard first.
    function choose(place, tunes) {
      const before = turns.get(place)?.tune;
      const others = tunes.filter((tune) => tune !== before);
      const waiting = [...(others.length ? others : tunes)].sort((a, b) => (lastTurn.get(a) ?? 0) - (lastTurn.get(b) ?? 0));
      const never = waiting.filter((tune) => !lastTurn.has(tune)).length;
      return waiting[Math.floor(random() * (never || Math.ceil(waiting.length / 2)))];
    }

    function begin(place, tunes) {
      const told = planned.get(place);
      planned.delete(place);
      const tune = tunes.includes(told) && (tunes.length < 2 || told !== turns.get(place)?.tune) ? told : choose(place, tunes);
      count += 1;
      lastTurn.set(tune, count);
      turns.set(place, { tune, heard: 0 });
    }

    return {
      // The tune that will be heard when he comes to `place`, unless its turn is over by then.
      peek(place, tunes) {
        const playing = turns.get(place)?.tune;
        if (tunes.includes(playing)) {
          return playing;
        }
        if (!tunes.includes(planned.get(place))) {
          planned.set(place, choose(place, tunes));
        }
        return planned.get(place);
      },

      // Call it for every step in which the music of a layer is heard. `place` is any name for
      // the layer, `tunes` what it can play. `seconds` is the length of the step, `starts`
      // true when he has just come here, `mayChange` false when a change would be bad now, and
      // `lengthOf(tune)` its { intro, loop } in seconds or null.
      // Returns { tune, fresh: its turn has just begun, so it starts from the top }.
      next(place, tunes, { seconds, starts = false, mayChange = true, lengthOf = () => null }) {
        const turn = turns.get(place);
        const enough = turn && tunes.length > 1 && mayChange && turn.heard >= turnOf(starts ? TURN_AT_A_START : TURN_IN_BETWEEN, lengthOf(turn.tune));
        if (!turn || enough || !tunes.includes(turn.tune)) {
          begin(place, tunes);
        }
        const now = turns.get(place);
        const fresh = now.heard === 0;
        now.heard += seconds;
        return { tune: now.tune, fresh };
      },
    };
  }

  Object.assign(PocketMiner, { LONGEST_TURN, TURN_AT_A_START, TURN_IN_BETWEEN, createPlaylist });
})();
