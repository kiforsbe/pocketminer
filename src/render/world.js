"use strict";

// Puts the picture of the mine together: moves the camera, then draws sky,
// rock, creatures, darkness and effects from back to front.
(() => {
  const { BLOCK, SIREN_SECONDS, centreOf, createEffects, createLight, createTerrain, drawBailiff, drawDelivered, drawGrass, drawGrubs, drawHeadframe, drawLooseRocks, drawMiner, drawNuggets, drawShaft, drawSky, drawYard, lampReach } = PocketMiner;

  const LOOK_AHEAD = 46; // shows more of the side he is facing
  const LOOK_DIG = 34; // and of the direction he digs
  const FOLLOW_SPEED = 5; // share of the distance closed per second
  const SKY_HEIGHT = 230; // how far above the grass the camera may look
  const LIFT_LIGHT = 104;
  const SHAFT_LAMP_EVERY = 6; // blocks between the lamps in the shaft
  const BAILIFF_LIGHT = 64;

  function createWorldView(art) {
    const terrain = createTerrain(art);
    const light = createLight();
    const effects = createEffects();
    const camera = { x: 0, y: 0 }; // the middle of the view
    let shift = null;
    let lookX = 0;
    let time = 0;

    function moveCamera(seconds) {
      const { x, y } = centreOf(shift.miner);
      const { walker, digger } = shift.miner;
      const aimed = digger.active ? digger.aim : { x: walker.facing, y: 0 };
      const ease = 1 - Math.exp(-FOLLOW_SPEED * seconds);
      // Turning around often would make the view swing, so looking ahead is slower.
      lookX += (aimed.x * LOOK_AHEAD - lookX) * ease * 0.35;
      camera.x += (x + lookX - camera.x) * ease;
      camera.y += (y + (digger.active ? aimed.y * LOOK_DIG : 0) - camera.y) * ease * 1.3;
    }

    // Keeps the view inside the mine.
    function viewFor({ width, height }) {
      const x = Math.max(0, Math.min(shift.mine.width - width, camera.x - width / 2));
      const y = Math.max(-SKY_HEIGHT, Math.min(shift.mine.height - height, camera.y - height / 2));
      return { x: Math.round(x), y: Math.round(y), width, height };
    }

    function lightsNow() {
      const { miner, mine, lift, economy, entities } = shift;
      const at = centreOf(miner);
      const { aim, active } = miner.digger;
      const flicker = Math.sin(time * 9) * 1.5;
      const lights = [
        { x: at.x, y: at.y - 8, radius: lampReach(economy) * BLOCK * 0.92 + flicker, aimX: active ? aim.x : miner.walker.facing, aimY: active ? aim.y : 0 },
        { x: (mine.shaft.left + 1) * BLOCK, y: lift.floor - 34, radius: LIFT_LIGHT + flicker },
      ];
      for (let row = 2; row < mine.shaftBottomRow(); row += SHAFT_LAMP_EVERY) {
        lights.push({ x: (mine.shaft.left + 1) * BLOCK, y: row * BLOCK, radius: 62 });
      }
      for (const { position } of entities.with("bailiff")) {
        lights.push({ x: position.x, y: position.y, radius: BAILIFF_LIGHT });
      }
      return lights;
    }

    return {
      // Call once per simulation step, with what has just happened.
      update(session, seconds) {
        time += seconds;
        if (session.shift && session.shift !== shift) {
          shift = session.shift;
          const { x, y } = centreOf(shift.miner);
          Object.assign(camera, { x, y });
          effects.clear();
        }
        if (!session.shift) {
          shift = null;
          return;
        }
        if (session.screen === "shift" || session.screen === "demo") {
          effects.react(session.events, shift);
          effects.update(seconds);
          moveCamera(seconds);
        }
      },

      draw(context, session, seconds) {
        const { width, height } = session.picture;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.fillStyle = "#06040c";
        context.fillRect(0, 0, width, height);
        if (!shift) {
          return;
        }
        const view = viewFor({ width, height });
        session.camera = { x: view.x, y: view.y };
        const shaking = session.settings.shake && session.screen !== "pause" ? effects.shakeOffset() : { x: 0, y: 0 };
        context.save();
        context.translate(-view.x + shaking.x, -view.y + shaking.y);
        drawSky(context, art, view, time);
        drawYard(context, art, shift.mine, view);
        terrain.draw(context, shift.mine, view);
        drawGrass(context, art, shift.mine, view);
        drawHeadframe(context, art, shift.mine);
        drawShaft(context, art, shift, view);
        drawDelivered(context, art, shift);
        drawGrubs(context, art, shift);
        drawLooseRocks(context, shift);
        drawMiner(context, art, shift);
        drawNuggets(context, art, shift, time);
        effects.drawParticles(context, art);
        const danger = shift.timeLeft < SIREN_SECONDS && !shift.over ? 0.6 + Math.sin(time * 6) * 0.4 : 0;
        light.draw(context, { mine: shift.mine, view, lights: lightsNow(), danger, seconds });
        drawBailiff(context, art, shift, time);
        effects.drawTexts(context);
        context.restore();
      },
    };
  }

  Object.assign(PocketMiner, { createWorldView });
})();
