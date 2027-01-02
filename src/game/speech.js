"use strict";

// How characters mumble: turns a line of text into a rhythm of little grunts, in the
// tradition of old console games where nobody has a real voice.
//
// This file only plans when and how each grunt sounds. src/engine/audio.js makes the
// sound, and the shop uses the same plan to show the letters and move the mouth, so all
// three stay together.
(() => {
  // letter: seconds per letter; 0.034 is about 30 a second, brisk but readable. grunt: seconds
  // a syllable sounds, short enough to stay a mumble and long enough not to be a beep.
  // pitch: in Hz; the mole is big and slow and sits at the low end of a human voice. mouth:
  // factor on the resonances, higher in a smaller head. snuffles: draws breath through his nose.
  const VOICES = Object.freeze({
    mole: { letter: 0.034, grunt: 0.105, pitch: 115, mouth: 1, snuffles: true },
    agent: { letter: 0.025, grunt: 0.075, pitch: 205, mouth: 1.35, snuffles: false }, // he has somewhere else to be
    bailiff: { letter: 0.042, grunt: 0.12, pitch: 84, mouth: 0.8, snuffles: false }, // through his teeth
  });
  const PAUSE_SECONDS = Object.freeze({ ",": 0.1, ".": 0.24, "!": 0.24, "?": 0.24, "\n": 0.2 });
  const PITCH_STEPS = Object.freeze([-4, -2, 0, 0, 2, 3, 5]); // semitones, picked per syllable

  // The main resonance of each vowel in Hz. Mouth and nose shape "oo" and "ah"
  // differently, and this is what makes the grunts sound like words.
  const VOWELS = Object.freeze({ a: 720, e: 560, i: 430, o: 480, u: 340, y: 430, å: 500, ä: 640, ö: 500, æ: 640, ø: 500, œ: 500 });
  // The resonance of a letter that is a vowel, or undefined. "é" or "ü" sound as "e" or "u".
  const vowelOf = (letter = "") => VOWELS[letter] ?? VOWELS[letter.normalize("NFD")[0]];

  const plans = new Map(); // few lines exist, and the screens ask for one every frame

  // Returns {
  //   letterAt   when each letter has been said, in seconds
  //   grunts     [{ at, seconds, pitch in Hz, bend: pitch at the end / at the start, resonance in Hz }]
  //   snuffles   moments when he draws breath through his nose
  //   seconds    how long the whole line takes
  // }
  function speechPlan(text, voice = "mole") {
    const key = `${voice}: ${text}`;
    if (!plans.has(key)) {
      plans.set(key, makePlan(text, VOICES[voice]));
    }
    return plans.get(key);
  }

  function makePlan(text, voice) {
    const letterAt = [];
    const grunts = [];
    const snuffles = [];
    let time = 0;
    let newSentence = true;
    for (let index = 0; index < text.length; index += 1) {
      const letter = text[index].toLowerCase();
      if (newSentence && letter.trim()) {
        if (voice.snuffles) {
          snuffles.push(time);
          time += 0.07;
        }
        newSentence = false;
      }
      if (startsSyllable(text.toLowerCase(), index)) {
        const previous = grunts.at(-1);
        time = Math.max(time, previous ? previous.at + previous.seconds : 0);
        grunts.push(gruntFor(text, index, time, voice));
      }
      time += voice.letter;
      letterAt.push(time);
      time += PAUSE_SECONDS[letter] ?? 0;
      newSentence ||= ".!?\n".includes(letter);
    }
    return { letterAt, grunts, snuffles, seconds: time };
  }

  // A syllable starts at the first vowel of a group. A silent "e" at the end of a word
  // does not count, unless it is the only vowel, as in "the".
  function startsSyllable(text, index) {
    const isVowel = (at) => vowelOf(text[at]) !== undefined;
    if (!isVowel(index) || isVowel(index - 1)) {
      return false;
    }
    const isLetter = (at) => /\p{L}/u.test(text[at] ?? "");
    const silentE = PocketMiner.language().silentE && text[index] === "e" && !isLetter(index + 1);
    if (!silentE) {
      return true;
    }
    const word = text.slice(0, index).match(/\p{L}*$/u)[0];
    return ![...word].some((letter) => vowelOf(letter) !== undefined);
  }

  // The tune of a sentence: it wanders, falls towards a full stop and rises towards a
  // question mark.
  function gruntFor(text, index, at, voice) {
    const end = text.slice(index).search(/[.!?\n]/);
    const rest = text.slice(index + 1, index + end);
    const last = end >= 0 && ![...(PocketMiner.language().silentE ? rest.replace(/e$/i, "") : rest).slice(1)].some((letter) => vowelOf(letter.toLowerCase()) !== undefined);
    const asking = last && text[index + end] === "?";
    const wander = PITCH_STEPS[(text.charCodeAt(index) * 7 + index * 3) % PITCH_STEPS.length];
    const steps = asking ? 6 : last ? -5 : wander;
    return {
      at, seconds: last ? voice.grunt * 1.4 : voice.grunt,
      pitch: voice.pitch * 2 ** (steps / 12),
      bend: asking ? 1.25 : 0.82, // grunts sag a little, like a sigh
      resonance: vowelOf(text[index].toLowerCase()) * voice.mouth,
    };
  }

  // How many letters of the line have been said after so many seconds.
  function lettersSaid(text, seconds, voice) {
    const { letterAt } = speechPlan(text, voice);
    const next = letterAt.findIndex((at) => at > seconds);
    return next < 0 ? text.length : next;
  }

  const mouthOpen = (text, seconds, voice) => speechPlan(text, voice).grunts.some((grunt) => seconds >= grunt.at && seconds < grunt.at + grunt.seconds * 0.7);

  Object.assign(PocketMiner, { lettersSaid, mouthOpen, speechPlan });
})();
