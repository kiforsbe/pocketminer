import test from "node:test";
import assert from "node:assert/strict";
import { FakeWorld } from "../helpers/fakeWorld.js";
import { AttractAiTrace } from "../../src/ai/attractAiTrace.js";

test("records events with shift-relative time and tick", () => {
  const trace = new AttractAiTrace();
  trace.beginShift({ templateName: "t", seed: 1 });
  trace.advance(0.5);
  trace.record("plan", { rate: 2 });
  const json = trace.toJSON();
  assert.equal(json.version, 1);
  assert.equal(json.events.length, 2); // shift-start + plan
  assert.equal(json.events[1].type, "plan");
  assert.ok(Math.abs(json.events[1].t - 0.5) < 1e-6);
  assert.equal(json.events[1].tick, 1);
});

test("ring buffer keeps the newest entries in order", () => {
  const trace = new AttractAiTrace({ capacity: 4 });
  trace.beginShift({});
  for (let i = 0; i < 10; i += 1) {
    trace.advance(0.1);
    trace.record("event", { i });
  }
  const events = trace.toJSON().events;
  assert.equal(events.length, 4);
  assert.deepEqual(events.map((event) => event.payload.i), [6, 7, 8, 9]);
});

test("tick samples throttle to 10 Hz", () => {
  const trace = new AttractAiTrace();
  trace.beginShift({});
  let built = 0;
  for (let i = 0; i < 60; i += 1) {
    trace.advance(1 / 60);
    trace.maybeSampleTick(() => {
      built += 1;
      return { i };
    });
  }
  assert.ok(built >= 10 && built <= 11, `expected ~10 samples, got ${built}`);
});

test("encodeGridRle round-trips a small grid", () => {
  const world = new FakeWorld([
    "##",
    "..",
  ]);
  // stone id is 2, empty id is 0
  assert.equal(AttractAiTrace.encodeGridRle(world), "2:2,2:0");
});

test("beginShift resets time and events", () => {
  const trace = new AttractAiTrace();
  trace.beginShift({});
  trace.advance(5);
  trace.record("event", {});
  trace.beginShift({ templateName: "next" });
  const json = trace.toJSON();
  assert.equal(json.events.length, 1);
  assert.equal(json.events[0].type, "shift-start");
  assert.equal(json.shift.templateName, "next");
});
