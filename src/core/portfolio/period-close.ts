import { type IsoDate, daysInMonth, toIsoDate, toSpreadsheetSerial } from "../values/iso-date";
import { reportingMonths } from "../statements/statement-labels";
import type { LedgerState, Snapshot } from "./ledger";
import { type EuroCents, ZERO_CENTS, subtractCents } from "../values/money";
import { type FundMetrics, type StatementMetrics, exact, ratio, statementAmounts, stepReturn } from "./metrics";

/**
 * Reporting policy "period-close-v1" (owner decisions D1 and D3, FD-031, 2026-11-29).
 *
 * For a history with any number of statements per month:
 *
 * - A statement belongs to the month its name gives (`reportingMonths`): an export in
 *   the last week closes its own month; one in roughly the first two weeks closes the
 *   previous month when that month has no statement of its own. A month's close is the
 *   last statement belonging to it. A month without one is a gap; nothing is interpolated.
 * - Month on month compares a close with the previous month's close.
 * - Year to date compares with the previous December's close. Without one it falls
 *   back to the legacy baseline, the year's first January statement before the close.
 * - Year on year compares with the close of the same month a year earlier.
 * - A gain is the change in gain between the two closes, exact in cents.
 * - A percentage chains the single-step estimate of every consecutive pair of
 *   statements in the period: the product of (1 + r) minus 1. Each step assumes its
 *   net cash moved at its opening valuation, so the result is an estimated
 *   cash-flow-adjusted return, never time-weighted. A step whose base is not
 *   positive makes the period unavailable; a step with zero value on both sides and
 *   no movement is skipped; a period with no counted step is unavailable.
 * - A fund has a period percentage only when it is active at every statement in the
 *   period and is neither closed nor reopened inside it.
 *
 * With one statement per month, each in the month it is dated, every figure equals
 * legacy-parity-v1 except the year-to-date baseline and the year-to-date and
 * year-on-year percentages, the differences the owner accepted in D1 and D3. An
 * early export that closes the previous month is compared as that month, where
 * legacy compared it by its date.
 */
export const PERIOD_CLOSE_POLICY = "period-close-v1";

interface Point {
  readonly snapshot: Snapshot;
  readonly total: EuroCents;
  readonly invested: EuroCents;
  readonly gain: EuroCents;
}

const moved = (snapshot: Snapshot): boolean =>
  Object.values(snapshot.holdings).some((holding) => holding.moneyIn !== 0 || holding.moneyOut !== 0);

type Step = number | null | "skip";

/**
 * One step of a period: skipped when both valuations are zero and nothing moved, otherwise the shared
 * single-step estimate, which is null when its base is not positive.
 */
function step(before: number, after: number, moved: boolean, gainChange: EuroCents, netCash: number): Step {
  return before === 0 && after === 0 && !moved ? "skip" : stepReturn(gainChange, before, netCash);
}

/** Compounds single-step estimates. One counted step is returned exactly, as legacy reports it. */
function chain(steps: readonly Step[]): number | null {
  if (steps.includes(null)) return null;
  const counted = steps.filter((entry): entry is number => typeof entry === "number");
  if (counted.length === 0) return null;
  const result = counted.reduce((total, next) => (1 + total) * (1 + next) - 1);
  return Number.isFinite(result) ? result : null;
}

function portfolioReturn(points: readonly Point[], from: number, to: number): number | null {
  const steps: Step[] = [];
  for (let index = from + 1; index <= to; index++) {
    const before = points[index - 1];
    const after = points[index];
    if (before === undefined || after === undefined) return null;
    const gainChange = exact(subtractCents(after.gain, before.gain));
    steps.push(step(before.total, after.total, moved(after.snapshot), gainChange, after.invested - before.invested));
  }
  return chain(steps);
}

function fundGain(snapshot: Snapshot | undefined, isin: string): EuroCents {
  const holding = snapshot?.holdings[isin];
  return holding === undefined ? ZERO_CENTS : exact(subtractCents(holding.value, holding.netInvested));
}

