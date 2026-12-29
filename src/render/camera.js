"use strict";

// Decides which part of the mine is in view.
//
// The view must be calm, because digging is full of small movements: a step, a
// turn, a hop, a new aim. So the miner can move freely inside a box in the middle
// of the picture without the view reacting at all. Only when he leaves the box does
// the view follow, and then it glides: its speed changes gradually, like a heavy
// camera on rails. What he aims at never moves the view.
(() => {
  const { centreOf } = PocketMiner;

  // Half the size of the calm box, in pixels. Wider than one block, and high enough
  // for a first hop (22 pixels).
  const CALM_X = 36;
  const CALM_Y = 26;
  // A critically damped spring: higher follows faster, and it never overshoots.
  const STIFFNESS = 5;
  // Walking on for a while shows more of what is ahead. Slow, so turning round for a
  // moment changes nothing.
  const LEAD_SECONDS = 1.6;
  const LEAD_PER_SPEED = 0.7; // pixels ahead for every pixel per second
  const CALM_LEAD = 12; // slower progress than this many pixels of lead, such as digging, gives none

  // Returns { position: { x, y }, follow(miner, seconds) }. The position is the middle
  // of the view in mine pixels. Make a new camera for every shift, so it starts on him.
  function createCamera(miner) {
    const position = centreOf(miner);
    const speed = { x: 0, y: 0 };
    let averageSpeed = 0;

    // Pulls one axis towards the nearest place that keeps him inside the box.
    function glide(axis, wanted, calm, seconds) {
      const target = Math.max(wanted - calm, Math.min(wanted + calm, position[axis]));
      const pull = (target - position[axis]) * STIFFNESS * STIFFNESS - speed[axis] * 2 * STIFFNESS;
      speed[axis] += pull * seconds;
      position[axis] += speed[axis] * seconds;
    }

    return {
      position,
      follow(target, seconds) {
        const { x, y } = centreOf(target);
        averageSpeed += (target.velocity.x - averageSpeed) * Math.min(1, seconds / LEAD_SECONDS);
        const lead = averageSpeed * LEAD_PER_SPEED;
        const ahead = Math.sign(lead) * Math.max(0, Math.abs(lead) - CALM_LEAD);
        glide("x", x + ahead, CALM_X, seconds);
        // Climbing a ledge moves him 16 pixels at once; stepOffset is what is still to be shown.
        glide("y", y + target.contact.stepOffset, CALM_Y, seconds);
      },
    };
  }

  // Rounds one edge of the view to whole pixels without any twitching. Returns a function
  // to call once per picture with the exact edge and the miner's exact place.
  //
  // Two things must hold: while the view follows him he stands still on the screen, so the
  // edge is rounded in step with him; and the view never steps back while it glides on.
  function createSnap() {
    let shown = null;
    let before = 0;
    return (edge, minerPlace) => {
      const inStep = Math.round(minerPlace) - Math.round(minerPlace - edge);
      const moved = edge - before;
      before = edge;
      if (shown === null || Math.abs(edge - shown) > 2) {
        shown = inStep; // a new shift, or a change too big to glide
      } else if (moved > 0) {
        shown = Math.max(shown, inStep);
      } else if (moved < 0) {
        shown = Math.min(shown, inStep);
      }
      return shown;
    };
  }

  const JUMPED = 40; // moving further than this in one step is a jump to a new place

  // The rules run 60 times a second, but many screens show 120 or 144 pictures. Without
  // help some pictures would show no movement and others a whole step, which looks like
  // stuttering. This shows everything part of the way between its last two places.
  // Use: remember(things) before each step; show(things, share), draw, restore().
  function createBetween() {
    let before = new Map();
    let moved = [];
    return {
      remember(things) {
        before = new Map(things.map(({ position }) => [position, { x: position.x, y: position.y }]));
      },
      show(things, share) {
        moved = [];
        for (const { position } of things) {
          const old = before.get(position);
          if (old && Math.hypot(position.x - old.x, position.y - old.y) < JUMPED) {
            moved.push([position, { x: position.x, y: position.y }]);
            position.x = old.x + (position.x - old.x) * share;
            position.y = old.y + (position.y - old.y) * share;
          }
        }
      },
      // Puts back the real places, so drawing never changes the game.
      restore() {
        for (const [position, real] of moved) {
          Object.assign(position, real);
        }
        moved = [];
      },
    };
  }

  Object.assign(PocketMiner, { createBetween, createCamera, createSnap });
})();
