"use strict";

// Gary and his family: one giant grub in a lair in every layer. Beating one gives
// diamonds, which unlock the big skills, and the first time surely a gold tooth (see ../luck.js). Where the lairs are is decided in generate.js.
//
// A boss sleeps until somebody comes in. Then it does the same three things over and
// over, each easy to read: it walks at him, crouches, and leaps. After a leap it is dizzy
// for a moment and takes double damage. Walking
// into one only shoves him back; being under a leap costs a heart. Both shake loose a few
// nuggets, which lie around and can be picked up again.
(() => {
  const { BLOCK, GRAVITY, LAYERS, LAYER_ORES, STEP, bagCount, centreOf, digPower, dropBossChest, dropNugget, hurt, moveSideways, moveVertically, bossToothChance, maybeTooth } = PocketMiner;

  const NAMES = Object.freeze(["Gary", "Gary's Dad", "Gary's Mum", "Grandma Gary"]);
  const SIZE = Object.freeze({ width: 93, height: 66 }); // about three blocks wide: he should gulp
  const TOUGHNESS = 26; // swings of a pick that breaks this layer in one blow
  const WAKES_AT = 6.5 * BLOCK;
  const GIVES_UP_AT = 15 * BLOCK; // then it goes back to sleep and feels better at once
  const WALK_SPEED = 46;
  const WALK_SECONDS = 1.5;
  const CROUCH_SECONDS = 0.55; // the warning before a leap
  const LEAP = Object.freeze({ up: 330, least: 70, most: 190 }); // pixels per second
  const DIZZY_SECONDS = 1.3;
  const DIZZY_DAMAGE = 2;
  const SHAKE_REACH = 118; // pixels from where it lands
  const STUN_SECONDS = 0.4;
  const SHAKEN_LOOSE = 3; // nuggets
  const PUSH = 190;
  const TOUCH_AGAIN = 1.2; // seconds before it can hurt again
  const PICK_REACH = 26; // the same as for grubs and chests
  const NUGGETS = 16;
  const FIRST_DIAMONDS = 2; // one more in each deeper layer

  // Puts every boss that is still alive into the shift. Its component:
  //   { lair, name, layer, mood: "asleep", "walking", "crouching", "leaping" or "dizzy",
  //     moodLeft: seconds, health, most, flash: 1 when just hit down to 0,
  //     facing, walked: pixels, untilTouch: seconds }
  function spawnBosses({ mine, entities }) {
    for (const lair of mine.lairs) {
      if (!lair.beaten) {
        const most = LAYERS[lair.layer].toughness * mine.hardness * TOUGHNESS;
        entities.add({
          position: { x: (lair.column + 0.5) * BLOCK - SIZE.width / 2, y: (lair.row + 1) * BLOCK - SIZE.height },
          size: { ...SIZE },
          velocity: { x: 0, y: 0 },
          contact: { grounded: true, climbsLedges: true, stepOffset: 0, sinceGround: 0 },
          boss: { lair, name: NAMES[lair.layer], layer: lair.layer, mood: "asleep", moodLeft: 0, health: most, most, flash: 0, facing: -1, walked: 0, untilTouch: 0 },
        });
      }
    }
  }

  function feel(boss, mood, seconds = 0) {
    boss.mood = mood;
    boss.moodLeft = seconds;
  }

  // Emits bossWake, bossLeap, bossLand and bossBump.
  function bossSystem(shift) {
    for (const entity of shift.entities.with("boss")) {
      const { boss, velocity, contact } = entity;
      boss.flash = Math.max(0, boss.flash - STEP * 5);
      boss.untilTouch = Math.max(0, boss.untilTouch - STEP);
      boss.moodLeft -= STEP;
      contact.stepOffset *= 0.8;
      const { x, y } = centreOf(entity);
      const him = centreOf(shift.miner);
      const [dx, dy] = [him.x - x, him.y - y];
      if (boss.mood !== "asleep" && Math.hypot(dx, dy) > GIVES_UP_AT) {
        boss.health = boss.most;
        feel(boss, "asleep");
      }
      MOODS[boss.mood](shift, entity, dx, dy);
      velocity.y += GRAVITY * 0.7 * STEP;
      moveSideways(shift.mine, entity, velocity.x * STEP);
      moveVertically(shift.mine, entity, Math.min(7, velocity.y * STEP));
      if (boss.mood !== "asleep" && boss.mood !== "dizzy") {
        touch(shift, entity);
      }
    }
  }

  // What it does in each mood, with the way to the miner in pixels.
  const MOODS = {
    asleep(shift, { boss, velocity, position }, dx, dy) {
      velocity.x = 0;
      if (Math.abs(dx) < WAKES_AT && Math.abs(dy) < 3 * BLOCK) {
        boss.facing = Math.sign(dx) || 1;
        feel(boss, "walking", 1);
        shift.emit("bossWake", { x: position.x + SIZE.width / 2, y: position.y, name: boss.name });
      }
    },
    walking(shift, { boss, velocity }, dx) {
      boss.facing = Math.abs(dx) > 6 ? Math.sign(dx) : boss.facing;
      velocity.x = boss.facing * WALK_SPEED;
      boss.walked += WALK_SPEED * STEP;
      if (boss.moodLeft <= 0) {
        feel(boss, "crouching", CROUCH_SECONDS);
      }
    },
    crouching(shift, { boss, velocity, position }, dx) {
      velocity.x = 0;
      if (boss.moodLeft <= 0) {
        boss.facing = Math.sign(dx) || boss.facing;
        velocity.x = boss.facing * Math.max(LEAP.least, Math.min(LEAP.most, Math.abs(dx) * 1.3));
        velocity.y = -LEAP.up;
        feel(boss, "leaping", 0.1); // at least this long, so it does not land before it left
        shift.emit("bossLeap", { x: position.x + SIZE.width / 2, y: position.y });
      }
    },
    leaping(shift, { boss, velocity, position, contact }) {
      if (contact.grounded && boss.moodLeft <= 0) {
        velocity.x = 0;
        feel(boss, "dizzy", DIZZY_SECONDS);
        const at = { x: position.x + SIZE.width / 2, y: position.y + SIZE.height };
        shift.emit("bossLand", at);
        const { miner } = shift;
        const near = Math.abs(centreOf(miner).x - at.x) < SHAKE_REACH && Math.abs(miner.position.y + miner.size.height - at.y) < BLOCK;
        if (near && miner.contact.grounded) { // whoever jumps in time feels nothing
          miner.walker.stun = STUN_SECONDS;
        }
      }
    },
    dizzy(shift, { boss, velocity }) {
      velocity.x = 0;
      if (boss.moodLeft <= 0) {
        feel(boss, "walking", WALK_SECONDS);
      }
    },
  };

  // Running into him pushes him away and shakes some ore out of his bag. A miner in the
  // middle of a punch or flop is the one who does the hitting.
  function touch(shift, { boss, position, size }) {
    const { miner } = shift;
    const apart = miner.position.x > position.x + size.width - 6 || miner.position.x + miner.size.width < position.x + 6
      || miner.position.y > position.y + size.height || miner.position.y + miner.size.height < position.y + 6;
    if (apart || boss.untilTouch > 0 || miner.stunt) {
      return;
    }
    boss.untilTouch = TOUCH_AGAIN;
    const from = position.x + size.width / 2;
    if (boss.mood !== "leaping") { // the leap has a warning, so only the leap costs a heart
      miner.walker.stun = STUN_SECONDS;
      miner.walker.climbing = false;
      miner.velocity.x = (Math.sign(centreOf(miner).x - from) || 1) * PUSH;
      miner.velocity.y = -PUSH;
      miner.contact.grounded = false;
    } else if (!hurt(shift, { x: from, by: "boss", push: PUSH })) {
      return;
    }
    const { x, y } = centreOf(miner);
    let lost = 0;
    while (lost < SHAKEN_LOOSE && bagCount(miner.bag) > 0) {
      const ore = Object.keys(miner.bag).find((candidate) => miner.bag[candidate] > 0);
      miner.bag[ore] -= 1;
      dropNugget(shift, ore, x, y - 10);
      lost += 1;
    }
    shift.emit("bossBump", { x, y, lost });
  }

  // Takes `power` off its health, twice that while it is dizzy. Waking up is part of it:
  // nobody sleeps through a pick. Emits bossHit or bossDown.
  function strikeBoss(shift, entity, power) {
    const { boss } = entity;
    const at = centreOf(entity);
    const weak = boss.mood === "dizzy";
    boss.health -= power * (weak ? DIZZY_DAMAGE : 1);
    boss.flash = 1;
    if (boss.mood === "asleep") {
      feel(boss, "walking", WALK_SECONDS);
      shift.emit("bossWake", { ...at, name: boss.name });
    }
    if (boss.health > 0) {
      shift.emit("bossHit", { ...at, weak });
      return;
    }
    shift.entities.remove(entity);
    boss.lair.beaten = true;
    const diamonds = FIRST_DIAMONDS + boss.layer;
    shift.economy.diamonds += diamonds;
    const { good, medium } = LAYER_ORES[boss.layer];
    for (let index = 0; index < NUGGETS; index += 1) {
      dropNugget(shift, index % 2 ? good : medium, at.x + shift.random.between(-20, 20), at.y);
    }
    dropBossChest(shift, at.x, at.y);
    shift.emit("bossDown", { ...at, diamonds, name: boss.name });
    maybeTooth(shift, bossToothChance(shift.economy.bossKills[boss.layer]), at);
    shift.economy.bossKills[boss.layer] += 1;
  }

  // A swing of the pick at a boss within reach. Returns whether there was one.
  function hitBoss(shift, { position, size, digger }) {
    const reachX = digger.aim.x * PICK_REACH;
    const reachY = digger.aim.y * PICK_REACH;
    const struck = shift.entities.with("boss").find((other) => other.position.x < position.x + size.width + Math.max(0, reachX)
      && other.position.x + other.size.width > position.x + Math.min(0, reachX)
      && other.position.y < position.y + size.height + Math.max(0, reachY)
      && other.position.y + other.size.height > position.y + Math.min(0, reachY));
    if (struck) {
      strikeBoss(shift, struck, digPower(shift.economy));
    }
    return Boolean(struck);
  }

  Object.assign(PocketMiner, { bossSystem, hitBoss, spawnBosses, strikeBoss });
})();
