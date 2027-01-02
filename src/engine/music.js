"use strict";

// Plays the music: one tune at a time, each made of an intro, a loop and an outro.
//
// The parts follow each other to the sample, so nobody hears where a loop begins again,
// and tunes flow into each other instead of being cut off. An <audio> element can do
// neither. Web Audio needs the bytes of the files, and a page opened as a file may not
// have them: then the game is played without music.
(() => {
  const VOLUME = 0.24;
  const SOON = 0.06; // seconds between deciding and hearing, so nothing starts too late
  const QUICK_FADE = 0.9; // from one tune to the next in the menus
  // Deeper in the mine there is time: the old tune plays its outro while the new one comes in.
  const OUTRO_ALONE = 1.8;
  const SLOW_FADE = 3;
  const CROSS_FADE = 1.5; // in and out of a tune that is only its loop
  const RATE_GLIDE = 1.2; // seconds to speed up when the siren sounds
  const FIRST_RETRY = 5; // seconds until a tune that did not load is asked for again; each time twice as long
  const MOST_TUNES = 4; // decoded tunes are large, so only the latest are kept
  const MOST_FILES = 6; // tunes kept as they came, about two megabytes each

  // Returns:
  //   play(name, { rate, calm, resume, seam, loopOnly })  keeps this tune going; null is silence. Meant
  //                   to be called every frame: it acts only when something changed. calm
  //                   changes tunes with an outro and a long fade, seam does so exactly
  //                   where the loop of the old one ends, and resume goes on where the new
  //                   one was left the last time. loopOnly is for a fight: the tune fades in at
  //                   the top of its loop and later fades out of it, without intro and outro
  //   lengthOf(name)  { intro, loop } in seconds, or null before the tune was loaded once
  //   prefetch(names)  fetches tunes that may be wanted soon, without playing them
  //   duck(level)     lowers the music to this part of its volume; 1 is normal
  //   setVolume(part)  the volume in the options: 0 is off, 1 normal
  //   blocked         true while the browser waits for a key press or click
  function createMusic() {
    const tunes = new Map(); // name -> promise of { intro, loop, outro }
    let context = null;
    let output = null; // the volume of everything
    let wanted = null; // name of the tune that should play
    let playing = null; // the deck that is heard, see startDeck
    let leaving = null; // the deck before it while it still finishes its loop: { deck, outro, until }
    const lengths = new Map(); // name -> { intro, loop } in seconds
    const files = new Map(); // name -> promise of the bytes of [intro, loop, outro], the latest used last
    const places = new Map(); // name -> seconds into the loop where the tune was left
    let request = 0; // counts the changes, so that one overtaken by another while loading does nothing
    let retry = null; // { at, wait } in seconds after the wanted tune did not load
    let volume = 1; // from the options
    let level = 1;

    function wake() {
      if (context) {
        return;
      }
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = VOLUME * level * volume;
      output.connect(context.destination);
      const resume = () => context.state === "suspended" && !document.hidden && context.resume();
      ["keydown", "pointerdown"].forEach((type) => window.addEventListener(type, resume));
      // Nobody wants a tune from a tab he cannot see.
      document.addEventListener("visibilitychange", () => (document.hidden ? context.suspend() : context.resume()));
    }

    function load(name) {
      if (!tunes.has(name)) {
        // Decoding empties what it is given, so it gets a copy.
        const tune = bytesOf(name).then((parts) => Promise.all(parts.map((bytes) => context.decodeAudioData(bytes.slice(0))))).then(([intro, loop, outro]) => {
          lengths.set(name, { intro: intro.duration, loop: loop.duration });
          return { intro, loop, outro };
        });
        // So that it can be tried again, from the start: what came may be damaged.
        tune.catch(() => {
          if (tunes.get(name) === tune) {
            tunes.delete(name);
            files.delete(name);
          }
        });
        tunes.set(name, tune);
        for (const old of [...tunes.keys()].slice(0, -MOST_TUNES)) {
          tunes.delete(old); // what is playing keeps its own buffers
        }
      }
      return tunes.get(name);
    }

    async function loadFile(address) {
      const answer = await fetch(encodeURI(address));
      if (!answer.ok) {
        throw new Error(`${address}: ${answer.status}`);
      }
      return answer.arrayBuffer();
    }

    function bytesOf(name) {
      let parts = files.get(name);
      if (!parts) {
        parts = Promise.all(["intro", "loop", "outro"].map((part) => loadFile(`assets/music/${name}-${part}.mp3`)));
        parts.catch(() => files.get(name) === parts && files.delete(name)); // so that it can be tried again
      }
      files.delete(name); // and back in as the latest used
      files.set(name, parts);
      for (const old of [...files.keys()].slice(0, -MOST_FILES)) {
        files.delete(old);
      }
      return parts;
    }

    function source(buffer, gain, rate = 1) {
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = rate;
      node.connect(gain);
      return node;
    }

    // Starts intro and loop, and returns what is needed to change or stop them. `from` is when,
    // `place` where in the loop to begin instead of with the intro.
    function startDeck(name, tune, { from = context.currentTime + SOON, fadeIn = 0.05, rate = 1, place = null }) {
      const gain = context.createGain();
      gain.connect(output);
      gain.gain.setValueAtTime(0, from);
      gain.gain.linearRampToValueAtTime(1, from + fadeIn);
      const deck = { name, tune, gain, rate, from, steady: true, intro: null, loop: null, loopFrom: 0 };
      if (place === null) {
        deck.intro = source(tune.intro, gain, rate);
        deck.intro.start(from);
        startLoop(deck, from + tune.intro.duration / rate);
      } else {
        startLoop(deck, from, place);
      }
      return deck;
    }

    // loopFrom is when the loop began, or would have, had it not started in its middle.
    function startLoop(deck, at, place = 0) {
      deck.loop = source(deck.tune.loop, deck.gain, deck.rate);
      deck.loop.loop = true;
      deck.loop.start(at, place);
      deck.loopFrom = at - place / deck.rate;
    }

    function fadeOut({ gain, intro, loop }, seconds) {
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + seconds);
      intro?.stop(now + seconds);
      loop.stop(now + seconds);
    }

    // `fadeIn` 0 is for the end of a loop, from which the outro goes on without a gap.
    function playOutro({ tune, rate }, at = context.currentTime, fadeIn = QUICK_FADE) {
      const gain = context.createGain();
      gain.connect(output);
      gain.gain.setValueAtTime(fadeIn ? 0 : 1, at);
      gain.gain.linearRampToValueAtTime(1, at + fadeIn);
      gain.gain.setValueAtTime(1, at + OUTRO_ALONE);
      gain.gain.linearRampToValueAtTime(0, at + OUTRO_ALONE + SLOW_FADE);
      const node = source(tune.outro, gain, rate);
      node.start(at);
      node.stop(at + OUTRO_ALONE + SLOW_FADE);
      return node;
    }

    // When the loop that is playing now ends.
    function endOfLoop({ tune, rate, loopFrom }) {
      const length = tune.loop.duration / rate;
      const soon = context.currentTime + SOON;
      return loopFrom + Math.max(1, Math.ceil((soon - loopFrom) / length)) * length;
    }

    // Something else is wanted while the last tune is still finishing its loop.
    function hurryOut() {
      if (leaving && context.currentTime < leaving.until) {
        fadeOut(leaving.deck, QUICK_FADE);
        leaving.outro.stop(0);
      }
      leaving = null;
    }

    function rememberPlace({ name, tune, rate, loopFrom }) {
      const heard = (context.currentTime - loopFrom) * rate;
      if (heard > 0) {
        places.set(name, heard % tune.loop.duration);
      }
    }

    async function change(name, { rate, calm, resume, seam, loopOnly }) {
      request += 1;
      const mine = request;
      const tune = name ? await load(name).catch(() => null) : null;
      if (mine !== request) {
        return; // something else is wanted by now
      }
      if (name && !tune) {
        const wait = retry ? retry.wait * 2 : FIRST_RETRY;
        retry = { at: context.currentTime + wait, wait };
      } else {
        retry = null;
      }
      const old = playing;
      playing = null;
      hurryOut();
      if (tune && (loopOnly || old?.loopOnly)) {
        if (old) {
          rememberPlace(old);
          fadeOut(old, CROSS_FADE);
        }
        playing = startDeck(name, tune, { fadeIn: CROSS_FADE, rate, place: loopOnly ? 0 : resume ? places.get(name) ?? null : null });
        playing.loopOnly = Boolean(loopOnly);
        return;
      }
      if (seam && old?.steady && tune) {
        const until = endOfLoop(old);
        old.loop.stop(until);
        leaving = { deck: old, outro: playOutro(old, until, 0), until };
        places.delete(old.name);
        playing = startDeck(name, tune, { from: until + OUTRO_ALONE, fadeIn: SLOW_FADE, rate });
        return;
      }
      if (old) {
        rememberPlace(old);
        fadeOut(old, QUICK_FADE);
        if (calm && tune) {
          playOutro(old);
        }
      }
      if (tune) {
        const place = resume ? places.get(name) ?? null : null;
        const from = context.currentTime + SOON + (old && calm ? OUTRO_ALONE : 0);
        playing = startDeck(name, tune, { from, fadeIn: old && calm ? SLOW_FADE : old || place !== null ? QUICK_FADE : 0.05, rate, place });
      }
    }

    // Changes the speed. During the intro the start of the loop has to move along.
    function setRate(deck, rate) {
      const now = context.currentTime;
      if (now >= deck.loopFrom) {
        deck.loop.playbackRate.cancelScheduledValues(now);
        deck.loop.playbackRate.setValueAtTime(deck.loop.playbackRate.value, now);
        deck.loop.playbackRate.linearRampToValueAtTime(rate, now + RATE_GLIDE);
        deck.loopFrom = now - ((now - deck.loopFrom) * deck.rate) / rate; // so its place in the loop stays right
        deck.steady = false; // but only nearly, because of the glide
        deck.rate = rate;
        return;
      }
      if (!deck.intro) { // only a loop that is about to begin: its start does not move
        deck.loop.playbackRate.setValueAtTime(rate, now);
        deck.rate = rate;
        return;
      }
      const left = (deck.loopFrom - Math.max(now, deck.from)) * deck.rate; // seconds of music
      deck.intro.playbackRate.setValueAtTime(rate, now);
      deck.rate = rate;
      deck.loop.stop();
      startLoop(deck, Math.max(now, deck.from) + left / rate);
    }

    const applyVolume = () => output?.gain.setTargetAtTime(VOLUME * level * volume, context.currentTime, 0.12);

    return {
      get blocked() { return volume > 0 && context?.state === "suspended" && !document.hidden; },
      play(name, { rate = 1, calm = false, resume = false, seam = false, loopOnly = false } = {}) {
        try {
          wake();
        } catch {
          return; // no Web Audio here: a quiet game is better than none
        }
        if (wanted !== name) {
          wanted = name;
          retry = null;
          if (playing?.name === name && Boolean(playing.loopOnly) === loopOnly) {
            request += 1; // back before the other one had loaded: this one never stopped
          } else {
            change(name, { rate, calm, resume, seam, loopOnly });
          }
        } else if (retry && context.currentTime >= retry.at) {
          retry.at = Infinity; // until this attempt has ended
          change(name, { rate, loopOnly });
        } else if (playing && playing.rate !== rate && leaving && context.currentTime < leaving.until) {
          change(name, { rate, loopOnly }); // the siren: no time to finish a loop
        } else if (playing && playing.rate !== rate) {
          setRate(playing, rate);
        }
      },
      lengthOf: (name) => lengths.get(name) ?? null,
      // A page opened as a file cannot fetch at all. A tune that fails here is tried when played.
      prefetch(names) {
        if (window.location?.protocol !== "file:") {
          names.forEach((name) => bytesOf(name).catch(() => {}));
        }
      },
      duck(part) {
        if (part !== level) {
          level = part;
          applyVolume();
        }
      },
      setVolume(value) {
        if (value !== volume) {
          volume = value;
          applyVolume();
        }
      },
    };
  }

  Object.assign(PocketMiner, { createMusic });
})();
