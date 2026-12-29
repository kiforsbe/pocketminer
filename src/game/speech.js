"use strict";

// How characters mumble: turns a line of text into a rhythm of little grunts, in the
// tradition of old console games where nobody has a real voice.
//
// This file only plans when and how each grunt sounds. src/engine/audio.js makes the
// sound, and the shop uses the same plan to show the letters and move the mouth, so all
// three stay together.
(() => {
  const LETTER_SECONDS = 0.034; // about 30 letters a second: brisk, but readable
  const PAUSE_SECONDS = Object.freeze({ ",": 0.1, ".": 0.24, "!": 0.24, "?": 0.24, "\n": 0.2 });
  const GRUNT_SECONDS = 0.105; // short enough to stay a mumble, long enough not to be a beep

  // The mole is big and slow, so he sits around 115 Hz, the low end of a human voice.
  const PITCH = 115;
  const PITCH_STEPS = Object.freeze([-4, -2, 0, 0, 2, 3, 5]); // semitones, picked per syllable

  // The main resonance of each vowel in Hz. Mouth and nose shape "oo" and "ah"
  // differently, and this is what makes the grunts sound like words.
  const VOWELS = Object.freeze({ a: 720, e: 560, i: 430, o: 480, u: 340, y: 430 });

  const plans = new Map(); // few lines exist, and the shop asks for one every frame

  // Returns {
  //   letterAt   when each letter has been said, in seconds
  //   grunts     [{ at, seconds, pitch in Hz, bend: pitch at the end / at the start, resonance in Hz }]
  //   snuffles   moments when he draws breath through his nose
  //   seconds    how long the whole line takes
  // }
  function speechPlan(text) {
    if (!plans.has(text)) {
      plans.set(text, makePlan(text));
    }
    return plans.get(text);
  }

  function makePlan(text) {
    const letterAt = [];
    const grunts = [];
    const snuffles = [];
    let time = 0;
    let newSentence = true;
    for (let index = 0; index < text.length; index += 1) {
      const letter = text[index].toLowerCase();
      if (newSentence && letter.trim()) {
        snuffles.push(time);
        time += 0.07;
        newSentence = false;
      }
      if (startsSyllable(text.toLowerCase(), index)) {
        const previous = grunts.at(-1);
        time = Math.max(time, previous ? previous.at + previous.seconds : 0);
        grunts.push(gruntFor(text, index, time));
      }
      time += LETTER_SECONDS;
      letterAt.push(time);
      time += PAUSE_SECONDS[letter] ?? 0;
      newSentence ||= ".!?\n".includes(letter);
    }
    return { letterAt, grunts, snuffles, seconds: time };
  }

  // A syllable starts at the first vowel of a group. A silent "e" at the end of a word
  // does not count, unless it is the only vowel, as in "the".
  function startsSyllable(text, index) {
    const isVowel = (at) => text[at] !== undefined && text[at] in VOWELS;
    if (!isVowel(index) || isVowel(index - 1)) {
      return false;
    }
    const isLetter = (at) => /[a-z]/.test(text[at] ?? "");
    const silentE = text[index] === "e" && !isLetter(index + 1);
    if (!silentE) {
      return true;
    }
    const word = text.slice(0, index).match(/[a-z]*$/)[0];
    return ![...word].some((letter) => letter in VOWELS);
  }

  // The tune of a sentence: it wanders, falls towards a full stop and rises towards a
  // question mark.
  function gruntFor(text, index, at) {
    const end = text.slice(index).search(/[.!?\n]/);
    const last = end >= 0 && !/[aeiouy]/i.test(text.slice(index + 1, index + end).replace(/e$/i, "").slice(1));
    const asking = last && text[index + end] === "?";
    const wander = PITCH_STEPS[(text.charCodeAt(index) * 7 + index * 3) % PITCH_STEPS.length];
    const steps = asking ? 6 : last ? -5 : wander;
    return {
      at, seconds: last ? GRUNT_SECONDS * 1.4 : GRUNT_SECONDS,
      pitch: PITCH * 2 ** (steps / 12),
      bend: asking ? 1.25 : 0.82, // grunts sag a little, like a sigh
      resonance: VOWELS[text[index].toLowerCase()],
    };
  }

  // How many letters of the line have been said after so many seconds.
  function lettersSaid(text, seconds) {
    const { letterAt } = speechPlan(text);
    const next = letterAt.findIndex((at) => at > seconds);
    return next < 0 ? text.length : next;
  }

  const mouthOpen = (text, seconds) => speechPlan(text).grunts.some((grunt) => seconds >= grunt.at && seconds < grunt.at + grunt.seconds * 0.7);

  Object.assign(PocketMiner, { lettersSaid, mouthOpen, speechPlan });
})();
