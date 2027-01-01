import { describe, expect, it } from "vitest";
import { EMPTY_LEDGER, type LedgerState } from "../../../../core/portfolio/ledger";
import { applyImport } from "../../../../core/statements/import-plan";
import { parseIsoDate } from "../../../../core/values/iso-date";
import { parseIsin } from "../../../../core/values/isin";
import { ZERO_CENTS, toEuroCents } from "../../../../core/values/money";
import { overviewFromLedger } from "./overview-from-ledger";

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
    const headline = overviewFromLedger(state, "recorded").now?.headline;
    if (headline === undefined) throw new Error("no headline");
    return headline;
  };

  it("states the month so far and last month's close while the latest month is in progress", () => {
    const headline = build(["2026-08-31", 100], ["2026-09-28", 104], ["2026-10-12", 111]);
    expect(headline.inProgress).toBe(true);
    // 30 September is two days of fourteen from 104 to 111, so 105: 111 - 105, and 105 - 100 for September.
    expect(headline.current).toMatchObject({ gain: 600, date: "2026-10-12", since: "2026-09-30" });
    expect(headline.previous).toMatchObject({ gain: 500, date: "2026-09-30" });
  });

  it("states only the change since last month's close once its last day is known", () => {
    const headline = build(["2026-08-31", 100], ["2026-09-30", 104], ["2026-10-31", 108]);
    expect(headline.inProgress).toBe(false);
    expect(headline.current).toMatchObject({ gain: 400, date: "2026-10-31", since: "2026-09-30" });
    expect(headline.previous).toBeNull();
  });

  it("leaves a month open on a statement of its last week, and begins the next with one of its first day", () => {
    expect(build(["2026-09-30", 104], ["2026-10-30", 108])).toMatchObject({ inProgress: true, previous: null });
    const next = build(["2026-09-30", 100], ["2026-11-01", 132]);
    expect(next.current).toMatchObject({ gain: 100, since: "2026-10-31" });
    expect(next.previous).toMatchObject({ gain: 3100 });
  });

  it("compares with an estimate where the month before has no statement", () => {
    // Sixty-one days of seventy-three from 100 to 173.
    const headline = build(["2026-07-31", 100], ["2026-10-12", 173]);
    expect(headline.current).toMatchObject({ gain: 1200, since: "2026-09-30" });
  });

  it("has nothing to compare for the first month", () => {
    expect(build(["2026-10-12", 100])).toMatchObject({ current: null, previous: null });
  });
});
