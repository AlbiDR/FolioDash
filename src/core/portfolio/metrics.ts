import type { IsoDate } from "../values/iso-date";
import { reportingMonths } from "../statements/statement-labels";
import type { HoldingStatus, LedgerState, Snapshot } from "./ledger";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../values/money";
import { type ValueChange, valueChange } from "./value-change";

/*
 * Reporting policy "observed-cash-v1" (decision FD-033, 2026-12-20). It replaces
 * legacy-parity-v1 (FD-007) and period-close-v1 (FD-031) altogether.
 *
 * - One cash-timing rule: money moved between two statements counts on the date of
 *   the first statement that records it, the end of the gap. That date is the latest
 *   the money can have moved, so no date is invented (FIN-10).
 * - Net invested is cumulative cash in minus cash out. Gain is value minus net
 *   invested; a closed fund keeps its result. A percentage needs a positive
 *   denominator and is otherwise unavailable, never zero.
 * - A fund's gain percentage is over its net invested while it is held. Once it is sold
 *   out, net invested is only the sale's result with its sign turned, so the percentage
 *   is over its total invested: all the money ever paid into it (FD-038).
 * - A step between consecutive statements returns its change in gain over its
 *   opening value: with the cash at the end, (closing value - cash) / opening value - 1.
 *   A step that opens at zero value is skipped, because no capital was invested during
 *   it (FIN-12); its euro result stays in the gain.
 * - A period's percentage chains its steps, the product of (1 + r) minus 1. That is
 *   a time-weighted return: the fund's own performance, whenever the cash went in.
 *   A step that cannot be measured makes the period unavailable, and so does a period
 *   with no counted step.
 * - A statement belongs to the month its name gives (`reportingMonths`, FD-025), and
 *   a month's close is the last dated entry it has. The figures of now are worked out on a
 *   history that has an entry on every month's last day (FD-046, `month-ends.ts`), so there
 *   every month closes on that day. Every figure, per statement and per month,
 *   compares with the previous month's close (month on month), the previous December's
 *   close or else the year's first January statement before it (year to date), and
 *   the close of the same month a year earlier (year on year). A missing month is a gap.
 * - A fund has a period percentage only while it is active at every statement in the
 *   period and is not reopened inside it.
 *
 * Nothing is annualised. The money-weighted return and the timing effect are in
 * `money-weighted.ts`, under the same rule.
 */

export interface FundMetrics {
  readonly value: EuroCents;
  readonly netInvested: EuroCents;
  /** All the money ever paid into the fund, whatever came out of it: what a sold fund's gain is measured against. */
  readonly totalInvested: EuroCents;
  readonly status: HoldingStatus;
  readonly gain: EuroCents;
  /**
   * The part of `gain` already fixed by the fund's last full sale: the result it was left with when its value reached
   * zero, which a later purchase does not change. Zero for a fund never sold out. `gain` is always `closedGain` plus
   * `openGain`.
   */
  readonly closedGain: EuroCents;
  /** The part of `gain` earned since the last purchase after a sale, or all of it for a fund never sold out. */
  readonly openGain: EuroCents;
  /** `gain` over `netInvested` while the fund is held, and over `totalInvested` once it is closed. */
  readonly gainPercent: number | null;
  readonly monthlyGain: EuroCents | null;
  readonly monthlyGainPercent: number | null;
  /** The fund's own part of the portfolio's year to date and year on year: of all funds together they add up to it. */
  readonly yearToDateGain: EuroCents | null;
  /** Null, like the other percentages of a fund, when it was not held throughout. */
  readonly yearToDatePercent: number | null;
  /** How far the value moved since then, and how much of it was the person's own money. */
  readonly yearToDateChange: ValueChange | null;
  readonly yearOverYearGain: EuroCents | null;
  readonly yearOverYearPercent: number | null;
  /** Share of the funds subtotal, 0 to 1. */
  readonly share: number | null;
}

