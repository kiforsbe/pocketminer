import test from "node:test";
import assert from "node:assert/strict";
import { formatPercent } from "../../src/core/format.js";

test("formatPercent rounds to whole percent with no sign by default", () => {
  assert.equal(formatPercent(0.18), "18%");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatPercent(0.005), "1%");
});

test("formatPercent with signed:true prefixes non-negative values with +", () => {
  assert.equal(formatPercent(0.18, { signed: true }), "+18%");
  assert.equal(formatPercent(0, { signed: true }), "+0%");
});

test("formatPercent with signed:true does not double up the sign on negative values", () => {
  assert.equal(formatPercent(-0.05, { signed: true }), "-5%");
});

test("formatPercent without signed:true never adds a plus sign", () => {
  assert.equal(formatPercent(0.5), "50%");
  assert.equal(formatPercent(-0.05), "-5%");
});
