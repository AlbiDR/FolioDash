import { describe, expect, it } from "vitest";
import { type FundCommand, applyImport } from "../statements/import-plan";
import { EMPTY_LEDGER, type LedgerState } from "./ledger";
import { chain, computeMetrics, portfolioReturn, reportFrame, reportPoints, reportRow, stepReturn } from "./metrics";
import { ZERO_CENTS } from "../values/money";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../tests/fixtures/ledger-builders";

// Every expected figure below was worked out by hand from the stated inputs,
// independently of any spreadsheet output.

const A = syntheticIsin("FUNDA");
const B = syntheticIsin("FUNDB");

function record(
  state: LedgerState,
  on: string,
  funds: readonly [string, number][],
  commands: FundCommand[],
): LedgerState {
  const result = applyImport(state, fundStatement(funds), date(on), commands, on);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.state;
}

/** January: A 1,000 (net 900) and B 500 (net 450). February: A 1,100 (+100 cash), B 520 (-50 cash). */
function twoMonths(): LedgerState {
  const january = record(
    EMPTY_LEDGER,
    "2026-01-15",
    [
      [A, 1000],
      [B, 500],
    ],
    [command(A, "Start", { openingNetInvested: euros(900) }), command(B, "Start", { openingNetInvested: euros(450) })],
  );
  return record(
    january,
    "2026-02-14",
    [
      [A, 1100],
      [B, 520],
    ],
    [command(A, "Keep", { moneyIn: euros(100) }), command(B, "Keep", { moneyOut: euros(50) })],
  );
}