export interface StatementMetrics {
  readonly date: IsoDate;
  readonly total: EuroCents;
  readonly invested: EuroCents;
  readonly gain: EuroCents;
  readonly gainPercent: number | null;
  /** True when the previous month has a close to compare with. */
  readonly consecutive: boolean;
  /** The date of the statement the figures below were compared with. Names the baseline only; it changes no figure. */
  readonly previousDate: IsoDate | null;
  readonly yearToDateFrom: IsoDate | null;
  readonly yearOverYearFrom: IsoDate | null;
  /** Change in gain since the previous row's statement, across any gap. */
  readonly periodGain: EuroCents | null;
  readonly monthlyGain: EuroCents | null;
  readonly monthlyGainPercent: number | null;
  readonly yearToDateGain: EuroCents | null;
  readonly yearToDatePercent: number | null;
  /** How far the value moved since then, and how much of it was the person's own money. */
  readonly yearToDateChange: ValueChange | null;
  readonly yearOverYearGain: EuroCents | null;
  readonly yearOverYearPercent: number | null;
  /** True when any cash moved or any cash figure is reconstructed, so the cash timing behind a percentage is unknown. */
  readonly estimated: boolean;
  readonly funds: Readonly<Record<string, FundMetrics>>;
}

export function exact(amount: EuroCents | null): EuroCents {
  if (amount === null) throw new Error("A ledger amount is outside the supported range.");
  return amount;
}

function sum(values: readonly EuroCents[]): EuroCents {
  let total = ZERO_CENTS;
  for (const value of values) total = exact(addCents(total, value));
  return total;
}

/** An amount over a denominator, or null when the denominator is not positive. */
export function ratio(amount: EuroCents | null, denominator: number): number | null {
  if (amount === null || !(denominator > 0)) return null;
  const result = amount / denominator;
  return Number.isFinite(result) ? result : null;
}

/** One step's return, `"skip"` when it opens at zero value, null when it cannot be measured. */
export type Step = number | null | "skip";

/** The single step every period percentage is built from: change in gain over the opening value (cash at the end). */
export function stepReturn(gainChange: EuroCents, openingValue: number): Step {
  return openingValue === 0 ? "skip" : ratio(gainChange, openingValue);
}

/** Compounds steps. One counted step is returned exactly. */
export function chain(steps: readonly Step[]): number | null {
  if (steps.includes(null)) return null;
  const counted = steps.filter((entry): entry is number => typeof entry === "number");
  if (counted.length === 0) return null;
  const result = counted.reduce((total, next) => (1 + total) * (1 + next) - 1);
  return Number.isFinite(result) ? result : null;
}

function netInvestedOf(snapshot: Snapshot): EuroCents {
  return sum(Object.values(snapshot.holdings).map((holding) => holding.netInvested));
}

export function statementAmounts(snapshot: Snapshot): Pick<StatementMetrics, "total" | "invested" | "gain"> {
  const total = snapshot.fundsSubtotal;
  const invested = netInvestedOf(snapshot);
  return { total, invested, gain: exact(subtractCents(total, invested)) };
}

/** One statement with its portfolio amounts. */
export interface ReportPoint {
  readonly snapshot: Snapshot;
  readonly total: EuroCents;
  readonly invested: EuroCents;
  readonly gain: EuroCents;
}

export function reportPoints(state: LedgerState): ReportPoint[] {
  return state.snapshots.map((snapshot) => ({ snapshot, ...statementAmounts(snapshot) }));
}

/** The portfolio's time-weighted return from statement `from` to statement `to`. */
export function portfolioReturn(points: readonly ReportPoint[], from: number, to: number): number | null {
  const steps: Step[] = [];
  for (let index = from + 1; index <= to; index++) {
    const before = points[index - 1];
    const after = points[index];
    if (before === undefined || after === undefined) return null;
    steps.push(stepReturn(exact(subtractCents(after.gain, before.gain)), before.total));
  }
  return chain(steps);
}

function fundGain(snapshot: Snapshot | undefined, isin: string): EuroCents {
  const holding = snapshot?.holdings[isin];
  return holding === undefined ? ZERO_CENTS : exact(subtractCents(holding.value, holding.netInvested));
}

/**
 * Each fund's gain as fixed by its last full sale, at every statement: its value then (zero) less the net invested it was
 * left with. Cash in and out never change it afterwards, so a purchase after the sale adds to the open gain only. No
 * cost-basis method is involved, because only a whole sale-out is counted. One forward pass, so a long history costs
 * no more than its size.
 */
