import { describe, expect, it } from "vitest";
import { fundNames } from "./fund-names";

describe("fundNames", () => {
  it("keeps the shown name as the short name and the bank's product name as the full name", () => {
    expect(
      fundNames({ name: "Demo Global Equity", fullName: "Demo Global Equity Fund, Class R Accumulating" }),
    ).toEqual({ short: "Demo Global Equity", full: "Demo Global Equity Fund, Class R Accumulating" });
  });

  it("shows the full name as written when no shorter name was given", () => {
    expect(fundNames({ name: "Demo Euro Bonds", fullName: "Demo Euro Bonds" })).toEqual({
      short: "Demo Euro Bonds",
      full: "Demo Euro Bonds",
    });
  });
});
