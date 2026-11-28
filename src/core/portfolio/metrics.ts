import { type IsoDate, monthSerial } from "../values/iso-date";
import type { HoldingStatus, LedgerState, Snapshot } from "./ledger";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../values/money";

/**
 * Reporting policy "legacy-parity-v1" (initial policy accepted in decision FD-007).
 *
 * These are the definitions of the existing Sheets project, kept and labelled so
 * results can be compared with it. They are not a statement that these are the
 * right definitions, and a different method needs its own decision:
 *
 * - Net invested is cumulative cash in minus cash out. A closed fund keeps its
 *   result, so realised gains stay in the totals.
 * - Gain is value minus net invested. A percentage needs a positive denominator
 *   and is otherwise unavailable, never zero.
 * - Month on month needs the previous statement to fall in the immediately
 *   preceding calendar month. Its percentage assumes cash moved before the return.
 * - Year to date is the change in gain since the January statement of the same
 *   year. It is not a return since 1 January.
 * - Year on year is the change in gain against the statement of the same
 *   calendar month one year earlier.
 *
 * None of these is annualised, and none is a time-weighted or money-weighted
 * return. Percentages that depend on when cash moved are estimates.
 */
export const REPORTING_POLICY = "legacy-parity-v1";

export interface FundMetrics {
  readonly value: EuroCents;
  readonly netInvested: EuroCents;
  readonly status: HoldingStatus;
  readonly gain: EuroCents;
  readonly gainPercent: number | null;
  readonly monthlyGain: EuroCents | null;
  readonly monthlyGainPercent: number | null;
  /** Share of the funds subtotal, 0 to 1. */
  readonly share: number | null;
}

export interface StatementMetrics {
  readonly date: IsoDate;
  readonly total: EuroCents;
  readonly invested: EuroCents;
  readonly gain: EuroCents;
  readonly gainPercent: number | null;
  /** True when the previous statement is in the immediately preceding calendar month. */
  readonly consecutive: boolean;
  /** The date of the statement the figures below were compared with. Names the baseline only; it changes no figure. */
  readonly previousDate: IsoDate | null;
  readonly yearToDateFrom: IsoDate | null;
  readonly yearOverYearFrom: IsoDate | null;
  /** Change in gain since the previous statement, across any gap. */
  readonly periodGain: EuroCents | null;
  readonly monthlyGain: EuroCents | null;
  readonly monthlyGainPercent: number | null;
  readonly yearToDateGain: EuroCents | null;
  readonly yearToDatePercent: number | null;
  readonly yearOverYearGain: EuroCents | null;
  readonly yearOverYearPercent: number | null;
  /** True when any cash moved or any cash figure is reconstructed, so percentages are estimates. */
  readonly estimated: boolean;
  readonly funds: Readonly<Record<string, FundMetrics>>;
}

function exact(amount: EuroCents | null): EuroCents {
  if (amount === null) throw new Error("A ledger amount is outside the supported range.");
  return amount;
}

function sum(values: readonly EuroCents[]): EuroCents {
  let total = ZERO_CENTS;
  for (const value of values) total = exact(addCents(total, value));
  return total;
}

/** An amount over a denominator, or null when the denominator is not positive. */
function ratio(amount: EuroCents | null, denominator: number): number | null {
  if (amount === null || !(denominator > 0)) return null;
  const result = amount / denominator;
  return Number.isFinite(result) ? result : null;
}

function netInvestedOf(snapshot: Snapshot): EuroCents {
  return sum(Object.values(snapshot.holdings).map((holding) => holding.netInvested));
}

function statementAmounts(snapshot: Snapshot): Pick<StatementMetrics, "total" | "invested" | "gain"> {
  const total = snapshot.fundsSubtotal;
  const invested = netInvestedOf(snapshot);
  return { total, invested, gain: exact(subtractCents(total, invested)) };
}

/** Selects earlier observations for the legacy report without inspecting their values. */
function legacyBaselines(
  date: IsoDate,
  previous: IsoDate | undefined,
  firstByMonth: Map<number, number>,
  index: number,
) {
  const month = monthSerial(date);
  const consecutive = previous !== undefined && monthSerial(previous) === month - 1;
  const january = firstByMonth.get(Math.floor(month / 12) * 12) ?? -1;
  const lastYear = firstByMonth.get(month - 12) ?? -1;
  // Only earlier observations qualify. Keep the first observation in a month.
  if (!firstByMonth.has(month)) firstByMonth.set(month, index);
  return { consecutive, january, lastYear };
}

