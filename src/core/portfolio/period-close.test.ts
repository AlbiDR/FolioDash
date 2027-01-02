import { describe, expect, it } from "vitest";
import { LEGACY_MONTHLY_GOLDEN } from "../../../tests/fixtures/history/legacy-monthly-golden";
import { monthlyGoldenLedger } from "../../../tests/fixtures/history/monthly-ledger";
import { type FundCommand, applyImport } from "../statements/import-plan";
import { parseIsoDate } from "../values/iso-date";
import { ZERO_CENTS } from "../values/money";
import { EMPTY_LEDGER, type LedgerState } from "./ledger";
import { type StatementMetrics, computeMetrics } from "./metrics";
import { computePeriodCloseMetrics } from "./period-close";
import { command, euros, fundStatement, syntheticIsin } from "../../../tests/fixtures/ledger-builders";

// Dense expectations below are worked out by hand from the stated inputs.

const A = syntheticIsin("DENSA");
const B = syntheticIsin("DENSB");

type Entry = readonly [on: string, funds: readonly (readonly [string, number])[], commands: readonly FundCommand[]];

function dense(entries: readonly Entry[]): LedgerState {
  let state = EMPTY_LEDGER;
  for (const [on, funds, commands] of entries) {
    const date = parseIsoDate(on);
    if (date === null) throw new Error("bad date");
    const next = applyImport(state, fundStatement(funds), date, [...commands], on, "valuation-date");
    if (!next.ok) throw new Error(`${on}: ${JSON.stringify(next.issues)}`);
    state = next.state;
  }
  return state;
}

/** FD-031 D1 moved the year-to-date baseline; FD-033 changed every percentage. The euro figures are unchanged. */
const CHANGED = new Set([
  "yearToDateFrom",
  "yearToDateGain",
  "yearToDatePercent",
  "yearOverYearPercent",
  "monthlyGainPercent",
]);

/** Figures the legacy output never had: a fund's gain split by its last full sale, all the money paid into it, its years, and what a year's value moved by. Checked in metrics.test.ts. */
const ADDED = new Set(["closedGain", "openGain", "totalInvested", "yearToDateChange", "yearOverYearGain"]);

/** FD-038 measures a sold fund's percentage against all the money paid in; a held fund's is the legacy one. */
const CHANGED_ONCE_SOLD = "gainPercent";

/** A row's figures that legacy-parity-v1 and observed-cash-v1 must agree on, funds included. */
function unchanged(row: StatementMetrics): Record<string, unknown> {
  const kept = Object.fromEntries(
    Object.entries(row).filter(([key]) => !CHANGED.has(key) && key !== "yearToDateChange"),
  );
  const funds = Object.fromEntries(
    Object.entries(row.funds).map(([isin, fund]) => [
      isin,
      Object.fromEntries(
        Object.entries(fund).filter(
          ([key]) => !CHANGED.has(key) && !ADDED.has(key) && !(fund.status === "closed" && key === CHANGED_ONCE_SOLD),
        ),
      ),
    ]),
  );
  return { ...kept, funds };
}

