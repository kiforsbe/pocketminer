"use strict";

// Grubs: where they start, how they crawl and eat, and what happens when the pick
// hits them. They live for one shift; the ore they ate stays eaten.
(() => {
  const { BLOCK, GRAVITY, QUARTER, STEP, dropNugget, moveVertically, overlapsRock, tryLuck } = PocketMiner;

  const GRUB_BONUS = 1.5; // nuggets back per nugget eaten
  const SIZE = { width: 34, height: 20 };
  const CRAWL_SPEED = 20; // pixels per second
  const HITS_TO_POP = 3; // swings, however strong the pick is
  const BITE_SECONDS = 1.6; // per quarter of ore
  const MAX_BELLY = 12; // quarters; then it only crawls
  const PICK_REACH = 26; // pixels

  // A harmless, greedy creature: it crawls through caves and eats bare ore.
  // Popping it returns the ore with a bonus, so letting it eat first is a gamble.
  // x and y are the top left corner in pixels. Components of its own:
  //   health   { left: hits, flash: 1 when just hit, down to 0, for drawing }
  //   grub     { facing, belly: [ore, ...], biting: seconds, crawled: pixels }
  function createGrub({ x, y, facing = 1 }) {
    return {
      position: { x, y },
      size: { ...SIZE },
      velocity: { x: 0, y: 0 },
      contact: { grounded: true, climbsLedges: false, stepOffset: 0, sinceGround: 0 },
      health: { left: HITS_TO_POP, flash: 0 },
      grub: { facing, belly: [], biting: 0, crawled: 0 },
    };
  }

  // Puts up to `count` grubs on cave floors within reach of the lift. It gives up
  // after enough tries, so a mine without room simply has fewer.
  function spawnGrubs({ mine, random, entities }, count) {
    const lowest = Math.min(mine.rows - 3, mine.shaftBottomRow() + 14);
    let left = count;
    for (let attempt = 0; attempt < count * 60 && left > 0; attempt += 1) {
      const column = mine.shaft.left + random.pick([-1, 1]) * random.whole(5, 44);
      const row = random.whole(5, lowest);
      const position = { x: column * BLOCK, y: (row + 1) * BLOCK - SIZE.height };
      const inside = column >= 2 && column <= mine.columns - 4;
      const hasFloor = mine.isSolid(column * 2, row * 2 + 2) && mine.isSolid(column * 2 + 1, row * 2 + 2);
      if (inside && hasFloor && !overlapsRock(mine, position, SIZE)) {
        entities.add(createGrub({ ...position, facing: random.pick([-1, 1]) }));
        left -= 1;
      }
    }
  }

  // Falls, eats what is in front of it, or crawls on.
  function grubSystem(shift) {
    for (const entity of shift.entities.with("grub")) {
      const { grub, health, velocity, contact } = entity;
      health.flash = Math.max(0, health.flash - STEP * 5);
      velocity.y += GRAVITY * STEP;
      moveVertically(shift.mine, entity, velocity.y * STEP);
      if (!contact.grounded) {
        continue;
      }
      const food = grub.belly.length < MAX_BELLY ? findFood(shift.mine, entity) : null;
      if (food) {
        eat(shift, grub, food);
      } else {
        grub.biting = 0;
        crawl(shift.mine, entity);
      }
    }
  }

  // Breaks one quarter without dropping it; the ore goes into the belly.
  function eat(shift, grub, { qx, qy }) {
    grub.biting += STEP;
    if (grub.biting >= BITE_SECONDS) {
      grub.biting = 0;
      grub.belly.push(shift.mine.hit(qx, qy, Infinity).ore);
      shift.emit("grubBite", { x: qx * QUARTER + 8, y: qy * QUARTER + 8 });
    }
  }

  // Turns around at walls and at the edge of a floor.
  function crawl(mine, { position, size, grub }) {
    const x = position.x + grub.facing * CRAWL_SPEED * STEP;
    const front = grub.facing > 0 ? x + size.width - 1 : x;
    const hasFloor = mine.isSolid(Math.floor(front / QUARTER), Math.floor((position.y + size.height + 2) / QUARTER));
    if (hasFloor && !overlapsRock(mine, { x, y: position.y }, size)) {
      position.x = x;
      grub.crawled += CRAWL_SPEED * STEP;
    } else {
      grub.facing *= -1;
    }
  }

  // The ore quarter at its mouth, at foot height or one higher, else null.
  function findFood(mine, { position, size, grub }) {
    const qx = Math.floor((grub.facing > 0 ? position.x + size.width + 4 : position.x - 4) / QUARTER);
    const feet = Math.floor((position.y + size.height - 1) / QUARTER);
    for (const qy of [feet, feet - 1]) {
      if (mine.canDig(qx, qy) && mine.ores[mine.indexOf(qx >> 1, qy >> 1)]) {
        return { qx, qy };
      }
    }
    return null;
  }

  // The list of ores a grub gives back, with something for the trouble. An empty
  // belly gives one coal: belly[NaN] is undefined.
  function popGrub({ grub: { belly } }) {
    const count = Math.ceil(belly.length * GRUB_BONUS) + 1;
    return Array.from({ length: count }, (_, index) => belly[index % belly.length] ?? "coal");
  }

  // Strikes the first grub in front of the pick. Returns whether there was one, so
  // the same swing does not also hit the rock behind it.
  function hitGrub(shift, { position, size, digger }) {
    const x = position.x + digger.aim.x * PICK_REACH;
    const y = position.y + digger.aim.y * PICK_REACH;
    const target = shift.entities.with("grub").find((other) => other.position.x < x + size.width
      && other.position.x + other.size.width > x
      && other.position.y < y + size.height
      && other.position.y + other.size.height > y);
    if (target) {
      strikeGrub(shift, target, 1);
    }
    return Boolean(target);
  }

  // Hits a grub `blows` times at once and pops it when that was enough.
  function strikeGrub(shift, target, blows) {
    target.health.left -= blows;
    target.health.flash = 1;
    const at = { x: target.position.x + target.size.width / 2, y: target.position.y + target.size.height / 2 };
    if (target.health.left > 0) {
      shift.emit("grubHit", at);
      return;
    }
    shift.entities.remove(target);
    const ores = popGrub(target);
    for (const ore of ores) {
      dropNugget(shift, ore, at.x, at.y);
    }
    shift.emit("grubPop", { ...at, count: ores.length });
    tryLuck(shift, "grub", at);
  }

  Object.assign(PocketMiner, { GRUB_BONUS, createGrub, spawnGrubs, grubSystem, hitGrub, popGrub, strikeGrub });
})();
