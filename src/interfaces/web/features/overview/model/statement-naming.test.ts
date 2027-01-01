import { describe, expect, it } from "vitest";
import { type FundCommand, type StatementInput, applyImport } from "../../../../../core/statements/import-plan";
import { computePeriodCloseMetrics } from "../../../../../core/portfolio/period-close";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { ZERO_CENTS } from "../../../../../core/values/money";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { monthLabel, observationName } from "./chart/chart-data";
import { computeDashboard } from "./dashboard-data";
import { columnClass } from "./month-columns";
import { date, euros, syntheticIsin } from "../../../../../../tests/fixtures/ledger-builders";
import { statementLabels } from "../../../../../core/statements/statement-labels";
import { utcMidnight } from "../../../../../core/values/iso-date";

// Synthetic figures only. Every expected name below follows from the stated dates.

const A = syntheticIsin("FUNDA");

function statement(value: number): StatementInput {
  const marketValue = euros(value);
  return { funds: [{ isin: A, name: "Fund A", marketValue }], fundsSubtotal: marketValue };
}

function command(action: FundCommand["action"], extra: Partial<FundCommand> = {}): FundCommand {
  return { isin: A, action, moneyIn: ZERO_CENTS, moneyOut: ZERO_CENTS, comment: "", ...extra };
}

/** Records fund A at each date with a rising value; the first statement opens it. */
function ledgerOn(...dates: string[]): LedgerState {
  let state = EMPTY_LEDGER;
  dates.forEach((on, index) => {
    const result = applyImport(
      state,
      statement(1000 + index * 50),
      date(on),
      [index === 0 ? command("Start", { openingNetInvested: euros(900) }) : command("Keep")],
      on,
    );
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    state = result.state;
  });
  return state;
}

describe("statement names in the overview model", () => {
  it("L4: names 15 Sep and 1 Nov as September and the October close, and compares them as those months", () => {
    const ledger = ledgerOn("2026-09-15", "2026-11-01");
    const model = overviewFromLedger(ledger, "recorded");
    expect(statementLabels(model.dates).map((label) => label.short)).toEqual(["Sep 26", "Oct 26"]);
    const [, last] = computePeriodCloseMetrics(ledger);
    // Revised D1 (2026-11-29): the 1 November export reports as October, so it is compared with September's close.
    expect(last?.monthlyGain).toBe(euros(50));
    expect(last?.previousDate).toBe(date("2026-09-15"));
  });

  it("L5: a 1 January statement has December's name, and year to date is measured from 31 December", () => {
    const ledger = ledgerOn("2026-11-01", "2027-01-01");
    const model = overviewFromLedger(ledger, "recorded");
    expect(statementLabels(model.dates).map((label) => label.short)).toEqual(["Oct 26", "Dec 26"]);
    const last = computePeriodCloseMetrics(ledger)[1];
    // As before: the first statement of its calendar year has no January baseline.
    expect(last?.yearToDateGain).toBeNull();
    expect(last?.yearToDateFrom).toBeNull();
    expect(model.kpis.find((kpi) => kpi.label === "Year to date gain")?.comparedWith).toBe(date("2026-12-31"));
  });

  it("L6: year on year needs a close of the same named month, even when the export days look a year apart", () => {
    const ledger = ledgerOn("2025-11-01", "2026-11-14");
    const model = overviewFromLedger(ledger, "recorded");
    expect(statementLabels(model.dates).map((label) => label.short)).toEqual(["Oct 25", "Nov 26"]);
    const last = computePeriodCloseMetrics(ledger)[1];
    // The 1 November 2025 export is October's close, so November 2026 has no November 2025 close to compare with.
    expect(last?.yearOverYearFrom).toBeNull();
    expect(last?.yearOverYearGain).toBeNull();
    // The figures of now need none: 30 November 2025 is estimated between the two.
    expect(model.kpis.find((kpi) => kpi.label === "Year on year gain")?.comparedWith).toBe(date("2025-11-30"));
    // Labelled a year apart, the comparison returns.
    const aligned = ledgerOn("2025-11-01", "2026-11-02");
    expect(statementLabels(aligned.snapshots.map((each) => each.date)).map((label) => label.short)).toEqual([
      "Oct 25",
      "Oct 26",
    ]);
    expect(computePeriodCloseMetrics(aligned)[1]?.yearOverYearFrom).toBe(date("2025-11-01"));
  });

  it("changes no figure: the same values on the 1st or the 15th give identical amounts", () => {
    const first = ledgerOn("2026-09-01", "2026-10-01", "2026-11-01");
    const middle = ledgerOn("2026-09-15", "2026-10-15", "2026-11-15");
    const amounts = (ledger: LedgerState): unknown =>
      computePeriodCloseMetrics(ledger).map(({ total, gain, monthlyGain, yearToDateGain, yearOverYearGain }) => ({
        total,
        gain,
        monthlyGain,
        yearToDateGain,
        yearOverYearGain,
      }));
    expect(amounts(first)).toEqual(amounts(middle));
    const names = (ledger: LedgerState) =>
      statementLabels(ledger.snapshots.map((each) => each.date)).map((label) => label.short);
    expect(names(first)).toEqual(["Aug 26", "Sep 26", "Oct 26"]);
    expect(names(middle)).toEqual(["Sep 26", "Oct 26", "Nov 26"]);
  });
});