describe("month rows on one statement per month", () => {
  const rows = computePeriodCloseMetrics(monthlyGoldenLedger());

  it("keeps every euro figure of the frozen legacy output, outside the year-to-date baseline", () => {
    expect(rows).toHaveLength(LEGACY_MONTHLY_GOLDEN.length);
    expect(rows.map(unchanged)).toEqual(LEGACY_MONTHLY_GOLDEN.map(unchanged));
  });

  it("reports each statement exactly as its month row when every month has one statement", () => {
    expect(computeMetrics(monthlyGoldenLedger())).toEqual(rows);
  });

  it("starts year to date at the previous December close, falling back to the first January statement", () => {
    const at = (on: string) => rows.find((row) => row.date === on);
    // 2024 has no December 2023 close: the legacy first-January baseline stays.
    expect(at("2024-03-28")).toMatchObject({ yearToDateFrom: "2024-01-31", yearToDateGain: euros(13) });
    // The late December 2024 close is the 2025 baseline, including for the early January export itself.
    expect(at("2025-01-10")).toMatchObject({ yearToDateFrom: "2024-12-27", yearToDateGain: euros(-4) });
    expect(at("2025-02-28")).toMatchObject({ yearToDateFrom: "2024-12-27", yearToDateGain: euros(30) });
    expect(at("2026-01-30")).toMatchObject({ yearToDateFrom: "2025-12-31", yearToDateGain: euros(24) });
    expect(at("2024-01-31")?.yearToDateFrom).toBeNull();
  });

  it("chains every percentage from single steps of change in gain over the opening value", () => {
    // Oracle from the frozen legacy euro fields alone: each step is its change in gain over the opening value,
    // because cash counts at the statement that records it (FD-033).
    const golden = LEGACY_MONTHLY_GOLDEN;
    const chained = (from: string, to: string): number => {
      const start = golden.findIndex((row) => row.date === from);
      const end = golden.findIndex((row) => row.date === to);
      let product = 1;
      for (let index = start + 1; index <= end; index++) {
        const before = golden[index - 1];
        const after = golden[index];
        if (before === undefined || after === undefined || after.periodGain === null) throw new Error("bad oracle");
        product *= 1 + after.periodGain / before.total;
      }
      return product - 1;
    };
    for (const row of rows) {
      if (row.consecutive && row.previousDate !== null)
        expect(row.monthlyGainPercent).toBeCloseTo(chained(row.previousDate, row.date), 12);
      if (row.yearToDateFrom !== null)
        expect(row.yearToDatePercent).toBeCloseTo(chained(row.yearToDateFrom, row.date), 12);
      if (row.yearOverYearFrom !== null)
        expect(row.yearOverYearPercent).toBeCloseTo(chained(row.yearOverYearFrom, row.date), 12);
    }
    // January 2025 to February 2026, except May 2025: May 2024 has no statement to compare with.
    expect(rows.filter((row) => row.yearOverYearPercent !== null)).toHaveLength(13);
    expect(rows.find((row) => row.date === "2025-05-30")?.yearOverYearPercent).toBeNull();
  });
});

