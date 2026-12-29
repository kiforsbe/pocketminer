"use strict";

(() => {
  const DEADZONE = 0.22;
  const STICK_DIGS_FROM = 0.5;
  const TRIGGER = 0.3;
  const REPEAT_AFTER = 0.34;
  const REPEAT_EVERY = 0.09;
  const BUTTON = Object.freeze({ a: 0, b: 1, x: 2, y: 3, leftShoulder: 4, rightShoulder: 5, leftTrigger: 6, rightTrigger: 7, view: 8, menu: 9, up: 12, down: 13, left: 14, right: 15 });
  const KEYS = Object.freeze({
    left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"],
    jump: ["Space"], dig: ["KeyJ", "ControlLeft", "ControlRight"], ladder: ["KeyL", "KeyQ"], use: ["KeyE", "Enter"],
    map: ["KeyM", "Tab"], pause: ["Escape", "KeyP"], confirm: ["Enter", "Space", "KeyE"], back: ["Escape", "Backspace"],
  });

  // Pushing gently walks slowly; the ends of the stick reach full speed.
  function readStick(x = 0, y = 0) {
    const length = Math.hypot(x, y);
    if (length < DEADZONE) {
      return { x: 0, y: 0, length: 0 };
    }
    const strength = Math.min(1, (length - DEADZONE) / (0.92 - DEADZONE));
    return { x: (x / length) * strength, y: (y / length) * strength, length: strength };
  }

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
      map: down(BUTTON.view),
      pause: down(BUTTON.menu),
      confirm: down(BUTTON.a),
      back: down(BUTTON.b),
      any: buttons.some((_, index) => down(index)) || move.length > 0.5 || aim.length > 0.5,
    };
  }

  // True on the first press, then again and again after a short wait.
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

  function moveSelection(items, selected, dx, dy) {
    const from = items.find((item) => item.id === selected);
    if (!from) {
      return items[0]?.id ?? null;
    }
    let best = null;
    for (const item of items) {
      const across = item.x + item.width / 2 - (from.x + from.width / 2);
      const along = item.y + item.height / 2 - (from.y + from.height / 2);
      const forward = across * dx + along * dy;
      const sideways = Math.abs(across * dy) + Math.abs(along * dx);
      if (item === from || forward <= 1) {
        continue;
      }
      const score = forward + sideways * 2;
      if (!best || score < best.score) {
        best = { id: item.id, score };
      }
    }
    return best?.id ?? selected;
  }

  // Gamepad, keyboard and mouse become the same simple set of wishes.
  function createInput(canvas) {
    const keys = new Set();
    const mouse = { x: 0, y: 0, left: false, right: false, clicked: false, moved: false };
    const repeats = { up: createMenuRepeat(), down: createMenuRepeat(), left: createMenuRepeat(), right: createMenuRepeat() };
    let previous = {};
    let device = "keyboard";
    let activeKeyboard = false;

    const release = () => {
      keys.clear();
      mouse.left = false;
      mouse.right = false;
    };
    window.addEventListener("keydown", (event) => {
      const known = Object.values(KEYS).some((codes) => codes.includes(event.code));
      if (known && !event.metaKey && !event.altKey) {
        event.preventDefault();
      }
      if (!event.repeat && !event.altKey) {
        keys.add(event.code);
      }
      activeKeyboard = true;
    });
    window.addEventListener("keyup", (event) => keys.delete(event.code));
    window.addEventListener("blur", release);
    canvas.addEventListener("pointermove", (event) => {
      mouse.moved ||= Math.hypot(event.clientX - mouse.x, event.clientY - mouse.y) > 2;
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
      const down = (name) => KEYS[name].some((code) => keys.has(code));
      return {
        moveX: Number(down("right")) - Number(down("left")),
        moveY: Number(down("down")) - Number(down("up")),
        aimX: 0,
        aimY: 0,
        dig: down("dig") || mouse.left,
        jump: down("jump"),
        use: down("use"),
        ladder: down("ladder") || mouse.right,
        map: down("map"),
        pause: down("pause"),
        confirm: down("confirm"),
        back: down("back"),
        any: keys.size > 0 || mouse.left || mouse.right,
      };
    }

    return {
      get device() { return device; },
      poll(seconds) {
        const gamepad = [...(navigator.getGamepads?.() ?? [])].find((candidate) => candidate?.connected && candidate.buttons.length >= 10);
        const fromPad = gamepad ? readGamepad(gamepad) : null;
        if (fromPad?.any) {
          device = "gamepad";
        } else if (activeKeyboard || mouse.moved) {
          device = "keyboard";
        }
        activeKeyboard = false;
        const now = device === "gamepad" && fromPad ? fromPad : readKeyboard();
        const pressed = (name) => now[name] && !previous[name];
        const result = {
          controls: { moveX: now.moveX, moveY: now.moveY, aimX: now.aimX, aimY: now.aimY, dig: now.dig, jump: now.jump, use: pressed("use"), ladder: now.ladder },
          menu: {
            x: Number(repeats.right(now.moveX > 0.5, seconds)) - Number(repeats.left(now.moveX < -0.5, seconds)),
            y: Number(repeats.down(now.moveY > 0.5, seconds)) - Number(repeats.up(now.moveY < -0.5, seconds)),
            confirm: pressed("confirm"),
            confirmHeld: now.confirm,
            back: pressed("back"),
          },
          map: pressed("map"),
          pause: pressed("pause"),
          anyPressed: pressed("any"),
          mouse: { x: mouse.x, y: mouse.y, down: mouse.left, clicked: mouse.clicked, moved: mouse.moved },
          usesMouse: device === "keyboard",
          gamepad,
        };
        mouse.clicked = false;
        mouse.moved = false;
        previous = now;
        return result;
      },
    };
  }

  // Not every controller or browser can do this, so it is only ever an extra.
  function rumble(gamepad, { strong = 0, weak = 0, milliseconds = 80 }) {
    gamepad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: milliseconds, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
  }

  Object.assign(PocketMiner, { readGamepad, createMenuRepeat, moveSelection, createInput, rumble });
})();
