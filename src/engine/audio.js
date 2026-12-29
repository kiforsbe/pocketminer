"use strict";

// Plays sound effects and one piece of music at a time.
//
// Recorded sounds use plain <audio> elements and never fetch or Web Audio buffers:
// browsers block those when the page is opened as a file. Mumbled speech is made on the
// spot with Web Audio, which needs no file. A sound that cannot play is skipped
// silently, because sound must never stop the game.
(() => {
  // Copies of each sound, so quick repeats overlap instead of cutting each other off.
  const VOICES = 4;
  const MUSIC_VOLUME = 0.22;
  const SPEECH_VOLUME = 0.85; // the filters take away most of a grunt's strength

  // `sounds` maps a name to { src, volume }. Returns:
  //   settings            { sound, music } switches; whoever owns the options sets them
  //   preload()           makes every element now, so the first play is not late
  //   play(name, { rate, volume })   unknown names are ignored; rate also shifts the pitch
  //   playMusic(name, { rate })      `name` is the start of a file in assets/loops, null for silence
  //   speak(plan)         mumbles a plan from src/game/speech.js, cutting off the last one
  //   hush()              stops talking
  //   blocked             true while the browser refuses to play, so the game can say so
  // playMusic is meant to be called every frame: it only acts when something changed,
  // and that is also how the music starts once the browser allows it.
  function createAudio(sounds) {
    const pools = new Map();
    const music = { name: null, element: null };
    const settings = { sound: true, music: true };
    const speech = createMumbler();
    let blocked = false;

    // Browsers refuse all sound until a key press or click; gamepad buttons do not count.
    function start(element) {
      element.play().then(() => { blocked = false; }, (error) => { blocked ||= error.name === "NotAllowedError"; });
    }

    function voicesFor(name) {
      if (!pools.has(name)) {
        const elements = Array.from({ length: VOICES }, () => {
          const element = new Audio(sounds[name].src);
          element.preload = "auto";
          element.preservesPitch = false;
          return element;
        });
        pools.set(name, { elements, next: 0 });
      }
      return pools.get(name);
    }

    return {
      settings,
      get blocked() { return blocked && (settings.sound || settings.music); },
      speak: (plan) => settings.sound && speech.speak(plan),
      hush: speech.hush,
      preload: () => Object.keys(sounds).forEach(voicesFor),
      play(name, { rate = 1, volume = 1 } = {}) {
        if (!settings.sound || !sounds[name]) {
          return;
        }
        const pool = voicesFor(name);
        const element = pool.elements[pool.next];
        pool.next = (pool.next + 1) % VOICES;
        element.currentTime = 0;
        element.volume = Math.min(1, sounds[name].volume * volume);
        element.playbackRate = rate;
        start(element); // not allowed before the first key press
      },
      playMusic(name, { rate = 1 } = {}) {
        if (music.name !== name) {
          music.element?.pause();
          music.name = name;
          music.element = name ? new Audio(`assets/loops/${name}-loop.mp3`) : null;
          if (music.element) {
            music.element.loop = true;
            music.element.volume = MUSIC_VOLUME;
            music.element.preservesPitch = false;
          }
        }
        if (!music.element) {
          return;
        }
        music.element.playbackRate = rate;
        if (settings.music && music.element.paused) {
          start(music.element);
        } else if (!settings.music) {
          music.element.pause();
        }
      },
    };
  }

  // A small talking machine. Each grunt is a buzzing tone, like vocal cords, sent through
  // two filters that act as mouth and nose. A snuffle is a short puff of filtered noise.
  function createMumbler() {
    let context = null;
    let noise = null;
    let line = null; // the volume knob of the line being spoken

    function wake() {
      context ??= new AudioContext();
      context.resume(); // browsers keep it asleep until the first key press
      noise ??= makeNoise(context);
    }

    function hush() {
      if (line) {
        line.gain.setTargetAtTime(0, context.currentTime, 0.015); // a sudden stop would click
        line = null;
      }
    }

    function grunt({ at, seconds, pitch, bend, resonance }, start) {
      const throat = context.createOscillator();
      throat.type = "sawtooth";
      throat.frequency.setValueAtTime(pitch, start + at);
      throat.frequency.linearRampToValueAtTime(pitch * bend, start + at + seconds);
      const mouth = filter("bandpass", resonance, 3.5);
      const nose = filter("lowpass", 900, 0.7); // takes away the sharp, electronic edge
      const loudness = context.createGain();
      loudness.gain.setValueAtTime(0, start + at);
      loudness.gain.linearRampToValueAtTime(1, start + at + 0.018);
      loudness.gain.linearRampToValueAtTime(0, start + at + seconds);
      throat.connect(mouth).connect(nose).connect(loudness).connect(line);
      throat.start(start + at);
      throat.stop(start + at + seconds);
    }

    function snuffle(at) {
      const puff = context.createBufferSource();
      puff.buffer = noise;
      const loudness = context.createGain();
      loudness.gain.setValueAtTime(0, at);
      loudness.gain.linearRampToValueAtTime(0.35, at + 0.025);
      loudness.gain.linearRampToValueAtTime(0, at + 0.065);
      puff.connect(filter("bandpass", 1100, 2)).connect(loudness).connect(line);
      puff.start(at);
      puff.stop(at + 0.07);
    }

    function filter(type, frequency, sharpness) {
      const node = context.createBiquadFilter();
      Object.assign(node, { type });
      node.frequency.value = frequency;
      node.Q.value = sharpness;
      return node;
    }

    return {
      hush,
      speak({ grunts, snuffles }) {
        try {
          wake();
          hush();
          line = context.createGain();
          line.gain.value = SPEECH_VOLUME;
          line.connect(context.destination);
          const start = context.currentTime + 0.02;
          snuffles.forEach((at) => snuffle(start + at));
          grunts.forEach((sound) => grunt(sound, start));
        } catch {
          // No Web Audio here: he just moves his lips.
        }
      },
    };
  }

  function makeNoise(context) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate / 5), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  Object.assign(PocketMiner, { createAudio });
})();
