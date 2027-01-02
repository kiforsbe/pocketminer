"use strict";

// Everything that goes off at the press of a button during a shift: the big skill, the bomb
// and the doorknob. Each has a slot in the lower left corner with its button, its picture and
// how ready it is; the button to switch stands at the other end. The buttons are those of the
// device used last. It only reads the shift and never changes it.
(() => {
  const { say } = PocketMiner;
  const {
    BOMBS, BUTTON_MARKS, COLOURS, RELICS, SKILLS, drawBar, drawBomb, drawMark, drawPlate, drawSkill, drawText, hasSkill, inLift, knobRestShare, markWidth, relicLevel, usableSkills,
  } = PocketMiner;

  const SLOT = Object.freeze({ width: 218, height: 36, gap: 2, keys: 37 }); // keys: room for the button on the left
  const ICON = 24;

  // What he can set off now, from the bottom up, as [{ action, switchAction or null, name,
  // state: a few words, share: how ready it is from 0 to 1, usable, drawIcon(context, art, x, y) }].
  function slotsOf(shift) {
    const { bombs, economy, miner, recharge } = shift;
    const slots = [];
    const skill = economy.chosenSkill;
    if (skill && hasSkill(economy, skill)) {
      const share = 1 - (recharge[skill] ?? 0) / SKILLS[skill].recharge;
      slots.push({
        action: "skill", switchAction: usableSkills(economy).length > 1 ? "switchSkill" : null, name: SKILLS[skill].short,
        state: say("slot.ready"), share, usable: share >= 1 || Boolean(miner.stunt), drawIcon: (context, art, x, y) => drawSkill(context, art, skill, x, y, ICON),
      });
    }
    const bomb = economy.chosenBomb;
    if (bomb && Object.keys(bombs).length) {
      const left = bombs[bomb] ?? 0;
      const home = inLift(shift, miner); // there the same button ends the shift
      slots.push({
        action: "use", switchAction: Object.keys(bombs).length > 1 ? "switchBomb" : null, name: BOMBS[bomb].short,
        state: left === 0 ? say("slot.none") : home ? say("slot.outside", left) : `×${left}`, share: 1, usable: left > 0 && !home, drawIcon: (context, art, x, y) => drawBomb(context, art, bomb, x, y, ICON),
      });
    }
    const knob = relicLevel(economy, "doorknob");
    if (knob) {
      const share = 1 - knobRestShare(shift);
      slots.push({
        action: "knob", switchAction: null, name: say("slot.doorknob"), state: say(knob > 1 ? "slot.holdSign" : "slot.somewhere"), share, usable: share >= 1,
        drawIcon: (context, art, x, y) => art.ready("relicIcons") && context.drawImage(art.images.relicIcons, Object.keys(RELICS).indexOf("doorknob") * ICON, 0, ICON, ICON, x, y, ICON, ICON),
      });
    }
    return slots;
  }

  // `device` is "gamepad" or "keyboard", or null to leave the buttons out, as in the demo.
  function drawSlots(context, art, shift, device, x, bottom, time) {
    slotsOf(shift).forEach((slot, index) => {
      drawSlot(context, art, slot, device, x, bottom - (index + 1) * SLOT.height - index * SLOT.gap, time);
    });
  }

  function drawSlot(context, art, { action, switchAction, name, state, share, usable, drawIcon }, device, x, y, time) {
    drawPlate(context, x, y, SLOT.width, SLOT.height);
    const markY = y + Math.round((SLOT.height - 18) / 2);
    if (device) {
      const [mark] = BUTTON_MARKS[device][action];
      drawMark(context, mark, x + Math.round((SLOT.keys - markWidth(mark)) / 2) + 1, markY);
      if (switchAction) {
        const [other] = BUTTON_MARKS[device][switchAction];
        drawMark(context, other, x + SLOT.width - markWidth(other) - 6, markY);
      }
    }
    const iconX = x + SLOT.keys + 4;
    if (action === "skill" && usable && time % 1.2 < 0.6) {
      drawPlate(context, iconX - 2, y + 4, ICON + 4, ICON + 4, COLOURS.gold);
    }
    context.globalAlpha = usable ? 1 : 0.45;
    drawIcon(context, art, iconX, y + 6);
    context.globalAlpha = 1;
    const textX = iconX + ICON + 6;
    drawText(context, name, textX, y + 5, { bold: true, color: usable ? COLOURS.gold : COLOURS.text });
    if (share < 1) {
      drawBar(context, textX, y + 20, 74, 10, share, "#8a5ae0", "#c9a8ff");
    } else {
      drawText(context, state, textX, y + 20, { color: usable ? COLOURS.good : COLOURS.quiet });
    }
  }

  // Pixels between the picture and the switch button, for the tests.
  const slotTextRoom = (device, switchAction) => SLOT.width - SLOT.keys - 4 - ICON - 6 - 6 - (switchAction ? markWidth(BUTTON_MARKS[device][switchAction][0]) + 4 : 0);

  Object.assign(PocketMiner, { drawSlots, slotTextRoom, slotsOf });
})();
