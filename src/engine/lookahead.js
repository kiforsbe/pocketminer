"use strict";

// Decides when what will be wanted soon is fetched, so that none of it is in the way of what
// is wanted now: first the title picture, then the other pictures, then the sounds and the
// tunes. It only asks the other parts to fetch; it loads nothing itself and knows no files.
(() => {
  const FIRST_SOUNDS = Object.freeze(["tick", "coin", "cashRegister"]); // what a menu makes
  const ALL_REGIONS_AT = Object.freeze(["agent", "mines"]); // there he sees the others

  // `art` is createArt's, `audio` createAudio's, `languages` the codes there are. Returns a
  // function to call with the session after every picture drawn.
  function createLookAhead({ art, audio, languages }) {
    const { REGIONS_WITH_ART, fetchLanguage, picturesFor } = PocketMiner;
    let picturesAsked = ""; // the regions whose pictures have been asked for ahead
    let soundsAsked = false;
    let languagesAsked = false;

    return (session) => {
      // Settled and not ready: a title picture that never comes must not stop the rest.
      if (!art.settled("title")) {
        return;
      }
      const regions = ALL_REGIONS_AT.includes(session.screen) ? REGIONS_WITH_ART : [session.economy.region, session.demo?.economy.region].filter(Boolean);
      const key = regions.join(" ");
      if (key !== picturesAsked) {
        picturesAsked = key;
        art.preload(picturesFor(regions));
      }
      if (!soundsAsked && art.idle()) {
        soundsAsked = true;
        audio.preload(FIRST_SOUNDS);
      }
      if (session.screen === "options" && !languagesAsked) {
        languagesAsked = true; // he may be about to change
        languages.reduce((before, code) => before.then(() => fetchLanguage(code)), Promise.resolve());
      }
    };
  }

  Object.assign(PocketMiner, { createLookAhead });
})();
