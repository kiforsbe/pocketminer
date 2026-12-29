// Plays the menus and shifts of a session without a page, for the tests.

export const NO_CONTROLS = Object.freeze({ moveX: 0, moveY: 0, aimX: 0, aimY: 0, dig: false, jump: false, use: false, ladder: false });
const NO_MENU = Object.freeze({ x: 0, y: 0, confirm: false, confirmHeld: false, back: false });

// Stands in for localStorage.
export function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
}

// One update of the session with only the given input.
export function step(session, { controls = {}, menu = {}, ...rest } = {}) {
  globalThis.PocketMiner.updateSession(session, {
    controls: { ...NO_CONTROLS, ...controls }, menu: { ...NO_MENU, ...menu }, pause: false, map: false, anyPressed: false, ...rest,
  });
}

// Ends the shift at once from inside the lift, with this haul already delivered.
export function endShiftWith(session, delivered) {
  step(session); // lets go of the buttons
  session.shift.delivered = delivered;
  step(session, { controls: { use: true } });
}
