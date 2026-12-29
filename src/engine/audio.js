"use strict";

(() => {
  const VOICES = 4;
  const MUSIC_VOLUME = 0.22;

  // Plain audio elements, because they also work when the page is opened as a file.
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