export function closedGains(points: readonly ReportPoint[]): readonly ReadonlyMap<string, EuroCents>[] {
  const fixed = new Map<string, EuroCents>();
  return points.map((point) => {
    for (const [isin, holding] of Object.entries(point.snapshot.holdings))
      if (holding.action === "Close") fixed.set(isin, exact(subtractCents(holding.value, holding.netInvested)));
    return new Map(fixed);
  });
}

/**
 * All the money paid into each fund up to every statement: the net invested it was first recorded with, plus every later
 * payment, a purchase after a sale included. Money taken out never lowers it, nor does an opening amount below zero,
 * which says only that more had come out than went in.
 */
export function totalsInvested(points: readonly ReportPoint[]): readonly ReadonlyMap<string, EuroCents>[] {
  const paid = new Map<string, EuroCents>();
  return points.map((point) => {
    for (const [isin, holding] of Object.entries(point.snapshot.holdings)) {
      const added = holding.action === "Start" ? (Math.max(holding.netInvested, 0) as EuroCents) : holding.moneyIn;
      paid.set(isin, exact(addCents(paid.get(isin) ?? ZERO_CENTS, added)));
    }
    return new Map(paid);
  });
}

/** One fund's time-weighted return from statement `from` to statement `to`, while it is held throughout. */
export function fundReturn(points: readonly ReportPoint[], isin: string, from: number, to: number): number | null {
  const steps: Step[] = [];
  for (let index = from + 1; index <= to; index++) {
    const before = points[index - 1]?.snapshot.holdings[isin];
    const after = points[index]?.snapshot.holdings[isin];
    if (before === undefined || after === undefined) return null;
    if (before.status !== "active" || after.status !== "active" || after.action === "Reopen") return null;
    const gainChange = exact(
      subtractCents(fundGain(points[index]?.snapshot, isin), fundGain(points[index - 1]?.snapshot, isin)),
    );
    steps.push(stepReturn(gainChange, before.value));
  }
  return chain(steps);
}

/** The statements, their reporting months and each month's first statement and close. */
export interface ReportFrame {
  readonly points: readonly ReportPoint[];
  readonly months: readonly number[];
  /** Month serial to the index of its last statement, in month order. */
  readonly closeOf: ReadonlyMap<number, number>;
  readonly firstOf: ReadonlyMap<number, number>;
  /** Per statement, each fund's gain fixed by its last full sale up to it (`closedGains`); a fund never sold is absent. */
  readonly closed: readonly ReadonlyMap<string, EuroCents>[];
  /** Per statement, all the money paid into each fund up to it (`totalsInvested`). */
  readonly paid: readonly ReadonlyMap<string, EuroCents>[];
}

/** `months` names the month of every entry where they are not all statements (`upToNewest`). */
export function reportFrame(
  state: LedgerState,
  months: readonly number[] = reportingMonths(state.snapshots.map((snapshot) => snapshot.date)),
): ReportFrame {
  const closeOf = new Map<number, number>();
  const firstOf = new Map<number, number>();
  months.forEach((month, index) => {
    closeOf.set(month, index);
    if (!firstOf.has(month)) firstOf.set(month, index);
  });
  const points = reportPoints(state);
  return { points, months, closeOf, firstOf, closed: closedGains(points), paid: totalsInvested(points) };
}

const moved = (snapshot: Snapshot): boolean =>
  Object.values(snapshot.holdings).some((holding) => holding.moneyIn !== 0 || holding.moneyOut !== 0);

/**
 * The figures of statement `index`. `previous` names the row before it, whose statements after it up to `index` are
 * this row's own: the previous statement for a statement row, the previous month's close for a month row.
 */
