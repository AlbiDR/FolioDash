import type { CountChange } from "../../../../../core/portfolio/share-price";
import type { MarketLine } from "../../../../../core/prices/market-days";
import type { YearTotal } from "../../../../../core/portfolio/period-close";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { HoldingStatus } from "../../../../../core/portfolio/ledger";
import type { FundEntryTotals } from "../../../../../core/portfolio/entries/fund-entries";
import type { ValueChange, ValueOnDay } from "../../../../../core/portfolio/value-change";
import type { EuroCents } from "../../../../../core/values/money";
import type { GainTrailPoint } from "../../../../../core/portfolio/gain-trail";

/**
 * What the overview shows. The application layer produces it from the ledger
 * and the metrics kernel; the view never calculates a financial result itself.
 */
export interface OverviewKpi {
  readonly label: string;
  readonly amount: EuroCents | null;
  readonly percent: number | null;
  /** Whether `amount` is a gain or loss and so shown with a sign. */
  readonly signed: boolean;
  readonly note: string;
  /** The statement this change was measured against, or null when the figure is unavailable. */
  readonly comparedWith?: IsoDate | null;
  /** For a change: how it built up at every statement since `comparedWith`, ending exactly on `amount`. */
  readonly trail?: readonly GainTrailPoint[];
}

export interface OverviewFundLatest {
  readonly value: EuroCents;
  readonly netInvested: EuroCents;
  /** All the money ever paid into the fund: shown, and measured against, in place of `netInvested` once it is closed. */
  readonly totalInvested: EuroCents;
  readonly gain: EuroCents;
  /** The part of `gain` fixed by the fund's last full sale (core `closedGains`); zero for a fund never sold out. */
  readonly closedGain: EuroCents;
  /** The part of `gain` earned since the last purchase after that sale; `gain` is `closedGain` plus `openGain`. */
  readonly openGain: EuroCents;
  readonly gainPercent: number | null;
  readonly monthlyGain: EuroCents | null;
  readonly monthlyGainPercent: number | null;
  readonly share: number | null;
}

export interface OverviewFund {
  /** The fund's identity (FIN-1). Names below are display text only, and two funds may share one. */
  readonly isin: string;
  /** The short name shown wherever the fund is named, from core `fundNames`. */
  readonly name: string;
  /** The bank's own product name, shown under the short name in Holdings. */
  readonly fullName: string;
  readonly status: HoldingStatus;
  /** One entry per statement date. Null means the fund was not held (or is closed and no longer shown). */
  readonly values: readonly (EuroCents | null)[];
  /** Net invested on the same dates and with the same gaps as `values`. */
  readonly netInvested: readonly (EuroCents | null)[];
  /** Recorded lifecycle boundaries; absent means a chart must not infer continuity. */
  readonly actions?: readonly ("Start" | "Add" | "Keep" | "Close" | "Reopen" | "Closed" | null)[];
  /** Per statement, as `OverviewModel.totals[].cashUnmoved` for this fund alone; absent means unknown. */
  readonly cashUnmoved?: readonly boolean[];
  /**
   * Euro price of one share on the same dates (FD-034): the value over the units the saved bank statement lists,
   * or that a neighboring one lists when no money moved between them. Null where the units are not known. Not a personal amount, so it is shown when amounts are hidden.
   */
  readonly prices?: readonly (number | null)[];
  /** At each date, the change of the share count that no money explains (core `unpaidCountChanges`). The line of prices starts again there. */
  readonly countChanges?: readonly (CountChange | null)[];
  /**
   * The fund's lines as a chart draws them: `values` and `netInvested`, except that a sold fund stays at zero value, with
   * the net invested it was left with, until it is bought again, and up to the end of the month or week it was sold in
   * when it never is. So the line drops to zero at the sale whatever the point step, and rises from zero at the
   * statement that records the purchase (FD-033). Tables keep `values`, where a sold fund has no row.
   */
  readonly plotted?: {
    readonly values: readonly (EuroCents | null)[];
    readonly netInvested: readonly (EuroCents | null)[];
    /**
     * The net invested line as it is drawn: `netInvested`, except zero wherever the fund is sold out, so the dashed line
     * runs along zero while nothing is held. The figure itself stays in `netInvested`, which the estimated days between
     * statements are built from, and in the fund's Closed gain.
     */
    readonly shownNetInvested: readonly (EuroCents | null)[];
    /** True at each statement drawn while nothing is held: no dot, and "No holding" where it is read. */
    readonly idle: readonly boolean[];
    /** The fund's Closed gain at each statement (core `closedGains`), read in the popup while nothing is held. */
    readonly closedGain: readonly (EuroCents | null)[];
  };
  /** What the fund was worth on the days with a published price, for its chart only. Absent when there are none. */
  readonly marketValue?: MarketLine;
  /** The published price of one share on those days, in hundredths of a euro. */
  readonly marketShare?: MarketLine;
  /**
   * The fund's figures now: at its newest published price, or at the last statement when no price is newer. Its earlier
   * figures are the statements' own (`values`, `OverviewMonth.funds`).
   */
  readonly latest: OverviewFundLatest | null;
  /** The day of the published price that `latest` stands on; absent when it stands on the last statement. */
  readonly pricedOn?: IsoDate;
}

