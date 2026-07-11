const DEFAULT_CAPACITY = 10000;
const TICK_SAMPLE_INTERVAL_SECONDS = 0.1;

export class AttractAiTrace {
  constructor({ capacity = DEFAULT_CAPACITY } = {}) {
    this.capacity = capacity;
    this.entries = [];
    this.writeIndex = 0;
    this.shift = null;
    this.timeSeconds = 0;
    this.tickCounter = 0;
    this.tickSampleRemaining = 0;
  }

  beginShift(meta = {}) {
    this.entries = [];
    this.writeIndex = 0;
    this.timeSeconds = 0;
    this.tickCounter = 0;
    this.tickSampleRemaining = 0;
    this.shift = { ...meta };
    this.record("shift-start", { templateName: meta.templateName ?? "", seed: meta.seed ?? 0 });
  }

  advance(dt) {
    this.timeSeconds += dt;
    this.tickCounter += 1;
    this.tickSampleRemaining -= dt;
  }

  record(type, payload = {}) {
    const entry = {
      t: Number(this.timeSeconds.toFixed(3)),
      tick: this.tickCounter,
      type,
      payload,
    };
    if (this.entries.length < this.capacity) {
      this.entries.push(entry);
    } else {
      this.entries[this.writeIndex] = entry;
      this.writeIndex = (this.writeIndex + 1) % this.capacity;
    }
  }

  maybeSampleTick(buildPayload) {
    if (this.tickSampleRemaining > 0) {
      return;
    }

    this.tickSampleRemaining += TICK_SAMPLE_INTERVAL_SECONDS;
    this.record("tick", buildPayload());
  }

  toJSON() {
    const events = this.entries.length < this.capacity
      ? this.entries.slice()
      : [...this.entries.slice(this.writeIndex), ...this.entries.slice(0, this.writeIndex)];
    return { version: 1, shift: this.shift, events };
  }

  static encodeGridRle(world) {
    const runs = [];
    let currentId = null;
    let count = 0;
    for (let row = 0; row < world.rows; row += 1) {
      for (let column = 0; column < world.columns; column += 1) {
        const id = world.getTile(column, row)?.definition?.id ?? 0;
        if (id === currentId) {
          count += 1;
        } else {
          if (currentId !== null) {
            runs.push(`${count}:${currentId}`);
          }

          currentId = id;
          count = 1;
        }
      }
    }

    if (currentId !== null) {
      runs.push(`${count}:${currentId}`);
    }

    return runs.join(",");
  }
}
