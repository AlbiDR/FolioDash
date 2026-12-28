import { describe, expect, it } from "vitest";
import { nameFundId } from "../values/isin";
import { isStatementUnits, knownUnits, sharePrice, sharePrices, unpaidCountChanges } from "./share-price";
import type { EuroCents } from "../values/money";
import type { IsoDate } from "../values/iso-date";

const cents = (value: number): EuroCents => value as EuroCents;
const day = (text: string): IsoDate => text as IsoDate;

describe("value per share", () => {
  it("divides the euro value by the units", () => {
    // 1,234.56 € over 100 units is 12.3456 € a share.
    expect(sharePrice(cents(123_456), "100")).toBe(12.3456);
    // 1,000.00 € over 80.5 units is 12.422360248... €, kept to six places.
    expect(sharePrice(cents(100_000), "80.5")).toBe(12.42236);
    // 10.00 € over 3 units is 3.333333... €.
    expect(sharePrice(cents(1_000), "3.000")).toBe(3.333333);
  });

  it("rounds half away from zero at the sixth place", () => {
    // 0.01 € over 8 units is 0.00125 € exactly.
    expect(sharePrice(cents(1), "8")).toBe(0.00125);
    // 0.01 € over 1,600,000 units is 0.00000000625 €, below half a millionth: zero.
    expect(sharePrice(cents(1), "1600000")).toBe(0);
    // 0.01 € over 20,000 units is 0.0000005 € exactly, half a millionth: rounds up.
    expect(sharePrice(cents(1), "20000")).toBe(0.000001);
  });

  it("gives no price without a positive number of units or value", () => {
    expect(sharePrice(cents(100), undefined)).toBeNull();
    expect(sharePrice(cents(100), "0")).toBeNull();
    expect(sharePrice(cents(100), "0.000")).toBeNull();
    expect(sharePrice(cents(100), "-1")).toBeNull();
    expect(sharePrice(cents(100), "1e3")).toBeNull();
    expect(sharePrice(cents(0), "10")).toBeNull();
  });

  it("follows the dates, leaving a gap wherever a statement has no units or the fund no value", () => {
    const dates = [day("2026-01-31"), day("2026-02-28"), day("2026-03-31"), day("2026-04-30")];
    const values = [cents(1_000_00), cents(1_100_00), null, cents(1_300_00)];
    const statements = [
      { date: day("2026-01-31"), units: { XS1: "100", XS2: "5" } },
      // February was typed by hand: it has no saved statement and so no units.
      { date: day("2026-03-31"), units: { XS1: "100" } },
      { date: day("2026-04-30"), units: { XS2: "7" } },
    ];
    expect(sharePrices(dates, values, "XS1", statements)).toEqual([10, null, null, null]);
    // April: 1,300.00 € over 7 units is 185.7142857... €.
    expect(sharePrices(dates, values, "XS2", statements)).toEqual([200, null, null, 185.714286]);
  });
});

describe("units known from a neighboring statement", () => {
  const held = (count: number): EuroCents[] => Array.from({ length: count }, () => cents(1_000_00));
  const none = undefined;

  it("carries a count to earlier and later statements while no money moved", () => {
    expect(knownUnits([none, none, "480.678", none], held(4), [false, true, true, true])).toEqual([
      "480.678",
      "480.678",
      "480.678",
      "480.678",
    ]);
  });

  it("stops at the statement that records money, on both sides of it", () => {
    // Money moved between the third and fourth statements: each side keeps only its own count.
    const unmoved = [false, true, true, false, true];
    expect(knownUnits([none, none, "480.678", none, "652.289"], held(5), unmoved)).toEqual([
      "480.678",
      "480.678",
      "480.678",
      "652.289",
      "652.289",
    ]);
    expect(knownUnits(["480.678", none, none, none, none], held(5), unmoved)).toEqual([
      "480.678",
      "480.678",
      "480.678",
      none,
      none,
    ]);
    expect(knownUnits([none, none, none, "652.289", none], held(5), unmoved)).toEqual([
      none,
      none,
      none,
      "652.289",
      "652.289",
    ]);
  });

  it("carries nothing when it is not said that no money moved", () => {
    expect(knownUnits([none, "10", none], held(3), [])).toEqual([none, "10", none]);
  });

  it("leaves a gap between two counts that disagree, and accepts one count written two ways", () => {
    const unmoved = [false, true, true];
    expect(knownUnits(["10", none, "12"], held(3), unmoved)).toEqual(["10", none, "12"]);
    expect(sharePrice(cents(1_000_00), knownUnits(["10", none, "10.00"], held(3), unmoved)[1])).toBe(100);
  });

  it("never crosses a date the fund was not held, or was worth nothing", () => {
    const unmoved = [false, true, true];
    expect(knownUnits([none, none, "10"], [cents(100), null, cents(100)], unmoved)).toEqual([none, none, "10"]);
    expect(knownUnits(["10", none, none], [cents(100), cents(0), cents(100)], unmoved)).toEqual(["10", none, none]);
  });

  it("does not carry a count that is not a positive number, nor look past it", () => {
    const unmoved = [false, true, true];
    expect(knownUnits(["10", "0", none], held(3), unmoved)).toEqual(["10", "0", none]);
    expect(knownUnits([none, "1e3", "10"], held(3), unmoved)).toEqual([none, "1e3", "10"]);
  });

  it("prices each statement from its own value", () => {
    const dates = [day("2026-01-31"), day("2026-02-28")];
    const statements = [{ date: day("2026-02-28"), units: { XS1: "100" } }];
    // 1,000.00 € and 1,100.00 € over the same 100 shares.
    expect(sharePrices(dates, [cents(1_000_00), cents(1_100_00)], "XS1", statements, [false, true])).toEqual([10, 11]);
  });
});

