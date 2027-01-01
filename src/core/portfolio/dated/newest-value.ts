import type { MarketLine } from "../../prices/market-days";
import { DAY_MILLISECONDS, type IsoDate, fromDayNumber, monthSerial } from "../../values/iso-date";
import { type EuroCents, ZERO_CENTS, addCents } from "../../values/money";
import type { Holding, LedgerState, Snapshot } from "../ledger";
import { exact } from "../metrics";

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

/** A history with days that are no statement in it, and the month each entry is reported in. */
export interface DatedHistory {
  readonly state: LedgerState;
  readonly months: readonly number[];
  /** Each of those days, with how many of the funds held have a price on it: none where it is an estimate. */
  readonly added: ReadonlyMap<IsoDate, Pick<NewestDay, "priced" | "held">>;
}

/** A day that is no statement: every fund's shares and money as the entry before it left them, at the values given. */
export function dayAfter(
  before: Snapshot,
  date: IsoDate,
  valueOf: (isin: string, holding: Holding) => EuroCents,
): Snapshot {
  let fundsSubtotal = ZERO_CENTS;
  const holdings: Record<string, Holding> = {};
  for (const [isin, holding] of Object.entries(before.holdings)) {
    const value = valueOf(isin, holding);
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
  return { date, fundsSubtotal, holdings };
}

/**
 * The history as it stands on the newest day: what came before, then that day, with every fund's shares and money as the
 * last statement left them. It is only for reading the figures that say "now" with the same rules as any statement. It is
 * never saved, exported or backed up, because a published price is not a statement (FD-043).
 *
 * The day belongs to its own calendar month and never closes the month before, as an early statement would.
 */
export function upToNewest({ state, months, added }: DatedHistory, newest: NewestDay): DatedHistory {
  const last = state.snapshots.at(-1);
  if (last === undefined) throw new Error("A newest day needs a statement before it.");
  const day = dayAfter(last, newest.date, (isin, holding) => newest.funds.get(isin)?.value ?? holding.value);
  return {
    state: { ...state, snapshots: [...state.snapshots, day] },
    months: [...months, monthSerial(newest.date)],
    added: new Map([...added, [newest.date, { priced: newest.priced, held: newest.held }]]),
  };
}
