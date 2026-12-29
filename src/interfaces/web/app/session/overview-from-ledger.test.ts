import { describe, expect, it } from "vitest";
import { sharePrice } from "../../../../core/portfolio/share-price";
import { EMPTY_LEDGER, type LedgerState } from "../../../../core/portfolio/ledger";
import { computeYearTotals } from "../../../../core/portfolio/period-close";
import { statementLabels } from "../../../../core/statements/statement-labels";
import { applyImport } from "../../../../core/statements/import-plan";
import { parseIsoDate } from "../../../../core/values/iso-date";
import { parseIsin } from "../../../../core/values/isin";
import { ZERO_CENTS, toEuroCents } from "../../../../core/values/money";
import { DEMO_VARIANTS, demoLedger, demoPortfolio } from "../demo/demo-portfolio";
import { overviewFromLedger } from "./overview-from-ledger";

describe("overviewFromLedger", () => {
  it("shows nothing for an empty ledger", () => {
    const model = overviewFromLedger(EMPTY_LEDGER, "recorded");
    expect(model).toMatchObject({ dates: [], funds: [], totals: [], kpis: [], months: [], source: "recorded" });
  });

  it("gives the year totals and statement names the core rules give on their own, for every demo", () => {
    for (const { id } of DEMO_VARIANTS) {
      const ledger = demoLedger(id);
      const model = overviewFromLedger(ledger, "recorded");
      expect(model.yearTotals).toEqual(computeYearTotals(ledger));
      expect(model.labels).toEqual(statementLabels(ledger.snapshots.map((snapshot) => snapshot.date)));
    }
  });

  it("gives every demo fund at least one good move and one bad one", () => {
    for (const { id } of DEMO_VARIANTS)
      for (const fund of demoPortfolio(id).funds) {
        const held = fund.prices?.filter((price) => price !== null) ?? [];
        const last = held.at(-1) ?? 0;
        // Money in pays off below the last price and money out above it; the other way round it cost something.
        const moves = demoLedger(id).snapshots.flatMap((snapshot, index) => {
          const holding = snapshot.holdings[fund.isin];
          const price = fund.prices?.[index] ?? null;
          if (holding?.action !== "Keep" || price === null) return [];
          const paid = holding.moneyIn - holding.moneyOut;
          return paid === 0 ? [] : [Math.sign(paid) * Math.sign(last - price)];
        });
        expect(moves, `${id}: ${fund.name}`).toContain(1);
        expect(moves, `${id}: ${fund.name}`).toContain(-1);
      }
  });

  it("changes a demo fund's shares only when money moves", () => {
    for (const { id } of DEMO_VARIANTS)
      for (const fund of demoPortfolio(id).funds)
        expect(
          (fund.countChanges ?? []).filter((change) => change !== null),
          `${id}: ${fund.name}`,
        ).toEqual([]);
  });

  it("shows no value before a fund was held nor after the statement that closed it", () => {
    const model = demoPortfolio("typical");
    const closed = model.funds.find((fund) => fund.name === "Tech Growth");
    const bonds = model.funds.find((fund) => fund.name === "Euro Bonds");
    // Held until the statement that closed it (value zero), absent afterwards. Statements fall on scattered days, so
    // the closing one is found by its zero value.
    const closing = closed?.values.findIndex((value) => value === 0) ?? -1;
    expect(closing).toBeGreaterThan(0);
    expect(closed?.values.slice(0, closing).every((value) => value !== null && value > 0)).toBe(true);
    expect(closed?.values.slice(closing + 1).every((value) => value === null)).toBe(true);
    expect(closed?.status).toBe("closed");
    // Added part-way in: nothing before its first statement, a value from it on.
    const added = bonds?.values.findIndex((value) => value !== null) ?? -1;
    expect(added).toBeGreaterThan(0);
    expect(bonds?.values.slice(0, added).every((value) => value === null)).toBe(true);
    expect(bonds?.values.slice(added).every((value) => value !== null)).toBe(true);
  });

  it("keeps a closed fund's realised result in the totals while its own percentage may be unavailable", () => {
    const model = demoPortfolio("typical");
    const latest = model.totals[model.totals.length - 1];
    const sumNet = model.funds.reduce((sum, fund) => sum + (fund.latest?.netInvested ?? 0), 0);
    expect(latest?.invested).toBe(sumNet);
  });

  it("gives every change a trail from its opening statement that ends exactly on its figure", () => {
    const model = demoPortfolio("typical");
    const changes = model.kpis.filter((kpi) => kpi.trail !== undefined);
    expect(changes.map((kpi) => kpi.label)).toEqual(["Past month", "Year to date gain", "Year on year gain"]);
    for (const kpi of changes) {
      if (kpi.amount === null) {
        expect(kpi.trail).toEqual([]);
        continue;
      }
      expect(kpi.trail?.[0]).toEqual({ date: kpi.comparedWith, change: ZERO_CENTS });
      expect(kpi.trail?.at(-1)?.change).toBe(kpi.amount);
    }
  });

  it("reports six labelled figures and marks cash-dependent percentages as estimates", () => {
    const model = demoPortfolio("typical");
    expect(model.kpis.map((kpi) => kpi.label)).toEqual([
      "Portfolio value",
      "Net invested",
      "Total gain",
      "Past month",
      "Year to date gain",
      "Year on year gain",
    ]);
    expect(model.estimated).toBe(true);
    expect(model.kpis.every((kpi) => kpi.note.length > 0)).toBe(true);
  });

  it("reports one monthly summary per month, closed on its last statement, and one net invested value per statement, with the same gaps as the fund values", () => {
    const model = demoPortfolio("typical");
    // The default showcase holds several statements in its last months, so a month closes on one of them (the one
    // nearest its end, month closes, FD-031): each close is a recorded statement, in order, and the last is the latest.
    const closes = model.months.map((month) => month.date);
    expect(closes.every((date) => model.dates.includes(date))).toBe(true);
    expect(closes).toEqual([...closes].sort());
    expect(new Set(closes).size).toBe(closes.length);
    expect(closes.at(-1)).toBe(model.dates.at(-1));
    for (const fund of model.funds) {
      expect(fund.netInvested.map((value) => value === null)).toEqual(fund.values.map((value) => value === null));
    }
    expect(model.months[model.months.length - 1]?.value).toBe(model.totals[model.totals.length - 1]?.value);
  });

  it("shows several years of gains and losses in the default showcase", () => {
    const model = demoPortfolio("typical");
    // 60 months, the earlier ones with up to five extra statements on scattered days and one stretch of weekly ones,
    // the last five with early-month statements: two each, and seven each (every second day) in the last three.
    expect(model.dates.length).toBeGreaterThan(150);
    expect(new Set(model.dates).size).toBe(model.dates.length);
    expect(model.dates).toEqual([...model.dates].sort());
    expect(model.months).toHaveLength(60);
    expect(model.dates.at(0)).toBe("2022-01-15");
    expect(model.dates.at(-1)).toBe("2026-12-15");
    expect(model.funds).toHaveLength(10);
    expect(model.months.some((month) => (month.monthlyGain ?? 0) < 0)).toBe(true);
    expect(model.months.some((month) => (month.monthlyGain ?? 0) > 0)).toBe(true);
    expect(model.months.at(-1)?.yearOverYearPercent).not.toBeNull();
    expect(model.funds.some((fund) => fund.status === "active" && (fund.latest?.gain ?? 0) < 0)).toBe(true);
  });

  it("spreads the default demo's money over time and buys one closed fund again", () => {
    const ledger = demoLedger("typical");
    const holdings = ledger.snapshots.flatMap((snapshot) => Object.values(snapshot.holdings));
    // Money moves after a fund's first statement, in and out, rather than all at one point.
    expect(holdings.filter((holding) => holding.action === "Keep" && holding.moneyIn > 0).length).toBeGreaterThan(20);
    expect(holdings.filter((holding) => holding.action === "Keep" && holding.moneyOut > 0).length).toBeGreaterThan(2);
    // Clean Energy is sold and later reopened.
    const model = demoPortfolio("typical");
    const energy = model.funds.find((fund) => fund.name === "Clean Energy");
    const sold = energy?.values.findIndex((value) => value === 0) ?? -1;
    expect(sold).toBeGreaterThan(0);
    expect(energy?.values.slice(sold + 1).some((value) => value !== null && value > 0)).toBe(true);
    expect(energy?.status).toBe("active");
    // One stretch has a statement every week.
    const days = model.dates.map((date) => Date.parse(date) / 86_400_000);
    expect(days.slice(1).filter((day, index) => day - (days[index] ?? 0) === 7).length).toBeGreaterThan(10);
  });

  it("gives each fund a value per share where its units are listed, and on until money moves (FD-034)", () => {
    const ledger = demoLedger("single");
    const first = ledger.snapshots[0];
    const isin = ledger.funds[0]?.isin;
    if (first === undefined || isin === undefined) throw new Error("the demo has a first statement");
    const value = first.holdings[isin]?.value ?? 0;
    // Units on the first statement only, as if every later one were typed by hand.
    const units = [{ date: first.date, units: { [isin]: "4" } }];
    const prices = overviewFromLedger(ledger, "recorded", units).funds[0]?.prices;
    expect(prices?.[0]).toBe(value / 100 / 4);
    const moved = ledger.snapshots.findIndex((snapshot, index) => {
      const holding = snapshot.holdings[isin];
      return index > 0 && (holding?.moneyIn !== 0 || holding.moneyOut !== 0);
    });
    const end = moved < 0 ? ledger.snapshots.length : moved;
    expect(end).toBeGreaterThan(1);
    expect(prices).toEqual(
      ledger.snapshots.map((snapshot, index) =>
        index < end ? sharePrice(snapshot.holdings[isin]?.value ?? ZERO_CENTS, "4") : null,
      ),
    );
    expect(overviewFromLedger(ledger, "recorded").funds[0]?.prices?.every((price) => price === null)).toBe(true);
  });

  it("says where a share count changed with no money, so the line of prices starts again there", () => {
    const ledger = demoLedger("single");
    const isin = ledger.funds[0]?.isin;
    const [first, second] = ledger.snapshots;
    if (first === undefined || second === undefined || isin === undefined)
      throw new Error("the demo has two statements");
    const units = [
      { date: first.date, units: { [isin]: "4" } },
      { date: second.date, units: { [isin]: "8" } },
    ];
    const changes = overviewFromLedger(ledger, "recorded", units).funds[0]?.countChanges;
    expect(changes?.slice(0, 2)).toEqual([null, { from: "4", to: "8" }]);
  });

  it("draws a sold fund at zero until it is bought again, and through the month of a sale that is final", () => {
    const model = demoPortfolio("typical");
    const fund = (name: string) => {
      const found = model.funds.find((entry) => entry.name === name);
      if (found?.plotted === undefined || found.actions === undefined) throw new Error(`${name} is in the demo`);
      return { ...found, plotted: found.plotted, actions: found.actions };
    };
    // Clean Energy is sold, then bought again: every statement in between is drawn at zero, with the net invested the
    // sale left (its proceeds above what was paid in), and the tables still show no row for them.
    const clean = fund("Clean Energy");
    const sale = clean.actions.indexOf("Close");
    const again = clean.actions.indexOf("Reopen");
    expect(sale).toBeGreaterThan(0);
    expect(again).toBeGreaterThan(sale + 1);
    for (let index = sale; index < again; index++) {
      expect(clean.plotted.values[index]).toBe(0);
      expect(clean.plotted.netInvested[index]).toBe(clean.netInvested[sale]);
      if (index > sale) expect(clean.values[index]).toBeNull();
    }
    expect(clean.plotted.values[again]).toBe(clean.values[again]);

    // Tech Growth is sold for good: zero through the rest of that month (or the week after), then nothing.
    const tech = fund("Tech Growth");
    const end = tech.actions.indexOf("Close");
    const drawn = tech.plotted.values.flatMap((value, index) => (value === null || index < end ? [] : [index]));
    expect(drawn[0]).toBe(end);
    expect(drawn.every((index) => tech.plotted.values[index] === 0)).toBe(true);
    const saleDate = model.dates[end] ?? "";
    for (const index of drawn) {
      const date = model.dates[index] ?? "";
      const days = (Date.parse(date) - Date.parse(saleDate)) / 86_400_000;
      expect(date.slice(0, 7) === saleDate.slice(0, 7) || days <= 7).toBe(true);
    }
    expect(tech.plotted.values.at(-1)).toBeNull();
  });

  it("runs the dashed net invested along zero while a fund is sold out, keeps its figure as Closed gain, and marks those statements idle", () => {
    const model = demoPortfolio("typical");
    const clean = model.funds.find((entry) => entry.name === "Clean Energy");
    if (clean?.plotted === undefined || clean.actions === undefined) throw new Error("Clean Energy is in the demo");
    const sale = clean.actions.indexOf("Close");
    const again = clean.actions.indexOf("Reopen");
    for (let index = sale; index < again; index++) {
      // Drawn at zero from the sale on, whatever the sale left; the real figure stays in `netInvested` for the estimates.
      expect(clean.plotted.shownNetInvested[index]).toBe(0);
      expect(clean.plotted.idle[index]).toBe(index > sale);
    }
    expect(clean.plotted.idle[sale]).toBe(false);
    expect(clean.plotted.idle[again]).toBe(false);
    expect(clean.plotted.shownNetInvested[again]).toBe(clean.netInvested[again]);
    // The result the sale fixed is the fund's Closed gain, and it is what its Gain holds apart from the Open Gain.
    const latest = clean.latest;
    if (latest === null) throw new Error("Clean Energy has a latest figure");
    expect(latest.closedGain).toBe(0 - (clean.netInvested[sale] ?? 0));
    expect(latest.closedGain + latest.openGain).toBe(latest.gain);
    // The popup reads that same figure at every statement while nothing is held.
    for (let index = sale + 1; index < again; index++) expect(clean.plotted.closedGain[index]).toBe(latest.closedGain);
  });

  it("gives the demo funds a price on every statement they are held on, from synthetic units", () => {
    for (const variant of DEMO_VARIANTS.map((entry) => entry.id)) {
      for (const fund of demoPortfolio(variant).funds) {
        fund.values.forEach((value, index) => {
          if (value !== null && value > 0) expect(fund.prices?.[index]).toBeGreaterThan(0);
          else expect(fund.prices?.[index]).toBeNull();
        });
      }
    }
  });

  it("builds every demo variant from the real ledger rules, for any number of funds", () => {
    expect(demoPortfolio("single").funds).toHaveLength(1);
    expect(demoPortfolio("many").funds).toHaveLength(12);
    expect(demoPortfolio("different").funds.map((fund) => fund.name)).toContain("Example Climate Fund");
    expect(demoPortfolio("empty").funds).toEqual([]);
  });
  it("reports a history with several statements in a month by month close (month closes, FD-031)", () => {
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
    const yearToDate = model.kpis.find((kpi) => kpi.label === "Year to date gain");
    expect(yearToDate).toMatchObject({ amount: 900, comparedWith: "2025-12-30" });
    expect(yearToDate?.note).toContain("last December's close");
  });
});

