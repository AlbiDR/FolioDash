import { TOTAL_GAIN, YEAR_GAIN, YEAR_TO_DATE_GAIN } from "../../presentation/figures/gain-names";
import { fullWords } from "../../shared/ui/words/length-stages";
import { type FundEntry, fundEntries, fundEntryTotals } from "../../../../core/portfolio/entries/fund-entries";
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
import { valueChange } from "../../../../core/portfolio/value-change";
import { fundNames } from "../../../../core/portfolio/fund-names";
import { computeGainTrail } from "../../../../core/portfolio/gain-trail";
import { type StatementMetrics, computeMetrics } from "../../../../core/portfolio/metrics";
import { isMonthEnd, withMonthEnds } from "../../../../core/portfolio/dated/month-ends";
import { type DatedHistory, newestDay, upToNewest } from "../../../../core/portfolio/dated/newest-value";
import { computePeriodCloseMetrics, computeYearTotals } from "../../../../core/portfolio/period-close";
import { calendarMonths, reportingMonths } from "../../../../core/statements/statement-labels";
import { type IsoDate, dayNumber, monthStart } from "../../../../core/values/iso-date";
import { groupBy } from "../../../../core/values/collections";
import type { EuroCents } from "../../../../core/values/money";
import type {
  OverviewFund,
  OverviewHeadline,
  OverviewKpi,
  OverviewModel,
  OverviewMonth,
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

/** A fund's figures at every statement: no value before it was held, nor after the statement that closed it. */
function recorded(state: LedgerState, isin: string) {
  const holdings = state.snapshots.map((snapshot) => snapshot.holdings[isin]);
  return {
    values: holdings.map((holding) => (holding === undefined || holding.action === "Closed" ? null : holding.value)),
    netInvested: holdings.map((holding) => holding?.netInvested ?? null),
    unmoved: holdings.map((holding) => holding !== undefined && cashUnmoved(holding)),
  };
}

function pricedHolding(
  state: LedgerState,
  isin: string,
  units: readonly StatementUnits[],
  market: MarketPrices,
): PricedHolding {
  const { values, netInvested, unmoved } = recorded(state, isin);
  const dates = state.snapshots.map((snapshot) => snapshot.date);
  return {
    values,
    netInvested,
    units: unitsOnDates(dates, values, isin, units, unmoved),
    prices: market[isin] ?? [],
  };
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
  /** Published prices: they add days to the charts, and the newest one gives every figure that says "now". */
  market: MarketPrices = NO_MARKET_PRICES,
): OverviewModel {
  const metrics = computeMetrics(state);
  const dates = state.snapshots.map((snapshot) => snapshot.date);
  // A statement is changed from the month its figures count in, so not from the one it is named after (FD-046).
  const calendar = calendarMonths(dates);
  const months = computePeriodCloseMetrics(state, calendar);
  const monthOf = new Map(reportingMonths(dates).map((month, index) => [dates[index], month]));
  const priced = state.funds.map((fund) => pricedHolding(state, fund.isin, units, market));
  const lines = priced.map((holding) => ({
    value: marketValues([holding], dates) ?? undefined,
    share: marketShares(holding, dates) ?? undefined,
  }));
  const marketValue = marketValues(priced, dates) ?? undefined;
  const newest = newestDay(
    marketValue,
    state.funds.map(({ isin }, index) => ({ isin, line: lines[index]?.value })),
  );
  // The figures of now compare exact month ends (FD-046); the statements' own rows compare the statements.
  const whole = withMonthEnds(state, priced, newest?.date ?? null);
  const current = newest === null ? whole : upToNewest(whole, newest);
  const currentRows = computePeriodCloseMetrics(current.state, current.months);
  const latest = currentRows.at(-1);
  // Each change carries how it built up, statement by statement, from the statement it is measured against.
  const trail = (from: IsoDate | null | undefined) => (from == null ? [] : computeGainTrail(current.state, from));

  const funds: OverviewFund[] = state.funds.map((fund, index) => {
    const current = latest?.funds[fund.isin];
    const names = fundNames(fund);
    const { values, netInvested, unmoved } = recorded(state, fund.isin);
    const line = lines[index];
    const pricedOn = newest?.funds.get(fund.isin)?.date;
    return {
      isin: fund.isin,
      name: names.short,
      fullName: names.full,
      status: current?.status ?? "active",
      // A fund shows no value before it was held, nor after the statement that closed it.
      values,
      netInvested: netInvested.map((cents, at) => (values[at] === null ? null : cents)),
      actions: state.snapshots.map((snapshot) => snapshot.holdings[fund.isin]?.action ?? null),
      cashUnmoved: unmoved,
      prices: sharePrices(dates, values, fund.isin, units, unmoved),
      countChanges: unpaidCountChanges(dates, values, fund.isin, units, unmoved),
      plotted: plottedLines(state, fund.isin, monthOf, metrics),
      ...(line?.value === undefined ? {} : { marketValue: line.value }),
      ...(line?.share === undefined ? {} : { marketShare: line.share }),
      ...(pricedOn === undefined ? {} : { pricedOn }),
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
              // A sold fund is no part of the portfolio any more, so it has no share rather than a share of nothing.
              share: current.status === "closed" ? null : current.share,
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
            note: "The bank's funds-only total, or your shares at the newest published prices when those are newer. Account cash is not included.",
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
            label: fullWords(YEAR_TO_DATE_GAIN),
            amount: latest.yearToDateGain,
            percent: latest.yearToDatePercent,
            signed: true,
            note: "Change in gain since 31 December, or this year's first January statement when nothing is known before it. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it.",
            comparedWith: latest.yearToDateFrom,
            trail: trail(latest.yearToDateFrom),
          },
          {
            label: fullWords(YEAR_GAIN),
            amount: latest.yearOverYearGain,
            percent: latest.yearOverYearPercent,
            signed: true,
            note: "Change in gain since the last day of the same month last year. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it.",
            comparedWith: latest.yearOverYearFrom,
            trail: trail(latest.yearOverYearFrom),
          },
        ];

  const nowMonthOf = new Map(current.state.snapshots.map(({ date }, index) => [date, current.months[index]]));
  const entries = fundEntries(state);
  const nowRows = monthsOf(state, currentRows, nowMonthOf, current.added, ({ period }) =>
    entries.filter((entry) => entry.month === period),
  );
  // A month is over once its last day is known: by a statement, or by a price for every fund.
  const running =
    latest !== undefined && (!isMonthEnd(latest.date) || (newest !== null && newest.priced < newest.held));
  return {
    source,
    dates,
    ...(marketValue === undefined ? {} : { marketValue }),
    funds,
    totals: metrics.map((entry) => ({
      value: entry.total,
      invested: entry.invested,
      cashUnmoved: !entry.estimated,
    })),
    kpis,
    now:
      latest === undefined
        ? null
        : {
            date: latest.date,
            market: newest === null ? null : { priced: newest.priced, held: newest.held },
            value: latest.total,
            invested: latest.invested,
            gain: latest.gain,
            gainPercent: latest.gainPercent,
            months: nowRows,
            yearTotals: computeYearTotals(current.state, currentRows, current.months),
            headline: headlineOf(nowRows, running),
          },
    statementMonths: monthsOf(
      state,
      months,
      new Map(dates.map((date, index) => [date, calendar[index]])),
      new Map(),
      ({ date }) => entries.filter((entry) => entry.date === date),
    ),
    estimated: metrics.some((entry) => entry.estimated),
  };
}

/** The month rows as the screens read them. */
function monthsOf(
  state: LedgerState,
  rows: readonly StatementMetrics[],
  monthOf: ReadonlyMap<IsoDate | undefined, number | undefined>,
  added: DatedHistory["added"],
  entriesOf: (row: Pick<OverviewMonth, "date" | "period">) => readonly FundEntry[],
): OverviewMonth[] {
  const periodOf = (date: IsoDate): IsoDate => {
    const month = monthOf.get(date);
    const period = month === undefined ? null : monthStart(month);
    if (period === null) throw new Error("A month row has no reported month.");
    return period;
  };
  return rows.map((entry, index) => {
    const period = periodOf(entry.date);
    const entries = entriesOf({ date: entry.date, period });
    const ofFund = groupBy(entries, ({ isin }) => isin);
    const before = rows[index - 1];
    const from = before && {
      date: before.date,
      value: before.total,
      invested: before.invested,
    };
    return {
      date: entry.date,
      market: added.get(entry.date) ?? null,
      period,
      value: entry.total,
      invested: entry.invested,
      gain: entry.gain,
      gainPercent: entry.gainPercent,
      monthlyGain: entry.monthlyGain,
      monthlyGainPercent: entry.monthlyGainPercent,
      yearToDateGain: entry.yearToDateGain,
      yearToDatePercent: entry.yearToDatePercent,
      yearToDateChange: entry.yearToDateChange,
      yearOverYearGain: entry.yearOverYearGain,
      yearOverYearPercent: entry.yearOverYearPercent,
      previousDate: entry.previousDate,
      yearToDateFrom: entry.yearToDateFrom,
      yearOverYearFrom: entry.yearOverYearFrom,
      change:
        from === undefined
          ? null
          : {
              from,
              ...valueChange(from, {
                value: entry.total,
                invested: entry.invested,
              }),
            },
      money: fundEntryTotals(entries),
      // Each fund's change comes from the same period-close row, so the rows sum to the month's change in gain.
      funds: state.funds.flatMap((fund) => {
        const point = entry.funds[fund.isin];
        return point === undefined
          ? []
          : [
              {
                isin: fund.isin,
                status: point.status,
                monthlyGain: point.monthlyGain,
                monthlyGainPercent: point.monthlyGainPercent,
                yearToDateGain: point.yearToDateGain,
                yearToDatePercent: point.yearToDatePercent,
                yearToDateChange: point.yearToDateChange,
                yearOverYearGain: point.yearOverYearGain,
                yearOverYearPercent: point.yearOverYearPercent,
                point,
                money: fundEntryTotals(ofFund.get(fund.isin) ?? []),
              },
            ];
      }),
    };
  });
}

/** The headline for the latest month row: its change since the close before, and last month's once that is complete. */
function headlineOf(rows: readonly OverviewMonth[], inProgress: boolean): OverviewHeadline {
  const latest = rows.at(-1);
  if (latest === undefined) return { current: null, inProgress: false, previous: null };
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
  const previous =
    inProgress && before !== undefined && before.monthlyGain !== null
      ? {
          gain: before.monthlyGain,
          percent: before.monthlyGainPercent,
          date: before.date,
        }
      : null;
  return { current, inProgress, previous };
}
