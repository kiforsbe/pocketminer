"use strict";

// Plays sound effects and one piece of music at a time.
//
// Uses plain <audio> elements and never fetch or Web Audio buffers: browsers
// block those when the page is opened as a file. A sound that cannot play is
// skipped silently, because sound must never stop the game.
(() => {
  // Copies of each sound, so quick repeats overlap instead of cutting each other off.
  const VOICES = 4;
  const MUSIC_VOLUME = 0.22;

  // `sounds` maps a name to { src, volume }. Returns:
  //   settings            { sound, music } switches; whoever owns the options sets them
  //   preload()           makes every element now, so the first play is not late
  //   play(name, { rate, volume })   unknown names are ignored; rate also shifts the pitch
  //   playMusic(name, { rate })      `name` is the start of a file in assets/loops, null for silence
  // playMusic is meant to be called every frame: it only acts when something changed,
  // and that is also how the music starts once the browser allows it.
  function createAudio(sounds) {
    const pools = new Map();
    const music = { name: null, element: null };
    const settings = { sound: true, music: true };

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
        element.play().catch(() => {}); // not allowed before the first key press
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
          music.element.play().catch(() => {});
        } else if (!settings.music) {
          music.element.pause();
        }
      },
    };
  }

  Object.assign(PocketMiner, { createAudio });
})();
