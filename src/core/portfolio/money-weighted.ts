import { dayNumber } from "../values/iso-date";
import type { ReportPoint } from "./metrics";

/**
 * Money-weighted return and timing effect under reporting policy "observed-cash-v1"
 * (FD-033; see `metrics.ts`).
 *
 * The time-weighted return says how the fund did. The money-weighted return says how
 * the money you put in did, so it depends on when you added or took it out. Their
 * difference, the timing effect, is what your timing added or cost, in percentage points.
 *
 * Cash counts at the statement that first records it. A period's flows are the opening
 * value (paid in), each later statement's net cash on its date, and the closing value
 * (received). The return is the single growth over the period that brings them to
 * zero. It is reported over the same period as the time-weighted return, never
 * annualised, and is unavailable when no single answer exists.
 */

/** A dated amount seen from the investor: money paid in is negative, money received or still held is positive. */
export interface Flow {
  /** Days since the period's first flow. */
  readonly day: number;
  readonly cents: number;
}

/** The search range for the period's growth factor: from losing all but a millionth to a millionfold gain. */
const LOWEST = 1e-6;
const HIGHEST = 1e6;
const GRID = 1200;

/**
 * The growth over the whole period, minus one, that makes the flows' value at the end zero: with T the period's length
 * in days, each flow grows by (1 + r) to the power (T - day) / T. Null when the period has no length, no money is at
 * stake, or the flows give no answer or more than one.
 */
export function moneyWeightedPeriodReturn(flows: readonly Flow[]): number | null {
  if (flows.length < 2 || flows.some((flow) => !Number.isFinite(flow.day) || !Number.isSafeInteger(flow.cents)))
    return null;
  const first = Math.min(...flows.map((flow) => flow.day));
  const length = Math.max(...flows.map((flow) => flow.day)) - first;
  if (!(length > 0) || flows.every((flow) => flow.cents === 0)) return null;
  // The period runs over every flow, but one that moved no money adds zero at any growth, so it is not evaluated.
  const terms = flows
    .filter((flow) => flow.cents !== 0)
    .map((flow) => ({ cents: flow.cents, power: (length - (flow.day - first)) / length }));
  const atEnd = (growth: number): number => terms.reduce((total, term) => total + term.cents * growth ** term.power, 0);

  // Every sign change on a fine logarithmic grid is a separate answer; only exactly one is accepted.
  const step = Math.log(HIGHEST / LOWEST) / GRID;
  let bracket: readonly [number, number] | null = null;
  let answers = 0;
  let previous = atEnd(LOWEST);
  if (previous === 0) {
    answers += 1;
    bracket = [LOWEST, LOWEST];
  }
  for (let index = 1; index <= GRID; index++) {
    const growth = LOWEST * Math.exp(step * index);
    const value = atEnd(growth);
    if (value === 0) {
      answers += 1;
      bracket = [growth, growth];
    } else if (previous !== 0 && Math.sign(value) !== Math.sign(previous)) {
      answers += 1;
      bracket = [LOWEST * Math.exp(step * (index - 1)), growth];
    }
    previous = value;
  }
  if (answers !== 1 || bracket === null) return null;
  let [low, high] = bracket;
  const lowSign = Math.sign(atEnd(low));
  for (let iteration = 0; iteration < 200 && high - low > 1e-15 * high; iteration++) {
    const middle = (low + high) / 2;
    if (Math.sign(atEnd(middle)) === lowSign) low = middle;
    else high = middle;
  }
  return (low + high) / 2 - 1;
}

function flowsOf(
  points: readonly ReportPoint[],
  from: number,
  to: number,
  read: (point: ReportPoint) => { readonly value: number; readonly invested: number } | null,
): Flow[] | null {
  const start = points[from];
  if (start === undefined || to <= from) return null;
  const opening = read(start);
  if (opening === null) return null;
  const origin = dayNumber(start.snapshot.date);
  const flows: Flow[] = [{ day: 0, cents: -opening.value }];
  let invested = opening.invested;
  for (let index = from + 1; index <= to; index++) {
    const point = points[index];
    const current = point === undefined ? null : read(point);
    if (point === undefined || current === null) return null;
    const day = dayNumber(point.snapshot.date) - origin;
    flows.push({ day, cents: -(current.invested - invested) });
    invested = current.invested;
    if (index === to) flows.push({ day, cents: current.value });
  }
  return flows;
}

/** The portfolio's money-weighted return from statement `from` to statement `to`. */
export function portfolioMoneyWeighted(points: readonly ReportPoint[], from: number, to: number): number | null {
  const flows = flowsOf(points, from, to, (point) => ({ value: point.total, invested: point.invested }));
  return flows === null ? null : moneyWeightedPeriodReturn(flows);
}

/**
 * One fund's money-weighted return from statement `from` to statement `to`. Like its time-weighted return, it needs
 * the fund active at every statement in the period and not reopened inside it.
 */
export function fundMoneyWeighted(
  points: readonly ReportPoint[],
  isin: string,
  from: number,
  to: number,
): number | null {
  const flows = flowsOf(points, from, to, (point) => {
    const holding = point.snapshot.holdings[isin];
    if (holding?.status !== "active" || (point !== points[from] && holding.action === "Reopen")) return null;
    return { value: holding.value, invested: holding.netInvested };
  });
  return flows === null ? null : moneyWeightedPeriodReturn(flows);
}

/** What timing added (positive) or cost (negative): money-weighted minus time-weighted, in fractions of one. */
export function timingEffect(moneyWeighted: number | null, timeWeighted: number | null): number | null {
  if (moneyWeighted === null || timeWeighted === null) return null;
  const result = moneyWeighted - timeWeighted;
  return Number.isFinite(result) ? result : null;
}
