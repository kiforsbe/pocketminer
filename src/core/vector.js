export class Vector2d {
  static zero() {
    if (!Vector2d._zero) {
      Vector2d._zero = Object.freeze(new Vector2d());
    }

    return Vector2d._zero;
  }

  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  static from(vector = { x: 0, y: 0 }) {
    return new Vector2d(vector.x ?? 0, vector.y ?? 0);
  }

  set(x = 0, y = 0) {
    this.x = x;
    this.y = y;
    return this;
  }

  copyFrom(vector = { x: 0, y: 0 }) {
    this.x = vector.x ?? 0;
    this.y = vector.y ?? 0;
    return this;
  }

  add(vector = { x: 0, y: 0 }) {
    this.x += vector.x ?? 0;
    this.y += vector.y ?? 0;
    return this;
  }

  subtract(vector = { x: 0, y: 0 }) {
    this.x -= vector.x ?? 0;
    this.y -= vector.y ?? 0;
    return this;
  }

  scale(scalar = 1) {
    this.x *= scalar;
    this.y *= scalar;
    return this;
  }

  divide(scalar = 1) {
    if (scalar !== 0) {
      this.x /= scalar;
      this.y /= scalar;
    }

    return this;
  }

  lengthSquared() {
    return (this.x * this.x) + (this.y * this.y);
  }

  length() {
    return Math.hypot(this.x, this.y);
  }

  normalize() {
    const length = this.length();
    if (length > 0) {
      this.divide(length);
    }

    return this;
  }

  dot(vector = { x: 0, y: 0 }) {
    return (this.x * (vector.x ?? 0)) + (this.y * (vector.y ?? 0));
  }

  distanceTo(vector = { x: 0, y: 0 }) {
    return Math.hypot(this.x - (vector.x ?? 0), this.y - (vector.y ?? 0));
  }

  equals(vector = { x: 0, y: 0 }) {
    return this.x === (vector.x ?? 0) && this.y === (vector.y ?? 0);
  }

  clone() {
    return new Vector2d(this.x, this.y);
  }

  toString() {
    return `Vector2d(${this.x}, ${this.y})`;
  }
}
