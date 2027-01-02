import { describe, expect, it } from "vitest";
import type { EuroCents } from "../values/money";
import { valueChange } from "./value-change";

const cents = (amount: number): EuroCents => amount as EuroCents;

describe("valueChange", () => {
  it("is the person's own money and the change in gain together", () => {
    const from = { value: cents(100_00), invested: cents(90_00) };
    const to = { value: cents(125_50), invested: cents(110_00) };
    const change = valueChange(from, to);
    const gain = to.value - to.invested - (from.value - from.invested);
    expect(change).toEqual({ value: 25_50, invested: 20_00 });
    expect(change.value).toBe(Number(change.invested) + gain);
  });

  it("is below zero when money was taken out, and says nothing it cannot say exactly", () => {
    const empty = { value: cents(0), invested: cents(0) };
    expect(valueChange({ value: cents(50), invested: cents(40) }, empty)).toEqual({ value: -50, invested: -40 });
    const most = { value: cents(Number.MAX_SAFE_INTEGER), invested: cents(0) };
    expect(valueChange({ value: cents(-1), invested: cents(0) }, most).value).toBeNull();
  });
});
