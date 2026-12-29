import { TOTAL_GAIN, YEAR_GAIN, YEAR_TO_DATE_GAIN } from "../../presentation/figures/gain-names";
import { fullWords } from "../../shared/ui/words/length-stages";
import { type LedgerState, cashUnmoved } from "../../../../core/portfolio/ledger";
import {
  type StatementUnits,
  sharePrices,
  unitsOnDates,
  unpaidCountChanges,
} from "../../../../core/portfolio/share-price";
import {
  type MarketPrices,
  type PricedHolding,
  NO_MARKET_PRICES,
  marketShares,
  marketValues,
} from "../../../../core/prices/market-days";
import { fundNames } from "../../../../core/portfolio/fund-names";
import { computeGainTrail } from "../../../../core/portfolio/gain-trail";
import { type StatementMetrics, computeMetrics } from "../../../../core/portfolio/metrics";
import {
  computePastMonthComparison,
  computePeriodCloseMetrics,
  computeYearTotals,
} from "../../../../core/portfolio/period-close";
import { reportingMonths, statementLabels } from "../../../../core/statements/statement-labels";
import { type IsoDate, dayNumber, monthStart } from "../../../../core/values/iso-date";
import type { EuroCents } from "../../../../core/values/money";
import type {
  OverviewFund,
  OverviewHeadline,
  OverviewKpi,
  OverviewModel,
} from "../../features/overview/model/overview-model";

/** Days a sale stays drawn at zero for a fund never bought again, so a weekly point after it still shows the drop. */
const SOLD_WEEK_DAYS = 7;

/** A fund's value and net invested as a chart draws them (`OverviewFund.plotted`). */
function plottedLines(
  state: LedgerState,
  isin: string,
  monthOf: ReadonlyMap<IsoDate | undefined, unknown>,
  metrics: readonly StatementMetrics[],
): NonNullable<OverviewFund["plotted"]> {
  const values: (EuroCents | null)[] = [];
  const netInvested: (EuroCents | null)[] = [];
  const shownNetInvested: (EuroCents | null)[] = [];
  const idle: boolean[] = [];
  const closedGain: (EuroCents | null)[] = [];
  let sale: IsoDate | null = null;
  state.snapshots.forEach((snapshot, index) => {
    const holding = snapshot.holdings[isin];
    if (holding?.action === "Close") sale = snapshot.date;
    const boughtAgain =
      holding?.action === "Closed" &&
      state.snapshots.slice(index + 1).some((later) => later.holdings[isin]?.action === "Reopen");
    const nearSale =
      sale !== null &&
      (monthOf.get(snapshot.date) === monthOf.get(sale) ||
        dayNumber(snapshot.date) - dayNumber(sale) <= SOLD_WEEK_DAYS);
    const drawn = holding !== undefined && (holding.action !== "Closed" || boughtAgain || nearSale);
    values.push(drawn ? holding.value : null);
    netInvested.push(drawn ? holding.netInvested : null);
    // While sold out the dashed line runs along zero; the result of the sale is the fund's Closed gain.
    shownNetInvested.push(drawn ? (holding.status === "closed" ? (0 as EuroCents) : holding.netInvested) : null);
    idle.push(drawn && holding.action === "Closed");
    closedGain.push(metrics[index]?.funds[isin]?.closedGain ?? null);
  });
  return { values, netInvested, shownNetInvested, idle, closedGain };
}

/**
 * Turns a ledger into the overview's model using the metrics kernel. This is the
 * composition root's stand-in for an application-layer query. The labels carry
 * the reporting policy's exact definitions so nothing is presented as more than
 * it is.
 */
