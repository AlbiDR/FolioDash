import { describe, expect, it } from "vitest";
import { fundClass, fundStyle } from "./fund-color";

describe("a fund's color on a mark", () => {
  it("names the color token of a held fund, whatever its number", () => {
    expect(fundClass({ kind: "held", slot: 3 })).toBe("fund-held");
    expect(fundStyle({ kind: "held", slot: 3 })).toEqual({ "--fund-color": "var(--fund-3)" });
    expect(fundStyle({ kind: "held", slot: 24 })).toEqual({ "--fund-color": "var(--fund-24)" });
  });

  it("gives a sold fund the gray class and its place between the two grays", () => {
    expect(fundClass({ kind: "sold", shade: 1 / 3 })).toBe("fund-sold");
    expect(fundStyle({ kind: "sold", shade: 1 / 3 })).toEqual({ "--fund-shade": "33.3%" });
    expect(fundStyle({ kind: "sold", shade: 0 })).toEqual({ "--fund-shade": "0%" });
    expect(fundStyle({ kind: "sold", shade: 1 })).toEqual({ "--fund-shade": "100%" });
  });

  it("never lends a fund without a color the color of another fund", () => {
    expect(fundClass(undefined)).toBe("fund-sold");
    expect(fundStyle(undefined)).toEqual({});
    expect(fundStyle(null)).toEqual({});
  });
});