describe("a count that changed without money", () => {
  const dates = [day("2026-01-31"), day("2026-02-28"), day("2026-03-31"), day("2026-04-30")];
  const changes = (
    counts: readonly (string | undefined)[],
    unmoved: readonly boolean[] = [false, true, true, true],
    values: readonly (EuroCents | null)[] = dates.map(() => cents(1_000_00)),
  ) =>
    unpaidCountChanges(
      dates,
      values,
      "XS1",
      dates.flatMap((date, index) => {
        const count = counts[index];
        return [{ date, units: count === undefined ? {} : { XS1: count } }];
      }),
      unmoved,
    );
  const none = [null, null, null, null];

  it("is told at the statement that first lists the new count", () => {
    expect(changes(["100", "100.0", "200", "200"])).toEqual([null, null, { from: "100.0", to: "200" }, null]);
  });
  it("is found across statements that list no count", () => {
    expect(changes(["100", undefined, undefined, "200"])).toEqual([null, null, null, { from: "100", to: "200" }]);
  });
  it("is not told where money explains it, wherever between the two counts it moved", () => {
    expect(changes(["100", undefined, undefined, "200"], [false, true, false, true])).toEqual(none);
    expect(changes(["100", undefined, undefined, "200"], [false, false, true, true])).toEqual(none);
    expect(changes(["100", undefined, undefined, "200"], [])).toEqual(none);
  });
  it("is not told across a stretch the fund was not held, or for a count that is no number", () => {
    const [held, gone] = [cents(1_000_00), null];
    expect(changes(["100", undefined, "200", "200"], undefined, [held, gone, held, held])).toEqual(none);
    expect(changes(["100", "0", "1e3", "100"])).toEqual(none);
  });
});

const [ISIN, NAMED] = ["US0378331005", nameFundId("Fund A")];

describe("units read back from the device", () => {
  it("accepts a date and decimal texts", () => {
    expect(
      isStatementUnits({
        date: "2026-01-31",
        units: { XS1: "12.5", XS2: "3" },
      }),
    ).toBe(true);
    expect(isStatementUnits({ date: "2026-01-31", units: {} })).toBe(true);
    expect(isStatementUnits({ date: "2026-01-31", units: {}, costs: { XS1: "45.67" } })).toBe(true);
    expect(isStatementUnits({ date: "2026-01-31", units: {}, listed: { [ISIN]: NAMED } })).toBe(true);
  });

  it("refuses anything else", () => {
    for (const value of [
      null,
      [],
      "2026-01-31",
      { date: "2026-02-30", units: {} },
      { date: 20260131, units: {} },
      { date: "2026-01-31", units: null },
      { date: "2026-01-31", units: [] },
      { date: "2026-01-31", units: { XS1: 12 } },
      { date: "2026-01-31", units: { XS1: "-1" } },
      { date: "2026-01-31", units: { XS1: "1,5" } },
      { date: "2026-01-31", units: {}, costs: { XS1: 45 } },
      { date: "2026-01-31", units: {}, costs: null },
      { date: "2026-01-31", units: {}, listed: null },
      { date: "2026-01-31", units: {}, listed: { XS1: NAMED } },
      { date: "2026-01-31", units: {}, listed: { [ISIN]: "a name" } },
    ])
      expect(isStatementUnits(value)).toBe(false);
  });
});
