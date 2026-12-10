import { describe, expect, it } from "vitest";
import { deriveNickname, fundNames } from "./fund-names";

describe("fundNames", () => {
  it("keeps the shown name as the short name and the bank's product name as the full name", () => {
    expect(
      fundNames({ name: "Demo Global Equity", fullName: "Demo Global Equity Fund, Class R Accumulating" }),
    ).toEqual({ short: "Demo Global Equity", full: "Demo Global Equity Fund, Class R Accumulating" });
  });

  it("derives the short name from the full name when no other name was chosen", () => {
    expect(
      fundNames({
        name: "Vanguard FTSE All-World UCITS ETF USD Acc",
        fullName: "Vanguard FTSE All-World UCITS ETF USD Acc",
      }),
    ).toEqual({
      short: "Vanguard FTSE All-World",
      full: "Vanguard FTSE All-World UCITS ETF USD Acc",
    });
  });

  it.each([
    ["Vanguard FTSE All-World UCITS ETF USD Acc", "Vanguard FTSE All-World"],
    ["Demo Global Equity Fund, Class R Accumulating", "Demo Global Equity"],
    ["iShares Core MSCI World UCITS ETF (Acc)", "iShares Core MSCI"],
    ["Example Short Duration Bond Fund EUR Hedged D", "Example Short Duration"],
    ["Example Climate Fund", "Example Climate Fund"],
    ["Demo Euro Bonds", "Demo Euro Bonds"],
    ["Demo Quality Dividend Growth A", "Demo Quality Dividend"],
    ["Demo Fund A", "Demo Fund A"],
    ["Demo Fund B", "Demo Fund B"],
    ["UCITS ETF", "UCITS ETF"],
    ["  Demo Fund  ", "Demo Fund"],
  ])("derives %s as %s", (full, expected) => {
    expect(deriveNickname(full)).toBe(expected);
  });

  it("shows the full name as written when no shorter name was given", () => {
    expect(fundNames({ name: "Demo Euro Bonds", fullName: "Demo Euro Bonds" })).toEqual({
      short: "Demo Euro Bonds",
      full: "Demo Euro Bonds",
    });
  });
});
