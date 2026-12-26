import test from "node:test";
import assert from "node:assert/strict";
import {
  AMORTIZATION_PERIOD,
  DEBT_TOTAL_SHIFTS,
  STARTING_DEBT,
  debtSystem,
  DebtSystem,
} from "../../src/systems/debtSystem.js";

test("debtSystem is a single shared DebtSystem instance", () => {
  assert.ok(debtSystem instanceof DebtSystem);
  assert.equal(debtSystem.totalShifts, DEBT_TOTAL_SHIFTS);
  assert.equal(debtSystem.startingDebt, STARTING_DEBT);
  assert.equal(debtSystem.amortizationPeriod, AMORTIZATION_PERIOD);
});

test("createDebtState defaults to starting debt and zeroed counters", () => {
  const state = debtSystem.createDebtState();
  assert.equal(state.current, STARTING_DEBT);
  assert.equal(state.consecutiveFailures, 0);
  assert.equal(state.amortizationPaymentsMade, 0);
  assert.equal(state.lastAmortizationShift, 0);
  assert.equal(state.shiftGoal, 0);
});

test("createDebtState clamps negative/non-finite inputs to zero", () => {
  const state = debtSystem.createDebtState({ current: -500, consecutiveFailures: -1, amortizationPaymentsMade: NaN });
  assert.equal(state.current, 0);
  assert.equal(state.consecutiveFailures, 0);
  assert.equal(state.amortizationPaymentsMade, 0);
});

test("getExpectedIncomeForShift increases monotonically and clamps to the shift range", () => {
  const first = debtSystem.getExpectedIncomeForShift(1);
  const middle = debtSystem.getExpectedIncomeForShift(15);
  const last = debtSystem.getExpectedIncomeForShift(DEBT_TOTAL_SHIFTS);
  assert.ok(first < middle);
  assert.ok(middle < last);
  // shifts outside [1, DEBT_TOTAL_SHIFTS] clamp to the nearest boundary
  assert.equal(debtSystem.getExpectedIncomeForShift(0), first);
  assert.equal(debtSystem.getExpectedIncomeForShift(999), last);
});

test("getDebtScheduleForShift is all-zero once debt is paid off", () => {
  const schedule = debtSystem.getDebtScheduleForShift(5, 0);
  assert.deepEqual(schedule, { shift: 5, expectedIncome: 0, principal: 0, interest: 0, payment: 0, penalty: 0 });
});

test("getDebtScheduleForShift is all-zero past the final shift", () => {
  const schedule = debtSystem.getDebtScheduleForShift(DEBT_TOTAL_SHIFTS + 1, STARTING_DEBT);
  assert.equal(schedule.payment, 0);
});

test("getDebtScheduleForShift never asks for more principal than remains", () => {
  const schedule = debtSystem.getDebtScheduleForShift(DEBT_TOTAL_SHIFTS, 10);
  assert.ok(schedule.principal <= 10);
});

test("syncDebtStateForShift writes the schedule onto the debt state and returns it", () => {
  const state = debtSystem.createDebtState();
  const schedule = debtSystem.syncDebtStateForShift(state, 1);
  assert.equal(state.shiftGoal, schedule.payment);
  assert.equal(state.principalDue, schedule.principal);
  assert.equal(state.interestDue, schedule.interest);
});

test("syncDebtStateForShift returns null for a missing debt state", () => {
  assert.equal(debtSystem.syncDebtStateForShift(null, 1), null);
});

test("resolveDebtShift on-time payment reduces debt, deducts bank, and clears failures", () => {
  const state = debtSystem.createDebtState({ consecutiveFailures: 2 });
  const schedule = debtSystem.getDebtScheduleForShift(1, state.current);
  const result = debtSystem.resolveDebtShift({ debtState: state, shift: 1, bank: schedule.payment + 1000 });

  assert.equal(result.paymentSucceeded, true);
  assert.equal(result.consecutiveFailures, 0);
  assert.equal(state.consecutiveFailures, 0);
  assert.equal(state.current, STARTING_DEBT - schedule.principal);
  assert.equal(result.bankAfterSettlement, schedule.payment + 1000 - schedule.payment);
});

test("resolveDebtShift missed payment increases debt and the failure streak", () => {
  const state = debtSystem.createDebtState({ consecutiveFailures: 1 });
  const result = debtSystem.resolveDebtShift({ debtState: state, shift: 1, bank: 0 });

  assert.equal(result.paymentSucceeded, false);
  assert.equal(result.consecutiveFailures, 2);
  assert.equal(state.consecutiveFailures, 2);
  assert.ok(state.current > STARTING_DEBT);
  assert.equal(result.bankAfterSettlement, 0);
});

test("canAmortizeDebt is true exactly on amortization-interval shifts and the final shift with outstanding debt", () => {
  const state = debtSystem.createDebtState();
  for (let shift = 1; shift <= DEBT_TOTAL_SHIFTS; shift += 1) {
    assert.equal(debtSystem.canAmortizeDebt(state, shift), shift % AMORTIZATION_PERIOD === 0 || shift === DEBT_TOTAL_SHIFTS, `shift ${shift}`);
  }
  assert.equal(debtSystem.canAmortizeDebt(state, DEBT_TOTAL_SHIFTS + 1), false);
  assert.equal(debtSystem.canAmortizeDebt({ ...state, current: 0 }, AMORTIZATION_PERIOD), false);
});

test("canAmortizeDebt refuses a second amortization on the same shift", () => {
  const state = debtSystem.createDebtState({ lastAmortizationShift: AMORTIZATION_PERIOD });
  assert.equal(debtSystem.canAmortizeDebt(state, AMORTIZATION_PERIOD), false);
});

test("applyDebtAmortization pays down debt and records the shift when eligible", () => {
  const state = debtSystem.createDebtState();
  const amount = debtSystem.getAmortizationAmount(state);
  const result = debtSystem.applyDebtAmortization({ debtState: state, shift: AMORTIZATION_PERIOD, bank: amount + 1 });

  assert.equal(result.applied, true);
  assert.equal(result.amount, amount);
  assert.equal(state.current, STARTING_DEBT - amount);
  assert.equal(state.amortizationPaymentsMade, 1);
  assert.equal(state.lastAmortizationShift, AMORTIZATION_PERIOD);
});

test("applyDebtAmortization does not apply without enough bank", () => {
  const state = debtSystem.createDebtState();
  const amount = debtSystem.getAmortizationAmount(state);
  const result = debtSystem.applyDebtAmortization({ debtState: state, shift: AMORTIZATION_PERIOD, bank: amount - 1 });

  assert.equal(result.applied, false);
  assert.equal(state.current, STARTING_DEBT);
  assert.equal(state.amortizationPaymentsMade, 0);
});

test("applyDebtAmortization does not apply on an ineligible shift", () => {
  // Past the final shift is ineligible whatever AMORTIZATION_PERIOD is.
  const state = debtSystem.createDebtState();
  const result = debtSystem.applyDebtAmortization({ debtState: state, shift: DEBT_TOTAL_SHIFTS + 1, bank: 999999 });
  assert.equal(result.applied, false);
  assert.equal(state.current, STARTING_DEBT);
});