function fundReturn(points: readonly Point[], isin: string, from: number, to: number): number | null {
  const steps: Step[] = [];
  for (let index = from + 1; index <= to; index++) {
    const before = points[index - 1]?.snapshot.holdings[isin];
    const after = points[index]?.snapshot.holdings[isin];
    if (before === undefined || after === undefined) return null;
    if (before.status !== "active" || after.status !== "active" || after.action === "Reopen") return null;
    const gainChange = exact(
      subtractCents(
        exact(subtractCents(after.value, after.netInvested)),
        exact(subtractCents(before.value, before.netInvested)),
      ),
    );
    const fundMoved = after.moneyIn !== 0 || after.moneyOut !== 0;
    steps.push(step(before.value, after.value, fundMoved, gainChange, after.netInvested - before.netInvested));
  }
  return chain(steps);
}

/** One row per calendar month with a statement, closed by its last statement. Pure and deterministic. */
export function computePeriodCloseMetrics(state: LedgerState): StatementMetrics[] {
  const points: Point[] = state.snapshots.map((snapshot) => ({ snapshot, ...statementAmounts(snapshot) }));
  const months = reportingMonths(state.snapshots.map((snapshot) => snapshot.date));
  const closeOf = new Map<number, number>();
  const firstOf = new Map<number, number>();
  points.forEach((_, index) => {
    const month = months[index];
    if (month === undefined) return;
    closeOf.set(month, index);
    if (!firstOf.has(month)) firstOf.set(month, index);
  });

  const rows: StatementMetrics[] = [];
  let previousClose: number | undefined;
  for (const [month, close] of closeOf) {
    const point = points[close];
    if (point === undefined) continue;
    const date: IsoDate = point.snapshot.date;
    const open = closeOf.get(month - 1);
    const january = Math.floor(month / 12) * 12;
    const firstJanuary = firstOf.get(january);
    const yearStart =
      closeOf.get(january - 1) ?? (firstJanuary !== undefined && firstJanuary < close ? firstJanuary : undefined);
    const lastYear = closeOf.get(month - 12);
    const prior = previousClose === undefined ? undefined : points[previousClose];
    const change = (from: number | undefined): EuroCents | null => {
      const base = from === undefined ? undefined : points[from];
      return base === undefined ? null : exact(subtractCents(point.gain, base.gain));
    };
    const monthlyGain = change(open);

    const funds: Record<string, FundMetrics> = {};
    const opening = open === undefined ? undefined : points[open]?.snapshot;
    for (const [isin, holding] of Object.entries(point.snapshot.holdings)) {
      const gain = exact(subtractCents(holding.value, holding.netInvested));
      funds[isin] = {
        value: holding.value,
        netInvested: holding.netInvested,
        status: holding.status,
        gain,
        gainPercent: ratio(gain, holding.netInvested),
        monthlyGain: open === undefined ? null : exact(subtractCents(gain, fundGain(opening, isin))),
        monthlyGainPercent: open === undefined ? null : fundReturn(points, isin, open, close),
        share: ratio(holding.value, point.total),
      };
    }

    const attributed = points.slice(previousClose === undefined ? 0 : previousClose + 1, close + 1);
    rows.push({
      date,
      total: point.total,
      invested: point.invested,
      gain: point.gain,
      gainPercent: ratio(point.gain, point.invested),
      consecutive: open !== undefined,
      previousDate: prior?.snapshot.date ?? null,
      yearToDateFrom: yearStart === undefined ? null : (points[yearStart]?.snapshot.date ?? null),
      yearOverYearFrom: lastYear === undefined ? null : (points[lastYear]?.snapshot.date ?? null),
      periodGain: prior === undefined ? null : exact(subtractCents(point.gain, prior.gain)),
      monthlyGain,
      monthlyGainPercent: open === undefined ? null : portfolioReturn(points, open, close),
      yearToDateGain: change(yearStart),
      yearToDatePercent: yearStart === undefined ? null : portfolioReturn(points, yearStart, close),
      yearOverYearGain: change(lastYear),
      yearOverYearPercent: lastYear === undefined ? null : portfolioReturn(points, lastYear, close),
      estimated: attributed.some(
        (entry) =>
          moved(entry.snapshot) || Object.values(entry.snapshot.holdings).some((holding) => !holding.cashVerified),
      ),
      funds,
    });
    previousClose = close;
  }
  return rows;
}

