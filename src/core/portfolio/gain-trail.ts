import type { IsoDate } from "../values/iso-date";
import { type EuroCents, subtractCents } from "../values/money";
import type { LedgerState } from "./ledger";
import { exact, statementAmounts } from "./metrics";

/** The change in gain at one statement, measured from a period's opening statement. */
export interface GainTrailPoint {
  readonly date: IsoDate;
  readonly change: EuroCents;
}

/**
 * How a period's change in gain built up, statement by statement: zero at the opening statement and, at the latest
 * statement, exactly the period's figure (the latest gain minus the opening gain, in cents). Every recorded statement
 * in between is a point; nothing is interpolated. Empty when the opening statement is not in the ledger.
 */
export function computeGainTrail(state: LedgerState, from: IsoDate): GainTrailPoint[] {
  const start = state.snapshots.findIndex((snapshot) => snapshot.date === from);
  const opening = state.snapshots[start];
  if (opening === undefined) return [];
  const base = statementAmounts(opening).gain;
  return state.snapshots.slice(start).map((snapshot) => ({
    date: snapshot.date,
    change: exact(subtractCents(statementAmounts(snapshot).gain, base)),
  }));
}