describe("month rows for a monthly early exporter", () => {
  it("reports each early export as the month it closes, so year to date starts at the export that closes December", () => {
    let state = EMPTY_LEDGER;
    const entries: Entry[] = [
      ["2026-01-02", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-03", [[A, 102]], [command(A, "Keep")]],
      ["2026-03-02", [[A, 105]], [command(A, "Keep")]],
    ];
    for (const [on, funds, commands] of entries) {
      const date = parseIsoDate(on);
      if (date === null) throw new Error("bad date");
      const next = applyImport(state, fundStatement(funds), date, [...commands], on);
      if (!next.ok) throw new Error(JSON.stringify(next.issues));
      state = next.state;
    }
    const rows = computePeriodCloseMetrics(state);
    // December, January and February closes, exported in the first days of the following month.
    expect(rows.map((row) => row.date)).toEqual(["2026-01-02", "2026-02-03", "2026-03-02"]);
    expect(rows[2]).toMatchObject({ consecutive: true, monthlyGain: euros(3), yearToDateFrom: "2026-01-02" });
    expect(rows[2]?.yearToDateGain).toBe(euros(5));
    // The statement's own row uses the same months and baselines, so it agrees with its month row.
    const statement = computeMetrics(state)[2];
    expect(statement).toMatchObject({ monthlyGain: euros(3), yearToDateFrom: "2026-01-02", yearToDateGain: euros(5) });
  });
});

describe("month rows with several statements in a month", () => {
  it("closes each month on its last statement and compares closes", () => {
    const state = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-03", [[A, 104]], [command(A, "Keep")]],
      ["2026-02-17", [[A, 101]], [command(A, "Keep")]],
      ["2026-02-27", [[A, 108]], [command(A, "Keep")]],
    ]);
    const rows = computePeriodCloseMetrics(state);
    expect(rows.map((row) => row.date)).toEqual(["2026-01-31", "2026-02-27"]);
    expect(rows[1]).toMatchObject({ previousDate: "2026-01-31", consecutive: true, monthlyGain: euros(8) });
    // 104/100 then 101/104 then 108/101 compounds to 108/100.
    expect(rows[1]?.monthlyGainPercent).toBeCloseTo(0.08, 12);
    expect(rows[1]?.funds[A]?.monthlyGainPercent).toBeCloseTo(0.08, 12);
  });

  it("knowing when the cash moved changes the return, not the euros (Codex-04 example)", () => {
    const endpoints = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-28", [[A, 130]], [command(A, "Keep", { moneyIn: euros(20) })]],
    ]);
    const detailed = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-10", [[A, 110]], [command(A, "Keep", { moneyIn: euros(20) })]],
      ["2026-02-28", [[A, 130]], [command(A, "Keep")]],
    ]);
    const [, single] = computePeriodCloseMetrics(endpoints);
    const [, chained] = computePeriodCloseMetrics(detailed);
    expect(single?.monthlyGain).toBe(euros(10));
    expect(chained?.monthlyGain).toBe(euros(10));
    // Endpoints alone: the 20 counts on 28 February, so 10 on 100.
    expect(single?.monthlyGainPercent).toBeCloseTo(0.1, 12);
    // Recorded on 10 February: 110 - 20 = 90 on 100, then 130 on 110, so 0.9 x 130/110.
    expect(chained?.monthlyGainPercent).toBeCloseTo(0.9 * (130 / 110) - 1, 12);
  });

  it("reports a genuine return after a near-total withdrawal, a full loss, and a flow that is not a gain", () => {
    const withdrawal = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-28", [[A, 0.6]], [command(A, "Keep", { moneyOut: euros(99.5) })]],
    ]);
    // Gain moves from 0 to 0.60 - 0.50 = 0.10 on January's value of 100; the withdrawal counts on 28 February.
    expect(computePeriodCloseMetrics(withdrawal)[1]?.monthlyGainPercent).toBeCloseTo(0.001, 12);
    const deposit = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-28", [[A, 300]], [command(A, "Keep", { moneyIn: euros(200) })]],
    ]);
    expect(computePeriodCloseMetrics(deposit)[1]).toMatchObject({ monthlyGain: ZERO_CENTS, monthlyGainPercent: 0 });
  });

  it("leaves a month without a statement as a gap and compares the next month with nothing", () => {
    const state = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-03-16", [[A, 103]], [command(A, "Keep")]],
      ["2026-03-31", [[A, 106]], [command(A, "Keep")]],
    ]);
    const march = computePeriodCloseMetrics(state)[1];
    expect(march).toMatchObject({
      date: "2026-03-31",
      previousDate: "2026-01-31",
      consecutive: false,
      periodGain: euros(6),
      monthlyGain: null,
      monthlyGainPercent: null,
    });
    expect(march?.funds[A]?.monthlyGainPercent).toBeNull();
  });

  it("counts an early export as the close of the previous month when that month has none, like its name", () => {
    const state = dense([
      ["2025-12-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      // Exported on 3 February: named "Jan 26 close" and reported as January.
      ["2026-02-03", [[A, 104]], [command(A, "Keep")]],
      ["2026-02-27", [[A, 109]], [command(A, "Keep")]],
      // A daily statement after the February close is named by its date and belongs to March.
      ["2026-03-02", [[A, 110]], [command(A, "Keep")]],
      ["2026-03-31", [[A, 112]], [command(A, "Keep")]],
    ]);
    const rows = computePeriodCloseMetrics(state);
    expect(rows.map((row) => row.date)).toEqual(["2025-12-31", "2026-02-03", "2026-02-27", "2026-03-31"]);
    expect(rows[1]).toMatchObject({ previousDate: "2025-12-31", consecutive: true, monthlyGain: euros(4) });
    expect(rows[2]).toMatchObject({ previousDate: "2026-02-03", consecutive: true, monthlyGain: euros(5) });
    expect(rows[3]).toMatchObject({ previousDate: "2026-02-27", consecutive: true, monthlyGain: euros(3) });
    // Year to date runs from the December close, so January is the 3 February export, not part of December.
    expect(rows[3]).toMatchObject({ yearToDateFrom: "2025-12-31", yearToDateGain: euros(12) });
  });

  it("compares year on year with the close of the same month a year earlier", () => {
    const state = dense([
      ["2025-02-03", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2025-02-26", [[A, 110]], [command(A, "Keep")]],
      ["2026-02-05", [[A, 118]], [command(A, "Keep")]],
      ["2026-02-27", [[A, 121]], [command(A, "Keep")]],
    ]);
    const latest = computePeriodCloseMetrics(state).at(-1);
    // Legacy would compare with 3 February 2025, the first statement of that month.
    expect(latest).toMatchObject({ yearOverYearFrom: "2025-02-26", yearOverYearGain: euros(11) });
    expect(latest?.yearOverYearPercent).toBeCloseTo(0.1, 12);
  });

  it("gives no fund percentage when the fund is sold and bought back inside the month", () => {
    const state = dense([
      [
        "2026-01-30",
        [
          [A, 100],
          [B, 50],
        ],
        [
          command(A, "Start", { openingNetInvested: euros(100) }),
          command(B, "Start", { openingNetInvested: euros(50) }),
        ],
      ],
      ["2026-02-10", [[A, 101]], [command(A, "Keep"), command(B, "Close", { moneyOut: euros(52) })]],
      [
        "2026-02-26",
        [
          [A, 103],
          [B, 40],
        ],
        [command(A, "Keep"), command(B, "Reopen", { moneyIn: euros(40) })],
      ],
    ]);
    const february = computePeriodCloseMetrics(state)[1];
    expect(february?.funds[B]?.monthlyGainPercent).toBeNull();
    expect(february?.funds[B]?.monthlyGain).toBe(euros(2));
    expect(february?.funds[A]?.monthlyGainPercent).toBeCloseTo(0.03, 12);
    expect(february?.estimated).toBe(true);
  });

  it("sums the effect of intra-month cash and leaves a gap without a preceding month's close", () => {
    const state = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-10", [[A, 120]], [command(A, "Keep", { moneyIn: euros(20) })]],
      ["2026-02-28", [[A, 132]], [command(A, "Keep")]],
      ["2026-04-16", [[A, 150]], [command(A, "Keep")]],
    ]);
    const months = computePeriodCloseMetrics(state);
    expect(months.map((entry) => entry.date)).toEqual(["2026-01-31", "2026-02-28", "2026-04-16"]);
    expect(months[1]).toMatchObject({ previousDate: "2026-01-31", monthlyGain: euros(12) });
    // 0 on 100 (the 20 counts on 10 February) then 12 on 120 compounds to 10 percent.
    expect(months[1]?.monthlyGainPercent).toBeCloseTo(0.1, 12);
    expect(months[1]?.funds[A]?.monthlyGainPercent).toBeCloseTo(0.1, 12);
    expect(months[2]).toMatchObject({ total: euros(150), monthlyGain: null, monthlyGainPercent: null });
  });

  it("starts year to date at the last December statement, not an earlier one", () => {
    const state = dense([
      ["2025-12-05", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2025-12-30", [[A, 104]], [command(A, "Keep")]],
      ["2026-01-15", [[A, 107]], [command(A, "Keep")]],
    ]);
    expect(computePeriodCloseMetrics(state).at(-1)).toMatchObject({
      yearToDateFrom: "2025-12-30",
      yearToDateGain: euros(3),
    });
  });

  it("measures a withdrawal larger than the gain at the statement that records it", () => {
    const state = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      // All 100 withdrawn while the fund still shows 50: it was worth 150 just before.
      ["2026-02-10", [[A, 50]], [command(A, "Keep", { moneyOut: euros(100) })]],
      ["2026-02-27", [[A, 55]], [command(A, "Keep")]],
    ]);
    const february = computePeriodCloseMetrics(state)[1];
    expect(february?.monthlyGain).toBe(euros(55));
    // 50 on 100, then 5 on 50: 1.5 x 1.1.
    expect(february?.monthlyGainPercent).toBeCloseTo(1.5 * 1.1 - 1, 12);
    expect(february?.funds[A]?.monthlyGainPercent).toBeCloseTo(1.5 * 1.1 - 1, 12);
  });

  it("skips a step that opens at zero value, so a first purchase manufactures no return", () => {
    const state = dense([
      [
        "2026-01-31",
        [
          [A, 100],
          [B, 0],
        ],
        [
          command(A, "Start", { openingNetInvested: euros(100) }),
          command(B, "Start", { openingNetInvested: ZERO_CENTS }),
        ],
      ],
      [
        "2026-02-27",
        [
          [A, 110],
          [B, 55],
        ],
        [command(A, "Keep"), command(B, "Keep", { moneyIn: euros(50) })],
      ],
    ]);
    const february = computePeriodCloseMetrics(state)[1];
    // B opened at zero: its 5 stays in the euro gain, and its own step is skipped, so no percentage exists for it.
    expect(february?.funds[B]).toMatchObject({ monthlyGain: euros(5), monthlyGainPercent: null });
    // The portfolio opened at 100: gain moves 0 to 15 (110 + 55 - 150) on 100.
    expect(february?.monthlyGainPercent).toBeCloseTo(0.15, 12);
  });

  it("marks a month estimated when any of its statements carries reconstructed cash", () => {
    const state = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-10", [[A, 101]], [command(A, "Keep")]],
      ["2026-02-27", [[A, 102]], [command(A, "Keep")]],
    ]);
    expect(computePeriodCloseMetrics(state)[1]?.estimated).toBe(false);
    const reconstructed: LedgerState = {
      ...state,
      snapshots: state.snapshots.map((snapshot) =>
        snapshot.date === "2026-02-10"
          ? {
              ...snapshot,
              holdings: Object.fromEntries(
                Object.entries(snapshot.holdings).map(([code, holding]) => [code, { ...holding, cashVerified: false }]),
              ),
            }
          : snapshot,
      ),
    };
    expect(computePeriodCloseMetrics(reconstructed)[1]?.estimated).toBe(true);
  });

  it("skips a step where both valuations are zero and nothing moved, and leaves an all-skipped period unavailable", () => {
    const sold: Entry[] = [
      ["2026-01-30", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-10", [], [command(A, "Close", { moneyOut: euros(104) })]],
    ];
    const withEmptyStatements = dense([
      ...sold,
      ["2026-02-27", [], [command(A, "Closed")]],
      ["2026-03-31", [], [command(A, "Closed")]],
    ]);
    const [, february, march] = computePeriodCloseMetrics(withEmptyStatements);
    // The empty 27 February statement adds a zero-to-zero step: skipped, so February equals the sale step alone.
    expect(february?.monthlyGainPercent).toBe(computePeriodCloseMetrics(dense(sold))[1]?.monthlyGainPercent);
    expect(february?.monthlyGain).toBe(euros(4));
    // March holds only a skipped step: nothing was invested, so no percentage exists.
    expect(march).toMatchObject({ monthlyGain: ZERO_CENTS, monthlyGainPercent: null });
  });

  it("is deterministic, leaves the ledger unchanged and reports nothing for an empty ledger", () => {
    const state = monthlyGoldenLedger();
    const before = JSON.stringify(state);
    expect(computePeriodCloseMetrics(state)).toEqual(computePeriodCloseMetrics(state));
    expect(JSON.stringify(state)).toBe(before);
    expect(computePeriodCloseMetrics(EMPTY_LEDGER)).toEqual([]);
  });
});
