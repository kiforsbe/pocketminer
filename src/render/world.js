"use strict";

// Puts the picture of the mine together: asks the camera where to look, then draws sky,
// rock, creatures, darkness and effects from back to front.
(() => {
  const { BLOCK, SIREN_SECONDS, bombLights, canSell, centreOf, createBetween, createCamera, createEffects, createLens, createLight, createSnap, createTerrain, drawBailiff, drawBosses, drawChestGlints, drawChests, drawCritters, drawDecor, drawDelivered, drawFindGlints, drawFinds, drawGhosts, drawGrass, drawGrubs, drawHeadframe, drawKevin, drawLitBombs, drawLooseRocks, drawMiner, drawMishaps, drawMonsters, drawNatureLights, drawNuggets, drawPoolFronts, drawShaft, drawSign, drawSky, drawStuntBehind, drawStuntLight, drawTraps, drawYard, lampReach, natureLights } = PocketMiner;

  const STILL_SCREENS = Object.freeze(["pause", "picture"]); // nothing shakes behind a menu
  const SKY_HEIGHT = 230; // how far above the grass the camera may look
  const LIFT_LIGHT = 104;
  const SHAFT_LAMP_EVERY = 6; // blocks between the lamps in the shaft
  const BAILIFF_LIGHT = 64;
  const FAR_AWAY = 260; // pixels; after a longer jump the view starts anew
  const BEAM_SPEED = 4; // how quickly the lamp's beam swings to a new direction, per second

  function createWorldView(art) {
    const terrain = createTerrain(art);
    const light = createLight();
    const effects = createEffects();
    const lens = createLens();
    const between = createBetween();
    let camera = null; // made anew for every shift, just like the two snaps
    let snapX = null;
    let snapY = null;
    let shift = null;
    let time = 0;
    let look = null; // what the glass bends in the picture drawn last
    let liftPlace = null; // lets the lift be drawn between two steps like everything else
    const beam = { x: 0, y: 0 }; // where the lamp shines furthest

    // Keeps the view inside the mine.
    function viewFor({ width, height }) {
      const { position, contact } = shift.miner;
      const x = Math.max(0, Math.min(shift.mine.width - width, snapX(camera.position.x - width / 2, position.x)));
      const y = Math.max(-SKY_HEIGHT, Math.min(shift.mine.height - height, snapY(camera.position.y - height / 2, position.y + contact.stepOffset)));
      return { x: Math.round(x), y: Math.round(y), width, height };
    }

    function lightsNow() {
      const { miner, mine, lift, economy, entities } = shift;
      const at = centreOf(miner);
      const lights = [
        { x: at.x, y: at.y - 8, radius: lampReach(economy) * BLOCK * 0.92, aimX: beam.x, aimY: beam.y },
        { x: (mine.shaft.left + 1) * BLOCK, y: lift.floor - 34, radius: LIFT_LIGHT },
      ];
      for (let row = 2; row < mine.shaftBottomRow(); row += SHAFT_LAMP_EVERY) {
        lights.push({ x: (mine.shaft.left + 1) * BLOCK, y: row * BLOCK, radius: 62 });
      }
      for (const { position } of entities.with("bailiff")) {
        lights.push({ x: position.x, y: position.y, radius: BAILIFF_LIGHT });
      }
      if (mine.sign) {
        lights.push({ x: mine.sign.column * BLOCK + 16, y: mine.sign.row * BLOCK + 12, radius: 48 });
      }
      return lights;
    }

    // The beam turns gradually; jumping from side to side made the whole screen blink.
    function swingBeam({ digger, walker }, seconds) {
      const wanted = digger.active ? digger.aim : { x: walker.facing, y: 0 };
      const share = Math.min(1, BEAM_SPEED * seconds);
      beam.x += (wanted.x - beam.x) * share;
      beam.y += (wanted.y - beam.y) * share;
    }

    const movingThings = () => [camera, liftPlace, ...shift.entities.with("position")];

    return {
      // Call right before each simulation step.
      beforeStep() {
        if (shift) {
          between.remember(movingThings());
        }
      },

      // Call once per simulation step, with what has just happened.
      update(session, seconds) {
        time += seconds;
        if (session.shift && session.shift !== shift) {
          shift = session.shift;
          camera = createCamera(shift.miner);
          snapX = createSnap();
          snapY = createSnap();
          const { lift } = shift;
          liftPlace = { position: { x: 0, get y() { return lift.floor; }, set y(floor) { lift.floor = floor; } } };
          effects.clear();
          lens.clear();
        }
        if (!session.shift) {
          shift = null;
          return;
        }
        // Behind the choice of a golden chest its sparks go on flying.
        if (session.screen === "shift" || session.screen === "demo" || session.screen === "chest") {
          effects.react(session.events, shift);
          effects.update(seconds);
          lens.react(session.events);
          lens.update(seconds);
          // Gliding across the whole mine would take longer than the journey.
          if (session.events.some(({ type, x, y, fromX, fromY }) => type === "teleport" && Math.hypot(x - fromX, y - fromY) > FAR_AWAY)) {
            camera = createCamera(shift.miner);
          }
          camera.follow(shift.miner, seconds);
          swingBeam(shift.miner, seconds);
        } else if (session.screen === "result") {
          lens.update(seconds); // what was bent when the shift ended must not stay so behind the pay slip
        }
      },

      // What the glass in front of the picture has to bend, for screen.show(). Belongs to the
      // last draw().
      look: () => look,

      // `share` is how far the next step has come, 0 to 1; see createBetween.
      draw(context, session, seconds, share = 1) {
        const { width, height } = session.picture;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.fillStyle = "#06040c";
        context.fillRect(0, 0, width, height);
        look = null;
        if (!shift) {
          return;
        }
        between.show(movingThings(), share);
        const view = viewFor({ width, height });
        session.camera = { x: view.x, y: view.y };
        const shaking = session.settings.shake && !STILL_SCREENS.includes(session.screen) ? effects.shakeOffset() : { x: 0, y: 0 };
        look = lens.look(shift, { ...view, x: view.x - shaking.x, y: view.y - shaking.y });
        context.save();
        context.translate(-view.x + shaking.x, -view.y + shaking.y);
        drawSky(context, art, view, time, shift.mine.region);
        drawYard(context, art, shift.mine, view, canSell(shift.economy));
        terrain.draw(context, shift.mine, view);
        drawGrass(context, art, shift.mine, view);
        drawDecor(context, art, shift.mine, view, time);
        drawFinds(context, art, shift.mine, view);
        drawTraps(context, art, shift, view);
        drawHeadframe(context, art, shift.mine);
        drawShaft(context, art, shift, view);
        drawSign(context, art, shift, time);
        drawDelivered(context, art, shift);
        drawChests(context, art, shift);
        drawCritters(context, art, shift, view);
        drawGrubs(context, art, shift);
        drawMonsters(context, art, shift);
        drawBosses(context, art, shift, time);
        drawLitBombs(context, art, shift, time);
        drawLooseRocks(context, shift);
        drawStuntBehind(context, shift, time);
        drawMiner(context, art, shift);
        drawMishaps(context, art, shift, time);
        drawPoolFronts(context, art, shift.mine, view, time);
        drawNuggets(context, art, shift, time);
        drawKevin(context, art, shift, time);
        effects.drawParticles(context, art);
        const danger = shift.timeLeft < SIREN_SECONDS && !shift.over ? 0.6 + Math.sin(time * 6) * 0.4 : 0;
        light.draw(context, { mine: shift.mine, view, lights: [...lightsNow(), ...bombLights(shift), ...effects.blastLights(), ...natureLights(shift.mine, view)], danger, seconds });
        drawNatureLights(context, shift, view, time);
        effects.drawBlasts(context, art);
        drawChestGlints(context, shift, time);
        drawFindGlints(context, shift.mine, view, time);
        drawGhosts(context, art, shift);
        drawStuntLight(context, shift, time);
        drawBailiff(context, art, shift, time);
        effects.drawTexts(context);
        context.restore();
        between.restore();
      },
    };
  }

  Object.assign(PocketMiner, { createWorldView });
})();