describe("fund names", () => {
  it("names every demo fund by its short name and carries its full name, keyed by ISIN", () => {
    for (const variant of ["typical", "many", "different"] as const) {
      const model = demoPortfolio(variant);
      for (const fund of model.funds) {
        expect(fund.name.length).toBeGreaterThan(0);
        expect(fund.fullName.length).toBeGreaterThan(0);
      }
      expect(new Set(model.funds.map((fund) => fund.isin)).size).toBe(model.funds.length);
    }
    const typical = demoPortfolio("typical");
    expect(typical.funds.find((fund) => fund.name === "Global Equity")?.fullName).toBe("Global Equity");
  });

  it("keeps a preferred name given at import as the short name and the statement's name as the full name", () => {
    let isin = "";
    for (let digit = 0; digit < 10 && isin === ""; digit++) isin = parseIsin(`XSNAME00000${String(digit)}`) ?? "";
    const cents = toEuroCents(10_000) ?? ZERO_CENTS;
    const date = parseIsoDate("2026-01-30");
    if (date === null) throw new Error("bad date");
    const result = applyImport(
      EMPTY_LEDGER,
      {
        funds: [{ isin, name: "Example Global Equity Fund, Class R Accumulating", marketValue: cents }],
        fundsSubtotal: cents,
      },
      date,
      [
        {
          isin,
          action: "Start",
          name: "Example Equity",
          moneyIn: ZERO_CENTS,
          moneyOut: ZERO_CENTS,
          comment: "",
          openingNetInvested: cents,
        },
      ],
      "names",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(overviewFromLedger(result.state, "recorded").funds).toMatchObject([
      { isin, name: "Example Equity", fullName: "Example Global Equity Fund, Class R Accumulating" },
    ]);
  });
});

describe("per-fund month rows", () => {
  it("carries each fund's own figures at the statement that closes the month, from the same metrics as the totals", () => {
    const model = demoPortfolio("typical");
    for (const month of model.months) {
      const points = month.funds.flatMap((fund) => (fund.point === null ? [] : [fund.point]));
      expect(points).toHaveLength(month.funds.length);
      // The funds' values add up to the statement's total, and each gain is its value less its net invested.
      expect(points.reduce((total, point) => total + point.value, 0)).toBe(month.value);
      for (const point of points) expect(point.gain).toBe(point.value - point.netInvested);
    }
  });

  it("gives every month each fund's change in gain, adding up exactly to the month's change", () => {
    for (const variant of ["typical", "single", "many", "different", "long", "frequent"] as const) {
      const model = demoPortfolio(variant);
      expect(model.months.length).toBeGreaterThan(1);
      for (const month of model.months) {
        expect(month.funds.length).toBeGreaterThan(0);
        if (month.monthlyGain === null) {
          expect(month.funds.every((fund) => fund.monthlyGain === null)).toBe(true);
          continue;
        }
        const sum = month.funds.reduce((total, fund) => total + (fund.monthlyGain ?? Number.NaN), 0);
        expect(sum).toBe(month.monthlyGain);
      }
    }
  });

  it("lists funds in the model's order, keyed by ISIN, with gains and losses in the same month", () => {
    const model = demoPortfolio("typical");
    const order = model.funds.map((fund) => fund.isin);
    for (const month of model.months) {
      const isins = month.funds.map((fund) => fund.isin);
      expect(isins).toEqual(order.filter((isin) => isins.includes(isin)));
    }
    const mixed = model.months.filter(
      (month) =>
        month.funds.some((fund) => (fund.monthlyGain ?? 0) > 0) &&
        month.funds.some((fund) => (fund.monthlyGain ?? 0) < 0),
    );
    expect(mixed.length).toBeGreaterThan(0);
  });

  it("ends with the same rows the latest figures already show for each fund", () => {
    const model = demoPortfolio("typical");
    const last = model.months.at(-1);
    for (const fund of model.funds) {
      const row = last?.funds.find((entry) => entry.isin === fund.isin);
      expect(row?.monthlyGain).toBe(fund.latest?.monthlyGain);
      expect(row?.monthlyGainPercent).toBe(fund.latest?.monthlyGainPercent);
    }
  });

  it("gives no percentage to a fund in the month it was closed", () => {
    const model = demoPortfolio("typical");
    const closedIn = model.funds.find((fund) => fund.name === "Tech Growth");
    // Closed on the statement whose value is zero (see the first test above).
    const closing = closedIn?.values.findIndex((value) => value === 0) ?? -1;
    const month = model.months.find((entry) => entry.date === model.dates[closing]);
    const row = month?.funds.find((fund) => fund.isin === closedIn?.isin);
    expect(row?.status).toBe("closed");
    expect(row?.monthlyGain).not.toBeNull();
    expect(row?.monthlyGainPercent).toBeNull();
  });
});

describe("headline", () => {
  const build = (...entries: readonly (readonly [string, number])[]) => {
    const fund = (() => {
      for (let digit = 0; digit < 10; digit++) {
        const candidate = parseIsin(`XSHEAD00000${String(digit)}`);
        if (candidate !== null) return candidate;
      }
      throw new Error("no check digit");
    })();
    let state: LedgerState = EMPTY_LEDGER;
    entries.forEach(([on, value], index) => {
      const cents = toEuroCents(value * 100) ?? ZERO_CENTS;
      const date = parseIsoDate(on);
      if (date === null) throw new Error("bad date");
      const next = applyImport(
        state,
        { funds: [{ isin: fund, name: "Head", marketValue: cents }], fundsSubtotal: cents },
        date,
        [
          {
            isin: fund,
            action: index === 0 ? "Start" : "Keep",
            moneyIn: ZERO_CENTS,
            moneyOut: ZERO_CENTS,
            comment: "",
            ...(index === 0 ? { openingNetInvested: toEuroCents(10_000) ?? ZERO_CENTS } : {}),
          },
        ],
        on,
        "valuation-date",
      );
      if (!next.ok) throw new Error(JSON.stringify(next.issues));
      state = next.state;
    });
    return overviewFromLedger(state, "recorded").headline;
  };

  it("states the month so far and last month's close while the latest month is in progress", () => {
    const headline = build(["2026-08-31", 100], ["2026-09-28", 104], ["2026-10-12", 107]);
    expect(headline.inProgress).toBe(true);
    // 12 October against the 28 September close: 107 - 104.
    expect(headline.current).toMatchObject({ gain: 300, date: "2026-10-12", since: "2026-09-28" });
    // September against the 31 August close: 104 - 100.
    expect(headline.previous).toMatchObject({ gain: 400, date: "2026-09-28" });
    expect(headline.missingClose).toBeNull();
  });

  it("states only the change since last month's close once a statement closes the month", () => {
    const headline = build(["2026-08-31", 100], ["2026-09-28", 104], ["2026-10-30", 108]);
    expect(headline.inProgress).toBe(false);
    expect(headline.current).toMatchObject({ gain: 400, date: "2026-10-30", since: "2026-09-28" });
    expect(headline.previous).toBeNull();
  });

  it("names the month with no close instead of comparing across it", () => {
    const headline = build(["2026-07-31", 100], ["2026-10-12", 108]);
    expect(headline.current).toBeNull();
    expect(headline.missingClose).toBe("2026-09-01");
  });

  it("has nothing to compare for the first month", () => {
    expect(build(["2026-10-12", 100])).toMatchObject({ current: null, previous: null, missingClose: null });
  });
});
