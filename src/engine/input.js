"use strict";

// Turns gamepad, keyboard and mouse into the same simple set of wishes, so the
// rest of the game never asks which device is in use. Knows nothing about the
// game itself. The gamepad comes first in the design, but everything must also
// work with keyboard and mouse.
//
// Controls, read by the systems through entity.controls:
//   { moveX, moveY, aimX, aimY }  -1 to 1, right and down are positive; of the
//                                 aim only the direction counts, the mouse gives pixels
//   { dig, jump, ladder, knob }   true while held
//   { use, skill, switchSkill, switchBomb }   true only in the poll where it was pressed
(() => {
  const DEADZONE = 0.22; // worn sticks rarely rest at exactly zero
  const STICK_DIGS_FROM = 0.5; // pushing the right stick this far digs without a button
  const TRIGGER = 0.3; // how far a trigger counts as pressed
  const REPEAT_AFTER = 0.34; // seconds before a held menu direction repeats
  const REPEAT_EVERY = 0.09; // seconds
  // Numbers of the "standard" gamepad layout, with Xbox names.
  const BUTTON = Object.freeze({ a: 0, b: 1, x: 2, y: 3, leftShoulder: 4, rightShoulder: 5, leftTrigger: 6, rightTrigger: 7, view: 8, menu: 9, leftStick: 10, rightStick: 11, up: 12, down: 13, left: 14, right: 15 });
  // Physical key positions (event.code), so WASD sits in the same place on every
  // keyboard. One key may mean two things: Enter is `use` in the mine, `confirm` in menus, and E is `use` or the next page.
  const KEYS = Object.freeze({
    left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"],
    jump: ["Space"], dig: ["KeyJ", "KeyX"], ladder: ["KeyL", "KeyQ"], use: ["KeyE", "Enter"],
    skill: ["KeyK", "KeyF"], switchSkill: ["KeyR"], knob: ["KeyT", "KeyC"], switchBomb: ["KeyG"],
    poke: ["KeyT", "KeyC"], pageBack: ["KeyQ", "PageUp"], pageOn: ["KeyE", "PageDown"],
    mute: ["KeyN"], map: ["KeyM", "Tab"], pause: ["Escape", "KeyP"], confirm: ["Enter", "Space"], back: ["Escape", "Backspace"],
  });

  // Pushing gently walks slowly. Full strength is reached at 0.92, because many
  // sticks never quite reach 1.
  function readStick(x = 0, y = 0) {
    const length = Math.hypot(x, y);
    if (length < DEADZONE) {
      return { x: 0, y: 0, length: 0 };
    }
    const strength = Math.min(1, (length - DEADZONE) / (0.92 - DEADZONE));
    return { x: (x / length) * strength, y: (y / length) * strength, length: strength };
  }

  // Reads one browser Gamepad (or anything with its `axes` and `buttons`). All
  // buttons are reported as held; createInput finds the moment they are pressed.
  function readGamepad({ axes, buttons }) {
    const down = (index) => (buttons[index]?.value ?? 0) > TRIGGER || Boolean(buttons[index]?.pressed);
    const move = readStick(axes[0], axes[1]);
    const aim = readStick(axes[2], axes[3]);
    const cross = { x: Number(down(BUTTON.right)) - Number(down(BUTTON.left)), y: Number(down(BUTTON.down)) - Number(down(BUTTON.up)) };
    // Mostly sideways means sideways only, so ladders are not grabbed by accident.
    const steepEnough = Math.abs(move.y) > Math.abs(move.x) * 0.6;
    return {
      moveX: cross.x || (Math.abs(move.x) > 0.97 ? Math.sign(move.x) : move.x),
      moveY: cross.y || (steepEnough ? move.y : 0),
      aimX: aim.x,
      aimY: aim.y,
      dig: down(BUTTON.x) || down(BUTTON.rightTrigger) || aim.length > STICK_DIGS_FROM,
      jump: down(BUTTON.a),
      use: down(BUTTON.b),
      ladder: down(BUTTON.y),
      skill: down(BUTTON.rightShoulder),
      knob: down(BUTTON.leftTrigger),
      switchBomb: down(BUTTON.rightStick) || down(BUTTON.leftStick),
      switchSkill: down(BUTTON.leftShoulder),
      poke: down(BUTTON.y),
      pageBack: down(BUTTON.leftShoulder),
      pageOn: down(BUTTON.rightShoulder),
      map: down(BUTTON.view),
      pause: down(BUTTON.menu),
      confirm: down(BUTTON.a),
      back: down(BUTTON.b),
      any: buttons.some((_, index) => down(index)) || move.length > 0.5 || aim.length > 0.5,
    };
  }

  const ARROWS = Object.freeze({ ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT" });

  // What a key means when somebody types: a capital letter, UP, DOWN, LEFT or RIGHT, "?" for
  // any other character, or null for keys such as Shift. Letters go by what is printed on the
  // key and not by its place, unlike everything in KEYS.
  function typedKey({ code = "", key = "" }) {
    const letter = key.length === 1 ? key.toUpperCase() : key ? "" : /^Key([A-Z])$/.exec(code)?.[1] ?? "";
    return ARROWS[code] ?? (/^[A-Z]$/.test(letter) ? letter : letter ? "?" : null);
  }

  // What a key writes on the screen for passwords: a capital letter, a digit, "BACKSPACE", or null.
  function writtenKey({ key = "" }) {
    return key === "Backspace" ? "BACKSPACE" : /^[A-Za-z0-9]$/.test(key) ? key.toUpperCase() : null;
  }

  // The direction, A and B a gamepad holds down, in the same words, to be compared with the
  // poll before. Of a stick held at a slant only the stronger direction counts.
  function typedOnPad({ moveX, moveY, confirm, back }) {
    const across = Math.abs(moveX) >= Math.abs(moveY);
    const push = across ? moveX : moveY;
    const direction = Math.abs(push) < 0.5 ? null : across ? (push < 0 ? "LEFT" : "RIGHT") : (push < 0 ? "UP" : "DOWN");
    return [direction, confirm && "A", back && "B"].filter(Boolean);
  }

  // Returns a function to call every poll with (held?, seconds passed). It answers
  // true on the first press, then again and again after a short wait.
  function createMenuRepeat() {
    let held = 0;
    return (down, seconds) => {
      if (!down) {
        held = 0;
        return false;
      }
      const first = held === 0;
      const before = held;
      held += seconds;
      return first || (held > REPEAT_AFTER && Math.floor((held - REPEAT_AFTER) / REPEAT_EVERY) !== Math.floor((before - REPEAT_AFTER) / REPEAT_EVERY));
    };
  }

  const NEXT_ROW = 24; // pixels; a button this close above or below still counts as "beside"

  // The id of the menu item to go to from `selected` in direction (dx, dy). Works on
  // the items' rectangles, so any layout can be steered without extra bookkeeping.
  // Stays put at an edge; an unknown `selected` starts at the first item.
  //
  // Buttons in the same row (or column) always win. Distances are measured between
  // edges: with middles, a wide neighbour would seem further away than a small button
  // in another row.
  function moveSelection(items, selected, dx, dy) {
    const from = items.find((item) => item.id === selected);
    if (!from) {
      return items[0]?.id ?? null;
    }
    const sideways = dx !== 0;
    let best = null;
    for (const item of items) {
      const [ahead, aside] = sideways ? [spanX(from, item), spanY(from, item)] : [spanY(from, item), spanX(from, item)];
      const inDirection = ahead.offset * (dx + dy) > 1;
      // Sideways only leads to what really is beside it, never to a button that is above
      // or below; at the end of a row the selection stays. Up and down may cross
      // any distance, or the lower buttons could not be reached from every column.
      if (item === from || !inDirection || (sideways && aside.gap > 0 && (aside.gap > NEXT_ROW || ahead.gap === 0))) {
        continue;
      }
      const otherRow = aside.gap > 0 ? 1e6 : 0;
      const score = otherRow + ahead.gap + aside.gap * 2 + Math.abs(aside.offset) * 0.1; // the last part only settles ties
      if (!best || score < best.score) {
        best = { id: item.id, score };
      }
    }
    return best?.id ?? selected;
  }

  // How two items lie along one axis: `offset` between their middles, and the empty
  // `gap` between their edges, 0 when they overlap.
  const spanX = (a, b) => span(a.x, a.width, b.x, b.width);
  const spanY = (a, b) => span(a.y, a.height, b.y, b.height);
  const span = (from, fromSize, to, toSize) => ({
    offset: to + toSize / 2 - (from + fromSize / 2),
    gap: Math.max(0, to - (from + fromSize), from - (to + toSize)),
  });

  // Buttons count from both devices, whichever was used last. Steering comes from one of
  // them only, or a stick that rests a little off centre would disturb the keyboard.
  function combine(fromPad, fromKeyboard, padSteers) {
    if (!fromPad) {
      return fromKeyboard;
    }
    const buttons = Object.keys(fromPad).filter((name) => typeof fromPad[name] === "boolean");
    return { ...(padSteers ? fromPad : fromKeyboard), ...Object.fromEntries(buttons.map((name) => [name, fromPad[name] || fromKeyboard[name]])) };
  }

  // Starts listening and returns { device, poll(seconds) }. Call poll once per
  // simulation step, or a press could count twice. It returns:
  //   controls     see the top of this file
  //   menu         { x, y: -1, 0 or 1 with repeat, confirm, confirmHeld, back,
  //                poke, page: -1 or 1 to turn to the page before or after }
  //   map, pause, mute, anyPressed   true in the poll where it was pressed
  //   typed        what was typed since the last poll, in order, see typedKey; for cheat codes
  //   written      the letters, digits and "BACKSPACE" of the keyboard since the last poll, also
  //                while a key repeats; for passwords
  //   writing      whether a key with a letter or digit is held; it may also be a direction
  //   pasted       the text somebody pasted since the last poll, or null
  //   mouse        { x, y in window pixels, down, clicked, moved }
  //   usesMouse    false while the gamepad is the last device touched
  //   gamepad      the browser's Gamepad, undefined if there is none; for rumble()
  function createInput(canvas) {
    const keys = new Set();
    const tapped = new Set(); // pressed since the last poll, even if already let go
    let typed = []; // see typedKey
    let written = []; // see writtenKey
    let pasted = null;
    let copy = false; // Ctrl+C
    let padBefore = []; // what typedOnPad said in the last poll
    const mouse = { x: 0, y: 0, left: false, right: false, clicked: false, moved: false };
    const repeats = { up: createMenuRepeat(), down: createMenuRepeat(), left: createMenuRepeat(), right: createMenuRepeat() };
    let previous = {};
    let device = "keyboard";
    let activeKeyboard = false;

    // Leaving the window hides key-up events, which would leave the miner walking forever.
    const release = () => {
      keys.clear();
      tapped.clear();
      typed = [];
      written = [];
      mouse.left = false;
      mouse.right = false;
    };
    window.addEventListener("keydown", (event) => {
      // Keeps Space, Tab and the arrows from scrolling or leaving the page.
      const known = Object.values(KEYS).some((codes) => codes.includes(event.code));
      if (known && !event.metaKey && !event.altKey) {
        event.preventDefault();
      }
      if (!event.altKey && !event.ctrlKey && !event.metaKey && writtenKey(event)) {
        written.push(writtenKey(event));
      }
      copy ||= event.code === "KeyC" && (event.ctrlKey || event.metaKey);
      if (!event.repeat && !event.altKey && !event.metaKey) { // a Mac never tells when a key held with Cmd is let go
        keys.add(event.code);
        tapped.add(event.code);
        if (!event.ctrlKey && !event.metaKey && typedKey(event)) {
          typed.push(typedKey(event));
        }
      }
      activeKeyboard = true;
    });
    window.addEventListener("paste", (event) => { pasted = event.clipboardData?.getData("text") ?? null; });
    window.addEventListener("keyup", (event) => keys.delete(event.code));
    window.addEventListener("blur", release);
    canvas.addEventListener("pointermove", (event) => {
      mouse.moved ||= Math.hypot(event.clientX - mouse.x, event.clientY - mouse.y) > 2; // a twitch must not take over from the gamepad
      mouse.x = event.clientX;
      mouse.y = event.clientY;
    });
    canvas.addEventListener("pointerdown", (event) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      mouse.left ||= event.button === 0;
      mouse.right ||= event.button === 2;
      mouse.clicked ||= event.button === 0;
      activeKeyboard = true;
    });
    window.addEventListener("pointerup", (event) => {
      mouse.left = event.button === 0 ? false : mouse.left;
      mouse.right = event.button === 2 ? false : mouse.right;
    });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());

    function readKeyboard() {
      const down = (name) => KEYS[name].some((code) => keys.has(code) || tapped.has(code));
      return {
        moveX: Number(down("right")) - Number(down("left")),
        moveY: Number(down("down")) - Number(down("up")),
        aimX: 0,
        aimY: 0,
        dig: down("dig") || mouse.left,
        jump: down("jump"),
        use: down("use"),
        ladder: down("ladder") || mouse.right,
        skill: down("skill"),
        switchSkill: down("switchSkill"),
        knob: down("knob"),
        switchBomb: down("switchBomb"),
        poke: down("poke"),
        pageBack: down("pageBack"),
        pageOn: down("pageOn"),
        map: down("map"),
        mute: down("mute"),
        pause: down("pause"),
        confirm: down("confirm"),
        back: down("back"),
        any: keys.size > 0 || tapped.size > 0 || mouse.left || mouse.right,
      };
    }

    return {
      get device() { return device; },
      poll(seconds) {
        // Fewer than ten buttons means it is not a normal gamepad; some headsets and
        // keyboards report themselves as one.
        const gamepad = [...(navigator.getGamepads?.() ?? [])].find((candidate) => candidate?.connected && candidate.buttons.length >= 10);
        const fromPad = gamepad ? readGamepad(gamepad) : null;
        if (fromPad?.any) {
          device = "gamepad";
        } else if (activeKeyboard || mouse.moved) {
          device = "keyboard";
        }
        activeKeyboard = false;
        const now = combine(fromPad, readKeyboard(), device === "gamepad");
        const onPad = fromPad ? typedOnPad(fromPad) : [];
        typed.push(...onPad.filter((key) => !padBefore.includes(key)));
        padBefore = onPad;
        const pressed = (name) => now[name] && !previous[name];
        const result = {
          controls: { moveX: now.moveX, moveY: now.moveY, aimX: now.aimX, aimY: now.aimY, dig: now.dig, jump: now.jump, use: pressed("use"), ladder: now.ladder, skill: pressed("skill"), switchSkill: pressed("switchSkill"), knob: now.knob, switchBomb: pressed("switchBomb") },
          menu: {
            x: Number(repeats.right(now.moveX > 0.5, seconds)) - Number(repeats.left(now.moveX < -0.5, seconds)),
            y: Number(repeats.down(now.moveY > 0.5, seconds)) - Number(repeats.up(now.moveY < -0.5, seconds)),
            confirm: pressed("confirm"),
            confirmHeld: now.confirm,
            back: pressed("back"),
            poke: pressed("poke"),
            page: Number(pressed("pageOn")) - Number(pressed("pageBack")),
          },
          map: pressed("map"),
          mute: Boolean(pressed("mute")),
          pause: pressed("pause"),
          anyPressed: pressed("any"),
          typed,
          written, writing: [...keys].some((code) => /^(Key|Digit)/.test(code)), pasted, copy,
          mouse: { x: mouse.x, y: mouse.y, down: mouse.left, clicked: mouse.clicked, moved: mouse.moved },
          usesMouse: device === "keyboard",
          gamepad,
        };
        mouse.clicked = false;
        mouse.moved = false;
        tapped.clear();
        typed = [];
        written = [];
        pasted = null;
        copy = false;
        previous = now;
        return result;
      },
    };
  }

  // Not every controller or browser can do this, so it is only ever an extra.
  // strong and weak are the two motors, 0 to 1.
  function rumble(gamepad, { strong = 0, weak = 0, milliseconds = 80 }) {
    gamepad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: milliseconds, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
  }

  Object.assign(PocketMiner, { readGamepad, createMenuRepeat, moveSelection, createInput, rumble });
})();