/** Computes the reporting figures for every recorded statement. Pure and deterministic. */
export function computeMetrics(state: LedgerState, fromMonthlyEndpoints = false): StatementMetrics[] {
  const results: StatementMetrics[] = [];
  const firstByMonth = new Map<number, number>();

  state.snapshots.forEach((snapshot, index) => {
    const previous = index > 0 ? state.snapshots[index - 1] : undefined;
    const { total, invested: netInvested, gain } = statementAmounts(snapshot);
    const prior = results[index - 1];
    const { consecutive, january, lastYear } = legacyBaselines(snapshot.date, previous?.date, firstByMonth, index);
    const periodGain = prior === undefined ? null : exact(subtractCents(gain, prior.gain));
    const monthlyGain = consecutive ? periodGain : null;
    const monthlyDenominator = prior === undefined ? 0 : prior.total + netInvested - prior.invested;

    const change = (baseline: number): { gain: EuroCents; base: number; from: IsoDate } | null => {
      const earlier = results[baseline];
      if (earlier === undefined) return null;
      return {
        gain: exact(subtractCents(gain, earlier.gain)),
        base: earlier.total,
        from: earlier.date,
      };
    };
    const yearToDate = change(january);
    const yearOverYear = change(lastYear);

    const funds: Record<string, FundMetrics> = {};
    for (const [isin, holding] of Object.entries(snapshot.holdings)) {
      const before = previous?.holdings[isin];
      const fundGain = exact(subtractCents(holding.value, holding.netInvested));
      const priorGain = before === undefined ? ZERO_CENTS : exact(subtractCents(before.value, before.netInvested));
      const fundPeriod = previous === undefined ? null : exact(subtractCents(fundGain, priorGain));
      const fundMonthly = consecutive ? fundPeriod : null;
      const comparable =
        before !== undefined && before.status === "active" && holding.status === "active" ? before : null;
      const cash =
        fromMonthlyEndpoints && before !== undefined
          ? holding.netInvested - before.netInvested
          : holding.moneyIn - holding.moneyOut;
      funds[isin] = {
        value: holding.value,
        netInvested: holding.netInvested,
        status: holding.status,
        gain: fundGain,
        gainPercent: ratio(fundGain, holding.netInvested),
        monthlyGain: fundMonthly,
        monthlyGainPercent:
          consecutive && comparable !== null
            ? ratio(
                fundMonthly,
                fromMonthlyEndpoints ? comparable.value + cash : comparable.value + holding.moneyIn - holding.moneyOut,
              )
            : null,
        share: ratio(holding.value, total),
      };
    }

    results.push({
      date: snapshot.date,
      total,
      invested: netInvested,
      gain,
      gainPercent: ratio(gain, netInvested),
      consecutive,
      previousDate: previous?.date ?? null,
      yearToDateFrom: yearToDate?.from ?? null,
      yearOverYearFrom: yearOverYear?.from ?? null,
      periodGain,
      monthlyGain,
      monthlyGainPercent: consecutive ? ratio(monthlyGain, monthlyDenominator) : null,
      yearToDateGain: yearToDate?.gain ?? null,
      yearToDatePercent: yearToDate === null ? null : ratio(yearToDate.gain, yearToDate.base),
      yearOverYearGain: yearOverYear?.gain ?? null,
      yearOverYearPercent: yearOverYear === null ? null : ratio(yearOverYear.gain, yearOverYear.base),
      estimated: Object.values(snapshot.holdings).some(
        (holding) => holding.moneyIn !== 0 || holding.moneyOut !== 0 || !holding.cashVerified,
      ),
      funds,
    });
  });
  return results;
}

/** The latest actual valuation in each calendar month, evaluated with the existing endpoint formulas. */
export function computeCalendarMonthMetrics(state: LedgerState): StatementMetrics[] {
  const endpoints = new Map<number, Snapshot>();
  const changedEpisodes = new Map<number, Set<string>>();
  for (const snapshot of state.snapshots) {
    const month = monthSerial(snapshot.date);
    endpoints.set(month, snapshot);
    for (const [isin, holding] of Object.entries(snapshot.holdings)) {
      if (holding.action !== "Close" && holding.action !== "Reopen") continue;
      const affected = changedEpisodes.get(month) ?? new Set<string>();
      affected.add(isin);
      changedEpisodes.set(month, affected);
    }
  }
  return computeMetrics({ ...state, snapshots: [...endpoints.values()] }, true).map((entry) => {
    const affected = changedEpisodes.get(monthSerial(entry.date));
    if (affected === undefined) return entry;
    const funds = Object.fromEntries(
      Object.entries(entry.funds).map(([isin, fund]) => [
        isin,
        affected.has(isin) ? { ...fund, monthlyGainPercent: null } : fund,
      ]),
    );
    return { ...entry, funds };
  });
}
