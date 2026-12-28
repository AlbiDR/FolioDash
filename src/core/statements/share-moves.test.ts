import { describe, expect, it } from "vitest";
import { euros } from "../../../tests/fixtures/ledger-builders";
import { paidForShares, shareMove } from "./share-moves";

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
