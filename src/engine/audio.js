"use strict";

// Plays sound effects and speech, and passes the music on to music.js.
//
// Recorded sounds use plain <audio> elements and never fetch or Web Audio buffers:
// browsers block those when the page is opened as a file. Mumbled speech is made on the
// spot with Web Audio, which needs no file. A sound that cannot play is skipped
// silently, because sound must never stop the game.
(() => {
  const { createMusic } = PocketMiner;

  // Copies of each sound, so quick repeats overlap instead of cutting each other off.
  const VOICES = 4;
  const MOST_WAIT = 3000; // milliseconds a sound fetched ahead may keep the next one waiting
  const HAVE_ENOUGH = 4; // the readyState of a sound that can be played to its end
  const SPEECH_VOLUME = 0.85; // the filters take away most of a grunt's strength

  // `sounds` maps a name to { src, volume }. Returns:
  //   settings            { sound, music }: how loud, 0 is off and 1 as they were made; whoever
  //                       owns the options sets them
  //   preload(first)      fetches the sounds ahead, one after another, those named in `first`
  //                       before the rest; a sound played before then is fetched at once.
  //                       Tunes asked for with prefetchMusic wait until this is called
  //   play(name, { rate, volume })   unknown names are ignored; rate also shifts the pitch
  //   stop(name)          cuts a long sound short
  //   playMusic(name, { rate, calm }), duckMusic(level), lengthOf(name), prefetchMusic(names)
  //                       see music.js
  //   speak(plan)         mumbles a plan from src/game/speech.js, cutting off the last one
  //   hush()              stops talking
  //   silence()           cuts off sounds and speech that have begun
  //   blocked             true while the browser refuses to play, so the game can say so
  function createAudio(sounds) {
    const pools = new Map();
    const music = createMusic();
    const settings = { sound: 1, music: 1 };
    const speech = createMumbler();
    let blocked = false;
    let mayFetchAhead = false; // see preload
    let tunesAhead = [];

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
      get blocked() { return (blocked && settings.sound > 0) || music.blocked; },
      speak: (plan) => settings.sound > 0 && speech.speak(plan, settings.sound),
      hush: speech.hush,
      // Cuts off what is sounding now. The music follows its own volume.
      silence() {
        speech.hush();
        pools.forEach(({ elements }) => elements.forEach((element) => element.pause()));
      },
      preload(first = []) {
        mayFetchAhead = true;
        music.prefetch(tunesAhead);
        const names = [...new Set([...first, ...Object.keys(sounds)])].filter((name) => sounds[name]);
        // The next one only when this one is here or cannot be had, or a while has passed.
        const next = (index) => {
          if (index >= names.length) {
            return;
          }
          const [element] = voicesFor(names[index]).elements;
          let moved = false;
          const on = () => {
            if (!moved) {
              moved = true;
              clearTimeout(patience);
              setTimeout(next, 0, index + 1);
            }
          };
          const patience = setTimeout(on, MOST_WAIT);
          if (element.readyState >= HAVE_ENOUGH) {
            on();
          } else {
            element.addEventListener?.("canplaythrough", on, { once: true });
            element.addEventListener?.("error", on, { once: true });
          }
        };
        next(0);
      },
      play(name, { rate = 1, volume = 1 } = {}) {
        if (!settings.sound || !sounds[name]) {
          return;
        }
        const pool = voicesFor(name);
        const element = pool.elements[pool.next];
        pool.next = (pool.next + 1) % VOICES;
        element.currentTime = 0;
        element.volume = Math.min(1, sounds[name].volume * volume * settings.sound);
        element.playbackRate = rate;
        start(element); // not allowed before the first key press
      },
      stop(name) {
        pools.get(name)?.elements.forEach((element) => element.pause());
      },
      playMusic(name, options) {
        music.setVolume(settings.music);
        music.play(name, options);
      },
      duckMusic: music.duck,
      prefetchMusic(names) {
        tunesAhead = names;
        if (mayFetchAhead) {
          music.prefetch(names);
        }
      },
      lengthOf: music.lengthOf,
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
      speak({ grunts, snuffles }, volume = 1) {
        try {
          wake();
          hush();
          line = context.createGain();
          line.gain.value = SPEECH_VOLUME * volume;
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
