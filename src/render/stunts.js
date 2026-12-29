"use strict";

// The show around the big skills: glowing run-ups, the fiery tail of a punch, the rings
// of a shout and the sparks of the drill. Everything is drawn from the miner's `stunt`
// (see src/game/systems/stunts.js), so it always fits what really happens.
// Short bursts at the start and end are in effects.js.
(() => {
  const { centreOf, drawArrow } = PocketMiner;

  const FIRE = Object.freeze(["#ffffff", "#ffe27a", "#ff9a2e", "#e0451e", "#7a1e2e"]); // from the fist backwards
  const VOICE = Object.freeze(["#ffffff", "#9fe8ff", "#4fb0ff"]);

  // A circle of separate square pixels, `thick` pixels wide.
  function ring(context, x, y, radius, thick, colour) {
    const steps = Math.max(12, Math.ceil(radius * 6.3));
    context.fillStyle = colour;
    for (let step = 0; step < steps; step += 1) {
      const angle = (step / steps) * Math.PI * 2;
      context.fillRect(Math.round(x + Math.cos(angle) * radius), Math.round(y + Math.sin(angle) * radius), thick, thick);
    }
  }

  // Drawn behind the miner.
  function drawStuntBehind(context, { miner }, time) {
    const { stunt } = miner;
    if (!stunt || stunt.winding > 0 || (stunt.id !== "punch" && stunt.id !== "flop")) {
      return;
    }
    const { x, y } = centreOf(miner);
    const length = Math.min(110, stunt.whole - stunt.left);
    // Flames get narrower and darker towards the end of the tail, and flicker.
    for (let back = 0; back < length; back += 3) {
      const part = back / 110;
      const half = Math.round((1 - part) * 15 + Math.sin(back * 0.9 + time * 40) * 3);
      context.fillStyle = FIRE[Math.min(FIRE.length - 1, Math.floor(part * FIRE.length + 0.4))];
      const middleX = Math.round(x - stunt.dx * back);
      const middleY = Math.round(y - stunt.dy * back);
      if (stunt.dx) {
        context.fillRect(middleX - 1, middleY - half, 3, Math.max(1, half * 2));
      } else {
        context.fillRect(middleX - half, middleY - 1, Math.max(1, half * 2), 3);
      }
    }
  }

  // Drawn on top of the darkness, because all of this shines.
  function drawStuntLight(context, { miner }, time) {
    const { stunt } = miner;
    if (!stunt) {
      return;
    }
    const { x, y } = centreOf(miner);
    if (stunt.winding > 0) {
      if (stunt.id === "punch") { // where it will go
        const ahead = 34 + (Math.floor(time * 12) % 3) * 3;
        drawArrow(context, Math.round(x + stunt.dx * ahead), Math.round(y + stunt.dy * ahead), stunt.dx, stunt.dy, FIRE[1]);
      }
      // Sparks are drawn in from all around while he gathers strength.
      const colours = stunt.id === "shout" ? VOICE : FIRE;
      for (let spark = 0; spark < 14; spark += 1) {
        const near = 1 - ((time * 2.6 + spark * 0.37) % 1);
        const angle = spark * 2.4;
        const size = near > 0.5 ? 1 : 2;
        context.fillStyle = colours[spark % 3];
        context.fillRect(Math.round(x + Math.cos(angle) * near * 46), Math.round(y + Math.sin(angle) * near * 46), size, size);
      }
      return;
    }
    if (stunt.id === "shout") {
      VOICE.forEach((colour, index) => {
        const radius = stunt.radius - index * 9;
        if (radius > 4) {
          ring(context, x, y - 4, radius, 3 - index, colour);
        }
      });
    } else if (stunt.id === "drill") {
      const { aim } = miner.digger;
      for (let spark = 0; spark < 8; spark += 1) {
        const age = (time * 5 + spark * 0.29) % 1;
        const spread = Math.sin(spark * 7.1) * 16 * age;
        context.fillStyle = FIRE[Math.floor(age * 4)];
        context.fillRect(Math.round(x + aim.x * (24 - age * 14) + (aim.x ? 0 : spread) - aim.x * age * 6), Math.round(y + aim.y * (24 - age * 14) + (aim.x ? spread : 0)), 2, 2);
      }
    }
  }

  // Which sheet, frame and cell he is drawn with during a skill, or null when he has none.
  // The same shape as minerPose in characters.js returns; `turn` is -1 for head up and 1 for
  // head down, a quarter of a turn from the picture that flies to the right.
  function stuntPose({ stunt, digger }) {
    if (!stunt) {
      return null;
    }
    const cell = { width: 64, height: 64, feet: 52 };
    const flicker = Math.floor(stunt.time * 14) % 2;
    const winding = stunt.winding > 0;
    if (stunt.id === "drill") {
      const sheet = digger.aim.x ? "minerDrillSide" : digger.aim.y < 0 ? "minerDrillUp" : "minerDrillDown";
      return { ...cell, sheet, frame: flicker };
    }
    if (stunt.id === "punch") {
      return { ...cell, sheet: "minerPunch", turn: stunt.dy, frame: winding ? (stunt.time > 0.2 ? 1 : 0) : 2 + flicker };
    }
    return { ...cell, sheet: stunt.id === "flop" ? "minerFlop" : "minerShout", frame: winding ? 0 : 1 + flicker };
  }

  Object.assign(PocketMiner, { drawStuntBehind, drawStuntLight, stuntPose });
})();
