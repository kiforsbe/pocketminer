import { Vector2d } from "../core/vector.js";

export class PlayerInputController {
  constructor(input) {
    this.input = input;
    this.kind = "player";
    this.player = null;
  }

  attachPlayer(player) {
    this.player = player;
  }

  update() {}

  isDown(action) {
    return this.input.isDown(action);
  }

  wasPressed(action) {
    return this.input.wasPressed(action);
  }

  wasReleased(action) {
    return this.input.wasReleased(action);
  }

  getMovementVector() {
    return this.input.getMovementVector?.() ?? Vector2d.zero();
  }

  getPointerWorld(renderer) {
    return this.input.getPointerWorld?.(renderer) ?? null;
  }

  getPlacementAimWorld(context) {
    return this.input.getPlacementAimWorld?.(context) ?? null;
  }

  endFrame() {}
}

export function createPlayerInputController(input) {
  return new PlayerInputController(input);
}