describe("computeMetrics", () => {
  it("returns nothing for an empty ledger", () => {
    expect(computeMetrics(EMPTY_LEDGER)).toEqual([]);
  });

  it("opening statement: gain is value minus net invested and nothing is compared yet", () => {
    const [january] = computeMetrics(twoMonths());
    expect(january).toMatchObject({
      total: euros(1500),
      invested: euros(1350),
      gain: euros(150),
      consecutive: false,
      periodGain: null,
      monthlyGain: null,
      monthlyGainPercent: null,
      yearToDateGain: null,
      yearOverYearGain: null,
      estimated: false,
    });
    expect(january?.gainPercent).toBeCloseTo(150 / 1350, 12);
  });

  it("second month: gain 1,620 - 1,400 = 220, month on month 220 - 150 = 70", () => {
    const february = computeMetrics(twoMonths())[1];
    expect(february).toMatchObject({
      total: euros(1620),
      invested: euros(1400),
      gain: euros(220),
      consecutive: true,
      periodGain: euros(70),
      monthlyGain: euros(70),
      estimated: true,
    });
    // Cash counts at the statement that records it (FD-033), so the base is January's value alone: 1,500.
    expect(february?.monthlyGainPercent).toBeCloseTo(70 / 1500, 12);
    expect(february?.gainPercent).toBeCloseTo(220 / 1400, 12);
  });

  it("year to date falls back to the January statement without a December close; year on year needs the same month", () => {
    const february = computeMetrics(twoMonths())[1];
    expect(february?.yearToDateGain).toBe(euros(70));
    expect(february?.yearToDatePercent).toBeCloseTo(70 / 1500, 12);
    expect(february?.yearOverYearGain).toBeNull();
    expect(computeMetrics(twoMonths())[0]?.yearToDateGain).toBeNull();
  });

  it("per fund: gain, share and month on month over the opening value", () => {
    const funds = computeMetrics(twoMonths())[1]?.funds;
    // A: gain 1,100 - 1,000 = 100; was 100; no change. Base: January's value, 1,000.
    expect(funds?.[A]).toMatchObject({
      gain: euros(100),
      monthlyGain: ZERO_CENTS,
    });
    expect(funds?.[A]?.gainPercent).toBeCloseTo(0.1, 12);
    expect(funds?.[A]?.monthlyGainPercent).toBeCloseTo(0, 12);
    expect(funds?.[A]?.share).toBeCloseTo(1100 / 1620, 12);
    // B: gain 520 - 400 = 120; was 50; change 70. Base: January's value, 500; the 50 taken out counts in February.
    expect(funds?.[B]).toMatchObject({
      gain: euros(120),
      monthlyGain: euros(70),
    });
    expect(funds?.[B]?.gainPercent).toBeCloseTo(0.3, 12);
    expect(funds?.[B]?.monthlyGainPercent).toBeCloseTo(70 / 500, 12);
  });

  it("per fund: the year so far and what moved its value, which add up to the portfolio's", () => {
    const february = computeMetrics(twoMonths())[1];
    // A: 1,000 to 1,100 with 100 paid in, so no gain. B: 500 to 520 with 50 taken out, so 70.
    expect(february?.funds[A]).toMatchObject({
      yearToDateGain: 0,
      yearToDatePercent: 0,
      yearToDateChange: { value: euros(100), invested: euros(100) },
      yearOverYearGain: null,
      yearOverYearPercent: null,
    });
    expect(february?.funds[B]).toMatchObject({
      yearToDateGain: euros(70),
      yearToDateChange: { value: euros(20), invested: euros(-50) },
    });
    expect(february?.funds[B]?.yearToDatePercent).toBeCloseTo(70 / 500, 12);
    expect(february?.yearToDateChange).toEqual({ value: euros(120), invested: euros(50) });
  });

  it("a fund bought during the year has an amount since then and no percentage, because it was not held throughout", () => {
    const C = syntheticIsin("FUNDC");
    const march = record(
      twoMonths(),
      "2026-03-15",
      [
        [A, 1100],
        [B, 520],
        [C, 300],
      ],
      [command(A, "Keep"), command(B, "Keep"), command(C, "Add", { moneyIn: euros(310) })],
    );
    expect(computeMetrics(march)[2]?.funds[C]).toMatchObject({
      yearToDateGain: euros(-10),
      yearToDatePercent: null,
      yearToDateChange: { value: euros(300), invested: euros(310) },
    });
  });

  it("a gap in months keeps the change since last statement but not month on month", () => {
    const state = record(
      twoMonths(),
      "2026-05-10",
      [
        [A, 1200],
        [B, 540],
      ],
      [command(A, "Keep"), command(B, "Keep")],
    );
    const may = computeMetrics(state)[2];
    // Gain 1,740 - 1,400 = 340; was 220; change 120.
    expect(may).toMatchObject({
      gain: euros(340),
      consecutive: false,
      periodGain: euros(120),
      monthlyGain: null,
      monthlyGainPercent: null,
    });
    expect(may?.funds[A]?.monthlyGain).toBeNull();
    expect(may?.yearToDateGain).toBe(euros(190));
  });

  it("year on year compares the same calendar month; year to date restarts each year", () => {
    let state = twoMonths();
    state = record(
      state,
      "2027-01-20",
      [
        [A, 1300],
        [B, 600],
      ],
      [command(A, "Keep"), command(B, "Keep")],
    );
    state = record(
      state,
      "2027-02-18",
      [
        [A, 1350],
        [B, 610],
      ],
      [command(A, "Keep"), command(B, "Keep")],
    );
    const [, february2026, january2027, february2027] = computeMetrics(state);
    // January 2027: gain 1,900 - 1,400 = 500 against January 2026 gain 150: change 350. The percentage chains
    // January to February 2026 (70 on 1,500) and February 2026 to January 2027 (500 - 220 = 280 on 1,620).
    expect(january2027?.yearOverYearGain).toBe(euros(350));
    expect(january2027?.yearOverYearPercent).toBeCloseTo((1 + 70 / 1500) * (1 + 280 / 1620) - 1, 12);
    expect(january2027?.yearToDateGain).toBeNull();
    // February 2027: gain 1,960 - 1,400 = 560 against February 2026 gain 220: change 340. The percentage chains
    // 280 on 1,620 to January 2027, then 560 - 500 = 60 on 1,900.
    expect(february2027?.yearOverYearGain).toBe(euros(340));
    expect(february2027?.yearOverYearPercent).toBeCloseTo((1 + 280 / 1620) * (1 + 60 / 1900) - 1, 12);
    // Year to date since the January 2027 statement: 560 - 500 = 60 on a base of 1,900.
    expect(february2027?.yearToDateGain).toBe(euros(60));
    expect(february2027?.yearToDatePercent).toBeCloseTo(60 / 1900, 12);
    expect(february2026?.yearOverYearGain).toBeNull();
  });

  it("a sold fund keeps its realised result in the totals, and its percentage is over all the money paid in", () => {
    // B is sold in March for 530 (net invested 400 - 530 = -130).
    const state = record(
      twoMonths(),
      "2026-03-12",
      [[A, 1200]],
      [command(A, "Keep"), command(B, "Close", { moneyOut: euros(530) })],
    );
    const march = computeMetrics(state)[2];
    // Invested 1,000 + (-130) = 870; gain 1,200 - 870 = 330 = A's 200 + B's realised 130.
    expect(march).toMatchObject({
      total: euros(1200),
      invested: euros(870),
      gain: euros(330),
    });
    expect(march?.funds[B]).toMatchObject({
      value: ZERO_CENTS,
      netInvested: euros(-130),
      gain: euros(130),
      status: "closed",
    });
    // Paid in: the 450 it started with. The 50 taken out in February and the sale do not lower it.
    expect(march?.funds[B]?.totalInvested).toBe(euros(450));
    expect(march?.funds[B]?.gainPercent).toBeCloseTo(130 / 450, 12);
    expect(march?.funds[B]?.share).toBeCloseTo(0, 12);
    // Not comparable as a return: the fund is closed in March, so its month-on-month rate is unavailable.
    expect(march?.funds[B]?.monthlyGainPercent).toBeNull();
  });

  it("splits a fund's gain into what its last full sale fixed and what it earned since buying again", () => {
    // B is sold in March for 530 (net invested 400 - 530 = -130: a 130 result fixed), stays out in April, then in May is
    // bought again with 600 in and is worth 650 (net invested -130 + 600 = 470, gain 650 - 470 = 180).
    let state = record(
      twoMonths(),
      "2026-03-12",
      [[A, 1200]],
      [command(A, "Keep"), command(B, "Close", { moneyOut: euros(530) })],
    );
    state = record(state, "2026-04-14", [[A, 1210]], [command(A, "Keep"), command(B, "Closed")]);
    state = record(
      state,
      "2026-05-13",
      [
        [A, 1220],
        [B, 650],
      ],
      [command(A, "Keep"), command(B, "Reopen", { moneyIn: euros(600) })],
    );
    const [january, , march, april, may] = computeMetrics(state);
    // Before any sale there is nothing fixed, and every gain is open.
    expect(january?.funds[B]).toMatchObject({
      closedGain: ZERO_CENTS,
      openGain: euros(50),
      gain: euros(50),
    });
    // At and after the sale the whole result is fixed.
    expect(march?.funds[B]).toMatchObject({
      closedGain: euros(130),
      openGain: ZERO_CENTS,
      gain: euros(130),
    });
    expect(april?.funds[B]).toMatchObject({
      closedGain: euros(130),
      openGain: ZERO_CENTS,
    });
    // After buying again the sale's result stays, and only the new holding adds to the open gain.
    expect(may?.funds[B]).toMatchObject({
      closedGain: euros(130),
      openGain: euros(50),
      gain: euros(180),
    });
    // A fund never sold out has all its gain open.
    expect(may?.funds[A]).toMatchObject({
      closedGain: ZERO_CENTS,
      openGain: may?.funds[A]?.gain,
    });
  });

  it("measures a fund sold at a loss against what was paid in, never against what the sale left", () => {
    // 3,000 paid in, 2,400 received: net invested is left at 600, the loss itself, which would read as -100%.
    const start = record(
      EMPTY_LEDGER,
      "2026-01-15",
      [
        [A, 1000],
        [B, 3000],
      ],
      [
        command(A, "Start", { openingNetInvested: euros(1000) }),
        command(B, "Start", { openingNetInvested: euros(3000) }),
      ],
    );
    const sold = record(
      start,
      "2026-02-14",
      [[A, 1000]],
      [command(A, "Keep"), command(B, "Close", { moneyOut: euros(2400) })],
    );
    const fund = computeMetrics(sold)[1]?.funds[B];
    expect(fund).toMatchObject({ netInvested: euros(600), totalInvested: euros(3000), gain: euros(-600) });
    expect(fund?.gainPercent).toBeCloseTo(-0.2, 12);
  });

  it("goes back to net invested while a sold fund is held again, and counts every purchase once it is sold again", () => {
    let state = record(
      twoMonths(),
      "2026-03-12",
      [[A, 1200]],
      [command(A, "Keep"), command(B, "Close", { moneyOut: euros(530) })],
    );
    state = record(
      state,
      "2026-04-14",
      [
        [A, 1210],
        [B, 650],
      ],
      [command(A, "Keep"), command(B, "Reopen", { moneyIn: euros(600) })],
    );
    state = record(
      state,
      "2026-05-13",
      [[A, 1220]],
      [command(A, "Keep"), command(B, "Close", { moneyOut: euros(640) })],
    );
    const [, , , april, may] = computeMetrics(state);
    // Held again: net invested -130 + 600 = 470, gain 650 - 470 = 180.
    expect(april?.funds[B]?.gainPercent).toBeCloseTo(180 / 470, 12);
    // Sold again: 450 + 600 = 1,050 paid in, gain 0 - (470 - 640) = 170.
    expect(may?.funds[B]).toMatchObject({ totalInvested: euros(1050), gain: euros(170) });
    expect(may?.funds[B]?.gainPercent).toBeCloseTo(170 / 1050, 12);
  });

  it("names the statement each comparison was made against, without changing any figure", () => {
    let state = twoMonths();
    state = record(
      state,
      "2027-01-20",
      [
        [A, 1300],
        [B, 600],
      ],
      [command(A, "Keep"), command(B, "Keep")],
    );
    state = record(
      state,
      "2027-02-18",
      [
        [A, 1350],
        [B, 610],
      ],
      [command(A, "Keep"), command(B, "Keep")],
    );
    const [january2026, february2026, january2027, february2027] = computeMetrics(state);
    expect(january2026).toMatchObject({
      previousDate: null,
      yearToDateFrom: null,
      yearOverYearFrom: null,
    });
    expect(february2026).toMatchObject({
      previousDate: date("2026-01-15"),
      yearToDateFrom: date("2026-01-15"),
      yearOverYearFrom: null,
    });
    // The January 2027 statement is its own year's first, so there is no year-to-date baseline.
    expect(january2027).toMatchObject({
      previousDate: date("2026-02-14"),
      yearToDateFrom: null,
      yearOverYearFrom: date("2026-01-15"),
    });
    expect(february2027).toMatchObject({
      previousDate: date("2027-01-20"),
      yearToDateFrom: date("2027-01-20"),
      yearOverYearFrom: date("2026-02-14"),
    });
    // The figures beside those dates are the ones asserted above.
    expect(february2027?.yearOverYearGain).toBe(euros(340));
    expect(february2027?.yearToDateGain).toBe(euros(60));
  });

  it("is deterministic and does not modify the ledger", () => {
    const state = twoMonths();
    const before = JSON.stringify(state);
    expect(computeMetrics(state)).toEqual(computeMetrics(state));
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe("step returns and chaining", () => {
  it("skips a step that opens at zero value and refuses one that cannot be measured", () => {
    expect(stepReturn(euros(5), 0)).toBe("skip");
    expect(stepReturn(euros(5), 10_000)).toBeCloseTo(0.05, 12);
    expect(stepReturn(euros(5), -100)).toBeNull();
  });

  it("compounds counted steps, ignores skipped ones and is unavailable without a counted step", () => {
    expect(chain([0.1, "skip", 0.2])).toBeCloseTo(1.1 * 1.2 - 1, 12);
    expect(chain([0.1, null])).toBeNull();
    expect(chain(["skip"])).toBeNull();
    expect(chain([])).toBeNull();
    expect(chain([Number.POSITIVE_INFINITY])).toBeNull();
  });

  it("is unavailable beyond the recorded statements, and a missing statement cannot be reported", () => {
    const state = twoMonths();
    expect(portfolioReturn(reportPoints(state), 0, 5)).toBeNull();
    expect(() => reportRow(reportFrame(state), 7, 6)).toThrow();
  });
});