/** One fund's change in one month row, from the same core period-close row as the portfolio's figures. */
export interface OverviewMonthFund {
  readonly isin: string;
  readonly status: HoldingStatus;
  /** The change in the fund's gain since the previous month's close; null when the month has no close before it. */
  readonly monthlyGain: EuroCents | null;
  /** Null as well when the fund was not held throughout the month, or was closed or reopened in it. */
  readonly monthlyGainPercent: number | null;
  /** The same since the year began and since the same month a year before. */
  readonly yearToDateGain: EuroCents | null;
  readonly yearToDatePercent: number | null;
  readonly yearToDateChange: ValueChange | null;
  readonly yearOverYearGain: EuroCents | null;
  readonly yearOverYearPercent: number | null;
  /** The fund's own figures at the statement that closes the month, from the same core metrics as `latest`. */
  readonly point: OverviewFundLatest | null;
  /** The money the month's statements record for the fund, as Activity counts it; in `statementMonths` that statement's own. */
  readonly money?: FundEntryTotals;
}

/** The portfolio's figures for one month, on the day it is measured to. */
export interface OverviewMonth {
  readonly date: IsoDate;
  /** How many of the funds held have a price on `date`, none where it is an estimate; null where a statement is of that day. */
  readonly market: { readonly priced: number; readonly held: number } | null;
  /** The first day of the month this row reports, which an early export dates in the next month. */
  readonly period: IsoDate;
  readonly value: EuroCents;
  readonly invested: EuroCents;
  readonly gain: EuroCents;
  readonly gainPercent: number | null;
  readonly monthlyGain: EuroCents | null;
  readonly monthlyGainPercent: number | null;
  readonly yearToDateGain: EuroCents | null;
  readonly yearToDatePercent: number | null;
  readonly yearToDateChange: ValueChange | null;
  readonly yearOverYearGain: EuroCents | null;
  readonly yearOverYearPercent: number | null;
  /** The days the comparisons above were made against. Names the baseline only. */
  readonly previousDate: IsoDate | null;
  readonly yearToDateFrom: IsoDate | null;
  readonly yearOverYearFrom: IsoDate | null;
  /** How far the value moved since the month before, and how much of it was the person's own money; null in the first month. */
  readonly change: (ValueChange & { readonly from: ValueOnDay & { readonly date: IsoDate } }) | null;
  /** The money the month's statements record for all funds together, as Activity counts it. */
  readonly money: FundEntryTotals;
  /**
   * Every fund held at this month's close, in the model's fund order. Their `monthlyGain` values add up exactly to the
   * month's `monthlyGain`, so they can be shown as its breakdown.
   */
  readonly funds: readonly OverviewMonthFund[];
}

/** One comparison the headline states: the change in gain between two month closes, with the dates it spans. */
export interface HeadlineChange {
  readonly gain: EuroCents;
  readonly percent: number | null;
  /** The statement the change is measured at. */
  readonly date: IsoDate;
}

/** What the headline says about the latest month, which is in progress until its last day is known. */
export interface OverviewHeadline {
  /** The latest month's change since the close before it, or null when there is none to compare with. */
  readonly current: (HeadlineChange & { readonly since: IsoDate }) | null;
  /** True when the latest month is not over, so its change is "so far". */
  readonly inProgress: boolean;
  /** The month before, once it is complete and the latest month is still in progress. */
  readonly previous: HeadlineChange | null;
}

/**
 * The portfolio's figures now: at the newest published prices, or at the last statement when no price is newer. Every
 * figure that says "now" reads this, so the screens cannot disagree; a figure with a past date reads its statement.
 */
export interface OverviewNow {
  readonly date: IsoDate;
  /** How many of the funds held have a price on `date`; null when `date` is the last statement's. */
  readonly market: { readonly priced: number; readonly held: number } | null;
  readonly value: EuroCents;
  readonly invested: EuroCents;
  readonly gain: EuroCents;
  readonly gainPercent: number | null;
  /**
   * The month rows up to `date`, each finished month on its exact last day: a statement of that day, a published price or
   * an estimate (core `withMonthEnds`). The last one may still be running.
   */
  readonly months: readonly OverviewMonth[];
  /** Each calendar year's total return, newest last, from core (`computeYearTotals`). */
  readonly yearTotals: readonly YearTotal[];
  readonly headline: OverviewHeadline;
}

export interface OverviewModel {
  /** Whether the figures come from synthetic demo data or from statements the user recorded. */
  readonly source: "demo" | "recorded";
  readonly dates: readonly IsoDate[];
  readonly funds: readonly OverviewFund[];
  /** What the funds were worth together on the days with a published price, for the chart only. Absent without any. */
  readonly marketValue?: MarketLine;
  /** Portfolio value and net invested per statement date, aligned with `dates`. `cashUnmoved`: the statement records no
   * money in or out and its cash figures are confirmed, so net invested held the previous statement's amount on every
   * day in between. */
  readonly totals: readonly {
    readonly value: EuroCents;
    readonly invested: EuroCents;
    readonly cashUnmoved?: boolean;
  }[];
  readonly kpis: readonly OverviewKpi[];
  /** Null only without any statement. */
  readonly now: OverviewNow | null;
  /**
   * Each calendar month by its last statement, for changing that statement; a month without one is not here. The figures
   * of a month are in `now.months`, on its exact last day.
   */
  readonly statementMonths: readonly OverviewMonth[];
  /** True when any cash moved, so percentages depend on assumed timing. */
  readonly estimated: boolean;
}