export function reportRow(frame: ReportFrame, index: number, previous: number | undefined): StatementMetrics {
  const point = frame.points[index];
  const month = frame.months[index];
  if (point === undefined || month === undefined) throw new Error("A reported statement is missing.");
  const open = frame.closeOf.get(month - 1);
  const january = Math.floor(month / 12) * 12;
  const firstJanuary = frame.firstOf.get(january);
  const yearStart =
    frame.closeOf.get(january - 1) ?? (firstJanuary !== undefined && firstJanuary < index ? firstJanuary : undefined);
  const lastYear = frame.closeOf.get(month - 12);
  const prior = previous === undefined ? undefined : frame.points[previous];
  const change = (from: number | undefined): EuroCents | null => {
    const base = from === undefined ? undefined : frame.points[from];
    return base === undefined ? null : exact(subtractCents(point.gain, base.gain));
  };

  const first = yearStart === undefined ? undefined : frame.points[yearStart];

  const funds: Record<string, FundMetrics> = {};
  for (const [isin, holding] of Object.entries(point.snapshot.holdings)) {
    const gain = exact(subtractCents(holding.value, holding.netInvested));
    const closedGain = frame.closed[index]?.get(isin) ?? ZERO_CENTS;
    const totalInvested = frame.paid[index]?.get(isin) ?? ZERO_CENTS;
    const gainSince = (from: number | undefined): EuroCents | null =>
      from === undefined ? null : exact(subtractCents(gain, fundGain(frame.points[from]?.snapshot, isin)));
    const returnSince = (from: number | undefined): number | null =>
      from === undefined ? null : fundReturn(frame.points, isin, from, index);
    const start = yearStart === undefined ? undefined : frame.points[yearStart]?.snapshot.holdings[isin];
    funds[isin] = {
      value: holding.value,
      netInvested: holding.netInvested,
      totalInvested,
      status: holding.status,
      gain,
      closedGain,
      openGain: exact(subtractCents(gain, closedGain)),
      gainPercent: ratio(gain, holding.status === "closed" ? totalInvested : holding.netInvested),
      monthlyGain: gainSince(open),
      monthlyGainPercent: returnSince(open),
      yearToDateGain: gainSince(yearStart),
      yearToDatePercent: returnSince(yearStart),
      yearToDateChange:
        yearStart === undefined
          ? null
          : valueChange(
              { value: start?.value ?? ZERO_CENTS, invested: start?.netInvested ?? ZERO_CENTS },
              { value: holding.value, invested: holding.netInvested },
            ),
      yearOverYearGain: gainSince(lastYear),
      yearOverYearPercent: returnSince(lastYear),
      share: ratio(holding.value, point.total),
    };
  }

  const own = frame.points.slice(previous === undefined ? 0 : previous + 1, index + 1);
  return {
    date: point.snapshot.date,
    total: point.total,
    invested: point.invested,
    gain: point.gain,
    gainPercent: ratio(point.gain, point.invested),
    consecutive: open !== undefined,
    previousDate: prior?.snapshot.date ?? null,
    yearToDateFrom: yearStart === undefined ? null : (frame.points[yearStart]?.snapshot.date ?? null),
    yearOverYearFrom: lastYear === undefined ? null : (frame.points[lastYear]?.snapshot.date ?? null),
    periodGain: prior === undefined ? null : exact(subtractCents(point.gain, prior.gain)),
    monthlyGain: change(open),
    monthlyGainPercent: open === undefined ? null : portfolioReturn(frame.points, open, index),
    yearToDateGain: change(yearStart),
    yearToDatePercent: yearStart === undefined ? null : portfolioReturn(frame.points, yearStart, index),
    yearToDateChange:
      first === undefined
        ? null
        : valueChange(
            { value: first.total, invested: first.invested },
            { value: point.total, invested: point.invested },
          ),
    yearOverYearGain: change(lastYear),
    yearOverYearPercent: lastYear === undefined ? null : portfolioReturn(frame.points, lastYear, index),
    estimated: own.some(
      (entry) =>
        moved(entry.snapshot) || Object.values(entry.snapshot.holdings).some((holding) => !holding.cashVerified),
    ),
    funds,
  };
}

/** The figures of every recorded statement. Pure and deterministic. */
export function computeMetrics(state: LedgerState): StatementMetrics[] {
  const frame = reportFrame(state);
  return frame.points.map((_, index) => reportRow(frame, index, index === 0 ? undefined : index - 1));
}
