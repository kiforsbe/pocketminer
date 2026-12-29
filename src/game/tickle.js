"use strict";

// Just for fun: whoever stands behind a counter can be poked, with a click on him or with a
// button of its own. The shopkeeper is ticklish, the estate agent sends a bill for it and the
// Bailiff is not ticklish at all, he says. Here is who feels it, for how long and what he
// says; nobody wins or loses anything by it.
(() => {
  const { shopLayout } = PocketMiner;

  const LASTS = 3.8; // seconds until he goes on with what he was saying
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
      "Fine. You win. I have never been so happy. Buy something.",
    ],
    agent: [
      "Ahem. Touching the agent: 40 euros.",
      "Touching him again: 80 euros. Plus tax.",
      "That jacket is rented, sir!",
      "Hihi. I mean: I shall inform my lawyer. He is me.",
      "Rubbing the agent brings luck. To the agent.",
      "I have added a massage to the contract. You are paying.",
    ],
    bailiff: [
      "I am NOT ticklish.",
      "Pfff. Hrm. That was a cough.",
      "Hnnngh. Section 12: no poking of officials.",
      "Hee. No. That was the chair.",
      "HA HA HA! ...You will tell nobody.",
      "I shall seize that finger.",
    ],
  });
  const WHO = Object.freeze({ shop: "mole", skills: "mole", bombs: "mole", relics: "mole", perks: "mole", agent: "agent", cleared: "bailiff" });

  // Whether the mouse, in picture pixels, is on the person behind the counter.
  function isOnTalker({ screen, picture }, { x, y }) {
    const { keeper } = shopLayout(picture.width, picture.height);
    const bottom = picture.height - BODY.counter;
    return screen in WHO && x > keeper.x + BODY.side && x < keeper.x + keeper.width - BODY.side && y > bottom - BODY.tall && y < bottom;
  }

  // Pokes whoever is there. Returns whether anybody was.
  function poke(session) {
    const who = WHO[session.screen];
    if (!who) {
      return false;
    }
    const again = session.poked?.who === who && session.time - session.poked.at < FORGETS;
    session.poked = { who, at: session.time, count: again ? session.poked.count + 1 : 1 };
    session.sounds.push(`tickle:${who}`);
    return true;
  }

  // The poke he is still busy with, { who, at, count }, or null. Choosing something else
  // makes him serious again.
  function tickled({ poked, screen, selectedAt, time }) {
    return poked && poked.who === WHO[screen] && time - poked.at < LASTS && (selectedAt ?? 0) <= poked.at ? poked : null;
  }

  // What he says because of it, or null.
  function tickleWords(session) {
    const now = tickled(session);
    return now && TICKLED[now.who][Math.min(now.count, TICKLED[now.who].length) - 1];
  }

  // How far he jerks aside at this moment, in pixels; 0 when he sits still.
  function squirm(session) {
    const now = tickled(session);
    const since = now ? session.time - now.at : Infinity;
    return since < SQUIRMS ? [0, 3, 1, -2, -3, -1][Math.floor(since / 0.05) % 6] : 0;
  }

  Object.assign(PocketMiner, { TICKLED, isOnTalker, poke, squirm, tickleWords, tickled });
})();
