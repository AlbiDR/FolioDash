import { describe, expect, it } from "vitest";
import { figureProblem, isUnreadableFigure, italianDecimal, plainDecimal } from "./italian-decimal";

describe("a count or a price as a person types it", () => {
  it.each([
    ["12,5", "12.5"],
    ["12.5", "12.5"],
    ["0,500", "0.500"],
    ["0.500", "0.500"],
    ["1.500", "1.500"],
    ["1,234", "1.234"],
    ["1 234,567", "1234.567"],
    ["1\u02d9234,5", "1234.5"],
    ["1.234,5", "1234.5"],
    ["1,234.5", "1234.5"],
    ["12\u02d9345\u02d9678", "12345678"],
    ["0500", "500"],
    // The decimals are still to come.
    ["123.", "123"],
    ["12,", "12"],
  ])("reads %j as %s", (typed, plain) => {
    expect(plainDecimal(typed)).toBe(plain);
  });

  // Two readings are possible, or none is, so nothing is guessed.
  it.each(["12.345.678", "1,234,567", "0 500", "00.500,5", "0.500,5", "1.23,456", ".50", "+5"])(
    "refuses %j",
    (typed) => {
      expect(plainDecimal(typed)).toBeNull();
      expect(isUnreadableFigure(typed)).toBe(true);
    },
  );

  it("shows every figure in a way that is read back as the same one", () => {
    for (const plain of ["0.5", "500", "1500", "12345.678", "1000000"])
      expect(plainDecimal(italianDecimal(plain))).toBe(plain);
  });

  it("says what is really wrong", () => {
    const words = (typed: string) => figureProblem(typed, "12,5", "a number");
    for (const typed of ["12.345.678", "0.500,5"])
      expect(words(typed)).toBe("Type it without thousands marks, for example 12,5.");
    expect(words("1.012,1234567")).toBe("Use up to six decimals, for example 12,5.");
    for (const typed of ["0", "-3", "abc"]) expect(words(typed)).toBe("Enter a number above zero, for example 12,5.");
    expect(figureProblem("0", "45,67", "an amount")).toBe("Enter an amount above zero, for example 45,67.");
  });
});
