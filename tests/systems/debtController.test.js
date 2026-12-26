import test from "node:test";
import assert from "node:assert/strict";
import { createDebtController } from "../../src/systems/debtController.js";
import { DEBT_TOTAL_SHIFTS, debtSystem } from "../../src/systems/debtSystem.js";

function settleShift({ round = DEBT_TOTAL_SHIFTS, bank, debt }) {
  const gameState = {
    phase: "summary",
    round,
    bank,
    debt: debtSystem.createDebtState({ current: debt }),
    summary: { completed: true },
  };
  const controller = createDebtController({ gameState, debtSystem, goodEndShift: DEBT_TOTAL_SHIFTS });
  gameState.summary.debtStatus = controller.settleDebtForShift(bank);
  return { gameState, controller };
}

test("final shift waits for the player when the bank can cover the remaining debt", () => {
  const { gameState, controller } = settleShift({ bank: 50000, debt: 9000 });
  assert.ok(gameState.debt.current > 0);
  assert.equal(controller.isFinalPaymentPending(), true);
  assert.equal(controller.getDebtGameOverReason(), null);
});

test("final payment offers the whole remaining debt and leads to the good ending", () => {
  const { gameState, controller } = settleShift({ bank: 50000, debt: 9000 });
  const remainingDebt = gameState.debt.current;
  const bankBefore = gameState.bank;
  assert.equal(gameState.summary.debtStatus.amortizationAmount, remainingDebt);

  const result = controller.attemptDebtAmortization(gameState.bank);

  assert.equal(result.applied, true);
  assert.equal(gameState.bank, bankBefore - remainingDebt);
  assert.equal(controller.isFinalPaymentPending(), false);
  assert.equal(controller.getDebtGameOverReason(), null);
  assert.equal(controller.shouldTriggerGoodEnding(), true);
});

test("final shift still ends the run when the bank cannot cover the remaining debt", () => {
  const { controller } = settleShift({ bank: 7000, debt: 9000 });
  assert.equal(controller.isFinalPaymentPending(), false);
  assert.ok(controller.getDebtGameOverReason());
});

test("earlier shifts keep the stepped extra payment and are never a final payment", () => {
  const { gameState, controller } = settleShift({ round: 10, bank: 50000, debt: 9000 });
  assert.equal(controller.isFinalPaymentPending(), false);
  assert.ok(gameState.summary.debtStatus.amortizationAmount < gameState.debt.current);
});
