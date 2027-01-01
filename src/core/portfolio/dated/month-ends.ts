import { type PricedHolding, valuesOnDays } from "../../prices/market-days";
import { reportingMonths } from "../../statements/statement-labels";
import { type IsoDate, addDays, monthSerial, monthStart } from "../../values/iso-date";
import type { LedgerState, Snapshot } from "../ledger";
import { type DatedHistory, dayAfter } from "./newest-value";

/** The last calendar day of a month given by its serial. */
function lastDayOf(month: number): IsoDate | null {
  const next = monthStart(month + 1);
  return next === null ? null : addDays(next, -1);
}

/** Whether a day is the last of its calendar month. */
export const isMonthEnd = (date: IsoDate): boolean => lastDayOf(monthSerial(date)) === date;

/** The last day of every month after the first statement and before `until`, without the days that have a statement. */
function missingMonthEnds(dates: readonly IsoDate[], until: IsoDate): readonly IsoDate[] {
  const first = dates[0];
  if (first === undefined) return [];
  const recorded = new Set(dates);
  const ends: IsoDate[] = [];
  for (let month = monthSerial(first); month <= monthSerial(until); month++) {
    const end = lastDayOf(month);
    if (end !== null && end > first && end < until && !recorded.has(end)) ends.push(end);
  }
  return ends;
}

/**
 * The history with every month closed on its exact last day (FD-046): by the statement of that day, or else by each
 * fund's published price of that day, or else by an estimate between the known values around it. So a month is always a
 * whole month, whenever its statements were made. Money still counts at the statement that records it (FD-033).
 *
 * `funds` are the funds of `state.funds`, in that order. `newest` is the newest day with a price after the last
 * statement: a month whose last day is later than everything known is still running, and is left open. A statement
 * belongs to its own calendar month, as the month before it is closed already; only the very first one may close the
 * month before, which has nothing else.
 *
 * It is only for reading, and is never saved, exported or backed up: a price and an estimate are not statements.
 */
export function withMonthEnds(
  state: LedgerState,
  funds: readonly PricedHolding[],
  newest: IsoDate | null,
): DatedHistory {
  const dates = state.snapshots.map(({ date }) => date);
  const last = dates.at(-1);
  if (last === undefined) return { state, months: [], added: new Map() };
  const ends = missingMonthEnds(dates, newest ?? last);
  const values = valuesOnDays(funds, dates, ends);
  const snapshots: Snapshot[] = [];
  let next = 0;
  for (const [index, snapshot] of state.snapshots.entries()) {
    snapshots.push(snapshot);
    const until = dates[index + 1];
    for (let end = ends[next]; end !== undefined && (until === undefined || end < until); end = ends[++next]) {
      const worth = new Map(state.funds.map(({ isin }, at) => [isin, values[next]?.values[at] ?? null]));
      snapshots.push(dayAfter(snapshot, end, (isin, holding) => worth.get(isin) ?? holding.value));
    }
  }
  const opening = reportingMonths(dates)[0];
  return {
    state: { ...state, snapshots },
    months: snapshots.map(({ date }, index) => (index === 0 ? (opening ?? monthSerial(date)) : monthSerial(date))),
    added: new Map(
      ends.map((end, index) => [end, { priced: values[index]?.priced ?? 0, held: values[index]?.held ?? 0 }]),
    ),
  };
}