export function overviewFromLedger(
  state: LedgerState,
  source: OverviewModel["source"],
  units: readonly StatementUnits[] = [],
  /** Published prices between the statements. They only add days to the charts: every figure below reads the ledger. */
  market: MarketPrices = NO_MARKET_PRICES,
): OverviewModel {
  const metrics = computeMetrics(state);
  // Month rows and headline comparisons are month closes (FD-031); each statement keeps its own figures, under the same policy.
  const months = computePeriodCloseMetrics(state);
  const dates = state.snapshots.map((snapshot) => snapshot.date);
  const labels = statementLabels(dates);
  const monthOf = new Map(reportingMonths(dates).map((month, index) => [dates[index], month]));
  const periodOf = (date: (typeof dates)[number]) => {
    const month = monthOf.get(date);
    const period = month === undefined ? null : monthStart(month);
    if (period === null) throw new Error("A month row has no reported month.");
    return period;
  };
  const latest = months.at(-1);
  const pastMonth = computePastMonthComparison(state);
  // Each change carries how it built up, statement by statement, from the statement it is measured against.
  const trail = (from: IsoDate | null | undefined) => (from == null ? [] : computeGainTrail(state, from));

  const priced: PricedHolding[] = [];
  const funds: OverviewFund[] = state.funds.map((fund) => {
    const current = latest?.funds[fund.isin];
    const names = fundNames(fund);
    const values = state.snapshots.map((snapshot) => {
      const holding = snapshot.holdings[fund.isin];
      return holding === undefined || holding.action === "Closed" ? null : holding.value;
    });
    const unmoved = state.snapshots.map((snapshot) => {
      const holding = snapshot.holdings[fund.isin];
      return holding !== undefined && cashUnmoved(holding);
    });
    const holding: PricedHolding = {
      values,
      netInvested: state.snapshots.map((snapshot) => snapshot.holdings[fund.isin]?.netInvested ?? null),
      units: unitsOnDates(dates, values, fund.isin, units, unmoved),
      prices: market[fund.isin] ?? [],
    };
    priced.push(holding);
    const marketValue = marketValues([holding], dates);
    const marketShare = marketShares(holding, dates);
    return {
      isin: fund.isin,
      name: names.short,
      fullName: names.full,
      status: current?.status ?? "active",
      // A fund shows no value before it was held, nor after the statement that closed it.
      values,
      netInvested: state.snapshots.map((snapshot) => {
        const holding = snapshot.holdings[fund.isin];
        return holding === undefined || holding.action === "Closed" ? null : holding.netInvested;
      }),
      actions: state.snapshots.map((snapshot) => snapshot.holdings[fund.isin]?.action ?? null),
      cashUnmoved: unmoved,
      prices: sharePrices(dates, values, fund.isin, units, unmoved),
      countChanges: unpaidCountChanges(dates, values, fund.isin, units, unmoved),
      plotted: plottedLines(state, fund.isin, monthOf, metrics),
      ...(marketValue === null ? {} : { marketValue }),
      ...(marketShare === null ? {} : { marketShare }),
      latest:
        current === undefined
          ? null
          : {
              value: current.value,
              netInvested: current.netInvested,
              totalInvested: current.totalInvested,
              gain: current.gain,
              closedGain: current.closedGain,
              openGain: current.openGain,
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
            label: "Portfolio value",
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
            label: fullWords(TOTAL_GAIN),
            amount: latest.gain,
            percent: latest.gainPercent,
            signed: true,
            note: "Value minus net invested. Includes results already realised from sold funds. The percentage is on net invested; it is not annualised.",
          },
          {
            label: "Past month",
            amount: pastMonth?.gain ?? null,
            percent: pastMonth?.percent ?? null,
            signed: true,
            note: "Change in gain over actual statement dates, using the nearest opening statement within seven days of one calendar month earlier. The percentage is time-weighted: money added or taken out counts at the statement that records it.",
            comparedWith: pastMonth?.from ?? null,
            comparisonEnd: pastMonth?.to ?? null,
            comparisonTarget: pastMonth?.target ?? null,
            trail: trail(pastMonth?.from),
          },
          {
            label: fullWords(YEAR_TO_DATE_GAIN),
            amount: latest.yearToDateGain,
            percent: latest.yearToDatePercent,
            signed: true,
            note: "Change in gain since last December's close, or this year's first January statement when there is none. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it.",
            comparedWith: latest.yearToDateFrom,
            trail: trail(latest.yearToDateFrom),
          },
          {
            label: fullWords(YEAR_GAIN),
            amount: latest.yearOverYearGain,
            percent: latest.yearOverYearPercent,
            signed: true,
            note: "Change in gain since the close of the same month last year. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it.",
            comparedWith: latest.yearOverYearFrom,
            trail: trail(latest.yearOverYearFrom),
          },
        ];

  const headline = headlineOf(
    months.map((entry) => ({ ...entry, period: periodOf(entry.date) })),
    labels,
    dates,
  );
  const marketValue = marketValues(priced, dates);
  return {
    source,
    dates,
    ...(marketValue === null ? {} : { marketValue }),
    // The same rule that names a statement decides the month row it is reported in.
    labels,
    funds,
    totals: metrics.map((entry) => ({
      value: entry.total,
      invested: entry.invested,
      cashUnmoved: !entry.estimated,
    })),
    kpis,
    yearTotals: computeYearTotals(state, months),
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
      // Each fund's change comes from the same period-close row, so the rows sum to the month's change in gain.
      funds: state.funds.flatMap((fund) => {
        const row = entry.funds[fund.isin];
        return row === undefined
          ? []
          : [
              {
                isin: fund.isin,
                status: row.status,
                monthlyGain: row.monthlyGain,
                monthlyGainPercent: row.monthlyGainPercent,
                point: metrics[dates.indexOf(entry.date)]?.funds[fund.isin] ?? null,
              },
            ];
      }),
    })),
    headline,
    estimated: metrics.some((entry) => entry.estimated),
  };
}

/** The headline for the latest month row: its change since the close before, and last month's once that is complete. */
function headlineOf(
  rows: readonly {
    readonly date: IsoDate;
    readonly period: IsoDate;
    readonly monthlyGain: EuroCents | null;
    readonly monthlyGainPercent: number | null;
    readonly previousDate: IsoDate | null;
  }[],
  labels: ReturnType<typeof statementLabels>,
  dates: readonly IsoDate[],
): OverviewHeadline {
  const latest = rows.at(-1);
  if (latest === undefined)
    return {
      current: null,
      inProgress: false,
      missingClose: null,
      previous: null,
    };
  const label = labels[dates.indexOf(latest.date)];
  // A statement that closes its month, by its own week or the first days of the next, completes it.
  const inProgress = label?.kind !== "closes-month" && label?.kind !== "closes-previous-month";
  const before = rows.at(-2);
  const current =
    latest.monthlyGain === null || latest.previousDate === null
      ? null
      : {
          gain: latest.monthlyGain,
          percent: latest.monthlyGainPercent,
          date: latest.date,
          since: latest.previousDate,
        };
  // Some earlier close exists but not the month just before: say which month has none.
  const monthBefore = Number(latest.period.slice(0, 4)) * 12 + Number(latest.period.slice(5, 7)) - 2;
  const missingClose = current === null && before !== undefined ? monthStart(monthBefore) : null;
  const previous =
    inProgress && before !== undefined && before.monthlyGain !== null
      ? {
          gain: before.monthlyGain,
          percent: before.monthlyGainPercent,
          date: before.date,
        }
      : null;
  return { current, inProgress, missingClose, previous };
}
