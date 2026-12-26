import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BINDINGS } from "../../src/input/inputMethod.js";
import { KeyboardMouseInputMethod } from "../../src/input/keyboardMouseInputMethod.js";

function createTarget() {
  const listeners = new Map();
  return {
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type) => listeners.delete(type),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    fire: (type, event = {}) => listeners.get(type)?.(event),
    listeners,
  };
}

function createMethod() {
  const keyboard = createTarget();
  const pointer = createTarget();
  const method = new KeyboardMouseInputMethod({
    keyboardTarget: keyboard,
    pointerTarget: pointer,
    bindings: DEFAULT_BINDINGS,
    keyPressListeners: new Set(),
  });
  return { keyboard, pointer, method };
}

function keyEvent(code, target = null) {
  const event = { code, target, defaultPrevented: false, preventDefault: () => { event.defaultPrevented = true; } };
  return event;
}

const textField = { matches: (selector) => selector.includes("input") };

test("losing window focus releases held keys and mouse buttons", () => {
  const { keyboard, pointer, method } = createMethod();
  keyboard.fire("keydown", keyEvent("KeyD"));
  pointer.fire("mousedown", { button: 0, clientX: 5, clientY: 5 });
  assert.equal(method.isDown("right"), true);
  assert.equal(method.isDown("mine"), true);

  keyboard.fire("blur");

  assert.equal(method.isDown("right"), false);
  assert.equal(method.isDown("mine"), false);
  assert.equal(method.wasPressed("right"), false);
});

test("typing in a text field triggers no game actions and keeps Tab working", () => {
  const { keyboard, method } = createMethod();
  const tab = keyEvent("Tab", textField);
  keyboard.fire("keydown", keyEvent("KeyF", textField));
  keyboard.fire("keydown", tab);

  assert.equal(method.wasPressed("toggleSurveyPanel"), false);
  assert.equal(method.wasPressed("togglePrimaryTool"), false);
  assert.equal(tab.defaultPrevented, false);
});

test("keys outside text fields still act and suppress browser defaults", () => {
  const { keyboard, method } = createMethod();
  const tab = keyEvent("Tab");
  keyboard.fire("keydown", tab);
  assert.equal(method.wasPressed("togglePrimaryTool"), true);
  assert.equal(tab.defaultPrevented, true);
});

test("destroy removes every listener", () => {
  const { keyboard, pointer, method } = createMethod();
  method.destroy();
  assert.equal(keyboard.listeners.size, 0);
  assert.equal(pointer.listeners.size, 0);
});
