import type { LedgerState } from "../../../../core/portfolio/ledger";
import { computeMetrics } from "../../../../core/portfolio/metrics";
import { computePeriodCloseMetrics } from "../../../../core/portfolio/period-close";
import { reportingMonths, statementLabels } from "../../../../core/statements/statement-labels";
import { toIsoDate } from "../../../../core/values/iso-date";
import type { OverviewFund, OverviewKpi, OverviewModel } from "../../features/overview/model/overview-model";

/**
 * Turns a ledger into the overview's model using the metrics kernel. This is the
 * composition root's stand-in for an application-layer query. The labels carry
 * the reporting policy's exact definitions so nothing is presented as more than
 * it is.
 */
export function overviewFromLedger(state: LedgerState, source: OverviewModel["source"]): OverviewModel {
  const metrics = computeMetrics(state);
  // Month rows and headline comparisons follow period-close-v1 (FD-031); each statement keeps its own point figures.
  const months = computePeriodCloseMetrics(state);
  const dates = state.snapshots.map((snapshot) => snapshot.date);
  const monthOf = new Map(reportingMonths(dates).map((month, index) => [dates[index], month]));
  const periodOf = (date: (typeof dates)[number]) => {
    const month = monthOf.get(date);
    const period = month === undefined ? null : toIsoDate(Math.floor(month / 12), (month % 12) + 1, 1);
    if (period === null) throw new Error("A month row has no reported month.");
    return period;
  };
  const latest = months.at(-1);

  const funds: OverviewFund[] = state.funds.map((fund) => {
    const current = latest?.funds[fund.isin];
    return {
      isin: fund.isin,
      name: fund.name,
      status: current?.status ?? "active",
      // A fund shows no value before it was held, nor after the statement that closed it.
      values: state.snapshots.map((snapshot) => {
        const holding = snapshot.holdings[fund.isin];
        return holding === undefined || holding.action === "Closed" ? null : holding.value;
      }),
      netInvested: state.snapshots.map((snapshot) => {
        const holding = snapshot.holdings[fund.isin];
        return holding === undefined || holding.action === "Closed" ? null : holding.netInvested;
      }),
      latest:
        current === undefined
          ? null
          : {
              value: current.value,
              netInvested: current.netInvested,
              gain: current.gain,
              gainPercent: current.gainPercent,
              monthlyGain: current.monthlyGain,
              monthlyGainPercent: current.monthlyGainPercent,
              share: current.share,
            },
    };
  });

  const kpis: OverviewKpi[] =
    latest === undefined
      ? []
      : [
          {
            label: "Fund value",
            amount: latest.total,
            percent: null,
            signed: false,
            note: "The bank's funds-only total. Account cash is not included.",
          },
          {
            label: "Net invested",
            amount: latest.invested,
            percent: null,
            signed: false,
            note: "Cash paid in minus full proceeds received, including funds you have sold.",
          },
          {
            label: "Current gain",
            amount: latest.gain,
            percent: latest.gainPercent,
            signed: true,
            note: "Value minus net invested. Includes results already realised from sold funds. The percentage is on net invested; it is not annualised.",
          },
          {
            label: "Month on month",
            amount: latest.monthlyGain,
            percent: latest.monthlyGainPercent,
            signed: true,
            note: "Change in gain since last month's close, the last statement of that month. Cash you moved is excluded. The percentage is an estimated cash-flow-adjusted return chained across this month's statements: each step assumes its cash moved at the earlier statement.",
            comparedWith: latest.monthlyGain === null ? null : latest.previousDate,
          },
          {
            label: "Year to date",
            amount: latest.yearToDateGain,
            percent: latest.yearToDatePercent,
            signed: true,
            note: "Change in gain since last December's close, or this year's first January statement when there is none. The percentage is an estimated cash-flow-adjusted return chained across the statements in between: each step assumes its cash moved at the earlier statement.",
            comparedWith: latest.yearToDateFrom,
          },
          {
            label: "Year on year",
            amount: latest.yearOverYearGain,
            percent: latest.yearOverYearPercent,
            signed: true,
            note: "Change in gain since the close of the same month last year. The percentage is an estimated cash-flow-adjusted return chained across the statements in between: each step assumes its cash moved at the earlier statement.",
            comparedWith: latest.yearOverYearFrom,
          },
        ];

  return {
    source,
    dates,
    // The same rule that names a statement decides the month row it is reported in.
    labels: statementLabels(dates),
    funds,
    totals: metrics.map((entry) => ({ value: entry.total, invested: entry.invested })),
    kpis,
    months: months.map((entry) => ({
      date: entry.date,
      period: periodOf(entry.date),
      value: entry.total,
      gain: entry.gain,
      gainPercent: entry.gainPercent,
      monthlyGain: entry.monthlyGain,
      monthlyGainPercent: entry.monthlyGainPercent,
      yearToDateGain: entry.yearToDateGain,
      yearToDatePercent: entry.yearToDatePercent,
      yearOverYearGain: entry.yearOverYearGain,
      yearOverYearPercent: entry.yearOverYearPercent,
      previousDate: entry.previousDate,
      yearToDateFrom: entry.yearToDateFrom,
      yearOverYearFrom: entry.yearOverYearFrom,
    })),
    estimated: metrics.some((entry) => entry.estimated),
  };
}
