"use strict";

// The inhabitants who mind that he is digging. Every one is easy to read and has an answer:
//
//   hatSlug      hangs from the ceiling and drops onto his head. It only slows him down, until
//                it is shaken off by jumping or has had enough.
//   pickpocket   a rat that runs at him, takes some ore and runs off. Whoever catches it gets
//                all of it back and more; whoever does not has lost it.
//   rudeFlower   spits seeds along its tunnel, after a deep breath. The pick swats them away.
//   notAChest    looks almost like a wooden chest, bites, and hops after him for a while.
//   previousOwner  a ghost. It is shy: it only comes nearer while he looks the other way, and
//                no pick can hit it. A shout or a bomb sends it off for good.
//
// They live for one shift. Component `monster`: { kind, layer, mood, moodLeft: seconds, facing,
// walked: pixels, age, health: blows, flash: 1 when just hit, down to 0, loot: [ore, ...] }.
// Their dice are their own (`shift.monsterRandom`), so they never change what the rules throw.
(() => {
  const { BLOCK, GRAVITY, LAYERS, LAYER_ORES, QUARTER, STEP, bagCount, centreOf, createRandom, dropNugget, hurt, isFainting, moveSideways, moveVertically, tryLuck } = PocketMiner;

  const KINDS = Object.freeze({
    hatSlug: { width: 16, height: 14, health: 1, drops: 1 },
    pickpocket: { width: 22, height: 16, health: 1, drops: 1 },
    rudeFlower: { width: 18, height: 30, health: 2, drops: 3 },
    notAChest: { width: 26, height: 20, health: 4, drops: 6 },
    previousOwner: { width: 22, height: 34, health: Infinity, drops: 4 },
  });
  // What lives in each layer; naming one twice makes it twice as common.
  const HOMES = Object.freeze([
    ["hatSlug", "hatSlug", "pickpocket", "pickpocket", "rudeFlower", "notAChest"],
    ["hatSlug", "pickpocket", "rudeFlower", "rudeFlower", "notAChest"],
    ["hatSlug", "pickpocket", "rudeFlower", "notAChest", "previousOwner"],
    ["pickpocket", "rudeFlower", "notAChest", "previousOwner", "previousOwner"],
  ]);
  const IN_LAYER = Object.freeze([14, 16, 16, 16]);
  const APART = 5; // blocks between two of them
  const NEAR_SHAFT = 6; // blocks around the lift where nobody bothers him
  const AWAKE_RANGE = 20 * BLOCK; // further away nobody sees them, so they rest
  const PICK_REACH = 26; // the same as for grubs and chests

  const SLUG = Object.freeze({ aside: 13, drop: 6 * BLOCK, sits: 9, jumps: 3, drag: Object.freeze({ speed: 0.55, jump: 0.8 }) });
  const RAT = Object.freeze({ sees: 6 * BLOCK, strolls: 26, attacks: 122, flees: 116, takes: 6, share: 0.3, digsInAfter: 8, bonus: 0.5 });
  const FLOWER = Object.freeze({ sees: 9 * BLOCK, breath: 0.65, rests: 1.5, seed: 165, mouth: 24 }); // mouth: pixels above the ground
  const CHEST = Object.freeze({ notices: 30, opens: 0.28, chases: 7, hopEvery: 0.75, along: 95, up: 190 });
  const OWNER = Object.freeze({ sees: 11 * BLOCK, least: 26, most: 62, gathers: 9, retreats: 5, away: 80 });

  // Nobody meets a monster in his very first shift; he has enough to learn.
  const isBeginner = ({ minesSold, shiftsWorked }) => minesSold === 0 && shiftsWorked === 0;

  function spawnMonsters(shift, seed) {
    const random = createRandom(seed * 53 + 911);
    shift.monsterRandom = random;
    shift.hat = null; // the slug he is wearing
    if (isBeginner(shift.economy)) {
      return;
    }
    const { mine } = shift;
    const [floors, ceilings] = openPlaces(mine);
    const homes = [];
    LAYERS.forEach((_, layer) => {
      for (let count = 0; count < IN_LAYER[layer]; count += 1) {
        const kind = random.pick(HOMES[layer]);
        const places = (kind === "hatSlug" ? ceilings : floors)[layer];
        const spot = places.length ? random.pick(places) : null;
        if (spot && homes.every(({ column, row }) => Math.hypot(column - spot.column, row - spot.row) > APART)) {
          homes.push(spot);
          const { height } = KINDS[kind];
          addMonster(shift, kind, spot.column * BLOCK + BLOCK / 2, kind === "hatSlug" ? spot.row * BLOCK + height : (spot.row + 1) * BLOCK, layer);
        }
      }
    });
  }

  // The open blocks of each layer with whole ground below, and those with whole rock above
  // and room to fall. His own tunnels count too.
  function openPlaces(mine) {
    const [floors, ceilings] = [LAYERS.map(() => []), LAYERS.map(() => [])];
    const chests = new Set(mine.chests.map(({ column, row }) => mine.indexOf(column, row)));
    // Nobody stands in front of a trap: it has to be seen.
    const traps = new Set(mine.traps.flatMap(({ column, row }) => [-1, 0, 1].map((x) => mine.indexOf(column + x, row))));
    const lairs = new Set(mine.lairs.flatMap(({ room }) => room));
    const { left, width } = mine.shaft;
    for (let row = 5; row < mine.rows - 2; row += 1) {
      for (let column = 2; column < mine.columns - 2; column += 1) {
        const index = mine.indexOf(column, row);
        if (mine.quarters[index] !== 0 || chests.has(index) || lairs.has(index) || mine.ladders[index] || (column > left - NEAR_SHAFT && column < left + width + NEAR_SHAFT)) {
          continue;
        }
        const layer = mine.rocks[index];
        if (mine.quarters[index + mine.columns] === 15 && !traps.has(index)) {
          floors[layer].push({ column, row });
        }
        if (mine.quarters[index - mine.columns] === 15) {
          ceilings[layer].push({ column, row });
        }
      }
    }
    return [floors, ceilings];
  }

  // x is the middle and y the feet, in pixels.
  function addMonster({ entities, monsterRandom }, kind, x, y, layer = 0) {
    const { width, height, health } = KINDS[kind];
    return entities.add({
      position: { x: x - width / 2, y: y - height }, size: { width, height }, velocity: { x: 0, y: 0 },
      contact: { grounded: true, climbsLedges: true, stepOffset: 0, sinceGround: 0 },
      monster: { kind, layer, mood: "calm", moodLeft: monsterRandom.between(0.5, 2), facing: monsterRandom.pick([-1, 1]), walked: 0, age: monsterRandom.between(0, 5), health, flash: 0, loot: [] },
    });
  }

  const feel = (monster, mood, seconds = 0) => Object.assign(monster, { mood, moodLeft: seconds });

  function monsterSystem(shift) {
    const him = centreOf(shift.miner);
    for (const entity of shift.entities.with("monster")) {
      const at = centreOf(entity);
      const [dx, dy] = [him.x - at.x, him.y - at.y];
      const { monster } = entity;
      monster.flash = Math.max(0, monster.flash - STEP * 5);
      if (shift.hat !== entity && (Math.abs(dx) > AWAKE_RANGE || Math.abs(dy) > AWAKE_RANGE)) {
        continue;
      }
      monster.age += STEP;
      monster.moodLeft -= STEP;
      entity.contact.stepOffset *= 0.8;
      LIVES[monster.kind](shift, entity, dx, dy);
    }
    moveSeeds(shift);
  }

  function fallAndWalk({ mine }, entity, speed) {
    const { position, velocity, monster } = entity;
    velocity.y = Math.min(400, velocity.y + GRAVITY * STEP);
    velocity.x = speed;
    const before = position.x;
    moveSideways(mine, entity, speed * STEP);
    moveVertically(mine, entity, velocity.y * STEP);
    monster.walked += Math.abs(position.x - before);
    return Math.abs(position.x - before) > Math.abs(speed * STEP) / 3; // false when something is in the way
  }

  // Whether there is ground one step further on; nobody but him walks off an edge.
  function groundAhead({ mine }, { position, size, monster }) {
    const front = monster.facing > 0 ? position.x + size.width + 2 : position.x - 2;
    const feet = position.y + size.height;
    return [2, 2 + QUARTER].some((below) => mine.isSolid(Math.floor(front / QUARTER), Math.floor((feet + below) / QUARTER)));
  }

  // Walks on and turns round at walls and edges. In the air it only falls.
  function patrol(shift, entity, speed) {
    const { contact, monster } = entity;
    const edge = contact.grounded && !groundAhead(shift, entity);
    const gotOn = fallAndWalk(shift, entity, edge ? 0 : monster.facing * speed);
    if (speed > 0 && (edge || !gotOn)) {
      monster.facing *= -1;
    }
  }

  const touching = ({ position, size }, other) => other.position.x < position.x + size.width && other.position.x + other.size.width > position.x
    && other.position.y < position.y + size.height && other.position.y + other.size.height > position.y;

  // Whether nothing but air lies between two points at the same height.
  function clearLine({ mine }, fromX, toX, y) {
    const qy = Math.floor(y / QUARTER);
    for (let qx = Math.floor(Math.min(fromX, toX) / QUARTER); qx <= Math.floor(Math.max(fromX, toX) / QUARTER); qx += 1) {
      if (mine.isSolid(qx, qy)) {
        return false;
      }
    }
    return true;
  }

  const LIVES = {
    hatSlug(shift, entity, dx, dy) {
      const { monster, position, size, velocity } = entity;
      const { miner, mine } = shift;
      if (monster.mood === "worn") {
        wearHat(shift, entity);
        return;
      }
      if (monster.mood === "falling") {
        velocity.y = Math.min(300, velocity.y + GRAVITY * 0.7 * STEP);
        moveVertically(mine, entity, velocity.y * STEP);
        if (!shift.hat && touching(entity, miner) && !isFainting(shift)) {
          shift.hat = entity;
          shift.hatJumps = 0;
          feel(monster, "worn", SLUG.sits);
          shift.emit("hatOn", centreOf(miner));
        } else if (entity.contact.grounded) {
          feel(monster, "sulking");
          shift.emit("splat", { x: position.x + size.width / 2, y: position.y + size.height });
        }
        return;
      }
      if (monster.mood === "sulking") { // it missed, and pretends nothing happened
        fallAndWalk(shift, entity, 0);
        return;
      }
      const roof = mine.isSolid(Math.floor((position.x + size.width / 2) / QUARTER), Math.floor((position.y - 3) / QUARTER));
      const below = Math.abs(dx) < SLUG.aside && dy > 0 && dy < SLUG.drop;
      if (!roof || below) {
        feel(monster, "falling");
        entity.contact.grounded = false;
        shift.emit("slugDrops", centreOf(entity));
      }
    },
    pickpocket(shift, entity, dx, dy) {
      const { monster } = entity;
      const { miner } = shift;
      if (monster.mood === "fleeing") {
        patrol(shift, entity, RAT.flees); // cornered, it turns round and tries to slip past
        if (monster.moodLeft <= 0) { // it has dug itself in, with everything
          shift.entities.remove(entity);
          shift.emit("ratGone", { ...centreOf(entity), count: monster.loot.length });
        }
        return;
      }
      const sees = Math.abs(dx) < RAT.sees && Math.abs(dy) < BLOCK && bagCount(miner.bag) > 0 && !isFainting(shift);
      if (sees && monster.mood !== "running") {
        feel(monster, "running", 0.35); // it needs a moment to believe its luck
        shift.emit("ratSees", centreOf(entity));
      } else if (!sees && monster.mood === "running") {
        feel(monster, "calm", 1);
      }
      if (monster.mood === "running") {
        monster.facing = Math.sign(dx) || monster.facing;
        fallAndWalk(shift, entity, monster.moodLeft > 0 ? 0 : monster.facing * RAT.attacks);
        if (touching(entity, miner) && !PocketMiner.inLift(shift, miner)) {
          robHim(shift, entity, dx);
        }
        return;
      }
      if (monster.moodLeft <= 0) {
        feel(monster, monster.mood === "calm" ? "sniffing" : "calm", shift.monsterRandom.between(1, 3));
      }
      patrol(shift, entity, monster.mood === "calm" ? RAT.strolls : 0);
    },
    rudeFlower(shift, entity, dx, dy) {
      const { monster, position, size } = entity;
      fallAndWalk(shift, entity, 0);
      const mouthY = position.y + size.height - FLOWER.mouth;
      const x = position.x + size.width / 2;
      const sees = Math.abs(dx) < FLOWER.sees && Math.abs(dy) < 22 && !isFainting(shift) && clearLine(shift, x, x + dx, mouthY);
      if (monster.mood === "breathing") {
        if (monster.moodLeft <= 0) {
          feel(monster, "spitting", 0.3);
          const mouth = { x: x + monster.facing * 12, y: mouthY };
          shift.entities.add({ position: mouth, seed: { speed: monster.facing * FLOWER.seed, age: 0 } });
          shift.emit("spit", mouth);
        }
      } else if (monster.mood === "spitting") {
        if (monster.moodLeft <= 0) {
          feel(monster, "calm", FLOWER.rests);
        }
      } else if (sees) {
        monster.facing = Math.sign(dx) || monster.facing;
        if (monster.moodLeft <= 0) {
          feel(monster, "breathing", FLOWER.breath);
          shift.emit("deepBreath", { x, y: mouthY });
        }
      }
    },
    notAChest(shift, entity, dx, dy) {
      const { monster, velocity, contact } = entity;
      const { miner } = shift;
      const near = Math.abs(dx) < CHEST.notices && Math.abs(dy) < BLOCK && !isFainting(shift);
      if (monster.mood === "calm" || monster.mood === "peeking") {
        fallAndWalk(shift, entity, 0);
        if (near) {
          wakeChest(shift, entity);
        } else if (monster.moodLeft <= 0) {
          feel(monster, monster.mood === "calm" ? "peeking" : "calm", monster.mood === "calm" ? 0.4 : shift.monsterRandom.between(3, 6));
        }
        return;
      }
      if (monster.mood === "opening") {
        fallAndWalk(shift, entity, 0);
        if (monster.moodLeft <= 0) {
          feel(monster, "hopping", CHEST.chases);
          monster.untilHop = 0;
        }
        return;
      }
      if (contact.grounded) {
        velocity.x = 0;
        monster.untilHop -= STEP;
        if (monster.moodLeft <= 0 || isFainting(shift)) {
          feel(monster, "calm", 4); // a chest. Just a chest. Nothing to see here.
          return;
        }
        if (monster.untilHop <= 0) {
          monster.untilHop = CHEST.hopEvery;
          monster.facing = Math.sign(dx) || monster.facing;
          velocity.x = monster.facing * CHEST.along;
          velocity.y = -CHEST.up;
          contact.grounded = false;
          shift.emit("chestHops", centreOf(entity));
        }
      }
      velocity.y = Math.min(400, velocity.y + GRAVITY * 0.8 * STEP);
      moveSideways(shift.mine, entity, velocity.x * STEP);
      moveVertically(shift.mine, entity, velocity.y * STEP);
      if (touching(entity, miner) && hurt(shift, { x: centreOf(entity).x, by: monster.kind })) {
        monster.bitten = monster.age; // it chews for a moment
        shift.emit("bite", centreOf(entity));
      }
    },
    previousOwner(shift, entity, dx, dy) {
      const { monster, position } = entity;
      const { miner } = shift;
      const distance = Math.hypot(dx, dy) || 1;
      const drift = (speed) => {
        position.x += (dx / distance) * speed * STEP;
        position.y += (dy / distance) * speed * STEP;
      };
      monster.facing = Math.sign(dx) || monster.facing;
      if (monster.mood === "pleased") { // it got him, giggles and keeps its distance
        drift(-OWNER.away);
        if (monster.moodLeft <= 0) {
          feel(monster, "shy");
        }
        return;
      }
      if (distance > OWNER.sees || isFainting(shift) || PocketMiner.inLift(shift, miner)) {
        feel(monster, "calm");
        return;
      }
      const watched = miner.walker.facing === -Math.sign(dx || 1); // dx points from it to him
      if (watched) {
        monster.speed = OWNER.least;
        monster.mood = "shy";
        return;
      }
      if (monster.mood !== "haunting") {
        feel(monster, "haunting");
        shift.emit("haunts", centreOf(entity));
      }
      monster.speed = Math.min(OWNER.most, (monster.speed ?? OWNER.least) + OWNER.gathers * STEP);
      drift(monster.speed);
      if (touching(entity, miner) && hurt(shift, { x: centreOf(entity).x, by: monster.kind })) {
        feel(monster, "pleased", OWNER.retreats);
        shift.emit("boo", centreOf(entity));
      }
    },
  };

  // It rides on his helmet and slows him down. Three jumps are too much for its stomach.
  function wearHat(shift, entity) {
    const { miner, events } = shift;
    const { monster, position, size, velocity } = entity;
    position.x = miner.position.x + miner.size.width / 2 - size.width / 2;
    position.y = miner.position.y - size.height + 1;
    monster.facing = miner.walker.facing;
    shift.hatJumps += events.filter(({ type }) => type === "jump" || type === "boing").length;
    const shaken = shift.hatJumps >= SLUG.jumps;
    if (!shaken && monster.moodLeft > 0 && !isFainting(shift)) {
      return;
    }
    shift.hat = null;
    shift.emit("hatOff", { ...centreOf(entity), shaken });
    if (shaken) {
      strikeMonster(shift, entity, Infinity);
    } else {
      velocity.y = 0;
      feel(monster, "sulking");
    }
  }

  // What the slug on his head leaves of his speed and his jumps, as factors.
  const NO_DRAG = Object.freeze({ speed: 1, jump: 1 });
  const hatDrag = ({ hat }) => (hat ? SLUG.drag : NO_DRAG);

  function robHim(shift, { monster, position }, dx) {
    const { bag } = shift.miner;
    const wanted = Math.min(bagCount(bag), Math.max(RAT.takes, Math.ceil(bagCount(bag) * RAT.share)));
    while (monster.loot.length < wanted) {
      const ore = Object.keys(bag).find((candidate) => bag[candidate] > 0);
      bag[ore] -= 1;
      monster.loot.push(ore);
    }
    monster.facing = -Math.sign(dx) || 1;
    feel(monster, "fleeing", RAT.digsInAfter);
    shift.emit("robbed", { x: position.x, y: position.y, count: monster.loot.length });
  }

  function wakeChest(shift, entity) {
    feel(entity.monster, "opening", CHEST.opens);
    shift.emit("chestWakes", centreOf(entity));
  }

  // Seeds fly straight, until they meet rock or him. Whoever is swinging his pick at one swats
  // it: waiting for the very moment of a blow would be luck. Emits swat and seedBursts.
  function moveSeeds(shift) {
    for (const entity of shift.entities.with("seed")) {
      const { position, seed } = entity;
      seed.age += STEP;
      position.x += seed.speed * STEP;
      const { miner } = shift;
      const ahead = (position.x - centreOf(miner).x) * miner.digger.aim.x; // pixels in front of him
      const level = position.y > miner.position.y && position.y < miner.position.y + miner.size.height;
      if (miner.digger.active && level && ahead > 0 && ahead < miner.size.width / 2 + PICK_REACH) {
        shift.entities.remove(entity);
        shift.emit("swat", { ...position });
        continue;
      }
      const hits = level && position.x > miner.position.x - 3 && position.x < miner.position.x + miner.size.width + 3;
      const felt = hits && hurt(shift, { x: position.x - seed.speed, by: "rudeFlower" });
      if (felt || seed.age > 4 || shift.mine.isSolid(Math.floor(position.x / QUARTER), Math.floor(position.y / QUARTER))) {
        shift.entities.remove(entity);
        shift.emit("seedBursts", { ...position });
      }
    }
  }

  // Hits a monster `blows` times at once. The ghost only minds what is loud: Infinity stands
  // for bombs and big skills. Emits monsterHit or monsterDown.
  function strikeMonster(shift, entity, blows) {
    const { monster } = entity;
    const at = centreOf(entity);
    if (monster.health === Infinity && blows !== Infinity) {
      return;
    }
    monster.health -= blows; // Infinity less Infinity is no number, and no number is above 0
    monster.flash = 1;
    if (monster.health > 0) {
      if (monster.kind === "notAChest" && (monster.mood === "calm" || monster.mood === "peeking")) {
        wakeChest(shift, entity);
      }
      shift.emit("monsterHit", { ...at, kind: monster.kind });
      return;
    }
    if (shift.hat === entity) {
      shift.hat = null;
    }
    shift.entities.remove(entity);
    const { medium, good } = LAYER_ORES[monster.layer];
    const bonus = Array.from({ length: Math.ceil(monster.loot.length * RAT.bonus) }, (_, index) => monster.loot[index]);
    const own = monster.loot.length ? [] : Array.from({ length: KINDS[monster.kind].drops }, (_, index) => (index % 3 === 2 ? good : medium));
    [...monster.loot, ...bonus, ...own].forEach((ore) => dropNugget(shift, ore, at.x, at.y));
    shift.emit("monsterDown", { ...at, kind: monster.kind, count: monster.loot.length });
    tryLuck(shift, "monster", at, shift.monsterRandom);
  }

  // A swing of the pick at a monster within reach. Returns whether there was one,
  // so the same swing does not also hit the rock behind it.
  function hitMonster(shift, { position, size, digger }) {
    const [reachX, reachY] = [digger.aim.x * PICK_REACH, digger.aim.y * PICK_REACH];
    const area = {
      position: { x: position.x + Math.min(0, reachX), y: position.y + Math.min(0, reachY) },
      size: { width: size.width + Math.abs(reachX), height: size.height + Math.abs(reachY) },
    };
    const struck = shift.entities.with("monster").find((other) => other !== shift.hat && other.monster.health !== Infinity && touching(area, other));
    if (struck) {
      strikeMonster(shift, struck, 1);
    }
    return Boolean(struck);
  }

  Object.assign(PocketMiner, { MONSTERS: Object.keys(KINDS), addMonster, hatDrag, hitMonster, monsterSystem, spawnMonsters, strikeMonster });
})();
