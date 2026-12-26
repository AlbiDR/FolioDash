import { describe, expect, it } from "vitest";
import { fundClass, fundStyle } from "./fund-color";

describe("a fund's color on a mark", () => {
  it("is one color of the set for as many funds as are held, in light and in dark", () => {
    expect(fundClass({ kind: "held", of: 5, slot: 3 })).toBe("fund-held");
    expect(fundStyle({ kind: "held", of: 5, slot: 3 })).toEqual({ "--fund-color": "light-dark(#7830b6, #9551d8)" });
    expect(fundStyle({ kind: "held", of: 24, slot: 31 })).toEqual({ "--fund-color": "light-dark(#8d7836, #d2bc79)" });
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
