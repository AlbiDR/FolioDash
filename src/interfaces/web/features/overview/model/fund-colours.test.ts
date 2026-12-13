import { describe, expect, it } from "vitest";
import { FUND_COLOUR_SLOTS, fundColourSlot, fundColourSlots, fundColourToken } from "./fund-colours";

const fund = (isin: string, status: "active" | "closed" = "active") => ({ isin, status });

describe("fund colour slots", () => {
  it("gives the first fifteen positions slots 1 to 15 in order", () => {
    expect(Array.from({ length: FUND_COLOUR_SLOTS }, (_, position) => fundColourSlot(position))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
  });

  it("repeats from slot 1 after the fifteenth fund", () => {
    expect([15, 16, 29, 30, 31].map(fundColourSlot)).toEqual([1, 2, 15, 1, 2]);
  });

  it("refuses a position that is not a whole number from 0", () => {
    expect(() => fundColourSlot(-1)).toThrow(RangeError);
    expect(() => fundColourSlot(1.5)).toThrow(RangeError);
  });

  it("colours held funds first, in the model's order, then closed funds", () => {
    const slots = fundColourSlots([fund("A"), fund("B", "closed"), fund("C"), fund("D", "closed"), fund("E")]);
    expect([...slots]).toEqual([
      ["A", 1],
      ["C", 2],
      ["E", 3],
      ["B", 4],
      ["D", 5],
    ]);
  });

  it("names the token that holds each slot", () => {
    expect(fundColourToken(1)).toBe("--fund-1");
    expect(fundColourToken(15)).toBe("--fund-15");
    expect(() => fundColourToken(0)).toThrow(RangeError);
    expect(() => fundColourToken(16)).toThrow(RangeError);
  });
});