describe("chart naming", () => {
  const dates = [date("2026-09-15"), date("2026-11-01")];
  const model = overviewFromLedger(ledgerOn(...dates), "recorded");
  const name = observationName(model.dates);

  it("X2: names a statement by its exact day, and as a close only on a month's last day", () => {
    expect(name(utcMidnight(date("2026-09-15")))).toEqual({
      date: "15 September 2026",
      day: "2026-09-15",
      kind: "Statement",
    });
    expect(name(utcMidnight(date("2026-11-01")))).toEqual({
      date: "01 November 2026",
      day: "2026-11-01",
      kind: "Statement",
    });
    const close = observationName([date("2026-10-31")]);
    expect(close(utcMidnight(date("2026-10-31"))).kind).toBe("October 2026 close");
  });

  it("X1: a calendar position that is not a statement keeps its calendar label", () => {
    // A generated axis tick on 1 October is not a statement, so it is never renamed.
    expect(name(utcMidnight(date("2026-10-01")))).toEqual({
      date: monthLabel(utcMidnight(date("2026-10-01"))),
      kind: null,
    });
    expect(name(utcMidnight(date("2026-10-01")))).toEqual({ date: "Oct 26", kind: null });
  });

  it("B1: the monthly bars are named by their month, and say the day and what it stands on", () => {
    const bars = computeDashboard(model, "All").bars;
    expect(bars.map((bar) => [bar.label, bar.name?.day, bar.name?.kind])).toEqual([
      ["Sep 26", "2026-09-30", "Estimated"],
      ["Oct 26", "2026-10-31", "Estimated"],
      ["Nov 26", "2026-11-01", "Statement"],
    ]);
  });
});

describe("the months of the overview model", () => {
  it("draws the Changes trends on the exact ends of the months", () => {
    // Each calendar month is changed by its own last statement, and measured to its last day.
    const model = overviewFromLedger(ledgerOn("2025-12-28", "2026-01-03", "2026-02-02"), "recorded");
    expect(model.dates).toHaveLength(3);
    expect(model.statementMonths.map((month) => month.date)).toEqual(["2025-12-28", "2026-01-03", "2026-02-02"]);
    const dashboard = computeDashboard(model, "All");
    expect(dashboard.metricTimes).toEqual(
      ["2025-12-31", "2026-01-31", "2026-02-02"].map((on) => utcMidnight(date(on))),
    );
    expect(dashboard.metricTrends.monthlyGain).toHaveLength(dashboard.metricTimes.length);
    // 31 January is 28 days of 30 from 1050 to 1100, and 2 February has the rest.
    expect(dashboard.metricTrends.monthlyGain.at(-1)).toBe(3.33);
  });

  it("puts the year rule before the first statement of January, and leaves out a month that has none", () => {
    const model = overviewFromLedger(ledgerOn("2025-11-20", "2026-01-04", "2026-02-20"), "recorded");
    expect(model.statementMonths.map((month) => month.period)).toEqual(["2025-11-01", "2026-01-01", "2026-02-01"]);
    const periods = model.statementMonths.map((month) => month.period);
    expect([0, 1, 2].map((position) => columnClass(periods, position, -1))).toEqual(["", "matrix-year-start", ""]);
  });
});
