import { describe, expect, it } from "vitest";
import { euros } from "../../../tests/fixtures/ledger-builders";
import { averagePaid, paidForShares, shareMove } from "./share-moves";

const listed = (shares: string, cost?: string) => ({
  units: { A: shares },
  ...(cost === undefined ? {} : { costs: { A: cost } }),
});

describe("what the shares cost", () => {
  it("is the count at the average cost, to the nearest cent", () => {
    expect(paidForShares(listed("100", "10.00"), "A")).toBe(euros(1000));
    expect(paidForShares(listed("120.345", "31.207"), "A")).toBe(375_561);
    expect(paidForShares(listed("0.5", "0.01"), "A")).toBe(1);
  });
  it("is unknown without a cost or a count", () => {
    expect(paidForShares(listed("100"), "A")).toBeNull();
    expect(paidForShares({ units: {}, costs: { A: "1" } }, "A")).toBeNull();
  });
});

describe("what happened between two statements", () => {
  const move = (before: ReturnType<typeof listed> | undefined, now: ReturnType<typeof listed>, value = 1200) =>
    shareMove(before, now, "A", euros(value));

  it("is nothing when the count is the same, however it is written", () => {
    expect(move(listed("100", "10"), listed("100.000", "11"))).toEqual({ kind: "same" });
  });
  it("offers what a purchase cost from the average cost before and after", () => {
    expect(move(listed("100", "10"), listed("150", "12"))).toEqual({ kind: "more", shares: "50", added: euros(800) });
    expect(move(listed("100.5", "10"), listed("120.125", "10"))).toMatchObject({ shares: "19.625", added: 19_625 });
  });
  it("offers no amount for a purchase when a cost is missing on either side", () => {
    expect(move(listed("100"), listed("150", "12"))).toEqual({ kind: "more", shares: "50", added: null });
    expect(move(listed("100", "10"), listed("150"))).toEqual({ kind: "more", shares: "50", added: null });
  });
  it("offers nothing paid for a split, where twice the shares cost half as much each", () => {
    expect(move(listed("100", "10"), listed("200", "5"))).toMatchObject({ kind: "more", added: 0 });
  });
  it("says how many shares were sold and what they are worth, never what was received", () => {
    expect(move(listed("70", "24"), listed("50", "24"))).toEqual({ kind: "fewer", shares: "20", worth: euros(480) });
  });
  it("cannot tell without both counts", () => {
    expect(move(undefined, listed("50"))).toEqual({ kind: "unknown" });
    expect(shareMove(listed("50"), { units: {} }, "A", euros(1))).toEqual({ kind: "unknown" });
  });
});

describe("the average paid for one share", () => {
  const held = { shares: "100", cost: "10" };
  it("takes what was paid into the shares held before", () => {
    // 1.000,00 for 100 shares and 600,00 for 50 more: 1.600,00 over 150.
    expect(averagePaid(held, euros(600), "150")).toBe("10.6667");
    expect(averagePaid({ shares: "120.345", cost: "31.207" }, euros(250), "128.4")).toBe("31.1963");
  });
  it("spreads the same money over shares that came without any, as in a split", () => {
    expect(averagePaid(held, euros(0), "200")).toBe("5.0000");
    expect(averagePaid(held, euros(0), "102")).toBe("9.8039");
  });
  it("is what was paid over the shares for a fund not held before", () => {
    expect(averagePaid(null, euros(1_000), "80")).toBe("12.5000");
  });
  it("is unknown without money, a count or a cost that can be read", () => {
    expect(averagePaid(null, euros(0), "80")).toBeNull();
    expect(averagePaid(held, euros(600), "0")).toBeNull();
    expect(averagePaid(held, euros(600), "many")).toBeNull();
    expect(averagePaid({ shares: "100", cost: "" }, euros(600), "150")).toBeNull();
    expect(averagePaid(null, euros(0.01), "1000000")).toBeNull();
  });
});
