import type { Holding, LedgerState } from "../portfolio/ledger";
import { exact, statementAmounts } from "../portfolio/metrics";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../values/money";

/** What one statement did to a fund, or to the portfolio: `before + moneyIn - moneyOut + result` is always `now`. */
export interface StatementStep {
  readonly before: EuroCents;
  readonly moneyIn: EuroCents;
  readonly moneyOut: EuroCents;
  readonly now: EuroCents;
  /** What the funds themselves gained or lost: the change in value that no money in or out explains. */
  readonly result: EuroCents;
}

/**
 * What a value means once the money that moved is taken out of it. Money taken out is not a loss and money added is not a
 * gain. Null when an amount is outside the supported range.
 */
export function stepResult(step: Omit<StatementStep, "result">): EuroCents | null {
  const added = addCents(step.before, step.moneyIn);
  const kept = added === null ? null : subtractCents(added, step.moneyOut);
  return kept === null ? null : subtractCents(step.now, kept);
}

/** What the value would be had the price stayed as it was. Null when more was taken out than there was. */
export function valueAtSamePrice(step: Omit<StatementStep, "now" | "result">): EuroCents | null {
  const added = addCents(step.before, step.moneyIn);
  const kept = added === null ? null : subtractCents(added, step.moneyOut);
  return kept === null || kept < 0 ? null : kept;
}

export interface LatestStep {
  readonly portfolio: StatementStep;
  readonly gain: { readonly before: EuroCents; readonly now: EuroCents };
  readonly funds: Readonly<Record<string, StatementStep>>;
}

function stepOf(before: EuroCents, now: Holding): StatementStep {
  const step = { before, moneyIn: now.moneyIn, moneyOut: now.moneyOut, now: now.value };
  return { ...step, result: exact(stepResult(step)) };
}

/** How the latest statement follows from the one before it. Null when there is no statement before it. */
export function latestStep(state: LedgerState): LatestStep | null {
  const [before, now] = [state.snapshots.at(-2), state.snapshots.at(-1)];
  if (before === undefined || now === undefined) return null;
  const funds: Record<string, StatementStep> = {};
  let [moneyIn, moneyOut] = [ZERO_CENTS, ZERO_CENTS];
  for (const [isin, holding] of Object.entries(now.holdings)) {
    funds[isin] = stepOf(before.holdings[isin]?.value ?? ZERO_CENTS, holding);
    moneyIn = exact(addCents(moneyIn, holding.moneyIn));
    moneyOut = exact(addCents(moneyOut, holding.moneyOut));
  }
  const [was, is] = [statementAmounts(before), statementAmounts(now)];
  const step = { before: was.total, moneyIn, moneyOut, now: is.total };
  return {
    portfolio: { ...step, result: exact(stepResult(step)) },
    gain: { before: was.gain, now: is.gain },
    funds,
  };
}
