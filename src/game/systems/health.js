"use strict";

// The miner's hearts. Whatever hurts him goes through `hurt`, so there is one place that knows
// about mercy: after a hit he is safe for a moment, and in the lift, in the middle of a big
// skill or once he is down nothing touches him. Without hearts he passes out, and the shift
// ends as if he had missed the lift: it costs half the bag, never the mine or the money.
//
// shift.hearts: { left, most, safe: seconds nothing can hurt him, fainting: seconds until the
// shift ends, or null }.
(() => {
  const { STEP, centreOf, effectOf } = PocketMiner;

  const SAFE_SECONDS = 1.6;
  const STUN_SECONDS = 0.35;
  const PUSH = 170; // pixels per second, away from what hit him and up
  const FAINT_SECONDS = 2.6; // time for the sad tune and the fall

  const createHearts = (economy) => {
    const most = effectOf("hearts", economy.levels.hearts);
    return { left: most, most, safe: 0, fainting: null };
  };

  const isFainting = ({ hearts }) => hearts.fainting !== null;

  // Takes a heart. `x` is where it came from, `by` what it was: "rock", "boss", "lava" or a
  // kind of monster; `push` 0 leaves him where he stands. Returns whether he felt it. Emits
  // hurt, and faint with the last heart.
  function hurt(shift, { x, by, push = PUSH }) {
    const { hearts, miner } = shift;
    if (hearts.safe > 0 || isFainting(shift) || miner.stunt || PocketMiner.inLift(shift, miner)) { // read late: lift.js comes after this file
      return false;
    }
    const at = centreOf(miner);
    hearts.safe = SAFE_SECONDS;
    miner.walker.stun = STUN_SECONDS;
    miner.walker.climbing = false;
    if (push) {
      miner.velocity.x = (Math.sign(at.x - x) || 1) * push;
      miner.velocity.y = -push;
      miner.contact.grounded = false;
    }
    if (!shift.unhurt) { // a cheat, see cheats.js
      hearts.left -= 1;
    }
    shift.emit("hurt", { ...at, by, left: hearts.left });
    if (hearts.left <= 0) {
      hearts.fainting = FAINT_SECONDS;
      miner.velocity.x = 0;
      shift.emit("faint", at);
    }
    return true;
  }

  // Gives one heart back. Returns false when none is missing.
  function heal({ hearts }) {
    if (hearts.left >= hearts.most) {
      return false;
    }
    hearts.left += 1;
    return true;
  }

  function healthSystem(shift) {
    const { hearts } = shift;
    hearts.safe = Math.max(0, hearts.safe - STEP);
    if (isFainting(shift)) {
      hearts.fainting = Math.max(0, hearts.fainting - STEP);
    }
  }

  Object.assign(PocketMiner, { FAINT_SECONDS, createHearts, heal, healthSystem, hurt, isFainting });
})();
