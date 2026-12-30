import type { MarketLine } from "../prices/market-days";
import { reportingMonths } from "../statements/statement-labels";
import { DAY_MILLISECONDS, type IsoDate, fromDayNumber, monthSerial } from "../values/iso-date";
import { type EuroCents, ZERO_CENTS, addCents } from "../values/money";
import type { Holding, LedgerState, Snapshot } from "./ledger";
import { exact } from "./metrics";

/** The newest day with a published price after the last statement, and what each fund was worth by then. */
export interface NewestDay {
  readonly date: IsoDate;
  /** How many of the funds held have a price that day. */
  readonly priced: number;
  readonly held: number;
  /** By ISIN: the fund's own newest day and its value then. A fund with no price since the statement is absent. */
  readonly funds: ReadonlyMap<string, { readonly date: IsoDate; readonly value: EuroCents }>;
}

const dateOf = (time: number): IsoDate => fromDayNumber(time / DAY_MILLISECONDS) as IsoDate;

/** Only days after the last statement count: on its own day, and before it, the statement is the figure. */
const newestIn = (line: MarketLine | undefined) => {
  const last = line?.stretches.at(-1);
  return last?.end === null ? last.days.at(-1) : undefined;
};

/** Null when nothing is newer than the last statement. */
export function newestDay(
  total: MarketLine | undefined,
  funds: readonly { readonly isin: string; readonly line: MarketLine | undefined }[],
): NewestDay | null {
  const day = newestIn(total);
  if (day === undefined) return null;
  return {
    date: dateOf(day.time),
    priced: day.priced,
    held: day.held,
    funds: new Map(
      funds.flatMap(({ isin, line }) => {
        const own = newestIn(line);
        return own === undefined ? [] : [[isin, { date: dateOf(own.time), value: own.cents as EuroCents }] as const];
      }),
    ),
  };
}

/**
 * The history as it stands on the newest day: the statements, then that day, with every fund's shares and money as the
 * last statement left them. It is only for reading the figures that say "now" with the same rules as any statement. It is
 * never saved, exported or backed up, because a published price is not a statement (FD-043).
 *
 * `months` says which month each entry is reported in. The day belongs to its own calendar month and never closes the
 * month before, as an early statement would.
 */
export function upToNewest(
  state: LedgerState,
  newest: NewestDay,
): { readonly state: LedgerState; readonly months: readonly number[] } {
  const last = state.snapshots.at(-1);
  if (last === undefined) throw new Error("A newest day needs a statement before it.");
  let fundsSubtotal = ZERO_CENTS;
  const holdings: Record<string, Holding> = {};
  for (const [isin, holding] of Object.entries(last.holdings)) {
    const value = newest.funds.get(isin)?.value ?? holding.value;
    fundsSubtotal = exact(addCents(fundsSubtotal, value));
    holdings[isin] = {
      ...holding,
      value,
      moneyIn: ZERO_CENTS,
      moneyOut: ZERO_CENTS,
      action: holding.status === "closed" ? "Closed" : "Keep",
      cashVerified: true,
      comment: "",
    };
  }
  const day: Snapshot = { date: newest.date, fundsSubtotal, holdings };
  return {
    state: { ...state, snapshots: [...state.snapshots, day] },
    months: [...reportingMonths(state.snapshots.map(({ date }) => date)), monthSerial(newest.date)],
  };
}
