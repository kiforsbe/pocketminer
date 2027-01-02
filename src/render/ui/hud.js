"use strict";

// Everything shown on top of the mine while digging: the clock, money, bag,
// ladders, mortgage, small map, the arrow back to the lift, and hints about
// which button to press. It only reads the session and never changes it.
(() => {
  const { mineTitle, say } = PocketMiner;
  const {
    BLOCK, BUTTON_MARKS, COLOURS, HINT_LINE, FUSIONS, ORES, RELICS, TITLE_STYLE, bagCount, bagSize, centreOf, drawArrow, drawBar, drawHints, drawIcon, drawMark, drawPlate, drawSlots, drawText,
    effectOf, formatMoney, fusionOf, hasFusion, hintLines, inLift, inShaft, knobRestShare, layerIndexAtRow, nextPayment, oreValue, ownedRelics, regionOf, relicLevel, sirenOn, textWidth, twistOf, usableSkills, wrapText,
  } = PocketMiner;

  const EDGE = 6; // space between the display and the edge of the picture
  const PLATE_WIDTH = 164;
  const ROW = 27; // from one line of the display to the next
  const MAP_ZOOM = 2; // of the small map
  const LEARNING_SHIFTS = 3; // a new player gets hints for this many shifts

  // m:ss, counting the second that has begun, so it never shows 0:00 too early.
  function formatClock(seconds) {
    const whole = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
  }

  // What this shift would pay if the lift came up now.
  function haulValue(shift) {
    let value = 0;
    for (const ore of Object.keys(ORES)) {
      value += Math.round(((shift.delivered[ore] ?? 0) + (shift.miner.bag[ore] ?? 0)) * oreValue(shift.economy, ore));
    }
    return value;
  }

  function drawHud(context, { session, art, device, time }) {
    const { shift } = session;
    if (!shift) {
      return;
    }
    const isDemo = session.screen === "demo";
    const { width, height } = context.canvas;
    drawClock(context, shift, width, time);
    drawPurse(context, art, shift, isDemo ? null : device, time);
    drawHearts(context, art, shift, time);
    drawPlace(context, shift, width, time);
    if (needsTheLift(shift)) {
      drawWayToLift(context, shift, session.camera, width, height, time);
    }
    drawRelics(context, art, shift, isDemo);
    drawSlots(context, art, shift, isDemo ? null : device, EDGE - 2, height - EDGE + 2, time);
    drawBossBar(context, shift, width, time);
    if (isWelcome(shift) && !isDemo) {
      drawWelcome(context, shift, width);
    }
    if (isDemo) {
      drawDemoSign(context, session, width, height, time);
    } else {
      const hints = hudHints(shift);
      if (hints.length) {
        drawHintPlate(context, hints, device, width, height);
      }
    }
  }

  const HEART = Object.freeze({ width: 16, height: 14, pitch: 17 });

  // Beside the purse. One that was just lost breaks; the last one beats.
  function drawHearts(context, art, { hearts: { left, most, safe } }, time) {
    const [x, y] = [EDGE + PLATE_WIDTH + 6, EDGE];
    drawPlate(context, x - 2, y - 2, most * HEART.pitch + 7, HEART.height + 10);
    for (let index = 0; index < most; index += 1) {
      const breaking = index === left && safe > 1;
      const frame = index < left ? 0 : breaking ? (safe > 1.3 ? 2 : 3) : 1;
      const beat = left === 1 && index === 0 && time % 0.8 < 0.15 ? 1 : 0;
      const [at, top] = [x + 3 + index * HEART.pitch, y + 3 - beat];
      if (art.ready("hearts")) {
        context.drawImage(art.images.hearts, frame * HEART.width, 0, HEART.width, HEART.height, at, top, HEART.width, HEART.height);
      } else {
        drawPlate(context, at + 1, top + 1, 13, 12, index < left ? "#e8364a" : "#3a2030");
      }
    }
  }

  const RELIC_ICON = 24;
  const RELICS_A_ROW = 5;

  // The relics he owns, small, below the bag. Dots below each show its level.
  function drawRelics(context, art, shift, isDemo) {
    const { economy } = shift;
    // What has melted together is one thing, so it shows as one.
    const fused = Object.keys(FUSIONS).filter((id) => hasFusion(economy, id));
    const single = ownedRelics(economy).filter(({ id }) => !fused.includes(fusionOf(id)));
    const top = EDGE + ROW * (isDemo ? 2 : 3) + 24;
    [...fused.map((id) => ({ id, level: 0 })), ...single].forEach(({ id, level }, index) => {
      const x = EDGE + (index % RELICS_A_ROW) * (RELIC_ICON + 4);
      const y = top + Math.floor(index / RELICS_A_ROW) * (RELIC_ICON + 9);
      const [sheet, table] = FUSIONS[id] ? ["fusionIcons", FUSIONS] : ["relicIcons", RELICS];
      if (art.ready(sheet)) {
        context.drawImage(art.images[sheet], Object.keys(table).indexOf(id) * RELIC_ICON, 0, RELIC_ICON, RELIC_ICON, x, y, RELIC_ICON, RELIC_ICON);
      } else {
        drawPlate(context, x, y, RELIC_ICON, RELIC_ICON, "#7a3fc0");
        drawText(context, table[id].label[0], x + 12, y + 7, { align: "center", bold: true });
      }
      if (id === "doorknob") { // dark from above until it can be turned again
        context.fillStyle = "rgba(10, 6, 20, 0.72)";
        context.fillRect(x, y, RELIC_ICON, Math.ceil(RELIC_ICON * knobRestShare(shift)));
      }
      for (let dot = 0; dot < level; dot += 1) {
        context.fillStyle = COLOURS.ink;
        context.fillRect(x + 3 + dot * 6, y + RELIC_ICON, 5, 5);
        context.fillStyle = COLOURS.gold;
        context.fillRect(x + 4 + dot * 6, y + RELIC_ICON + 1, 3, 3);
      }
    });
  }

  const WELCOME_SECONDS = 7; // at the start of the first shift in a mine he has bought
  const WELCOME_WIDTH = 330;

  const isWelcome = ({ duration, economy, timeLeft }) => economy.minesSold > 0 && economy.shiftsHere === 0 && duration - timeLeft < WELCOME_SECONDS;

  // Below the clock: what he has bought, and what is odd about it.
  function drawWelcome(context, { economy }, width) {
    const { label, truth } = twistOf(economy);
    const lines = wrapText(truth, WELCOME_WIDTH - 24);
    const top = EDGE + 56;
    drawPlate(context, Math.round((width - WELCOME_WIDTH) / 2), top, WELCOME_WIDTH, 54 + lines.length * 15);
    drawText(context, mineTitle(economy.mineName), width / 2, top + 8, { ...TITLE_STYLE, scale: 2, align: "center" });
    drawText(context, `${regionOf(economy).label}. ${label}.`, width / 2, top + 29, { align: "center", bold: true });
    lines.forEach((line, index) => drawText(context, line, width / 2, top + 46 + index * 15, { align: "center" }));
  }

  const BOSS_BAR = 340;

  // Name and health of the boss that is awake, below the clock.
  function drawBossBar(context, { entities }, width, time) {
    const awake = entities.with("boss").find(({ boss }) => boss.mood !== "asleep");
    if (!awake) {
      return;
    }
    const { name, health, most, mood } = awake.boss;
    const x = Math.round((width - BOSS_BAR) / 2);
    const y = EDGE + 70; // "LAST CALL!" fits above it
    drawPlate(context, x - 8, y - 7, BOSS_BAR + 16, 42);
    drawText(context, name, x, y, { ...TITLE_STYLE });
    if (mood === "dizzy") {
      drawText(context, say("hud.dizzy"), x + BOSS_BAR, y, { align: "right", bold: true, color: time % 0.4 < 0.2 ? "#ffffff" : COLOURS.good });
    }
    drawBar(context, x, y + 15, BOSS_BAR, 14, health / most, "#d23a4a", "#ff8a8a");
  }

  // The siren turns the clock red, makes it beat and adds words, so nobody has
  // to notice the colour alone.
  function drawClock(context, shift, width, time) {
    const last = sirenOn(shift);
    const beat = last && time % 0.5 < 0.25 ? 1 : 0;
    const text = formatClock(shift.timeLeft);
    const plateWidth = textWidth(text, { scale: 4, bold: true }) + 26 + beat * 4;
    const x = Math.round((width - plateWidth) / 2);
    drawPlate(context, x, EDGE - 2 - beat, plateWidth, 42 + beat * 2, last ? (beat ? "#e02a2a" : "#8e1420") : undefined);
    drawText(context, text, width / 2, EDGE + 4, { scale: 4, bold: true, align: "center", color: last ? "#ffffff" : COLOURS.text });
    if (last) {
      const shake = beat ? 1 : -1;
      drawText(context, say("hud.lastCall"), width / 2 + shake, EDGE + 44, { ...TITLE_STYLE, scale: 2, align: "center" });
    }
  }

  // Top left: money, the bag, ladders and what this shift has earned so far. The
  // mortgage is left to the shop, except for a bill that is due after this shift.
  // The demonstration plays with made-up money, so there money is left out.
  function drawPurse(context, art, shift, device, time) {
    const { economy } = shift;
    const isDemo = !device;
    const x = EDGE;
    const bill = !isDemo && economy.mortgage > 0 && economy.shiftsUntilPayment <= 1 ? nextPayment(economy) : 0;
    let y = EDGE;
    drawPlate(context, x - 2, y - 2, PLATE_WIDTH, ROW * (isDemo ? 2 : 3) + 4 + (bill > 0 ? 16 : 0));
    if (!isDemo) {
      drawIcon(context, art, "coin", x + 2, y + 1);
      drawText(context, formatMoney(economy.money), x + 31, y + 6, { ...TITLE_STYLE, scale: 2 });
      drawText(context, `+${formatMoney(haulValue(shift))}`, x + PLATE_WIDTH - 11, y + ROW * 2 + 8, { bold: true, align: "right", color: COLOURS.good });
      y += ROW;
    }
    drawBag(context, art, shift, x, y, time);
    drawIcon(context, art, "ladders", x + 2, y + ROW + 1);
    const none = shift.ladders <= 0;
    const ladders = none ? say("hud.credit") : `×${shift.ladders}`;
    drawText(context, ladders, x + 31, y + ROW + 8, { color: none ? COLOURS.bad : COLOURS.text });
    if (device) {
      drawMark(context, BUTTON_MARKS[device].ladder[0], x + 37 + textWidth(ladders), y + ROW + 4);
    }
    if (bill > 0) {
      drawText(context, say("hud.due", formatMoney(bill)), x + 6, y + ROW * 2 + 3, { color: COLOURS.bad, bold: true });
    }
  }

  function drawBag(context, art, shift, x, y, time) {
    const count = bagCount(shift.miner.bag);
    const size = bagSize(shift);
    const full = count >= size;
    const blink = full && time % 0.6 < 0.3;
    drawIcon(context, art, "bag", x + 2, y + 1);
    const barWidth = PLATE_WIDTH - 42;
    drawBar(context, x + 31, y + 5, barWidth, 17, count / size, full ? (blink ? "#ff8a3a" : COLOURS.alarm) : "#e08a22", full ? "#ffb08a" : "#ffc65a");
    drawText(context, full ? say("hud.bagFull") : `${count}/${size}`, x + 31 + barWidth / 2, y + 8, { align: "center", bold: true });
  }

  // Top right: the small map, how deep he is and what that place is called.
  function drawPlace(context, shift, width, time) {
    const { drawMiniMap, miniMapSize } = PocketMiner; // read late: map.js is loaded after this file
    const size = miniMapSize(MAP_ZOOM);
    const x = width - EDGE - size.width + 2;
    drawMiniMap(context, shift, x, EDGE - 2, MAP_ZOOM, time);
    const { miner } = shift;
    const depth = Math.max(0, Math.floor((miner.position.y + miner.size.height) / BLOCK));
    const top = EDGE + size.height;
    const name = depth === 0 ? say("hud.freshAir") : regionOf(shift.mine).layers[layerIndexAtRow(depth)];
    const plate = Math.max(size.width, textWidth(name) + 12); // some places have long names
    drawPlate(context, x + size.width - plate, top, plate, 36);
    const middle = x + size.width - plate / 2;
    drawText(context, `${depth} m`, middle, top + 5, { align: "center", bold: true, color: COLOURS.gold });
    drawText(context, name, middle, top + 20, { align: "center" });
  }

  // --- The way back -----------------------------------------------------------

  const needsTheLift = (shift) => !inShaft(shift, shift.miner) && (sirenOn(shift) || bagCount(shift.miner.bag) >= bagSize(shift));

  // Where the arrow goes: on the line from the middle of the view to the lift,
  // just inside the picture and clear of the display in the top corners. Null
  // while the lift itself can be seen.
  function liftPointer(target, camera, width, height) {
    const dx = target.x - camera.x - width / 2;
    const dy = target.y - camera.y - height / 2;
    if (Math.abs(dx) < width / 2 - 8 && Math.abs(dy) < height / 2 - 8) {
      return null;
    }
    const length = Math.hypot(dx, dy);
    const [roomX, roomY] = [width / 2 - 38, height / 2 - (dy < 0 ? 86 : 76)];
    const reach = Math.min(roomX / Math.max(1, Math.abs(dx)), roomY / Math.max(1, Math.abs(dy)));
    const x = Math.round(width / 2 + dx * reach);
    const inCorner = x < PLATE_WIDTH + 50 || x > width - 150;
    const y = Math.round(height / 2 + dy * reach);
    return { x, y: inCorner ? Math.max(y, 134) : y, dx: dx / length, dy: dy / length };
  }

  function drawWayToLift(context, { mine, miner, lift }, camera, width, height, time) {
    if (!camera) {
      return;
    }
    const target = { x: (mine.shaft.left + 1) * BLOCK, y: lift.floor - BLOCK };
    const pointer = liftPointer(target, camera, width, height);
    if (!pointer) {
      return;
    }
    const metres = Math.round(Math.hypot(target.x - miner.position.x, target.y - miner.position.y) / BLOCK);
    const push = time % 0.5 < 0.25 ? 0 : 2; // nudges towards the lift
    drawArrow(context, pointer.x + Math.round(pointer.dx * push), pointer.y + Math.round(pointer.dy * push), pointer.dx, pointer.dy, COLOURS.gold);
    // The writing goes on the side of the arrow where there is room for it.
    const middle = Math.max(44, Math.min(width - 44, pointer.x));
    drawText(context, say("hud.lift", metres), middle, pointer.y + 19, { align: "center", bold: true });
  }

  // --- Hints ------------------------------------------------------------------

  const NEAR_CHEST = 44; // pixels between the middles

  const nearChest = ({ miner, entities }) => entities.with("treasure").some((chest) => {
    const [a, b] = [centreOf(miner), centreOf(chest)];
    return Math.hypot(a.x - b.x, a.y - b.y) < NEAR_CHEST;
  });

  // Which hints are useful now. A new player is told one thing at a time, and
  // each hint goes away as soon as the player has done it.
  function hudHints(shift) {
    const { miner, economy } = shift;
    const carrying = bagCount(miner.bag);
    const delivered = bagCount(shift.delivered);
    const home = inLift(shift, miner);
    if (home && carrying === 0 && delivered > 0) {
      return [{ action: "use", text: say("hint.endShift") }];
    }
    if (economy.chosenSkill && !economy.skillUsed) {
      return [{ action: "skill", text: say("hint.showOff") }, ...(usableSkills(economy).length > 1 ? [{ action: "switchSkill", text: say("hint.switch") }] : [])];
    }
    const knob = relicLevel(economy, "doorknob");
    if (knob > 1 && !economy.signKnown && !inShaft(shift, miner)) {
      return [{ action: "knob", text: say("hint.putSign") }];
    }
    if (knob && !economy.knobKnown && !home) {
      return [{ action: "knob", text: say("hint.turnKnob") }];
    }
    if (!economy.bombKnown && !home && Object.values(shift.bombs).some((left) => left > 0)) {
      return [{ action: "use", text: say("hint.throwBomb") }, ...(Object.keys(shift.bombs).length > 1 ? [{ action: "switchBomb", text: say("hint.switch") }] : [])];
    }
    if (economy.shiftsWorked >= LEARNING_SHIFTS) {
      return [];
    }
    if (nearChest(shift)) {
      return [{ action: "dig", text: say("hint.breakOpen") }];
    }
    if (carrying === 0 && delivered === 0) {
      const dig = { action: "dig", text: say("hint.holdDig") };
      return home ? [{ action: "ride", text: say("hint.rideLift") }, { action: "move", text: say("hint.walkOut") }, dig] : [dig, { action: "jump", text: say("hint.jump") }];
    }
    if (carrying >= bagSize(shift)) {
      return [{ action: "map", text: say("hint.findLift") }];
    }
    if (!inShaft(shift, miner) && shift.ladders === effectOf("ladders", economy.levels.ladders)) {
      return [{ action: "ladder", text: say("hint.putLadder") }];
    }
    return [];
  }

  function drawHintPlate(context, hints, device, width, height) {
    const lines = hintLines(hints, device, width - 40);
    const plateWidth = Math.max(...lines.map((line) => line.width)) + 24;
    const plateHeight = lines.length * HINT_LINE + 6;
    const y = height - plateHeight - EDGE;
    drawPlate(context, Math.round((width - plateWidth) / 2), y, plateWidth, plateHeight);
    drawHints(context, hints, device, width / 2, y + 6, width - 40);
  }

  function drawDemoSign(context, session, width, height, time) {
    drawText(context, say("hud.demo", session.demo.stage.name), width / 2, height - 24, { align: "center", bold: true });
    if (time % 1.2 < 0.8) {
      drawText(context, say("hud.pressAny"), width / 2, height - 50, { ...TITLE_STYLE, scale: 2, align: "center" });
    }
  }

  Object.assign(PocketMiner, { drawHud, formatClock, isWelcome, haulValue, hudHints, liftPointer });
})();