/** A rolling calendar-month comparison using actual statement dates, never value-only checkpoints. */
export interface PastMonthComparison {
  readonly target: IsoDate;
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly gain: EuroCents;
  readonly percent: number | null;
}

/** Nearest statement within seven days of the calendar-month target; ties prefer the earlier date. */
export function computePastMonthComparison(state: LedgerState): PastMonthComparison | null {
  const snapshots = state.snapshots;
  const latest = snapshots.at(-1);
  if (latest === undefined || snapshots.length < 2) return null;
  const year = Number(latest.date.slice(0, 4));
  const month = Number(latest.date.slice(5, 7));
  const day = Number(latest.date.slice(8, 10));
  const previousYear = month === 1 ? year - 1 : year;
  const previousMonth = month === 1 ? 12 : month - 1;
  const endDay = daysInMonth(previousYear, previousMonth);
  const target = toIsoDate(previousYear, previousMonth, Math.min(day, endDay));
  if (target === null) return null;
  const targetSerial = toSpreadsheetSerial(target);
  let opening = -1;
  let nearest = 8;
  for (let index = 0; index < snapshots.length - 1; index++) {
    const candidate = snapshots[index];
    if (candidate === undefined || candidate.date >= latest.date) continue;
    const distance = Math.abs(toSpreadsheetSerial(candidate.date) - targetSerial);
    if (distance < nearest) {
      nearest = distance;
      opening = index;
    }
  }
  if (opening < 0) return null;
  const points: Point[] = snapshots.map((snapshot) => ({ snapshot, ...statementAmounts(snapshot) }));
  const from = points[opening];
  const to = points.at(-1);
  if (from === undefined || to === undefined) return null;
  return {
    target,
    from: from.snapshot.date,
    to: to.snapshot.date,
    gain: exact(subtractCents(to.gain, from.gain)),
    percent: portfolioReturn(points, opening, points.length - 1),
  };
}

/** One calendar year's total return, for the Monthly returns grid. */
export interface YearTotal {
  readonly year: number;
  /** The year's estimated return, compounded as Year to date is; null when no step in the year can be measured. */
  readonly percent: number | null;
  /** The first month, 1 to 12, with a month-on-month return in this year, which names a partial year; null when none. */
  readonly firstMonth: number | null;
  /** True for the history's first year, measured from the first statement because no December close comes before it. */
  readonly partial: boolean;
  /** The close the total is measured to: the year's last close, or the latest statement in the current year. */
  readonly to: IsoDate;
}

/**
 * Each calendar year's total return, newest last, from figures this policy already gives (period-close-v1). A year is
 * the reporting year of its closes. Its total is `yearToDatePercent` of its last close, so the current year's total is
 * exactly the Year to date figure, unfinished month included, and a past year's is measured from the previous
 * December's close. The first year has no December close before it, so its total is the chained return from the first
 * statement to its last close. Month cells are never compounded again, so a missing month cannot make a total disagree
 * with Year to date. Pure and deterministic.
 */
export function computeYearTotals(state: LedgerState): YearTotal[] {
  const rows = computePeriodCloseMetrics(state);
  const dates = state.snapshots.map((snapshot) => snapshot.date);
  const months = reportingMonths(dates);
  const points: Point[] = state.snapshots.map((snapshot) => ({ snapshot, ...statementAmounts(snapshot) }));
  const byYear = new Map<number, { readonly month: number; readonly row: StatementMetrics }[]>();
  for (const row of rows) {
    const month = months[dates.indexOf(row.date)];
    if (month === undefined) continue;
    const year = Math.floor(month / 12);
    byYear.set(year, [...(byYear.get(year) ?? []), { month, row }]);
  }
  const first = Math.min(...byYear.keys());
  return [...byYear].map(([year, entries]) => {
    const last = entries[entries.length - 1];
    if (last === undefined) throw new Error("A reporting year has no close.");
    const partial = year === first;
    const withReturn = entries.find((entry) => entry.row.monthlyGainPercent !== null);
    return {
      year,
      percent: partial ? portfolioReturn(points, 0, dates.indexOf(last.row.date)) : last.row.yearToDatePercent,
      firstMonth: withReturn === undefined ? null : (withReturn.month % 12) + 1,
      partial,
      to: last.row.date,
    };
  });
}
