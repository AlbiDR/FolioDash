import { describe, expect, it } from "vitest";
import {
  compareDecimals,
  decimalToNumber,
  decimalToString,
  decimalsEqual,
  parseDecimal,
  withoutDust,
  withoutExponent,
} from "./decimal";

function decimal(text: string) {
  const result = parseDecimal(text);
  if (result === null) throw new Error(`not a decimal: ${text}`);
  return result;
}

describe("parseDecimal", () => {
  it.each(["12", "-0.5", "123.456", "0.0000001", "+3.10"])("round-trips %s exactly", (text) => {
    const expected = text.startsWith("+") ? text.slice(1) : text;
    expect(decimalToString(decimal(text))).toBe(expected);
  });

  it.each(["", "1e3", "12.", ".5", "1,5", "abc", "1.2.3"])("rejects %j", (text) => {
    expect(parseDecimal(text)).toBeNull();
  });
});

it("puts two numbers in order, however many decimals each has", () => {
  expect(compareDecimals(decimal("1.5"), decimal("1.50"))).toBe(0);
  expect(compareDecimals(decimal("1.49"), decimal("1.5"))).toBeLessThan(0);
  expect(compareDecimals(decimal("10"), decimal("9.999"))).toBeGreaterThan(0);
});

describe("decimalsEqual", () => {
  it("compares by value, not by written scale", () => {
    expect(decimalsEqual(decimal("1.50"), decimal("1.5"))).toBe(true);
    expect(decimalsEqual(decimal("1.5"), decimal("1.51"))).toBe(false);
    expect(decimalsEqual(decimal("-0"), decimal("0"))).toBe(true);
  });
});

describe("decimalToNumber", () => {
  it("gives an approximate value for plausibility checks", () => {
    expect(decimalToNumber(decimal("123.456"))).toBeCloseTo(123.456, 9);
  });
});

describe("a number as a spreadsheet stores it", () => {
  it.each([
    ["1.2345678E7", "12345678"],
    ["1.5E-5", "0.000015"],
    ["-2e+3", "-2000"],
    ["1.23456789E4", "12345.6789"],
    ["5.0E-4", "0.00050"],
  ])("writes %s out as %s", (text, plain) => {
    expect(withoutExponent(text)).toBe(plain);
  });
  it.each(["123.456", "abc", "1E999", "E5", ""])("leaves %j as it is", (text) => {
    expect(withoutExponent(text)).toBe(text);
  });
  it.each([
    ["100.45600000000002", "100.456"],
    ["100.45599999999999", "100.456"],
    ["-5.3799999999999999", "-5.38"],
    ["41.999999999999996", "42"],
  ])("takes the dust off %s", (text, clean) => {
    expect(decimalToString(withoutDust(decimal(text)))).toBe(clean);
  });
  it.each(["100.456", "12.500", "0.12345678", "0.123456789", "3.3333333333333335"])("keeps %s", (text) => {
    expect(decimalToString(withoutDust(decimal(text)))).toBe(text);
  });
});
