import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { reconciles } from "../../src/adapters/fideuram/fideuram-values";
import { type Decimal, decimalFromParts } from "../../src/core/values/decimal";
import { type EuroCents, toEuroCents } from "../../src/core/values/money";

const number = (value: Decimal): number => Number(value.units) / 10 ** value.scale;
const cents = (value: number): EuroCents => {
  const parsed = toEuroCents(value);
  if (parsed === null) throw new Error("Invalid synthetic cents");
  return parsed;
};

/** The floating-point rule this check used before 2026-12-07, kept as the reference the exact rule must match. */
function floatingGap(quantity: Decimal, price: Decimal, rate: Decimal | null, marketValue: number) {
  const half = (value: Decimal): number => 0.5 / 10 ** Math.max(value.scale, 3);
  const priceValue = number(price);
  const rateValue = rate === null ? 1 : number(rate);
  const expected = (number(quantity) * priceValue) / rateValue;
  const actual = marketValue / 100;
  const relative = 2 * (half(price) / priceValue + (rate === null ? 0 : half(rate) / rateValue));
  return { gap: Math.abs(expected - actual), allowance: relative * Math.abs(actual) + 0.01, expected };
}

const decimal = (maxUnits: number, minScale: number, maxScale: number) =>
  fc
    .tuple(fc.integer({ min: 1, max: maxUnits }), fc.integer({ min: minScale, max: maxScale }))
    .map(([units, scale]) => decimalFromParts(BigInt(units), scale));
const quantity = decimal(1_000_000_000, 0, 4);
const price = decimal(10_000_000, 0, 6);
const rate = fc.option(decimal(5_000_000, 3, 6), { nil: null });

describe("Fideuram value reconciliation", () => {
  it("accepts the market value the bank would print, rounded to the cent", async () => {
    await fc.assert(
      fc.property(quantity, price, rate, (q, p, r) => {
        const { expected } = floatingGap(q, p, r, 0);
        fc.pre(expected * 100 < Number.MAX_SAFE_INTEGER);
        expect(reconciles(q, p, r, cents(Math.round(expected * 100)))).toBe(true);
      }),
    );
  });

  it("gives the old floating-point answer wherever that answer was not decided by rounding noise", async () => {
    await fc.assert(
      fc.property(quantity, price, rate, fc.integer({ min: -50_000, max: 50_000 }), (q, p, r, offset) => {
        const { expected } = floatingGap(q, p, r, 0);
        const value = Math.round(expected * 100) + offset;
        fc.pre(value > 0 && value < Number.MAX_SAFE_INTEGER);
        const { gap, allowance } = floatingGap(q, p, r, value);
        // Within a billionth of the boundary, floating point could round either way; the exact rule decides there.
        fc.pre(Math.abs(gap - allowance) > 1e-9 * Math.max(1, allowance));
        expect(reconciles(q, p, r, cents(value))).toBe(gap <= allowance);
      }),
      { numRuns: 2000 },
    );
  });

  it("refuses a price or exchange rate that is zero", () => {
    const one = decimalFromParts(BigInt(1), 0);
    const zero = decimalFromParts(BigInt(0), 0);
    expect(reconciles(one, zero, null, cents(0))).toBe(false);
    expect(reconciles(one, one, zero, cents(100))).toBe(false);
  });
});
