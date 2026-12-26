import { describe, expect, it } from "vitest";
import type { FundCommand } from "../../../../../core/statements/import-plan";
import { command, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { BLANK } from "../cash-answers";
import { type SharePosition, type ShareReview, settleShares, sharesToAsk } from "./share-answers";

const A = "US0378331005";
const LAST: SharePosition = { shares: "100,5", cost: "45,67" };
const EMPTY: SharePosition = { shares: null, cost: null };
const review = (typed: SharePosition, last: SharePosition = LAST): ShareReview => ({
  typed: { [A]: typed },
  last: { [A]: last },
  source: () => null,
});
const keep = (moneyIn: number, moneyOut: number): FundCommand[] => [
  command(A, "Keep", { moneyIn: euros(moneyIn), moneyOut: euros(moneyOut) }),
];

describe("shares left empty on a statement typed by hand", () => {
  it("stay what the last statement said when no money moved, and are listed as kept", () => {
    expect(settleShares(review(EMPTY), keep(0, 0), {})).toEqual({ settled: { [A]: LAST }, kept: { [A]: LAST } });
  });

  it("are asked for once money moved: both after buying, the count alone after selling", () => {
    expect(sharesToAsk(review(EMPTY), A, { bought: true, sold: false })).toEqual({ shares: true, cost: true });
    expect(sharesToAsk(review(EMPTY), A, { bought: false, sold: true })).toEqual({ shares: true, cost: false });
    expect(sharesToAsk(review(EMPTY), A, { bought: false, sold: false })).toEqual({ shares: false, cost: false });
    const answers = { [A]: { ...BLANK, shares: "120", cost: "46" } };
    expect(settleShares(review(EMPTY), keep(500, 0), answers).settled[A]).toEqual({ shares: "120", cost: "46" });
    // The average cost of the shares that remain is not changed by a sale.
    expect(settleShares(review(EMPTY), keep(0, 500), answers)).toEqual({
      settled: { [A]: { shares: "120", cost: "45,67" } },
      kept: { [A]: { shares: null, cost: "45,67" } },
    });
  });

  it("are never assumed: an unanswered count after money moved is saved as not known", () => {
    expect(settleShares(review(EMPTY), keep(500, 0), {})).toEqual({ settled: { [A]: EMPTY }, kept: {} });
  });

  it("give way to what was typed, which is not asked for again", () => {
    const typed = { shares: "130", cost: "47" };
    expect(sharesToAsk(review(typed), A, { bought: true, sold: true })).toEqual({ shares: false, cost: false });
    expect(settleShares(review(typed), keep(500, 0), {})).toEqual({ settled: { [A]: typed }, kept: {} });
  });

  it("are not asked for where no count was ever known, nor kept for a fund that was sold", () => {
    expect(sharesToAsk(review(EMPTY, EMPTY), A, { bought: true, sold: true })).toEqual({ shares: false, cost: false });
    expect(settleShares(review(EMPTY), [command(A, "Close", { moneyOut: euros(900) })], {}).kept).toEqual({});
  });
});
