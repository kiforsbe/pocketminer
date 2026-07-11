export function createDebtController({ gameState, debtSystem, goodEndShift }) {
  function shouldTriggerGoodEnding() {
    return gameState.phase === "summary"
      && Boolean(gameState.summary?.completed)
      && gameState.round >= goodEndShift
      && gameState.debt.current <= 0;
  }

  function getDebtGameOverReason() {
    if (gameState.phase !== "summary" || !gameState.summary?.completed) {
      return null;
    }

    if ((gameState.summary.debtStatus?.consecutiveFailures ?? 0) >= 3) {
      return {
        titleText: "Game Over",
        copyText: "Three missed dues in a row let the debt swallow the operation.",
      };
    }

    if (gameState.round >= goodEndShift && gameState.debt.current > 0) {
      return {
        titleText: "Game Over",
        copyText: `Shift ${goodEndShift} closed with ${gameState.debt.current}€ still unpaid.`,
      };
    }

    return null;
  }

  function syncDebtForCurrentShift() {
    debtSystem.syncDebtStateForShift(gameState.debt, gameState.round);
  }

  function settleDebtForShift(bank) {
    const debtStatus = debtSystem.resolveDebtShift({
      debtState: gameState.debt,
      shift: gameState.round,
      bank,
    });
    gameState.bank = debtStatus.bankAfterSettlement;
    syncDebtForCurrentShift();
    return {
      ...debtStatus,
      canAmortize: debtSystem.canAmortizeDebt(gameState.debt, gameState.round),
      amortizationAmount: debtSystem.getAmortizationAmount(gameState.debt),
      amortizedAmount: 0,
    };
  }

  function attemptDebtAmortization(bank) {
    const result = debtSystem.applyDebtAmortization({
      debtState: gameState.debt,
      shift: gameState.round,
      bank,
    });

    if (!result.applied) {
      return {
        ...result,
        canAmortize: debtSystem.canAmortizeDebt(gameState.debt, gameState.round),
      };
    }

    gameState.bank = result.bankAfterAmortization;
    syncDebtForCurrentShift();
    return {
      ...result,
      canAmortize: debtSystem.canAmortizeDebt(gameState.debt, gameState.round),
    };
  }

  return {
    shouldTriggerGoodEnding,
    getDebtGameOverReason,
    syncDebtForCurrentShift,
    settleDebtForShift,
    attemptDebtAmortization,
  };
}
