"use strict";

// Plays the music: one tune at a time, each made of an intro, a loop and an outro.
//
// The parts follow each other to the sample, so nobody hears where a loop begins again,
// and tunes flow into each other instead of being cut off. An <audio> element can do
// neither. How the tunes get here is explained in tools/audio/pack-music.mjs.
(() => {
  const VOLUME = 0.24;
  const SOON = 0.06; // seconds between deciding and hearing, so nothing starts too late
  const QUICK_FADE = 0.9; // from one tune to the next in the menus
  // Deeper in the mine there is time: the old tune plays its outro while the new one comes in.
  const OUTRO_ALONE = 1.8;
  const SLOW_FADE = 3;
  const RATE_GLIDE = 1.2; // seconds to speed up when the siren sounds
  const MOST_TUNES = 4; // decoded tunes are large, so only the latest are kept

  // Returns:
  //   play(name, { rate, calm })  keeps this tune going; null is silence. Meant to be called
  //                   every frame: it acts only when something changed. calm changes tunes
  //                   with an outro and a long fade
  //   duck(level)     lowers the music to this part of its volume; 1 is normal
  //   setOn(on)       the switch in the options
  //   blocked         true while the browser waits for a key press or click
  function createMusic() {
    const tunes = new Map(); // name -> promise of { intro, loop, outro }
    let context = null;
    let output = null; // the volume of everything
    let wanted = null; // name of the tune that should play
    let playing = null; // the deck that is heard, see startDeck
    let on = true;
    let level = 1;

    function wake() {
      if (context) {
        return;
      }
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = on ? VOLUME * level : 0;
      output.connect(context.destination);
      const resume = () => context.state === "suspended" && !document.hidden && context.resume();
      ["keydown", "pointerdown"].forEach((type) => window.addEventListener(type, resume));
      // Nobody wants a tune from a tab he cannot see.
      document.addEventListener("visibilitychange", () => (document.hidden ? context.suspend() : context.resume()));
    }

    function load(name) {
      if (!tunes.has(name)) {
        tunes.set(name, loadScript(`assets/music/${name}.js`).then(async () => {
          const packed = PocketMiner.packedMusic[name];
          const [intro, loop, outro] = await Promise.all(["intro", "loop", "outro"].map((part) => context.decodeAudioData(toBytes(packed[part]))));
          return { intro, loop, outro };
        }));
        for (const old of [...tunes.keys()].slice(0, -MOST_TUNES)) {
          tunes.delete(old); // what is playing keeps its own buffers
        }
      }
      return tunes.get(name);
    }

    function source(buffer, gain, rate = 1) {
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = rate;
      node.connect(gain);
      return node;
    }

    // Starts intro and loop, and returns what is needed to change or stop them.
    function startDeck(name, tune, { delay = 0, fadeIn = 0.05, rate = 1 }) {
      const gain = context.createGain();
      gain.connect(output);
      const from = context.currentTime + SOON + delay;
      gain.gain.setValueAtTime(0, from);
      gain.gain.linearRampToValueAtTime(1, from + fadeIn);
      const deck = { name, tune, gain, rate, from, intro: source(tune.intro, gain, rate), loop: null, loopFrom: 0 };
      deck.intro.start(from);
      startLoop(deck, from + tune.intro.duration / rate);
      return deck;
    }

    function startLoop(deck, at) {
      deck.loop = source(deck.tune.loop, deck.gain, deck.rate);
      deck.loop.loop = true;
      deck.loop.start(at);
      deck.loopFrom = at;
    }

    function fadeOut({ gain, intro, loop }, seconds) {
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + seconds);
      intro.stop(now + seconds);
      loop.stop(now + seconds);
    }

    function playOutro({ tune, rate }) {
      const gain = context.createGain();
      gain.connect(output);
      const now = context.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + QUICK_FADE);
      gain.gain.setValueAtTime(1, now + OUTRO_ALONE);
      gain.gain.linearRampToValueAtTime(0, now + OUTRO_ALONE + SLOW_FADE);
      const node = source(tune.outro, gain, rate);
      node.start(now);
      node.stop(now + OUTRO_ALONE + SLOW_FADE);
    }

    async function change(name, { rate, calm }) {
      const tune = name ? await load(name).catch(() => null) : null;
      if (wanted !== name) {
        return; // something else is wanted by now
      }
      const old = playing;
      playing = null;
      if (old) {
        fadeOut(old, QUICK_FADE);
        if (calm && tune) {
          playOutro(old);
        }
      }
      if (tune) {
        playing = startDeck(name, tune, old && calm ? { delay: OUTRO_ALONE, fadeIn: SLOW_FADE, rate } : { fadeIn: old ? QUICK_FADE : 0.05, rate });
      }
    }

    // Changes the speed. During the intro the start of the loop has to move along.
    function setRate(deck, rate) {
      const now = context.currentTime;
      if (now >= deck.loopFrom) {
        deck.loop.playbackRate.cancelScheduledValues(now);
        deck.loop.playbackRate.setValueAtTime(deck.loop.playbackRate.value, now);
        deck.loop.playbackRate.linearRampToValueAtTime(rate, now + RATE_GLIDE);
        deck.rate = rate;
        return;
      }
      const left = (deck.loopFrom - Math.max(now, deck.from)) * deck.rate; // seconds of music
      deck.intro.playbackRate.setValueAtTime(rate, now);
      deck.rate = rate;
      deck.loop.stop();
      startLoop(deck, Math.max(now, deck.from) + left / rate);
    }

    const setVolume = () => output?.gain.setTargetAtTime(on ? VOLUME * level : 0, context.currentTime, 0.12);

    return {
      get blocked() { return on && context?.state === "suspended" && !document.hidden; },
      play(name, { rate = 1, calm = false } = {}) {
        try {
          wake();
        } catch {
          return; // no Web Audio here: a quiet game is better than none
        }
        if (wanted !== name) {
          wanted = name;
          change(name, { rate, calm });
        } else if (playing && playing.rate !== rate) {
          setRate(playing, rate);
        }
      },
      duck(part) {
        if (part !== level) {
          level = part;
          setVolume();
        }
      },
      setOn(value) {
        if (value !== on) {
          on = value;
          setVolume();
        }
      },
    };
  }

  function loadScript(address) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      Object.assign(script, { src: address, onload: resolve, onerror: reject });
      document.head.append(script);
    });
  }

  function toBytes(text) {
    const letters = atob(text);
    const bytes = new Uint8Array(letters.length);
    for (let index = 0; index < letters.length; index += 1) {
      bytes[index] = letters.charCodeAt(index);
    }
    return bytes.buffer;
  }

  Object.assign(PocketMiner, { createMusic });
})();
