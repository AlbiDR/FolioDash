import { describe, expect, it } from "vitest";
import { EMPTY_LEDGER, type LedgerState } from "../../../../core/portfolio/ledger";
import { applyImport } from "../../../../core/statements/import-plan";
import { parseIsoDate } from "../../../../core/values/iso-date";
import { parseIsin } from "../../../../core/values/isin";
import { ZERO_CENTS, toEuroCents } from "../../../../core/values/money";
import { demoPortfolio } from "../demo/demo-portfolio";
import { overviewFromLedger } from "./overview-from-ledger";

describe("overviewFromLedger", () => {
  it("shows nothing for an empty ledger", () => {
    const model = overviewFromLedger(EMPTY_LEDGER, "recorded");
    expect(model).toMatchObject({ dates: [], funds: [], totals: [], kpis: [], months: [], source: "recorded" });
  });

  it("shows no value before a fund was held nor after the statement that closed it", () => {
    const model = demoPortfolio("typical");
    const closed = model.funds.find((fund) => fund.name === "Demo Tech Growth");
    const bonds = model.funds.find((fund) => fund.name === "Demo Euro Bonds");
    // Held for statements 0 to 4, closed on statement 5 (value zero), absent afterwards.
    expect(closed?.values.slice(0, 5).every((value) => value !== null && value > 0)).toBe(true);
    expect(closed?.values.slice(6).every((value) => value === null)).toBe(true);
    expect(closed?.values[5]).toBe(0);
    expect(closed?.status).toBe("closed");
    // Added on statement 2.
    expect(bonds?.values.slice(0, 3).map((value) => value === null)).toEqual([true, true, false]);
  });

  it("keeps a closed fund's realised result in the totals while its own percentage may be unavailable", () => {
    const model = demoPortfolio("typical");
    const latest = model.totals[model.totals.length - 1];
    const sumNet = model.funds.reduce((sum, fund) => sum + (fund.latest?.netInvested ?? 0), 0);
    expect(latest?.invested).toBe(sumNet);
  });

  it("reports six labelled figures and marks cash-dependent percentages as estimates", () => {
    const model = demoPortfolio("typical");
    expect(model.kpis.map((kpi) => kpi.label)).toEqual([
      "Fund value",
      "Net invested",
      "Current gain",
      "Month on month",
      "Year to date",
      "Year on year",
    ]);
    expect(model.estimated).toBe(true);
    expect(model.kpis.every((kpi) => kpi.note.length > 0)).toBe(true);
  });

  it("reports one monthly summary and one net invested value per statement, with the same gaps as the fund values", () => {
    const model = demoPortfolio("typical");
    expect(model.months.map((month) => month.date)).toEqual(model.dates);
    for (const fund of model.funds) {
      expect(fund.netInvested.map((value) => value === null)).toEqual(fund.values.map((value) => value === null));
    }
    expect(model.months[model.months.length - 1]?.value).toBe(model.totals[model.totals.length - 1]?.value);
  });

  it("shows several years of gains and losses in the default showcase", () => {
    const model = demoPortfolio("typical");
    expect(model.dates).toHaveLength(46);
    expect(model.dates.at(0)).toBe("2023-01-15");
    expect(model.dates.at(-1)).toBe("2026-10-15");
    expect(model.funds).toHaveLength(8);
    expect(model.months.some((month) => (month.monthlyGain ?? 0) < 0)).toBe(true);
    expect(model.months.some((month) => (month.monthlyGain ?? 0) > 0)).toBe(true);
    expect(model.months.at(-1)?.yearOverYearPercent).not.toBeNull();
    expect(model.funds.some((fund) => fund.status === "active" && (fund.latest?.gain ?? 0) < 0)).toBe(true);
  });

  it("builds every demo variant from the real ledger rules, for any number of funds", () => {
    expect(demoPortfolio("single").funds).toHaveLength(1);
    expect(demoPortfolio("many").funds).toHaveLength(12);
    expect(demoPortfolio("different").funds.map((fund) => fund.name)).toContain("Example Climate Fund");
    expect(demoPortfolio("empty").funds).toEqual([]);
  });
  it("reports a history with several statements in a month by month close (period-close-v1)", () => {
    let fund = "";
    for (let digit = 0; digit < 10 && fund === ""; digit++) fund = parseIsin(`XSDENSE0000${String(digit)}`) ?? "";
    let state: LedgerState = EMPTY_LEDGER;
    const entries = [
      ["2025-12-30", 100, "Start"],
      ["2026-01-12", 104, "Keep"],
      ["2026-01-30", 106, "Keep"],
      ["2026-02-05", 103, "Keep"],
      ["2026-02-27", 109, "Keep"],
    ] as const;
    for (const [on, value, action] of entries) {
      const cents = toEuroCents(value * 100) ?? ZERO_CENTS;
      const date = parseIsoDate(on);
      if (date === null) throw new Error("bad date");
      const statement = { funds: [{ isin: fund, name: "Dense fund", marketValue: cents }], fundsSubtotal: cents };
      const command = {
        isin: fund,
        action,
        moneyIn: ZERO_CENTS,
        moneyOut: ZERO_CENTS,
        comment: "",
        ...(action === "Start" ? { openingNetInvested: toEuroCents(10_000) ?? ZERO_CENTS } : {}),
      };
      const next = applyImport(state, statement, date, [command], on, "valuation-date");
      if (!next.ok) throw new Error(JSON.stringify(next.issues));
      state = next.state;
    }
    const model = overviewFromLedger(state, "recorded");
    // Every observation stays on the chart; the month rows hold one close per month.
    expect(model.dates).toHaveLength(5);
    expect(model.months.map((month) => month.date)).toEqual(["2025-12-30", "2026-01-30", "2026-02-27"]);
    // February against January's close: 109 - 106; year to date from December's close: 109 - 100.
    expect(model.months.at(-1)).toMatchObject({
      previousDate: "2026-01-30",
      monthlyGain: 300,
      yearToDateFrom: "2025-12-30",
      yearToDateGain: 900,
    });
    expect(model.months.at(-1)?.yearToDatePercent).toBeCloseTo(0.09, 12);
    const yearToDate = model.kpis.find((kpi) => kpi.label === "Year to date");
    expect(yearToDate).toMatchObject({ amount: 900, comparedWith: "2025-12-30" });
    expect(yearToDate?.note).toContain("last December's close");
  });
});
