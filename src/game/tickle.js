"use strict";

// Just for fun: whoever stands behind a counter can be poked, with a click on him or with a
// button of its own. The shopkeeper is ticklish, the estate agent sends a bill for it and the
// Bailiff is not ticklish at all, he says. Here is who feels it, for how long and what he
// says; nobody wins or loses anything by it. Whoever keeps going until the last line gets to
// see something, drawn in shop.js and estate.js.
(() => {
  const { shopLayout } = PocketMiner;

  const LASTS = 3.8; // seconds until he goes on with what he was saying
  const SHOW_LASTS = 5.6; // the same for the last line, when something happens as well
  const FORGETS = 9; // seconds without a poke until he starts from the first line again
  const SQUIRMS = 0.7; // seconds he cannot sit still
  const BODY = Object.freeze({ side: 22, tall: 180, counter: 34 }); // where he is hit, from his side of the room

  const TICKLED = Object.freeze({
    mole: [
      "Hee hee! Not the belly!",
      "Hoo hoo hoo! Stop it! I am a businessman!",
      "Hee! The prices do not go DOWN when you do that!",
      "Ha ha ha! My wife told you, did she?",
      "Hoo! I sneezed on the bombs once. ONCE.",
      "Please. The mouse is watching.",
      "HOO HOO HOOOO! *thud* ...I am fine. The floor caught me.",
    ],
    agent: [
      "Ahem. Touching the agent: 40 euros.",
      "Touching him again: 80 euros. Plus tax.",
      "That jacket is rented, sir!",
      "Hihi. I mean: I shall inform my lawyer. He is me.",
      "Rubbing the agent brings luck. To the agent.",
      "HAHAHA! My TOOTH! Nobody move! That is my pension!",
    ],
    bailiff: [
      "I am NOT ticklish.",
      "Pfff. Hrm. That was a cough.",
      "Hnnngh. Section 12: no poking of officials.",
      "Hee. No. That was the chair.",
      "HA HA HA! ...You will tell nobody.",
      "BWAHAHA! My hat! MY HAT! You saw nothing. NOTHING.",
    ],
  });
  const WHO = Object.freeze({ shop: "mole", skills: "mole", bombs: "mole", relics: "mole", perks: "mole", keepsakes: "mole", agent: "agent", mines: "agent", cleared: "bailiff" });

  // Whether the mouse, in picture pixels, is on the person behind the counter.
  function isOnTalker({ screen, picture }, { x, y }) {
    const { keeper } = shopLayout(picture.width, picture.height);
    const bottom = picture.height - BODY.counter;
    return screen in WHO && x > keeper.x + BODY.side && x < keeper.x + keeper.width - BODY.side && y > bottom - BODY.tall && y < bottom;
  }

  const isLast = ({ who, count }) => count === TICKLED[who].length;

  // Pokes whoever is there. Returns whether anybody was.
  function poke(session) {
    const who = WHO[session.screen];
    if (!who) {
      return false;
    }
    if (showTime(session) !== null) {
      return true; // he has enough to do
    }
    const again = session.poked?.who === who && session.time - session.poked.at < FORGETS;
    session.poked = { who, at: session.time, count: again ? (session.poked.count % TICKLED[who].length) + 1 : 1 };
    session.sounds.push(isLast(session.poked) ? `tickled:${who}` : `tickle:${who}`);
    return true;
  }

  // The poke he is still busy with, { who, at, count }, or null. Choosing something else
  // makes him serious again.
  function tickled({ poked, screen, selectedAt, time }) {
    return poked && poked.who === WHO[screen] && time - poked.at < (isLast(poked) ? SHOW_LASTS : LASTS) && (selectedAt ?? 0) <= poked.at ? poked : null;
  }

  // What he says because of it, or null.
  function tickleWords(session) {
    const now = tickled(session);
    return now && TICKLED[now.who][now.count - 1];
  }

  // Seconds since he lost control of himself, or null while he still has it.
  function showTime(session) {
    const now = tickled(session);
    return now && isLast(now) ? session.time - now.at : null;
  }

  // How far he jerks aside at this moment, in pixels; 0 when he sits still.
  function squirm(session) {
    const now = tickled(session);
    const since = now ? session.time - now.at : Infinity;
    return since < SQUIRMS ? [0, 3, 1, -2, -3, -1][Math.floor(since / 0.05) % 6] : 0;
  }

  Object.assign(PocketMiner, { TICKLED, isOnTalker, poke, showTime, squirm, talkerOn: (screen) => WHO[screen], tickleWords, tickled });
})();
