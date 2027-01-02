import { describe, expect, it } from "vitest";
import type { EuroCents } from "../../../../../../core/values/money";
import type { OverviewMonth } from "../overview-model";
import { bySize, largestMoves } from "./largest-moves";

const month = (...funds: readonly (readonly [string, number | null, number | null])[]) =>
  ({
    funds: funds.map(([isin, gain, percent]) => ({
      isin,
      monthlyGain: gain as EuroCents | null,
      monthlyGainPercent: percent,
    })),
  }) as unknown as OverviewMonth;

describe("largestMoves", () => {
  it("names the fund that moved the portfolio most and the one that moved most itself, up or down", () => {
    const moves = largestMoves(month(["A", -9000, -0.01], ["B", 8000, 0.05], ["C", 100, -0.3]));
    expect(moves.amount).toEqual({ isin: "A", cents: -9000, ratio: -0.01 });
    expect(moves.percentage).toEqual({ isin: "C", cents: 100, ratio: -0.3 });
  });

  it("gives one fund for both when it leads by both, and the first of two equal ones", () => {
    const moves = largestMoves(month(["A", 50, 0.1], ["B", -50, -0.1]));
    expect(moves.amount?.isin).toBe("A");
    expect(moves.percentage?.isin).toBe("A");
  });

  it("names none where no fund moved, and leaves out a percentage that is not known", () => {
    expect(largestMoves(month(["A", 0, 0], ["B", null, null]))).toEqual({ amount: null, percentage: null });
    expect(largestMoves(month(["A", 50, null]))).toEqual({
      amount: { isin: "A", cents: 50, ratio: null },
      percentage: null,
    });
  });
});

it("orders by size in either direction, with what has no figure last", () => {
  expect([null, 1, -3, 2, null].toSorted(bySize)).toEqual([-3, 2, 1, null, null]);
});
